import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { I18n, translator, type Lang } from './i18n';
import { ErrorBox, Icon, Loading } from './shared';
import Home from './tabs/Home';
import Friends from './tabs/Friends';
import { MoreSheet, MorePage } from './tabs/More';
import Profile from './tabs/Profile';

export type Me = Awaited<ReturnType<typeof loadMe>>;
const loadMe = () => api<any>('/me');

const TABS = ['home', 'friends', 'more', 'profile'] as const;
// 'more' is not a page: it opens a sheet that leads to these pages
type Page = 'home' | 'friends' | 'profile' | 'tasks' | 'nft' | 'contest';

export default function App() {
  const [me, setMe] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Page>('home');
  const [sheet, setSheet] = useState(false);
  const [lang, setLangState] = useState<Lang>('ar');

  const refresh = () =>
    loadMe().then(
      (m) => {
        setMe(m);
        setError(null);
        setLangState((m.user.language as Lang) ?? 'ar');
      },
      (e) => setError(e.message),
    );
  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const i18n = useMemo(
    () => ({
      t: translator(lang),
      lang,
      setLang: (l: Lang) => {
        setLangState(l);
        api('/language', { language: l });
      },
    }),
    [lang],
  );

  if (error && !me) return <ErrorBox message={error} retry={refresh} />;
  if (!me) return <Loading />;

  return (
    <I18n.Provider value={i18n}>
      <main className="screen">
        {tab === 'home' && <Home me={me} refresh={refresh} />}
        {tab === 'friends' && <Friends me={me} />}
        {(tab === 'tasks' || tab === 'nft' || tab === 'contest') && <MorePage view={tab} back={() => setSheet(true)} refresh={refresh} />}
        {tab === 'profile' && <Profile me={me} refresh={refresh} />}
      </main>
      <nav className="tabbar">
        {TABS.map((k) => {
          const active = k === 'more' ? sheet || tab === 'tasks' || tab === 'nft' || tab === 'contest' : !sheet && tab === k;
          return (
          <button key={k} className={active ? 'active' : ''} onClick={() => (k === 'more' ? setSheet(true) : (setSheet(false), setTab(k)))}>
            {Icon[k]}
            <span>{i18n.t(k)}</span>
          </button>
          );
        })}
      </nav>
      <MoreSheet open={sheet} onClose={() => setSheet(false)} onPick={(v) => (setTab(v), setSheet(false))} />
    </I18n.Provider>
  );
}
