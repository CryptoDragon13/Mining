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
    manifestUrl={`${location.origin}/api/manifest`}
    actionsConfiguration={{ twaReturnUrl: import.meta.env.VITE_TWA_RETURN_URL }}
    uiPreferences={{
      theme: THEME.DARK,
      borderRadius: 's',
      colorsSet: {
        [THEME.DARK]: {
          connectButton: { background: '#4da3ff', foreground: '#04182e' },
          accent: '#4da3ff',
          background: { primary: '#151c30', secondary: '#1c2540', segment: '#1c2540', tint: '#263150', qr: '#eaf0fb' },
        },
      },
    }}
  >
    <App />
  </TonConnectUIProvider>,
);
