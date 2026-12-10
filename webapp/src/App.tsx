import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { I18n, translator, type Lang } from './i18n';
import { ErrorBox, Icon, Loading } from './shared';
import Home from './tabs/Home';
import Friends from './tabs/Friends';
import More from './tabs/More';
import Profile from './tabs/Profile';

export type Me = Awaited<ReturnType<typeof loadMe>>;
const loadMe = () => api<any>('/me');

const TABS = ['home', 'friends', 'more', 'profile'] as const;
type Tab = (typeof TABS)[number];

export default function App() {
  const [me, setMe] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('home');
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
        {tab === 'more' && <More me={me} refresh={refresh} />}
        {tab === 'profile' && <Profile me={me} refresh={refresh} />}
      </main>
      <nav className="tabbar">
        {TABS.map((k) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {Icon[k]}
            <span>{i18n.t(k)}</span>
          </button>
        ))}
      </nav>
    </I18n.Provider>
  );
}
