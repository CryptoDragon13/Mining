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
  pick: <svg viewBox="0 0 24 24"><path d="M14.5 4.5c2.6-.6 5 .3 6.5 2-2.6-.6-5 0-7 1.5M14.5 4.5 3 16l2 2L16.5 6.5" /></svg>,
};
