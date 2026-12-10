import { useEffect, useRef, useState } from 'react';
import { TonConnectButton, useTonConnectUI, useTonWallet } from '@tonconnect/ui-react';
import { api, fmt } from '../api';
import { useT, type Lang } from '../i18n';
import { Card, haptic, toast, useApi } from '../shared';

/** Ask the wallet for a ton_proof on connect, and send it to the server to link the wallet */
function useWalletProof(onLinked: () => void) {
  const [ui] = useTonConnectUI();
  const wallet = useTonWallet();
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (ui.connected) return;
    ui.setConnectRequestParameters({ state: 'loading' });
    api('/wallet/proof-payload').then(
      ({ payload }) => ui.setConnectRequestParameters({ state: 'ready', value: { tonProof: payload } }),
      () => ui.setConnectRequestParameters(null),
    );
  }, [ui, ui.connected]);

  useEffect(() => {
    const item: any = wallet?.connectItems?.tonProof;
    if (!wallet || !item || !('proof' in item) || sent.current === item.proof.signature) return;
    sent.current = item.proof.signature;
    api('/wallet/verify', {
      address: wallet.account.address,
      publicKey: wallet.account.publicKey,
      walletStateInit: wallet.account.walletStateInit,
      proof: item.proof,
    }).then(
      () => {
        haptic('success');
        onLinked();
      },
      (e) => {
        toast(e.message);
        ui.disconnect();
      },
    );
  }, [wallet]);
}

export default function Profile({ me, refresh }: { me: any; refresh: () => void }) {
  const { t, lang, setLang } = useT();
  useWalletProof(refresh);
  const history = useApi<any[]>('/history');
  const withdrawals = useApi<any[]>('/withdrawals');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const m = me.mining;

  const withdraw = async () => {
    setBusy(true);
    try {
      const r = await api('/withdraw', { amount: Number(amount) });
      haptic('success');
      toast(t('queued', { n: r.position }));
      setAmount('');
      refresh();
      history.reload();
      withdrawals.reload();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1>{me.user.first_name ?? t('profile')}</h1>

      <Card>
        <h3>{t('wallet')}</h3>
        <div className="wallet-row">
          <TonConnectButton />
          {me.wallet && <span className="tag ok">{t('verified')}</span>}
        </div>
        {me.wallet && <code className="addr">{me.wallet.address}</code>}
      </Card>

      <Card>
        <h3>{t('withdraw')}</h3>
        <div className="big-number">{fmt(m.claimable)} <small>{me.coin}</small></div>
        <div className="input-row">
          <input inputMode="decimal" placeholder={t('amount')} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button onClick={() => setAmount(String(Math.floor(m.claimable * 100) / 100))}>{t('max')}</button>
        </div>
        <button className="primary big" disabled={busy || !me.wallet || !(Number(amount) > 0)} onClick={withdraw}>
          {t('withdraw')}
        </button>
        <p className="hint">{t('priority', { min: fmt(me.tiers.tier2) })}</p>
        {withdrawals.data && withdrawals.data.length > 0 && (
          <ul className="history">
            {withdrawals.data.map((w) => (
              <li key={w.id}>
                <span>#{w.id}</span>
                <span className={`tag ${w.status === 'sent' ? 'ok' : ''}`}>{t(`s_${w.status}` as any)}</span>
                <b>{fmt(w.amount)}</b>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Swap me={me} />

      <Card>
        <h3>{t('history')}</h3>
        <ul className="history">
          {history.data?.map((h, i) => (
            <li key={i}>
              <span>{t(`k_${h.kind}` as any)}</span>
              <span className="muted">{new Date(h.created_at).toLocaleDateString()}</span>
              <b className={h.amount < 0 ? 'neg' : 'pos'}>{h.amount > 0 ? '+' : ''}{fmt(h.amount)}</b>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h3>{t('language')}</h3>
        <div className="row">
          {(['ar', 'en', 'ru'] as Lang[]).map((l) => (
            <button key={l} className={lang === l ? 'primary' : ''} onClick={() => setLang(l)}>
              {{ ar: 'العربية', en: 'English', ru: 'Русский' }[l]}
            </button>
          ))}
        </div>
      </Card>
    </>
  );
}

function Swap({ me }: { me: any }) {
  const { t } = useT();
  const [ui] = useTonConnectUI();
  const [dir, setDir] = useState<'ton_to_coin' | 'coin_to_ton'>('ton_to_coin');
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setQuote(null);
    const n = Number(amount);
    if (!(n > 0)) return;
    const id = setTimeout(() => api('/swap/quote', { direction: dir, amount: n }).then(setQuote, () => setQuote(null)), 500);
    return () => clearTimeout(id);
  }, [amount, dir]);

  const [from, to] = dir === 'ton_to_coin' ? ['TON', me.coin] : [me.coin, 'TON'];
  const go = async () => {
    setBusy(true);
    try {
      const tx = await api('/swap/build', { direction: dir, amount: Number(amount) });
      await ui.sendTransaction(tx);
      haptic('success');
      setAmount('');
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h3>{t('swap')}</h3>
      <div className="swap-dir">
        <span>{from}</span>
        <button className="ghost" onClick={() => setDir(dir === 'ton_to_coin' ? 'coin_to_ton' : 'ton_to_coin')}>⇄</button>
        <span>{to}</span>
      </div>
      <input inputMode="decimal" placeholder={`${t('amount')} (${from})`} value={amount} onChange={(e) => setAmount(e.target.value)} />
      {quote && (
        <p className="hint">
          {t('receive')}: <b>{fmt(quote.receive, 4)} {to}</b>
        </p>
      )}
      <p className="hint">{t('swapFee', { fee: quote?.botFeeTon ?? 0.5 })}</p>
      <button className="primary big" disabled={busy || !quote || !me.wallet} onClick={go}>{t('confirm')}</button>
    </Card>
  );
}
