import { useEffect, useState } from 'react';
import { apiClient } from '../../../shared/api/client';
import { apiErrorMessage } from '../../../shared/api/errorMessage';
import { useFeatureStore, type FeatureId, type LearnerFeatures } from '../../../shared/stores/featureStore';
import { toast } from '../../../shared/stores/toastStore';

const FEATURES: { id: FeatureId; name: string; about: string }[] = [
  { id: 'classes', name: 'Lớp của tôi', about: 'Học viên vào lớp bằng mã và xem đề giáo viên giao. Trang Lớp học của giáo viên vẫn dùng bình thường.' },
  { id: 'exam_schedule', name: 'Lịch thi', about: 'Lịch thi cá nhân và phần đếm ngược ở Khóa học, Luyện tập. Email nhắc lịch thi đã đặt vẫn được gửi.' },
  { id: 'auto_subject_art', name: 'Tự chạy hiệu ứng ảnh môn học', about: 'Bật để ảnh trên thẻ Khóa học và Luyện tập chuyển động khi xuất hiện. Tắt để ảnh chỉ chuyển động khi rê chuột, chạm hoặc dùng bàn phím. Hiệu ứng mở môn vẫn giữ nguyên.' },
  { id: 'chatbot', name: 'Trợ lý Claude', about: 'Trợ lý AI trả lời câu hỏi ở góc màn hình.' },
  { id: 'tools', name: 'Công cụ theo môn', about: 'Nút Công cụ theo môn ở trang Luyện tập và các công cụ bên trong.' },
  { id: 'answer_suggestions', name: 'Bổ sung đáp án', about: 'Học viên đề xuất đáp án cho các câu còn thiếu.' },
];

/** Administrator: choose which optional pages learners see. Each switch is saved at once. */
export function FeatureSwitches() {
  const [features, setFeatures] = useState<LearnerFeatures | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const apply = useFeatureStore((state) => state.apply);

  const load = () => {
    setFailed(false);
    apiClient.get<LearnerFeatures>('/features').then((r) => setFeatures(r.data)).catch(() => setFailed(true));
  };
  useEffect(load, []);

  const change = async (id: FeatureId, name: string) => {
    if (!features || saving) return;
    const next = { ...features, [id]: !features[id] };
    setFeatures(next);
    setSaving(true);
    try {
      const { data } = await apiClient.put<LearnerFeatures>('/admin/features', next);
      setFeatures(data);
      apply(data);
      if (data[id] !== next[id]) {
        toast.error('Máy chủ chưa hỗ trợ cài đặt này.');
        return;
      }
      toast.success(data[id] ? `Đã bật "${name}" cho học viên.` : `Đã tắt "${name}" cho học viên.`);
    } catch (error) {
      setFeatures(features);
      toast.error(apiErrorMessage(error, 'Không lưu được. Hãy thử lại.'));
    } finally { setSaving(false); }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="text-lg font-bold text-slate-900">Bật tắt chức năng của học viên</h2>
      <p className="mt-1 text-sm text-slate-500">Thay đổi được lưu ngay. Học viên nhận cài đặt mới khi tải lại trang hoặc quay lại tab.</p>
      {failed ? (
        <button type="button" onClick={load} className="mt-4 cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Không tải được. Thử lại</button>
      ) : !features ? (
        <p className="mt-4 text-sm text-slate-500">Đang tải…</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {FEATURES.map(({ id, name, about }) => (
            <li key={id} className="flex items-center justify-between gap-5 py-4">
              <div className="min-w-0">
                <p id={`feature-${id}`} className="font-semibold text-slate-900">{name}</p>
                <p id={`feature-${id}-about`} className="mt-0.5 max-w-2xl text-sm text-slate-600">{about}</p>
              </div>
              <button type="button" role="switch" aria-checked={!!features[id]} aria-labelledby={`feature-${id}`} aria-describedby={`feature-${id}-about`} aria-disabled={saving}
                onClick={() => void change(id, name)} className="flex min-h-11 shrink-0 cursor-pointer items-center gap-3">
                <span className={`w-14 text-right text-sm font-semibold ${features[id] ? 'text-blue-700' : 'text-slate-600'}`}>{features[id] ? 'Bật' : 'Tắt'}</span>
                <span aria-hidden="true" className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors motion-reduce:transition-none ${features[id] ? 'bg-blue-600' : 'bg-slate-400'}`}>
                  <span className={`size-6 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${features[id] ? 'translate-x-5' : ''}`} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
