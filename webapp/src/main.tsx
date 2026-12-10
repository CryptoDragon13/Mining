import { createRoot } from 'react-dom/client';
import { THEME, TonConnectUIProvider } from '@tonconnect/ui-react';
import App from './App';
import '@fontsource-variable/readex-pro/full.css';
import './styles.css';

const tg = (window as any).Telegram?.WebApp;
tg?.ready();
tg?.expand();
tg?.setHeaderColor?.('#1d2128');
tg?.setBackgroundColor?.('#1d2128');

createRoot(document.getElementById('root')!).render(
  <TonConnectUIProvider
    manifestUrl={`${location.origin}/tonconnect-manifest.json`}
    actionsConfiguration={{ twaReturnUrl: import.meta.env.VITE_TWA_RETURN_URL }}
    uiPreferences={{
      theme: THEME.DARK,
      borderRadius: 's',
      colorsSet: {
        [THEME.DARK]: {
          connectButton: { background: '#62dcea', foreground: '#102227' },
          accent: '#62dcea',
          background: { primary: '#1d2128', secondary: '#262b33', segment: '#262b33', tint: '#38404b', qr: '#e6eaee' },
        },
      },
    }}
  >
    <App />
  </TonConnectUIProvider>,
);
