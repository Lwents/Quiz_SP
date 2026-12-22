import { toast } from '../../../shared/stores/toastStore';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuthStore } from '../../../shared/stores/authStore';
import { homePath } from '../../../shared/auth/homePath';
import { morphTransition } from '../../../shared/motion/morph';
import { apiClient } from '../../../shared/api/client';
import { authErrorMessage } from '../../../shared/api/authErrors';
import { AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import LoginAvatar from '../../../shared/components/LoginAvatar';
import './login.css';
import { useTurnstile } from '../../../shared/components/useTurnstile';
import { vietnameseValidity, clearVietnameseValidity } from './validation';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuth } = useAuthStore();
  const turnstile = useTurnstile();
  const [angry, setAngry] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [activeField, setActiveField] = useState<'email' | 'password' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [gaze, setGaze] = useState(0);
  const watchEmail = (input: HTMLInputElement) => setGaze(Math.max(-1, Math.min(1, ((input.value.length * 8 - input.scrollLeft) / Math.max(1, input.clientWidth - 32)) * 2 - 1)));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [refocusPassword, setRefocusPassword] = useState(false);

  // Sai mật khẩu: ô mật khẩu đã được xóa, đưa con trỏ về đó khi form mở khóa lại.
  useEffect(() => {
    if (!loading && refocusPassword) {
      passwordRef.current?.focus();
      setRefocusPassword(false);
    }
  }, [loading, refocusPassword]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || turnstile.pending) return;
    setError(null);
    setAngry(false);
    setLoading(true);

    try {
      const res = await apiClient.post('/auth/login', { email: email.trim().toLowerCase(), password }, { timeout: 20000, headers: turnstile.headers });
      const { access_token, refresh_token, user } = res.data;
      const requestedPath = (location.state as { from?: string } | null)?.from;
      const safeRequestedPath = requestedPath?.startsWith('/') && !requestedPath.startsWith('//') && !requestedPath.startsWith('/login') ? requestedPath : null;
      setWelcome(true);
      await morphTransition({
        from: document.querySelector('.lwent-login-card'),
        to: () => document.querySelector('[data-nav-shell]'),
        swap: () => {
          setAuth(user, access_token, refresh_token);
          navigate(safeRequestedPath ?? homePath(user.role), { replace: true });
        },
        ready: () => !document.querySelector('.lwent-login, [data-page-loading], .skeleton'),
      });
    } catch (err: unknown) {
      const message = authErrorMessage(err, 'Đăng nhập không thành công. Vui lòng kiểm tra lại tài khoản hoặc mật khẩu.');
      const wrongCredentials = (err as { response?: { status?: number } })?.response?.status === 401;
      setAngry(wrongCredentials);
      if (wrongCredentials) {
        setPassword('');
        setShowPassword(false);
        setRefocusPassword(true);
      }
      setError(message);
      toast.error(message);
    } finally {
      turnstile.reset();
      setLoading(false);
    }
  };

  // State changes belong in onInput: in the capture phase React re-renders before onChange
  // and puts the old value back, which swallowed the first character after a wrong password.
  return (
    <main className="lwent-login">
      <form onSubmit={handleSubmit} className="lwent-login-card" onInvalidCapture={(event) => { vietnameseValidity(event); setAngry(true); }} onInputCapture={clearVietnameseValidity} onInput={() => { setAngry(false); setError(null); }} aria-labelledby="login-title" aria-busy={loading}>
        <LoginAvatar angry={angry} happy={welcome} covering={!welcome && (activeField === 'password' || showPassword || loading)} watching={activeField === 'email' && !showPassword && !loading} gaze={gaze} />
        <header className="login-heading">
          <h1 id="login-title">Chào mừng trở lại!</h1>
          <p>Tiếp tục hành trình học tập cùng Lwent.</p>
        </header>
        {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-5 w-5 shrink-0" /><span>{error}</span></div>}
        {error?.includes('xác minh') && <Link to="/verify-email" className="text-sm font-semibold text-blue-600">Gửi lại link xác minh email</Link>}
        <div className="login-field">
          <label htmlFor="login-email">Email</label>
          <input id="login-email" name="email" type="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={254} disabled={loading}
            value={email} placeholder="Nhập email đã đăng ký"
            onFocus={(e) => { setActiveField('email'); watchEmail(e.currentTarget); }}
            onChange={(e) => { setEmail(e.target.value); watchEmail(e.currentTarget); }}
            onBlur={() => setActiveField(null)} />
        </div>
        <div className="login-field">
          <label htmlFor="login-password">Mật khẩu</label>
          <div className="relative">
            <input ref={passwordRef} id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required disabled={loading}
              style={{ paddingRight: 52 }} value={password} placeholder="Nhập mật khẩu"
              onFocus={() => setActiveField('password')} onBlur={() => setActiveField(null)} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" disabled={loading} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword}
              onClick={() => setShowPassword((shown) => !shown)} className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-slate-500 hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-500">
              {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </div>
        {turnstile.widget}
        <button type="submit" disabled={loading || turnstile.pending} className="login-submit">
          {welcome ? 'Chào mừng bạn!' : loading ? <><span className="login-spinner" aria-hidden="true" />Đang đăng nhập…</> : <>Đăng nhập <ArrowRight size={18} /></>}
        </button>
        <p className="login-register">Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link></p>
      </form>
    </main>
  );
};
