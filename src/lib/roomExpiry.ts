import { useEffect, useState } from 'react';
import type { GameRoom } from '../types/game';

/** Maximum time any multiplayer table may remain open (1 hour). */
export const TABLE_MAX_DURATION_MS = 60 * 60 * 1000;

/** Warning window before automatic table closure (5 minutes). */
export const TABLE_WARNING_WINDOW_MS = 5 * 60 * 1000;

/** Canonical winReason stored when a table expires at the 1-hour limit. */
export const TABLE_EXPIRED_REASON = 'Table expired (1 hour limit)';

export function getRoomCreatedAtMs(room: Pick<GameRoom, 'createdAt'> | null | undefined): number | null {
  if (!room?.createdAt) return null;
  if (typeof room.createdAt.toMillis === 'function') {
    return room.createdAt.toMillis();
  }
  const maybeSeconds = (room.createdAt as unknown as { seconds?: number }).seconds;
  if (typeof maybeSeconds === 'number') {
    return maybeSeconds * 1000;
  }
  return null;
}

export function getRoomExpiresAtMs(room: Pick<GameRoom, 'createdAt'> | null | undefined): number | null {
  const createdMs = getRoomCreatedAtMs(room);
  return createdMs === null ? null : createdMs + TABLE_MAX_DURATION_MS;
}

export function getRoomRemainingMs(
  room: Pick<GameRoom, 'createdAt'> | null | undefined,
  nowMs = Date.now(),
): number | null {
  const expiresMs = getRoomExpiresAtMs(room);
  if (expiresMs === null) return null;
  return Math.max(0, expiresMs - nowMs);
}

export function isRoomExpired(
  room: Pick<GameRoom, 'createdAt' | 'status'> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!room) return false;
  if (room.status === 'finished' || room.status === 'abandoned') return false;
  const expiresMs = getRoomExpiresAtMs(room);
  if (expiresMs === null) return false;
  return nowMs >= expiresMs;
}

export function isRoomClosingSoon(
  room: Pick<GameRoom, 'createdAt' | 'status'> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!room || (room.status !== 'waiting' && room.status !== 'playing')) return false;
  const remaining = getRoomRemainingMs(room, nowMs);
  return remaining !== null && remaining > 0 && remaining <= TABLE_WARNING_WINDOW_MS;
}

export function formatTableCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatTableRemainingShort(ms: number): string {
  if (ms <= 0) return '0:00';
  if (ms <= TABLE_WARNING_WINDOW_MS) {
    return formatTableCountdown(ms);
  }
  const mins = Math.ceil(ms / 60000);
  return `${mins}m`;
}

/** Reactive clock hook that only ticks when `active` is true (zero Firestore reads). */
export function useNow(active = true, intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [active, intervalMs]);
  return now;
}
