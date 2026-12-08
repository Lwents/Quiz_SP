import React, { useState } from 'react';
import { Eye, ImagePlus, Trash2 } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { resolveMediaUrl } from '../../shared/api/urls';
import { toast } from '../../shared/stores/toastStore';
import { PopupCard } from './PopupCard';

export interface PopupDraft {
  popup: boolean;
  image_url: string;
  link_url: string;
  link_label: string;
}

export const EMPTY_POPUP: PopupDraft = { popup: false, image_url: '', link_url: '', link_label: '' };

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none';
const PAGES = [['', 'Không có nút'], ['/exam-schedule', 'Lịch thi'], ['/practice', 'Luyện tập'], ['/courses', 'Khóa học'], ['/profile', 'Hồ sơ']];

/** The extra fields of the admin's announcement form that turn it into a popup, with a live preview. */
export const PopupFields: React.FC<{
  value: PopupDraft;
  title: string;
  message: string;
  onChange: (value: PopupDraft) => void;
}> = ({ value, title, message, onChange }) => {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiClient.post('/media/question-images', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange({ ...value, image_url: res.data.url });
    } catch (error: any) {
      toast.error(error?.response?.data?.detail || 'Không tải được ảnh. Chỉ nhận JPG, PNG, GIF, WEBP tối đa 8 MB.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <input type="checkbox" className="size-4 rounded border-slate-300" checked={value.popup} onChange={(e) => onChange({ ...value, popup: e.target.checked })} />
        Hiện nổi giữa màn hình khi người dùng vào web
      </label>

      {value.popup && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              <ImagePlus className="size-4" /> {uploading ? 'Đang tải ảnh…' : value.image_url ? 'Đổi ảnh' : 'Tải ảnh lên'}
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" disabled={uploading}
                onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ''; }} />
            </label>
            {value.image_url && (
              <>
                <img src={resolveMediaUrl(value.image_url)} alt="Ảnh đã chọn" className="h-14 rounded-lg border border-slate-200 bg-white object-contain" />
                <button type="button" onClick={() => onChange({ ...value, image_url: '' })} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" aria-label="Bỏ ảnh">
                  <Trash2 className="size-4" />
                </button>
              </>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-500">
              Nút bấm dẫn tới
              <select className={`${field} mt-1`} value={value.link_url} onChange={(e) => onChange({ ...value, link_url: e.target.value })}>
                {PAGES.map(([url, label]) => <option key={url} value={url}>{label}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-500">
              Chữ trên nút
              <input className={`${field} mt-1`} maxLength={60} placeholder="Xem ngay" disabled={!value.link_url}
                value={value.link_label} onChange={(e) => onChange({ ...value, link_label: e.target.value })} />
            </label>
          </div>

          <button type="button" onClick={() => setPreview(true)} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
            <Eye className="size-4" /> Xem trước
          </button>
        </>
      )}

      {preview && (
        <PopupCard item={{ id: 'preview', title: title.trim() || 'Tiêu đề thông báo', message: message.trim() || 'Nội dung thông báo', image_url: value.image_url, link_url: value.link_url, link_label: value.link_label }}
          onClose={() => setPreview(false)} onLink={() => { setPreview(false); toast.success('Đây là bản xem trước, nút sẽ mở trang khi người dùng bấm.'); }} />
      )}
    </div>
  );
};
