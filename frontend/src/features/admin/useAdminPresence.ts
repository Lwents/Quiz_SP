import { useEffect, useState } from "react";
import { apiClient } from "../../shared/api/client";
import { API_BASE_URL } from "../../shared/api/urls";
type Snapshot = {
  total: number;
  updated_at: string;
  users: {
    id: string;
    full_name: string;
    email: string;
    last_seen_at: string;
  }[];
};

export function useAdminPresence() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let stopped = false;
    const controller = new AbortController();
    async function connect() {
      while (!stopped) {
        try {
          const response = await fetch(
            `${API_BASE_URL}/admin/presence/stream`,
            {
              headers: {
                Authorization: `Bearer ${localStorage.getItem("token")}`,
              },
              signal: controller.signal,
            },
          );
          if (response.status === 401) {
            await apiClient.get("/auth/me");
            throw new Error("retry");
          }
          if (!response.ok || !response.body) throw new Error("connection");
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          try {
            while (!stopped) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              let end;
              while ((end = buffer.indexOf("\n\n")) >= 0) {
                const block = buffer.slice(0, end);
                buffer = buffer.slice(end + 2);
                if (block.includes("event: expired")) {
                  await apiClient.get("/auth/me");
                  throw new Error("expired");
                }
                const data = block
                  .split("\n")
                  .find((line) => line.startsWith("data: "));
                if (data) {
                  setSnapshot(JSON.parse(data.slice(6)));
                  setConnected(true);
                }
              }
            }
          } finally {
            await reader.cancel().catch(() => {});
          }
        } catch {
          /* Reconnect with the current bearer token; never put tokens in URLs. */
        }
        if (!stopped) {
          setConnected(false);
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
      }
    }
    void connect();
    return () => {
      stopped = true;
      controller.abort();
    };
  }, []);
  return { snapshot, connected };
}
