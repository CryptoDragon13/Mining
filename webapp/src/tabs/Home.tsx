import { useEffect, useState } from 'react';
import { api, fmt } from '../api';
import { useT } from '../i18n';
import { Modal, haptic, toast, useApi, usePay } from '../shared';
import Crystal, { LevelBadge } from '../Crystal';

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
  const live = s ? Math.max(((Math.min(now, end) - start) / 86_400_000) * s.daily, 0) : 0;
  const progress = s ? Math.min((now - start) / (end - start), 1) : 0;
  const full = s && now >= end;
  const left = s ? Math.max(end - now, 0) : 0;
  const hh = Math.floor(left / 3_600_000);
  const mm = Math.floor((left % 3_600_000) / 60_000);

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
      <div className="balances">
        <div>
          <span>{t('claimable')}</span>
          <b>{fmt(m.claimable)}</b>
        </div>
        <div>
          <span>{t('walletBalance')}</span>
          <b>{fmt(m.walletBalance)}</b>
        </div>
      </div>

      <section className="mine">
        <Crystal progress={progress} level={m.level} />
        <div className="session-amount">+{fmt(live, 2)}</div>
        <div className="session-state">
          {!s ? t('notMining') : full ? t('sessionFull') : t('timeLeft', { h: hh, m: mm })}
        </div>
        <button className="primary big" disabled={busy} onClick={claim}>
          {s ? t('claim') : t('start')}
        </button>
      </section>

      <button className="level-row" onClick={() => setShowLevels(true)}>
        <LevelBadge level={m.level} size={44} />
        <span className="level-text">
          <b>{t('levelN', { n: m.level })}</b>
          <span>{t('minesPerDay', { n: fmt(m.daily), coin: me.coin })}</span>
        </span>
        {m.nextLevelAt != null && (
          <span className="level-next">
            {t('nextAt', { n: fmt(m.nextLevelAt) })}
            <span className="meter"><i style={{ width: `${Math.min(m.walletBalance / m.nextLevelAt, 1) * 100}%` }} /></span>
          </span>
        )}
      </button>

      <section className="band">
        <div className="mined-total">
          <span>{t('mined')}</span>
          <b>{fmt(m.mined + live, 2)} <small>{me.coin}</small></b>
        </div>
        <p className="hint">{t('dailyConversion', { rate: '1%', min: fmt(me.tiers.tier1) })}</p>
      </section>

      <button className="wheel-row" onClick={() => setShowWheel(true)}>
        <span className="wheel-mini" />
        <span>
          <b>{t('wheel')}</b>
          <small>{t('wheelTeaser')}</small>
        </span>
      </button>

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

const WHEEL_COLORS = ['#62dcea', '#2f3640', '#c98a52', '#3c4550', '#9cf0f8', '#262b33'];
const WHEEL_TEXT = ['#13252a', '#e6eaee', '#2a1a0c', '#e6eaee', '#13252a', '#e6eaee'];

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
