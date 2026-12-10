import { createRoot } from 'react-dom/client';
import { THEME, TonConnectUIProvider } from '@tonconnect/ui-react';
import App from './App';
import '@fontsource-variable/readex-pro/full.css';
import './styles.css';

const tg = (window as any).Telegram?.WebApp;
tg?.ready();
tg?.expand();
tg?.setHeaderColor?.('#1b1d21');
tg?.setBackgroundColor?.('#1b1d21');

createRoot(document.getElementById('root')!).render(
  <TonConnectUIProvider
    manifestUrl={`${location.origin}/tonconnect-manifest.json`}
    actionsConfiguration={{ twaReturnUrl: import.meta.env.VITE_TWA_RETURN_URL }}
    uiPreferences={{
      theme: THEME.DARK,
      borderRadius: 's',
      colorsSet: {
        [THEME.DARK]: {
          connectButton: { background: '#f3a630', foreground: '#241703' },
          accent: '#f3a630',
          background: { primary: '#1b1d21', secondary: '#24272d', segment: '#24272d', tint: '#363a42', qr: '#dde1e5' },
        },
      },
    }}
  >
    <App />
  </TonConnectUIProvider>,
);
