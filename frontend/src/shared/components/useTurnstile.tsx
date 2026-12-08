import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../api/client';

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: TurnstileApi } }

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    const fail = () => { loading = null; script.remove(); reject(new Error('turnstile')); };
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

/** Cloudflare human check. Renders nothing when the server has no Turnstile keys. */
export function useTurnstile() {
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const widget = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    // If this lookup fails the server still enforces the check and says what is missing.
    apiClient.get('/auth/turnstile').then((res) => { if (active) setSiteKey(res.data?.site_key ?? null); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!siteKey || !box) return;
    let active = true;
    loadTurnstile().then((api) => {
      if (!active) return;
      widget.current = api.render(box, {
        sitekey: siteKey,
        language: 'vi',
        size: 'flexible',
        callback: (value: string) => setToken(value),
        'expired-callback': () => setToken(''),
        'error-callback': () => setToken(''),
      });
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
      setToken('');
    };
  }, [siteKey, box]);

  // A token works only once, so ask for a new one after every submit.
  const reset = useCallback(() => {
    setToken('');
    if (widget.current) window.turnstile?.reset(widget.current);
  }, []);

  return {
    pending: Boolean(siteKey) && !token,
    headers: token ? { 'X-Turnstile-Token': token } : {},
    reset,
    widget: siteKey ? (
      <div className="mt-4">
        <div ref={setBox} />
        {failed && <p role="alert" className="text-sm text-red-700">Không tải được xác minh Cloudflare. Hãy kiểm tra mạng, tắt trình chặn quảng cáo rồi tải lại trang.</p>}
      </div>
    ) : null,
  };
}
