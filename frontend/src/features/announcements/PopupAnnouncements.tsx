import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/stores/authStore';
import { PopupCard, type PopupItem } from './PopupCard';

/** Pages where a popup must not interrupt: signing in, taking a quiz, previewing one, or the network lab. */
const QUIET = /^\/(login|register|verify-email|network-lab|ai-lab|practice\/[^/]+|teacher\/quizzes\/[^/]+\/preview)/;

const seenKey = (userId: string, id: string) => `popup-seen:${userId}:${id}`;

/**
 * Shows the admin's popup announcements once per visit. Closing it keeps it away until the next visit;
 * ticking "Không hiển thị lại" records that on the server so it never returns on any device.
 */
export const PopupAnnouncements: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [queue, setQueue] = useState<PopupItem[]>([]);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    setQueue([]);
    if (!userId) return undefined;
    let alive = true;
    apiClient.get<PopupItem[]>('/notifications/popup')
      .then((res) => {
        if (!alive) return;
        const fresh = res.data.filter((item) => !sessionStorage.getItem(seenKey(String(userId), item.id)));
        setQueue(fresh);
        setTotal(fresh.length);
      })
      .catch(() => { /* a missing popup must never get in the way of the app */ });
    return () => { alive = false; };
  }, [userId]);

  const item = queue[0];
  if (!userId || !item || QUIET.test(pathname)) return null;

  const dismiss = (hideForever: boolean) => {
    sessionStorage.setItem(seenKey(String(userId), item.id), '1');
    if (hideForever) void apiClient.post(`/notifications/${item.id}/popup-dismiss`).catch(() => undefined);
    setQueue((rest) => rest.slice(1));
  };

  return (
    <PopupCard key={item.id} item={item}
      position={total > 1 ? `${total - queue.length + 1}/${total}` : undefined}
      onClose={dismiss}
      onLink={(hideForever, url) => { dismiss(hideForever); navigate(url); }} />
  );
};
