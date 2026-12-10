import { useEffect, useState } from 'react';
import { api, fmt } from '../api';
import { useT } from '../i18n';
import { Card, Icon, Modal, haptic, toast, useApi, usePay } from '../shared';

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export default function Home({ me, refresh }: { me: any; refresh: () => void }) {
  const { t } = useT();
  const m = me.mining;
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [showWheel, setShowWheel] = useState(false);

  const s = m.session;
  const start = s ? new Date(s.start).getTime() : 0;
  const end = s ? new Date(s.end).getTime() : 0;
  const live = s ? ((Math.min(now, end) - start) / 86_400_000) * s.daily : 0;
  const progress = s ? Math.min((now - start) / (end - start), 1) : 0;

  const claim = async () => {
    setBusy(true);
    try {
      await api('/mining/claim', {});
      haptic('success');
      refresh();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="hero">
        <div className="balance-label">{t('mined')}</div>
        <div className="balance">
          {fmt(m.mined + Math.max(live, 0), 2)} <small>{me.coin}</small>
        </div>
        <div className="sub-balances">
          <span>{t('claimable')}: <b>{fmt(m.claimable)}</b></span>
          <span>{t('walletBalance')}: <b>{fmt(m.walletBalance)}</b></span>
        </div>
      </header>

      <Card className="mining">
        <div className="mining-top">
          <button className="level-chip" onClick={() => setShowLevels(true)}>
            {Icon.pick} {t('level')} {m.level}
          </button>
          <div className="rate">
            <b>{fmt(m.daily)}</b> {t('perDay')} · {fmt(m.daily / 24, 1)} {t('perHour')}
          </div>
        </div>
        <div className="progress"><span style={{ width: `${progress * 100}%` }} /></div>
        <div className="mining-meta">
          {s && now < end && <span>{t('sessionEnds')} {new Date(end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
          {s && now >= end && <span className="warn">{t('sessionFull')}</span>}
          {m.nextLevelAt != null && <span>{t('nextLevel')} {fmt(m.nextLevelAt)}</span>}
        </div>
        <button className="primary big" disabled={busy} onClick={claim}>
          {s ? `${t('claim')} (+${fmt(Math.max(live, 0), 2)})` : t('start')}
        </button>
        <p className="hint">
          {t('dailyConversion', { rate: '1%', min: fmt(me.tiers.tier1) })}
        </p>
      </Card>

      <Card className="wheel-teaser" >
        <button className="row-button" onClick={() => setShowWheel(true)}>
          <span className="wheel-mini" />
          <span>{t('wheel')}</span>
        </button>
      </Card>

      {showLevels && <Levels me={me} onClose={() => setShowLevels(false)} />}
      {showWheel && <Wheel onClose={() => { setShowWheel(false); refresh(); }} />}
    </>
  );
}

function Levels({ me, onClose }: { me: any; onClose: () => void }) {
  const { t } = useT();
  const [page, setPage] = useState(Math.ceil(me.mining.level / 20));
  const { data } = useApi<any>(`/levels?page=${page}`, [page]);
  return (
    <Modal title={t('levels')} onClose={onClose}>
      <p className="hint">{t('freeLevel')}</p>
      <table className="levels">
        <thead>
          <tr><th>{t('level')}</th><th>{t('walletBalance')}</th><th>{me.coin} / {t('perDay')}</th></tr>
        </thead>
        <tbody>
          {data?.rows.map((r: any) => (
            <tr key={r.level} className={r.level === me.mining.level ? 'me' : ''}>
              <td><span className="lvl">{r.level}</span></td>
              <td>{fmt(r.minBalance)}</td>
              <td><b>{fmt(r.daily)}</b><small>{fmt(r.hourly, 1)} / h</small></td>
            </tr>
          ))}
        </tbody>
      </table>
      {data && (
        <div className="pager">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>
          <span>{page} / {data.pages}</span>
          <button disabled={page >= data.pages} onClick={() => setPage(page + 1)}>›</button>
        </div>
      )}
    </Modal>
  );
}

function Wheel({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const { data, reload } = useApi<any>('/wheel');
  const { pay, busy } = usePay();
  const [result, setResult] = useState<number | null>(null);
  const [angle, setAngle] = useState(0);
  if (!data) return null;
  const n = data.prizes.length;
  const spin = async () => {
    setResult(null);
    const r = await pay(() => api('/wheel/buy', {})).catch((e) => (toast(e.message), null));
    if (!r?.spin) return;
    const idx = data.prizes.findIndex((p: any) => p.coins === r.spin.prize);
    setAngle((a) => a + 360 * 5 + (360 - (idx + 0.5) * (360 / n)) - (a % 360));
    setTimeout(() => {
      setResult(r.spin.prize);
      haptic('success');
      reload();
    }, 4200);
  };
  const colors = ['#6d5dfc', '#2bd4c5', '#f4b740', '#ff6b8b', '#4aa3ff', '#9be15d'];
  const grad = data.prizes
    .map((_: any, i: number) => `${colors[i % colors.length]} ${(i * 360) / n}deg ${((i + 1) * 360) / n}deg`)
    .join(',');
  return (
    <Modal title={t('wheel')} onClose={onClose}>
      <div className="wheel-wrap">
        <div className="wheel-pointer" />
        <div className="wheel" style={{ background: `conic-gradient(${grad})`, transform: `rotate(${angle}deg)` }}>
          {data.prizes.map((p: any, i: number) => (
            <span key={i} style={{ transform: `rotate(${(i + 0.5) * (360 / n)}deg) translateY(-88px)` }}>{fmt(p.coins)}</span>
          ))}
        </div>
      </div>
      {result != null && <div className="won">{t('youWon', { n: fmt(result) })}</div>}
      <button className="primary big" disabled={busy} onClick={spin}>
        {busy ? t('waitingPayment') : t('spin', { price: data.priceTon })}
      </button>
      <h3>{t('odds')}</h3>
      <ul className="odds">
        {data.prizes.map((p: any) => (
          <li key={p.coins}><span>{fmt(p.coins)}</span><b>{p.percent}%</b></li>
        ))}
      </ul>
      <p className="hint">{t('expected')}: {fmt(data.expectedCoins)}</p>
    </Modal>
  );
}
