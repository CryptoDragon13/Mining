import { useEffect, useState } from 'react';
import { api, fmt, telegram } from '../api';
import { useT } from '../i18n';
import { Card, Icon, Loading, haptic, toast, useApi, usePay } from '../shared';

/** The More menu: a bottom sheet with one tile per page, not a page of its own */
export type MoreView = 'tasks' | 'nft' | 'contest';

export function MoreSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (v: MoreView) => void }) {
  const { t } = useT();
  return (
    <div className={`sheet-bg${open ? ' open' : ''}`} onClick={onClose} aria-hidden={!open}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={t('more')} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <header className="sheet-head">
          <span className="sheet-badge">{Icon.more}</span>
          <h2>{t('more')}</h2>
          <button className="sheet-x" onClick={onClose} aria-label={t('close')}>✕</button>
        </header>
        <div className="sheet-grid">
          <button className="sheet-tile c-ton" onClick={() => onPick('tasks')}>
            {Icon.tasks}
            <b>{t('tasks')}</b>
          </button>
          <button className="sheet-tile c-violet" onClick={() => onPick('nft')}>
            <i className="sheet-new">{t('new')}</i>
            {Icon.nft}
            <b>{t('nft')}</b>
          </button>
          <button className="sheet-tile wide c-gold" onClick={() => onPick('contest')}>
            {Icon.trophy}
            <span className="wide-text">
              <b>{t('contests')}</b>
              <small>{t('contest')}</small>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function MorePage({ view, back, refresh }: { view: MoreView; back: () => void; refresh: () => void }) {
  if (view === 'contest') return <Contest back={back} />;
  return view === 'tasks' ? <Tasks back={back} refresh={refresh} /> : <Nft back={back} />;
}

function Back({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <div className="back-head">
      <button className="ghost" onClick={onClick}>‹</button>
      <h1>{title}</h1>
    </div>
  );
}

function Tasks({ back, refresh }: { back: () => void; refresh: () => void }) {
  const { t } = useT();
  const tasks = useApi<any[]>('/tasks');

  const run = async (path: string) => {
    try {
      const r = await api(path, {});
      if (r.reward > 0) haptic('success');
      tasks.reload();
      refresh();
    } catch (e: any) {
      toast(e.message);
    }
  };
  const openChannel = (ch: string) => {
    const url = `https://t.me/${ch.replace('@', '')}`;
    telegram?.openTelegramLink ? telegram.openTelegramLink(url) : window.open(url);
  };
  if (!tasks.data) return <Loading />;
  return (
    <>
      <Back onClick={back} title={t('tasks')} />
      <Card>
        {tasks.data.map((x) => (
          <div className={`task ${x.id === 'channel' ? 'c-ton' : 'c-gold'}`} key={x.id}>
            <span className="chip">{x.id === 'channel' ? Icon.send : Icon.calendar}</span>
            <div className="task-text">
              <b>{x.id === 'channel' ? t('joinChannel') : t('dailyLogin')}</b>
              {x.id === 'daily_login' && x.streak > 0 && <small>{t('streak', { n: x.streak })}</small>}
              <span className="reward">+{fmt(x.reward)}</span>
            </div>
            {x.done ? (
              <span className="tag ok">{t('done')}</span>
            ) : x.id === 'channel' ? (
              <div className="row tight">
                <button onClick={() => openChannel(x.channel)}>{t('go')}</button>
                <button className="primary" onClick={() => run('/tasks/channel')}>{t('check')}</button>
              </div>
            ) : (
              <button className="primary" onClick={() => run('/tasks/login')}>{t('go')}</button>
            )}
          </div>
        ))}
      </Card>

    </>
  );
}

function Nft({ back }: { back: () => void }) {
  const { t } = useT();
  const { data, reload } = useApi<any>('/nft');
  const { pay, busy } = usePay();
  if (!data) return <Loading />;
  const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;
  const buy = async () => {
    try {
      if (await pay(() => api('/nft/buy', {}))) haptic('success');
      reload();
    } catch (e: any) {
      toast(e.message);
    }
  };
  return (
    <>
      <Back onClick={back} title={t('nft')} />
      <Card className="nft">
        <div className="nft-art">{Icon.nft}</div>
        <h2>{t('nftTitle')}</h2>
        <p>{t('nftDesc', { rate: pct(data.nftRate), base: pct(data.baseRate) })}</p>
        {data.owns ? (
          <div className="tag ok block">{t('owned')}</div>
        ) : data.mint === 'pending' ? (
          <div className="tag block">{t('minting')}</div>
        ) : (
          <button className="primary big" disabled={busy || !data.available} onClick={buy}>
            {!data.available ? t('soon') : busy ? t('waitingPayment') : t('buy', { price: data.priceTon })}
          </button>
        )}
      </Card>
    </>
  );
}

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function Contest({ back }: { back: () => void }) {
  const { t } = useT();
  const { data: c, reload } = useApi<any>('/contest');
  const friends = useApi<any>('/friends');
  const { pay, busy } = usePay();
  const now = useNow(30_000);
  if (!c) return <Loading />;

  const left = Math.max(new Date(c.endsAt).getTime() - now, 0);
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const refsDone = c.myReferrals >= c.requiredReferrals;
  const openFriends = () => {
    if (!friends.data?.link) return;
    const link = `https://t.me/share/url?url=${encodeURIComponent(friends.data.link)}`;
    telegram?.openTelegramLink ? telegram.openTelegramLink(link) : window.open(link);
  };
  const enter = async () => {
    try {
      const r = await pay(() => api('/contest/join', {}));
      if (r) haptic('success');
      reload();
    } catch (e: any) {
      toast(e.message);
    }
  };

  return (
    <>
      <Back onClick={back} title={t('contests')} />

      <section className="panel contest-hero">
        <span className="chip">{Icon.trophy}</span>
        <h2>{t('contest')}</h2>
        <span className="pool-label">{t('prizePool')}</span>
        <div className="pool">{fmt(c.pool)}</div>
        <p className="hint">{t('forWinners', { n: c.winners, each: fmt(c.prizeEach) })}</p>
        {left > 0 ? (
          <>
            <span className="pool-label">{t('endsAfter')}</span>
            <div className="countdown">
              <div><b>{d}</b><span>{t('dd')}</span></div>
              <div><b>{String(h).padStart(2, '0')}</b><span>{t('hh')}</span></div>
              <div><b>{String(m).padStart(2, '0')}</b><span>{t('mm')}</span></div>
            </div>
          </>
        ) : (
          <div className="tag block">{t('contestOver')}</div>
        )}
      </section>

      <section className="panel">
        <h3>{t('howToEnter')}</h3>
        <ol className="steps">
          <li className={refsDone ? 'done' : 'now'}>
            <span className="step-n">{refsDone ? '✓' : 1}</span>
            <div>
              <b>{t('step1', { n: c.requiredReferrals })}</b>
              <div className="bar"><span style={{ width: `${Math.min(c.myReferrals / c.requiredReferrals, 1) * 100}%` }} /></div>
              <small>{c.myReferrals} / {c.requiredReferrals}</small>
            </div>
          </li>
          <li className={c.entered ? 'done' : refsDone ? 'now' : ''}>
            <span className="step-n">{c.entered ? '✓' : 2}</span>
            <div><b>{t('step2', { price: c.entryTon })}</b></div>
          </li>
          <li className={c.entered ? 'now' : ''}>
            <span className="step-n">3</span>
            <div><b>{t('step3')}</b></div>
          </li>
        </ol>
        {c.entered ? (
          <div className="tag ok block">{t('entered')}</div>
        ) : refsDone ? (
          <button className="primary big glow" disabled={busy || left === 0} onClick={enter}>
            {busy ? t('waitingPayment') : t('enter', { price: c.entryTon })}
          </button>
        ) : (
          <button className="big" onClick={openFriends}>{t('inviteMore')}</button>
        )}
      </section>

      <div className="stat-row two">
        <div className="stat c-ton">
          <span className="chip">{Icon.friends}</span>
          <b>{fmt(c.entrants)}</b>
          <span>{t('entrants')}</span>
        </div>
        <div className="stat c-gold">
          <span className="chip">{Icon.coins}</span>
          <b>{fmt(c.prizeEach)}</b>
          <span>{t('perWinner')}</span>
        </div>
      </div>

      {c.previous?.winners?.length > 0 && (
        <section className="panel">
          <h3>{t('lastWinners')}</h3>
          <ol className="leaderboard">
            {c.previous.winners.map((w: any) => (
              <li key={w.place}><span className="place">{w.place}</span><span className="name">{w.name}</span><b>{fmt(w.prize)}</b></li>
            ))}
          </ol>
        </section>
      )}

      <p className="hint fair">{t('fairDraw')}<br /><code>{c.seedHash.slice(0, 24)}…</code></p>
    </>
  );
}
