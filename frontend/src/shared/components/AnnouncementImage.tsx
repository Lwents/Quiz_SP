import { useEffect, useState } from "react";
import { apiClient } from "../api/client";

export function AnnouncementImage({ id }: { id: string }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    apiClient.get<Blob>(`/notifications/${id}/image`, {
      responseType: "blob",
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(data);
      setSrc(url);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  if (failed) return <p className="mt-2 text-xs text-slate-500">Không tải được ảnh thông báo.</p>;
  return src ? (
    <img
      src={src}
      alt="Ảnh đính kèm thông báo"
      className="mt-3 max-h-[32rem] max-w-full rounded-lg object-contain"
    />
  ) : null;
}
