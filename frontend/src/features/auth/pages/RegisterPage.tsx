import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client';
import { authErrorMessage } from '../../../shared/api/authErrors';
import { AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import LoginAvatar from '../../../shared/components/LoginAvatar';
import './login.css';
import { useTurnstile } from '../../../shared/components/useTurnstile';
import { vietnameseValidity, clearVietnameseValidity } from './validation';

export const RegisterPage: React.FC = () => {
  const [activeField, setActiveField] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [gaze, setGaze] = useState(0);
  const watchInput = (input: HTMLInputElement) => setGaze(Math.max(-1, Math.min(1, ((input.selectionStart ?? input.value.length) * 8 - input.scrollLeft) / Math.max(1, input.clientWidth - 32) * 2 - 1)));
  const [sent, setSent] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const turnstile = useTurnstile();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || turnstile.pending) return;
    setError(null);
    setLoading(true);

    try {
      await apiClient.post('/auth/register', {
        email: email.trim().toLowerCase(),
        password,
        full_name: fullName,
        role: 'STUDENT',
      }, { headers: turnstile.headers });

      setPassword('');
      setSent(true);
    } catch (err: unknown) {
      setError(authErrorMessage(err, 'Đăng ký không thành công. Vui lòng thử lại.'));
    } finally {
      turnstile.reset();
      setLoading(false);
    }
  };

  return (
    <main className="lwent-login">
      <section className="lwent-login-card" aria-labelledby="register-title">
        <LoginAvatar covering={activeField === 'password' || showPassword || loading} watching={!!activeField && activeField !== 'password' && !showPassword && !loading} gaze={gaze} />
        <header className="login-heading">
          <h1 id="register-title">Bắt đầu cùng Lwent!</h1>
          <p>Tạo tài khoản để học và luyện tập mỗi ngày.</p>
        </header>
        {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="h-5 w-5 shrink-0" /><span>{error}</span></div>}
        {sent ? <div className="space-y-4 rounded-xl bg-blue-50 p-4 text-sm text-slate-600" role="status"><h2 className="text-lg font-bold text-slate-900">Kiểm tra email của bạn</h2><p>Đã gửi link xác minh đến <strong className="break-all">{email}</strong>. Hãy kiểm tra hộp thư và thư rác. Link có hiệu lực <strong>30 phút</strong>.</p><div className="space-y-2"><Link to="/verify-email" className="block font-semibold text-blue-600">Chưa nhận được thư? Gửi lại link</Link><button type="button" onClick={() => { setSent(false); setError(null); }} className="block cursor-pointer text-left font-semibold text-slate-600 hover:text-blue-600">Muốn đổi tên hoặc thông tin? Quay lại sửa và nhận link mới</button></div></div> : (
          <form onSubmit={handleSubmit} onInvalidCapture={vietnameseValidity} onInputCapture={clearVietnameseValidity} aria-busy={loading}>
            <div className="login-field">
              <label htmlFor="register-name">Họ và tên</label>
              <input id="register-name" name="full_name" type="text" autoComplete="name" required maxLength={255} disabled={loading} value={fullName} placeholder="Nhập họ và tên"
                onFocus={(e) => { setActiveField('name'); watchInput(e.currentTarget); }} onBlur={() => setActiveField(null)} onSelect={(e) => watchInput(e.currentTarget)} onChange={(e) => { setFullName(e.target.value); watchInput(e.currentTarget); }} />
            </div>
            <div className="login-field">
              <label htmlFor="register-email">Email</label>
              <input id="register-email" name="email" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={254} disabled={loading} value={email} placeholder="Nhập email của bạn"
                onFocus={(e) => { setActiveField('email'); watchInput(e.currentTarget); }} onBlur={() => setActiveField(null)} onChange={(e) => { setEmail(e.target.value); watchInput(e.currentTarget); }} />
            </div>
            <div className="login-field">
              <label htmlFor="register-password">Mật khẩu</label>
              <div className="relative">
                <input id="register-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={6} maxLength={72} disabled={loading} style={{ paddingRight: 52 }} value={password} placeholder="Tối thiểu 6 ký tự"
                  onFocus={() => setActiveField('password')} onBlur={() => setActiveField(null)} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" disabled={loading} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)} className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-slate-500 hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-500">
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>
            {turnstile.widget}
            <button type="submit" disabled={loading || turnstile.pending} className="login-submit">{loading ? <><span className="login-spinner" aria-hidden="true" />Đang tạo tài khoản…</> : <>Tạo tài khoản <ArrowRight size={18} /></>}</button>
          </form>
        )}
        <p className="login-register">Đã có tài khoản? <Link to="/login">Đăng nhập ngay</Link></p>
      </section>
    </main>
  );
};
