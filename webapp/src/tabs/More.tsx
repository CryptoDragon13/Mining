import { useState } from 'react';
import { api, fmt, telegram } from '../api';
import { useT } from '../i18n';
import { Card, Icon, Loading, haptic, toast, useApi, usePay } from '../shared';

export default function More({ me, refresh }: { me: any; refresh: () => void }) {
  const { t } = useT();
  const [view, setView] = useState<'menu' | 'tasks' | 'nft'>('menu');
  if (view === 'tasks') return <Tasks back={() => setView('menu')} refresh={refresh} />;
  if (view === 'nft') return <Nft back={() => setView('menu')} />;
  return (
    <>
      <h1>{t('more')}</h1>
      <div className="tiles">
        <button className="tile" onClick={() => setView('tasks')}>{Icon.tasks}<span>{t('tasks')}<small className="tile-sub">{t('tasksSub')}</small></span></button>
        <button className="tile" onClick={() => setView('nft')}>{Icon.nft}<span>{t('nft')}<small className="tile-sub">{t('nftSub')}</small></span></button>
      </div>
    </>
  );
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
  const contest = useApi<any>('/contest');
  const { pay, busy } = usePay();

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
  const enter = async () => {
    try {
      const r = await pay(() => api('/contest/join', {}));
      if (r) haptic('success');
      contest.reload();
    } catch (e: any) {
      toast(e.message);
    }
  };

  if (!tasks.data) return <Loading />;
  const c = contest.data;
  return (
    <>
      <Back onClick={back} title={t('tasks')} />
      <Card>
        {tasks.data.map((x) => (
          <div className="task" key={x.id}>
            <div>
              <b>{x.id === 'channel' ? t('joinChannel') : t('dailyLogin')}</b>
              {x.id === 'daily_login' && x.streak > 0 && <small>{t('streak', { n: x.streak })}</small>}
            </div>
            <span className="reward">+{fmt(x.reward)}</span>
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

      {c && (
        <Card className="contest">
          <h3>{t('contest')}</h3>
          <p>{t('contestRule', { n: c.requiredReferrals, pool: fmt(c.pool), winners: c.winners })}</p>
          <div className="bar big"><span style={{ width: `${Math.min(c.myReferrals / c.requiredReferrals, 1) * 100}%` }} /></div>
          <div className="row spread muted">
            <span>{c.myReferrals} / {c.requiredReferrals}</span>
            <span>{t('entrants')}: {c.entrants}</span>
            <span>{t('endsIn')} {new Date(c.endsAt).toLocaleDateString()}</span>
          </div>
          {c.entered ? (
            <div className="tag ok block">{t('entered')}</div>
          ) : (
            <button className="primary big" disabled={busy || c.myReferrals < c.requiredReferrals} onClick={enter}>
              {busy ? t('waitingPayment') : t('enter', { price: c.entryTon })}
            </button>
          )}
          <p className="hint">{t('fairDraw')}<br /><code>{c.seedHash.slice(0, 24)}…</code></p>
          {c.previous?.winners?.length > 0 && (
            <>
              <h4>{t('lastWinners')}</h4>
              <ol className="leaderboard small">
                {c.previous.winners.map((w: any) => (
                  <li key={w.place}><span className="place">{w.place}</span><span className="name">{w.name}</span><b>{fmt(w.prize)}</b></li>
                ))}
              </ol>
            </>
          )}
        </Card>
      )}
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
