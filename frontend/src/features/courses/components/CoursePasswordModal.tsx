import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { toast } from '../../../shared/stores/toastStore';
import { Subject } from '../../../shared/types';

interface Props {
  subject: Subject;
  onClose: () => void;
  /** Called after the password was set, changed or removed on the server. */
  onSaved: () => void;
}

/** Teacher/admin dialog to set, change or remove a course's access password. */
export const CoursePasswordModal: React.FC<Props> = ({ subject, onClose, onSaved }) => {
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (newPassword: string | null) => {
    if (saving) return;
    if (newPassword !== null) {
      if (newPassword.length < 6) {
        toast.warning('Mật khẩu khóa học phải có ít nhất 6 ký tự');
        return;
      }
      if (newPassword !== passwordConfirm) {
        toast.warning('Mật khẩu nhập lại không khớp');
        return;
      }
    } else if (!confirm('Gỡ mật khẩu? Mọi học viên sẽ vào được khóa học này mà không cần mật khẩu.')) {
      return;
    }
    setSaving(true);
    try {
      await apiClient.put(`/subjects/${subject.id}/access-password`, { password: newPassword });
      toast.success(newPassword === null ? 'Đã gỡ mật khẩu khóa học' : 'Đã đặt mật khẩu khóa học');
      setPassword('');
      setPasswordConfirm('');
      onSaved();
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể lưu mật khẩu khóa học');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-in fade-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="animate-in fade-in zoom-in-95 bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Lock className="w-5 h-5 text-amber-600" /> Mật khẩu khóa học
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p className="text-sm text-slate-600">
          <span className="font-semibold text-slate-800">{subject.name}</span>{' '}
          {subject.is_locked
            ? 'đang yêu cầu mật khẩu. Đặt mật khẩu mới sẽ buộc mọi học viên nhập lại.'
            : 'đang mở cho mọi học viên. Đặt mật khẩu để chỉ ai có mật khẩu mới vào học được.'}
        </p>

        <form
          onSubmit={(e) => { e.preventDefault(); save(password); }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1 uppercase tracking-wider">
              {subject.is_locked ? 'Mật khẩu mới' : 'Mật khẩu'} (tối thiểu 6 ký tự)
            </label>
            <input
              type="password"
              autoComplete="new-password"
              maxLength={72}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1 uppercase tracking-wider">
              Nhập lại mật khẩu
            </label>
            <input
              type="password"
              autoComplete="new-password"
              maxLength={72}
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
            {subject.is_locked ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => save(null)}
                className="px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                Gỡ mật khẩu
              </button>
            ) : <span />}
            <button
              type="submit"
              disabled={saving || !password}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-xl transition shadow-xs cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : subject.is_locked ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
