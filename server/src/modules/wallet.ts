import { createHash, randomBytes } from 'node:crypto';
import nacl from 'tweetnacl';
import { Address, Cell, contractAddress, loadStateInit } from '@ton/core';
import type { Ctx } from '../context.js';
import { UserError } from '../context.js';
import { one } from '../db/db.js';

const PROOF_TTL_SEC = 15 * 60;

export async function createProofPayload(ctx: Ctx) {
  const nonce = randomBytes(32).toString('hex');
  await ctx.db.query('INSERT INTO ton_proof_nonces (nonce, created_at) VALUES ($1,$2)', [nonce, ctx.now()]);
  return nonce;
}

export interface TonProofInput {
  address: string; // raw "0:..."
  publicKey?: string; // hex, as reported by the wallet
  walletStateInit?: string; // base64 BOC
  proof: {
    timestamp: number;
    domain: { lengthBytes: number; value: string };
    payload: string;
    signature: string; // base64
  };
}

/** Public key stored in a wallet's initial data (v3, v4: after 64 bits; v5: after 65 bits) */
function keysFromStateInit(stateInitB64: string, address: Address): Buffer[] {
  const init = loadStateInit(Cell.fromBase64(stateInitB64).beginParse());
  if (!contractAddress(address.workChain, init).equals(address)) return [];
  if (!init.data) return [];
  const keys: Buffer[] = [];
  for (const skip of [64, 65]) {
    try {
      const s = init.data.beginParse();
      s.skip(skip);
      keys.push(s.loadBuffer(32));
    } catch {
      /* layout doesn't fit */
    }
  }
  return keys;
}

export function proofMessageHash(p: TonProofInput): Buffer {
  const addr = Address.parse(p.address);
  const wc = Buffer.alloc(4);
  wc.writeInt32BE(addr.workChain);
  const domLen = Buffer.alloc(4);
  domLen.writeUInt32LE(p.proof.domain.lengthBytes);
  const ts = Buffer.alloc(8);
  ts.writeBigUInt64LE(BigInt(p.proof.timestamp));
  const msg = Buffer.concat([
    Buffer.from('ton-proof-item-v2/'),
    wc,
    addr.hash,
    domLen,
    Buffer.from(p.proof.domain.value),
    ts,
    Buffer.from(p.proof.payload),
  ]);
  const msgHash = createHash('sha256').update(msg).digest();
  const full = Buffer.concat([Buffer.from([0xff, 0xff]), Buffer.from('ton-connect'), msgHash]);
  return createHash('sha256').update(full).digest();
}

/** Verify a TON Connect ton_proof and link the wallet to the user. */
export async function verifyAndLinkWallet(ctx: Ctx, userId: number, p: TonProofInput) {
  const now = ctx.now();
  if (p.proof.domain.value !== ctx.cfg.TON_PROOF_DOMAIN) throw new UserError('proof_domain');
  if (Math.abs(now.getTime() / 1000 - p.proof.timestamp) > PROOF_TTL_SEC) throw new UserError('proof_expired');

  const nonce = await one(db(ctx), 'SELECT * FROM ton_proof_nonces WHERE nonce=$1', [p.proof.payload]);
  if (!nonce || nonce.used || now.getTime() - new Date(nonce.created_at).getTime() > PROOF_TTL_SEC * 1000)
    throw new UserError('proof_payload');

  const address = Address.parse(p.address);
  let keys: Buffer[] = [];
  const onchain = await ctx.chain.getWalletPublicKey(address.toRawString()).catch(() => null);
  if (onchain) keys = [onchain];
  else if (p.walletStateInit) keys = keysFromStateInit(p.walletStateInit, address);
  if (!keys.length) throw new UserError('proof_no_key');

  const hash = proofMessageHash(p);
  const sig = Buffer.from(p.proof.signature, 'base64');
  if (!keys.some((k) => nacl.sign.detached.verify(hash, sig, k))) throw new UserError('proof_signature');

  const raw = address.toRawString();
  return ctx.db.tx(async (db) => {
    await db.query('UPDATE ton_proof_nonces SET used=true WHERE nonce=$1', [p.proof.payload]);
    const other = await one(db, 'SELECT user_id FROM wallet_links WHERE address=$1 AND user_id<>$2', [raw, userId]);
    if (other) throw new UserError('wallet_taken', 'this wallet is linked to another account', 409);
    await db.query(
      `INSERT INTO wallets (user_id, address, verified_at) VALUES ($1,$2,$3)
       ON CONFLICT (user_id) DO UPDATE SET address=EXCLUDED.address, verified_at=EXCLUDED.verified_at`,
      [userId, raw, now],
    );
    await db.query('INSERT INTO wallet_links (address, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [raw, userId]);
    return { address: raw };
  });
}

const db = (ctx: Ctx) => ctx.db;

export async function getWallet(ctx: Ctx, userId: number) {
  return one<{ address: string; verified_at: Date }>(ctx.db, 'SELECT address, verified_at FROM wallets WHERE user_id=$1', [userId]);
}

/** Friendly (user-facing) form of a raw address */
export const friendly = (raw: string, testnet: boolean) =>
  Address.parse(raw).toString({ bounceable: false, testOnly: testnet });
