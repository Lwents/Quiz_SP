export const dateTime = (value?: string | null) =>
  value ? new Date(value).toLocaleString("vi-VN") : "Chưa có";
