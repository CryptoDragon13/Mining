import { Address, beginCell, toNano, internal, SendMode, type Cell } from '@ton/core';
import { TonClient, WalletContractV4 } from '@ton/ton';
import { mnemonicToPrivateKey } from '@ton/crypto';
import type { Config } from '../config.js';

export interface IncomingTransfer {
  hash: string;
  lt: string;
  from: string; // raw address
  amountNano: bigint;
  comment: string;
}

/** Read-only access to the TON blockchain */
export interface ChainReader {
  /** Coin (jetton) balance of a wallet, in whole coins */
  getJettonBalance(owner: string): Promise<number>;
  ownsCollectionNft(owner: string): Promise<boolean>;
  getWalletPublicKey(address: string): Promise<Buffer | null>;
  /** Incoming TON transfers to the treasury after the given logical time, oldest first */
  getIncomingTransfers(afterLt?: string): Promise<IncomingTransfer[]>;
}

/** Sends from the treasury wallet */
export interface TreasurySender {
  sendJetton(to: string, amountCoins: number, comment: string): Promise<string>;
  mintNft(owner: string): Promise<{ ref: string; index: bigint }>;
}

export const toRaw = (a: string) => Address.parse(a).toRawString();

// ---------------------------------------------------------------- TonAPI reader

export class TonApiReader implements ChainReader {
  private base: string;
  constructor(private cfg: Config, private fetchFn: typeof fetch = fetch) {
    this.base = cfg.TON_NETWORK === 'mainnet' ? 'https://tonapi.io' : 'https://testnet.tonapi.io';
  }

  private async get(path: string): Promise<any | null> {
    const headers: Record<string, string> = {};
    if (this.cfg.TONAPI_KEY) headers.Authorization = `Bearer ${this.cfg.TONAPI_KEY}`;
    const r = await this.fetchFn(this.base + path, { headers });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`tonapi ${path}: ${r.status} ${await r.text()}`);
    return r.json();
  }

  async getJettonBalance(owner: string) {
    if (!this.cfg.JETTON_MASTER_ADDRESS) return 0;
    const j = await this.get(
      `/v2/accounts/${encodeURIComponent(owner)}/jettons/${encodeURIComponent(this.cfg.JETTON_MASTER_ADDRESS)}`,
    );
    if (!j) return 0;
    const decimals = j.jetton?.decimals ?? this.cfg.JETTON_DECIMALS;
    return Number(BigInt(j.balance)) / 10 ** decimals;
  }

  async ownsCollectionNft(owner: string) {
    if (!this.cfg.NFT_COLLECTION_ADDRESS) return false;
    const j = await this.get(
      `/v2/accounts/${encodeURIComponent(owner)}/nfts?collection=${encodeURIComponent(this.cfg.NFT_COLLECTION_ADDRESS)}&limit=1`,
    );
    return !!j?.nft_items?.length;
  }

  async getWalletPublicKey(address: string) {
    const j = await this.get(`/v2/accounts/${encodeURIComponent(address)}/publickey`);
    return j?.public_key ? Buffer.from(j.public_key, 'hex') : null;
  }

  async getIncomingTransfers(afterLt?: string) {
    const q = new URLSearchParams({ limit: '100', sort_order: 'asc' });
    if (afterLt) q.set('after_lt', afterLt);
    const j = await this.get(
      `/v2/blockchain/accounts/${encodeURIComponent(this.cfg.TREASURY_ADDRESS)}/transactions?${q}`,
    );
    const out: IncomingTransfer[] = [];
    for (const t of j?.transactions ?? []) {
      const m = t.in_msg;
      if (!t.success || !m?.source?.address || !m.value) continue;
      out.push({
        hash: t.hash,
        lt: String(t.lt),
        from: toRaw(m.source.address),
        amountNano: BigInt(m.value),
        comment: m.decoded_op_name === 'text_comment' ? String(m.decoded_body?.text ?? '') : '',
      });
    }
    return out;
  }
}

// ---------------------------------------------------------------- Treasury sender

export class TonTreasury implements TreasurySender {
  private client: TonClient;
  private keyPromise;
  constructor(private cfg: Config) {
    const endpoint =
      cfg.TON_NETWORK === 'mainnet'
        ? 'https://toncenter.com/api/v2/jsonRPC'
        : 'https://testnet.toncenter.com/api/v2/jsonRPC';
    this.client = new TonClient({ endpoint, apiKey: cfg.TONCENTER_API_KEY || undefined });
    if (!cfg.TREASURY_MNEMONIC) throw new Error('TREASURY_MNEMONIC is not set');
    this.keyPromise = mnemonicToPrivateKey(cfg.TREASURY_MNEMONIC.trim().split(/\s+/));
  }

  private async wallet() {
    const key = await this.keyPromise;
    const w = WalletContractV4.create({ workchain: 0, publicKey: key.publicKey });
    return { key, contract: this.client.open(w), address: w.address };
  }

  /** Send one internal message and wait until the wallet seqno moves */
  private async send(to: Address, value: bigint, body: Cell) {
    const { key, contract } = await this.wallet();
    const seqno = await contract.getSeqno();
    await contract.sendTransfer({
      seqno,
      secretKey: key.secretKey,
      sendMode: SendMode.PAY_GAS_SEPARATELY | SendMode.IGNORE_ERRORS,
      messages: [internal({ to, value, body, bounce: true })],
    });
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      if ((await contract.getSeqno()) > seqno) return `seqno:${seqno}`;
    }
    throw new Error(`transfer not confirmed (seqno ${seqno})`);
  }

  async sendJetton(to: string, amountCoins: number, comment: string) {
    const { address } = await this.wallet();
    const master = Address.parse(this.cfg.JETTON_MASTER_ADDRESS);
    const res = await this.client.runMethod(master, 'get_wallet_address', [
      { type: 'slice', cell: beginCell().storeAddress(address).endCell() },
    ]);
    const treasuryJettonWallet = res.stack.readAddress();
    const amount = BigInt(Math.round(amountCoins * 10 ** this.cfg.JETTON_DECIMALS));
    const body = beginCell()
      .storeUint(0xf8a7ea5, 32) // jetton transfer
      .storeUint(BigInt(Date.now()), 64)
      .storeCoins(amount)
      .storeAddress(Address.parse(to))
      .storeAddress(address) // excess goes back to treasury
      .storeBit(0) // no custom payload
      .storeCoins(1n) // forward 1 nanoton so the comment shows in the wallet
      .storeBit(1)
      .storeRef(beginCell().storeUint(0, 32).storeStringTail(comment).endCell())
      .endCell();
    return this.send(treasuryJettonWallet, toNano('0.05'), body);
  }

  async mintNft(owner: string) {
    const collection = Address.parse(this.cfg.NFT_COLLECTION_ADDRESS);
    const data = await this.client.runMethod(collection, 'get_collection_data');
    const index = data.stack.readBigNumber();
    const content = beginCell().storeStringTail(`${index}.json`).endCell();
    const body = beginCell()
      .storeUint(1, 32) // mint
      .storeUint(BigInt(Date.now()), 64)
      .storeUint(index, 64)
      .storeCoins(toNano('0.05'))
      .storeRef(beginCell().storeAddress(Address.parse(owner)).storeRef(content).endCell())
      .endCell();
    const ref = await this.send(collection, toNano('0.08'), body);
    return { ref, index };
  }
}
