export const formatCount = (value: number) => value.toLocaleString("vi-VN");

export type Account = {
  id: string;
  full_name: string;
  email: string;
  role: "ADMIN" | "STUDENT" | "TEACHER";
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
  email_verification_status?: "PENDING" | "VERIFIED" | "LEGACY";
};
export type Session = {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
};
export type Event = {
  id: string;
  email: string | null;
  action: string;
  occurred_at: string;
};
export type Notice = {
  id: string;
  title: string;
  message: string;
  audience: string;
  created_at: string;
  popup?: boolean;
  image_url?: string | null;
  link_url?: string | null;
  link_label?: string | null;
};
export type Policy = {
  registration_enabled: boolean;
  session_hours: number;
  idle_minutes: number;
  failed_attempts: number;
  failure_window_minutes: number;
  lockout_minutes: number;
};
export const eventNames: Record<string, string> = {
  ai_config_updated: "Cập nhật cấu hình AI",
  smtp_config_updated: "Cập nhật cấu hình email",
  smtp_test_sent: "Gửi email kiểm tra",
  login_success: "Đăng nhập thành công",
  login_failed: "Đăng nhập thất bại",
  login_blocked: "Tài khoản bị khóa",
  login_locked: "Tạm khóa do nhập sai",
  account_approved: "Quản trị viên duyệt tài khoản",
  login_unlocked: "Gỡ khóa đăng nhập do nhập sai",
  account_created: "Tạo tài khoản",
  account_updated: "Cập nhật tài khoản",
  password_reset: "Đặt lại mật khẩu",
  teacher_subjects_set: "Giao môn cho giáo viên",
  classroom_created: "Tạo lớp học",
  classroom_transferred: "Chuyển lớp cho giáo viên khác",
  classroom_deleted: "Xóa lớp học",
  session_revoked: "Thu hồi phiên",
  policy_updated: "Thay đổi chính sách",
  features_updated: "Bật tắt chức năng",
  notification_published: "Đăng thông báo",
  notification_removed: "Gỡ thông báo",
  logout: "Đăng xuất",
};
