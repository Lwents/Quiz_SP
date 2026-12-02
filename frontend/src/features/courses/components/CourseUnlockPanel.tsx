import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, Unlock } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';

export const COURSE_LOCKED = 'COURSE_LOCKED';

/** Returns the locked-course info if an API error means "enter the course password". */
export function courseLockedInfo(err: any): { subjectId?: string; subjectName?: string } | null {
  const error = err?.response?.data?.detail?.error;
  if (err?.response?.status === 403 && error?.code === COURSE_LOCKED) {
    return { subjectId: error.subject_id, subjectName: error.subject_name || undefined };
  }
  return null;
}

interface Props {
  subjectId: string;
  subjectName?: string;
  onUnlocked: () => void;
}

export const CourseUnlockPanel: React.FC<Props> = ({ subjectId, subjectName, onUnlocked }) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await apiClient.post(`/subjects/${subjectId}/unlock`, { password });
      setPassword('');
      onUnlocked();
    } catch (err: any) {
      if (err?.response?.status === 429) {
        setError('Bạn đã nhập sai quá nhiều lần. Hãy đợi vài phút rồi thử lại.');
      } else {
        setError(err?.response?.data?.detail?.error?.message || 'Không thể mở khóa khóa học. Hãy thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Khóa học được bảo vệ</h2>
          <p className="text-sm text-slate-500">
            {subjectName ? <><span className="font-semibold text-slate-700">{subjectName}</span> yêu cầu mật khẩu.</> : 'Khóa học này yêu cầu mật khẩu.'}
            {' '}Hãy nhập mật khẩu do giảng viên cung cấp để vào học.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label htmlFor="course-password" className="block text-xs font-semibold text-slate-600 uppercase tracking-wider">
            Mật khẩu khóa học
          </label>
          <div className="relative">
            <input
              id="course-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="off"
              autoFocus
              maxLength={200}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2.5 pr-10 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Nhập mật khẩu..."
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={!password || submitting}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Unlock className="w-4 h-4" />
            {submitting ? 'Đang kiểm tra...' : 'Mở khóa khóa học'}
          </button>
        </form>

        <Link to="/courses" className="flex items-center justify-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft className="w-4 h-4" /> Quay lại danh sách khóa học
        </Link>
      </div>
    </div>
  );
};
