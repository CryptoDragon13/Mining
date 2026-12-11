import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTonConnectUI } from '@tonconnect/ui-react';
import { api, telegram } from './api';
import { useT } from './i18n';

export function useApi<T>(path: string, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    api<T>(path).then(setData, (e) => setError(e.message));
  }, [path]);
  useEffect(reload, [reload, ...deps]);
  return { data, error, reload };
}

/** Send the TON payment for an intent through TON Connect, then wait until the server sees it */
export function usePay() {
  const [ui] = useTonConnectUI();
  const [busy, setBusy] = useState(false);
  const pay = useCallback(
    async (create: () => Promise<{ memo: string; transaction: any }>) => {
      setBusy(true);
      try {
        if (!ui.connected) {
          await ui.openModal();
          return null;
        }
        const intent = await create();
        await ui.sendTransaction(intent.transaction);
        for (let i = 0; i < 60; i++) {
          await new Promise((r) => setTimeout(r, 3000));
          const s = await api(`/payments/${encodeURIComponent(intent.memo)}`);
          if (s.status === 'fulfilled') return s;
        }
        return null;
      } finally {
        setBusy(false);
      }
    },
    [ui],
  );
  return { pay, busy };
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useT();
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="ghost" onClick={onClose}>{t('close')}</button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Loading() {
  return <div className="loading"><span /></div>;
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  const { t } = useT();
  return (
    <div className="error-box">
      <p>{message || t('error')}</p>
      {retry && <button onClick={retry}>{t('retry')}</button>}
    </div>
  );
}

export const haptic = (k: 'success' | 'error' | 'warning') => telegram?.HapticFeedback?.notificationOccurred(k);
export const toast = (msg: string) => (telegram?.showAlert ? telegram.showAlert(msg) : alert(msg));

export const Icon = {
  home: <svg viewBox="0 0 24 24"><g transform="rotate(-40 12 12)"><path d="M3.5 9C7 5.2 17 5.2 20.5 9" /><path d="M12 6.6V21.5" /></g></svg>,
  friends: <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M16.5 14.6c2.6.2 4.4 1.9 5 4.9" /></svg>,
  more: <svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></svg>,
  profile: <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5" /></svg>,
  tasks: <svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11" /><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" /></svg>,
  nft: <svg viewBox="0 0 24 24"><path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z" /><path d="m8.5 14.5 2-5 2 3.5 1.5-2 1.5 3.5" /></svg>,
  bolt: <svg viewBox="0 0 24 24"><path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z" /></svg>,
  sun: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>,
  coins: <svg viewBox="0 0 24 24"><ellipse cx="9" cy="7" rx="6" ry="3" /><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7" /><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.6-2.4-2.9-5.5-3" /></svg>,
  wallet: <svg viewBox="0 0 24 24"><path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h12.5v3" /><rect x="3.5" y="7.5" width="17" height="12" rx="2.5" /><circle cx="16" cy="13.5" r="1.3" /></svg>,
  up: <svg viewBox="0 0 24 24"><path d="M12 19V6M6 11.5 12 5.5l6 6" /></svg>,
  wheel: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2" /><path d="M12 3v7M12 14v7M3 12h7M14 12h7M5.6 5.6l5 5M13.4 13.4l5 5M18.4 5.6l-5 5M10.6 13.4l-5 5" /></svg>,
  clock: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  send: <svg viewBox="0 0 24 24"><path d="M21 3.5 2.8 10.6l6.7 2.4 2.4 6.8z" /><path d="m9.5 13 5-5" /></svg>,
  calendar: <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="m9 15 2 2 4-4" /></svg>,
  trophy: <svg viewBox="0 0 24 24"><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 20.5h8" /></svg>,
  link: <svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" /></svg>,
  globe: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" /></svg>,
  gift: <svg viewBox="0 0 24 24"><rect x="3.5" y="8.5" width="17" height="4" rx="1" /><path d="M5 12.5v8h14v-8M12 8.5v12M12 8.5C10 4 6.5 5 7.5 7.3 8.2 8.5 12 8.5 12 8.5zM12 8.5c2-4.5 5.5-3.5 4.5-1.2-.7 1.2-4.5 1.2-4.5 1.2z" /></svg>,
  pick: <svg viewBox="0 0 24 24"><path d="M14.5 4.5c2.6-.6 5 .3 6.5 2-2.6-.6-5 0-7 1.5M14.5 4.5 3 16l2 2L16.5 6.5" /></svg>,
};
