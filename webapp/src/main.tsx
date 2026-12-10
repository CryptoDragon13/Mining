import { createRoot } from 'react-dom/client';
import { TonConnectUIProvider } from '@tonconnect/ui-react';
import App from './App';
import './styles.css';

const tg = (window as any).Telegram?.WebApp;
tg?.ready();
tg?.expand();
tg?.setHeaderColor?.('#0b1020');
tg?.setBackgroundColor?.('#0b1020');

createRoot(document.getElementById('root')!).render(
  <TonConnectUIProvider
    manifestUrl={`${location.origin}/tonconnect-manifest.json`}
    actionsConfiguration={{ twaReturnUrl: import.meta.env.VITE_TWA_RETURN_URL }}
  >
    <App />
  </TonConnectUIProvider>,
);
