import { useState } from 'react';
import { fmt, telegram } from '../api';
import { useT } from '../i18n';
import { Card, ErrorBox, Loading, useApi } from '../shared';

export default function Friends({ me }: { me: any }) {
  const { t } = useT();
  const f = useApi<any>('/friends');
  const lb = useApi<any>('/leaderboard');
  const [copied, setCopied] = useState(false);
  if (f.error) return <ErrorBox message={f.error} retry={f.reload} />;
  if (!f.data) return <Loading />;
  const d = f.data;

  const copy = async () => {
    await navigator.clipboard?.writeText(d.link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const share = () => {
    const url = `https://t.me/share/url?url=${encodeURIComponent(d.link)}`;
    telegram?.openTelegramLink ? telegram.openTelegramLink(url) : window.open(url);
  };

  return (
    <>
      <h1>{t('inviteFriends')}</h1>
      <Card>
        <p className="hint">{t('referralRule', { reward: fmt(d.reward), min: fmt(d.holdRequirement), days: d.holdDays })}</p>
        <div className="link-box">{d.link}</div>
        <div className="row">
          <button className="primary" onClick={share}>{t('share')}</button>
          <button onClick={copy}>{copied ? t('copied') : t('copy')}</button>
        </div>
        <div className="stats">
          <div><b>{d.qualified}</b><span>{t('successful')}</span></div>
          <div><b>{d.total}</b><span>{t('total')}</span></div>
        </div>
      </Card>

      <Card>
        <h3>{t('milestones')}</h3>
        <ul className="milestones">
          {d.milestones.map((m: any) => (
            <li key={m.need} className={m.reached ? 'reached' : ''}>
              <span>{m.need} {t('refsShort')}</span>
              <div className="bar"><span style={{ width: `${Math.min(d.qualified / m.need, 1) * 100}%` }} /></div>
              <b>+{fmt(m.bonus)}</b>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h3>{t('ranking')}</h3>
        {lb.data?.me && (
          <div className="my-rank">
            <span>{t('yourPlace')}</span>
            <b>{lb.data.me.place}</b>
            <span>{t('score')} {fmt(lb.data.me.score)}</span>
          </div>
        )}
        <ol className="leaderboard">
          {lb.data?.top.slice(0, 100).map((r: any) => (
            <li key={r.user_id} className={Number(r.user_id) === me.user.id ? 'me' : ''}>
              <span className="place">{r.place}</span>
              <span className="name">{r.first_name || r.username || '—'}</span>
              <span className="muted">{r.referrals} {t('refsShort')}</span>
              <b>{fmt(r.score)}</b>
            </li>
          ))}
        </ol>
      </Card>

      {d.friends.length > 0 && (
        <Card>
          <h3>{t('friendsList')}</h3>
          <ul className="friends">
            {d.friends.map((x: any, i: number) => (
              <li key={i}>
                <span>{x.name}</span>
                <span className={`tag ${x.qualified ? 'ok' : ''}`}>
                  {x.qualified ? t('qualified') : x.walletLinked ? t('walletLinked') : t('pending')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
