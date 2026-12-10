-- Amounts of the coin are stored in whole coins with 9 decimals.
-- TON amounts are stored in nanotons (BIGINT).

CREATE TABLE IF NOT EXISTS users (
  id              BIGINT PRIMARY KEY,            -- Telegram user id
  username        TEXT,
  first_name      TEXT,
  language        TEXT NOT NULL DEFAULT 'ar',
  referrer_id     BIGINT REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_day  DATE,
  login_streak    INT NOT NULL DEFAULT 0,
  active_days     INT NOT NULL DEFAULT 0,
  channel_joined  BOOLEAN NOT NULL DEFAULT false,
  is_banned       BOOLEAN NOT NULL DEFAULT false,
  flags           TEXT[] NOT NULL DEFAULT '{}',
  -- mining session: coins accrue from session_start at the level fixed when it started
  session_start   TIMESTAMPTZ,
  session_level   INT NOT NULL DEFAULT 1,
  session_balance NUMERIC(38,9) NOT NULL DEFAULT 0  -- wallet balance seen when the session started
);

CREATE TABLE IF NOT EXISTS wallets (
  user_id     BIGINT PRIMARY KEY REFERENCES users(id),
  address     TEXT NOT NULL UNIQUE,              -- raw form 0:abcd...
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ton_proof_nonces (
  nonce      TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used       BOOLEAN NOT NULL DEFAULT false
);

-- Daily on-chain balance of each linked wallet
CREATE TABLE IF NOT EXISTS snapshots (
  user_id   BIGINT NOT NULL REFERENCES users(id),
  day       DATE NOT NULL,
  balance   NUMERIC(38,9) NOT NULL,
  has_nft   BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, day)
);

-- Every coin credit (+) and debit (-), in two buckets:
--   mined     = coins mined inside the bot (levels, tasks, referrals, wheel, contest)
--   claimable = coins converted from mined each day (1% / NFT 2.5%) that can be withdrawn on-chain
CREATE TABLE IF NOT EXISTS ledger (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id),
  bucket     TEXT NOT NULL CHECK (bucket IN ('mined','claimable')),
  amount     NUMERIC(38,9) NOT NULL,
  kind       TEXT NOT NULL,                      -- mining, referral, milestone, task, wheel, contest, payout, withdraw, withdraw_refund, welcome
  ref        TEXT NOT NULL,                      -- idempotency key
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, bucket, kind, ref)
);
CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, bucket);

CREATE TABLE IF NOT EXISTS referrals (
  invitee_id   BIGINT PRIMARY KEY REFERENCES users(id),
  referrer_id  BIGINT NOT NULL REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  qualified_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS referrals_referrer ON referrals(referrer_id);

CREATE TABLE IF NOT EXISTS withdrawals (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id),
  amount     NUMERIC(38,9) NOT NULL,
  address    TEXT NOT NULL,
  priority   INT NOT NULL,                       -- 2 = holds tier2, 1 = otherwise
  status     TEXT NOT NULL DEFAULT 'pending',    -- pending, sending, sent, failed
  tx_ref     TEXT,
  error      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS withdrawals_queue ON withdrawals(status, priority DESC, created_at);

-- A payment in TON the user must send to the treasury with `memo` as the comment
CREATE TABLE IF NOT EXISTS payment_intents (
  memo         TEXT PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id),
  purpose      TEXT NOT NULL,                    -- nft, wheel, contest, swap_fee
  amount_nano  BIGINT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',  -- pending, paid, fulfilled, expired
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  tx_hash      TEXT UNIQUE,
  from_address TEXT,
  meta         JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS intents_user ON payment_intents(user_id, purpose, status);

CREATE TABLE IF NOT EXISTS chain_cursor (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS nft_mints (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id),
  intent_memo TEXT NOT NULL UNIQUE REFERENCES payment_intents(memo),
  owner       TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',   -- pending, minted, failed
  item_index  BIGINT,
  error       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wheel_spins (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id),
  intent_memo TEXT NOT NULL UNIQUE REFERENCES payment_intents(memo),
  prize       NUMERIC(38,9) NOT NULL,
  roll        DOUBLE PRECISION NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contests (
  id            BIGSERIAL PRIMARY KEY,
  starts_at     TIMESTAMPTZ NOT NULL,
  ends_at       TIMESTAMPTZ NOT NULL,
  pool          NUMERIC(38,9) NOT NULL,
  winners_count INT NOT NULL,
  seed_hash     TEXT NOT NULL,                   -- published at start
  seed          TEXT,                            -- secret; revealed when closed
  status        TEXT NOT NULL DEFAULT 'open'     -- open, closed
);

CREATE TABLE IF NOT EXISTS contest_entries (
  contest_id  BIGINT NOT NULL REFERENCES contests(id),
  user_id     BIGINT NOT NULL REFERENCES users(id),
  intent_memo TEXT NOT NULL UNIQUE REFERENCES payment_intents(memo),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (contest_id, user_id)
);

CREATE TABLE IF NOT EXISTS contest_winners (
  contest_id BIGINT NOT NULL REFERENCES contests(id),
  user_id    BIGINT NOT NULL REFERENCES users(id),
  place      INT NOT NULL,
  prize      NUMERIC(38,9) NOT NULL,
  PRIMARY KEY (contest_id, user_id)
);

CREATE TABLE IF NOT EXISTS distributions (
  day        DATE PRIMARY KEY,
  mode       TEXT NOT NULL,
  user_limit INT NOT NULL,
  recipients INT NOT NULL,
  total      NUMERIC(38,9) NOT NULL,
  scale      DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS swaps (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id),
  direction   TEXT NOT NULL,                     -- ton_to_coin, coin_to_ton
  offer_nano  NUMERIC(38,0) NOT NULL,
  fee_memo    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Every wallet ever linked, so one wallet can never move between accounts
CREATE TABLE IF NOT EXISTS wallet_links (
  address   TEXT NOT NULL,
  user_id   BIGINT NOT NULL REFERENCES users(id),
  linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (address, user_id)
);
