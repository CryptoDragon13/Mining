import { useEffect, useState } from 'react';
import { api, fmt } from '../api';
import { useT } from '../i18n';
import { Icon, Modal, haptic, toast, useApi, usePay } from '../shared';
import Rig, { LevelBadge } from '../Rig';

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
  const log = useApi<any[]>('/history');
  const [busy, setBusy] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [showWheel, setShowWheel] = useState(false);

  const s = m.session;
  const start = s ? new Date(s.start).getTime() : 0;
  const end = s ? new Date(s.end).getTime() : 0;
  const live = s ? Math.max(((Math.min(now, end) - start) / 86_400_000) * s.daily, 0) : 0;
  const state = !s ? 'off' : now >= end ? 'full' : 'running';
  const progress = s ? (Math.min(now, end) - start) / (end - start) : 0;
  const left = s ? Math.max(end - now, 0) : 0;
  const hh = Math.floor(left / 3_600_000);
  const mm = Math.floor((left % 3_600_000) / 60_000);
  const nextDaily = m.nextLevelAt != null ? m.nextDaily : null;

  const claim = async () => {
    setBusy(true);
    try {
      await api('/mining/claim', {});
      haptic('success');
      refresh();
      log.reload();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const name = me.user.first_name || me.user.username || '';
  return (
    <>
      <header className="top">
        <span className="who">
          <span className="avatar">{name.slice(0, 1).toUpperCase() || '?'}</span>
          <b>{name}</b>
        </span>
        <button className="lv-pill" onClick={() => setShowLevels(true)}>
          <LevelBadge level={m.level} size={24} />
          {t('rigLevel', { n: m.level })}
        </button>
      </header>

      <section className={`hero hero-${state}`}>
        <span className={`status status-${state}`}>
          <i />
          {t(state === 'running' ? 'rigRunning' : state === 'full' ? 'rigFull' : 'rigOff')}
        </span>
        <Rig state={state} progress={progress} level={m.level} />
        <div className="yield">
          +{fmt(live, 2)} <small>{me.coin}</small>
        </div>
        <div className="yield-note">
          {Icon.clock}
          {state === 'running' ? t('timeLeft', { h: hh, m: mm }) : state === 'full' ? t('sessionFull') : t('notMining')}
        </div>
        <button className="primary big glow" disabled={busy} onClick={claim}>
          {s ? t('claim') : t('start')}
        </button>
      </section>

      <div className="stat-row">
        <div className="stat c-gold">
          <span className="chip">{Icon.bolt}</span>
          <b>{fmt(m.daily / 24, 1)}<small>{t('perHourShort')}</small></b>
          <span>{t('power')}</span>
        </div>
        <div className="stat c-ton">
          <span className="chip">{Icon.sun}</span>
          <b>{fmt(m.daily)}</b>
          <span>{t('dailyOutput')}</span>
        </div>
        <div className="stat c-mint">
          <span className="chip">{Icon.pick}</span>
          <b>{fmt(m.mined + live, 0)}</b>
          <span>{t('mined')}</span>
        </div>
      </div>

      {m.nextLevelAt != null && (
        <button className="panel upgrade c-violet" onClick={() => setShowLevels(true)}>
          <span className="chip">{Icon.up}</span>
          <span className="upgrade-text">
            <b>{t('upgradeTo', { n: m.level + 1 })}</b>
            <span>{t('upgradeHow', { need: fmt(Math.max(m.nextLevelAt - m.walletBalance, 0)), coin: me.coin })}</span>
          </span>
          {nextDaily != null && <span className="upgrade-gain">+{fmt(nextDaily - m.daily)}</span>}
          <span className="meter"><i style={{ width: `${Math.min(m.walletBalance / m.nextLevelAt, 1) * 100}%` }} /></span>
        </button>
      )}

      <section className="panel">
        <div className="balances">
          <div className="c-gold">
            <span className="chip">{Icon.coins}</span>
            <span>{t('claimable')}</span>
            <b>{fmt(m.claimable)}</b>
          </div>
          <div className="c-ton">
            <span className="chip">{Icon.wallet}</span>
            <span>{t('walletBalance')}</span>
            <b>{fmt(m.walletBalance)}</b>
          </div>
        </div>
        <p className="hint">{t('dailyConversion', { rate: '1%', min: fmt(me.tiers.tier1) })}</p>
      </section>

      <button className="promo" onClick={() => setShowWheel(true)}>
        <span className="wheel-mini" />
        <span className="promo-text">
          <b>{t('wheel')}</b>
          <small>{t('wheelTeaser')}</small>
        </span>
        <span className="promo-go">‹</span>
      </button>

      {log.data && log.data.length > 0 && (
        <section className="panel">
          <h3>{t('opsLog')}</h3>
          <ul className="log">
            {log.data.slice(0, 5).map((h, i) => (
              <li key={i}>
                <span className={`dot k-${h.kind}`} />
                <span>{t(`k_${h.kind}` as any)}</span>
                <time>{new Date(h.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>
                <b className={h.amount < 0 ? 'neg' : 'pos'}>{h.amount > 0 ? '+' : ''}{fmt(h.amount)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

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
          <tr><th>{t('level')}</th><th>{t('needInWallet')}</th><th>{t('perDayCoin', { coin: me.coin })}</th></tr>
        </thead>
        <tbody>
          {data?.rows.map((r: any) => (
            <tr key={r.level} className={r.level === me.mining.level ? 'me' : ''}>
              <td><LevelBadge level={r.level} size={30} /></td>
              <td>{fmt(r.minBalance)}</td>
              <td><b>{fmt(r.daily)}</b><small>{t('perHourN', { n: fmt(r.hourly, 1) })}</small></td>
            </tr>
          ))}
        </tbody>
      </table>
      {data && (
        <div className="pager">
          <button aria-label="prev" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>
          <span>{page} / {data.pages}</span>
          <button aria-label="next" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>›</button>
        </div>
      )}
    </Modal>
  );
}

const WHEEL_COLORS = ['#FFB938', '#1C2540', '#A88BFA', '#151C30', '#4DA3FF', '#232D4D'];
const WHEEL_TEXT = ['#2a1a00', '#EAF0FB', '#1a0f3a', '#EAF0FB', '#04182e', '#EAF0FB'];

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
  const grad = data.prizes
    .map((_: any, i: number) => `${WHEEL_COLORS[i % 6]} ${(i * 360) / n}deg ${((i + 1) * 360) / n}deg`)
    .join(',');
  return (
    <Modal title={t('wheel')} onClose={onClose}>
      <div className="wheel-wrap">
        <div className="wheel-pointer" />
        <div className="wheel" style={{ background: `conic-gradient(${grad})`, transform: `rotate(${angle}deg)` }}>
          {data.prizes.map((p: any, i: number) => (
            <span key={i} style={{ color: WHEEL_TEXT[i % 6], transform: `rotate(${(i + 0.5) * (360 / n)}deg) translateY(-86px)` }}>
              {fmt(p.coins)}
            </span>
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
