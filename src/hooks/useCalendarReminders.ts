/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { CalendarEvent, EventInboxItem } from '../types';

const EVENT_INBOX_STORAGE_KEY = 'notome_event_inbox_v1';
const TRIGGERED_REMINDERS_STORAGE_KEY = 'notome_triggered_calendar_reminders_v1';
const CHECK_INTERVAL_MS = 30_000;
const MAX_INBOX_ITEMS = 100;
const MAX_TRIGGERED_KEYS = 300;
const DEFAULT_UNTIMED_EVENT_TIME = '08:00';

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function loadJsonStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJsonStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`Failed to persist ${key}:`, err);
  }
}

function formatReminderLabel(minutes: number): string {
  if (minutes === 0) return 'Saat acara dimulai';
  if (minutes === 15) return '15 menit sebelum acara';
  if (minutes === 60) return '1 jam sebelum acara';
  if (minutes === 1440) return '1 hari sebelum acara';
  return `${minutes} menit sebelum acara`;
}

function formatEventDateForNotification(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function resolveEventLocalDateTime(
  dateStr: string,
  timeStr?: string
): { startDate: Date; resolvedTime: string } | null {
  const dateParts = dateStr.split('-').map(Number);
  if (dateParts.length !== 3 || dateParts.some((n) => Number.isNaN(n))) {
    return null;
  }

  const [year, month, day] = dateParts;
  const hasValidTime = Boolean(timeStr && /^\d{2}:\d{2}/.test(timeStr));
  const resolvedTime = hasValidTime ? timeStr!.slice(0, 5) : DEFAULT_UNTIMED_EVENT_TIME;
  const [hour, minute] = resolvedTime.split(':').map(Number);

  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return null;
  }

  const startDate = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (Number.isNaN(startDate.getTime())) {
    return null;
  }

  return { startDate, resolvedTime };
}

function isSameLocalCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

async function triggerBrowserPopup(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/notomee-n-icon.png',
    badge: '/badge-n.png',
    tag,
    data: { url: '/?tab=calendar' },
  };

  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker) {
      const existingReg =
        typeof navigator.serviceWorker.getRegistration === 'function'
          ? await navigator.serviceWorker.getRegistration()
          : undefined;

      if (existingReg) {
        const readyReg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
        if (readyReg && typeof readyReg.showNotification === 'function') {
          await readyReg.showNotification(title, options);
          return true;
        }
      }
    }
  } catch (err) {
    console.warn('ServiceWorker showNotification fallback:', err);
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      window.dispatchEvent(new CustomEvent('notomee:open-calendar'));
      notification.close();
    };
    return true;
  } catch (err) {
    console.warn('Browser Notification error:', err);
    return false;
  }
}

export function useCalendarReminders(calendarEvents: CalendarEvent[]) {
  const [inboxItems, setInboxItems] = useState<EventInboxItem[]>(() => {
    const loaded = loadJsonStorage<EventInboxItem[]>(EVENT_INBOX_STORAGE_KEY, []);
    return Array.isArray(loaded)
      ? [...loaded].sort((a, b) => b.triggeredAt.localeCompare(a.triggeredAt))
      : [];
  });

  const [permission, setPermission] = useState<BrowserNotificationPermission>(() =>
    getBrowserNotificationPermission()
  );

  const syncPermission = useCallback(() => {
    setPermission(getBrowserNotificationPermission());
  }, []);

  const requestPermission = useCallback(async (): Promise<BrowserNotificationPermission> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      return result;
    } catch (err) {
      console.warn('Request notification permission failed:', err);
      const current = getBrowserNotificationPermission();
      setPermission(current);
      return current;
    }
  }, []);

  const sendTestNotification = useCallback(async (): Promise<{ ok: boolean; reason?: string }> => {
    const currentPerm = getBrowserNotificationPermission();
    setPermission(currentPerm);

    if (currentPerm === 'unsupported') {
      return { ok: false, reason: 'Browser ini tidak mendukung API notifikasi.' };
    }
    if (currentPerm !== 'granted') {
      return { ok: false, reason: 'Izin notifikasi browser belum diaktifkan.' };
    }

    const shown = await triggerBrowserPopup(
      'Notomee — Tes Reminder Kalender',
      'Notifikasi browser aktif! Reminder jadwal kalender Anda akan muncul seperti ini.',
      'notome-calendar-test'
    );
    return shown
      ? { ok: true }
      : { ok: false, reason: 'Gagal menampilkan pop-up notifikasi di browser ini.' };
  }, []);

  const checkDueReminders = useCallback(() => {
    if (!calendarEvents || calendarEvents.length === 0) return;

    const now = new Date();
    const nowMs = now.getTime();
    const startOfTodayMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0
    ).getTime();

    const triggeredKeys = loadJsonStorage<string[]>(TRIGGERED_REMINDERS_STORAGE_KEY, []);
    const triggeredSet = new Set(Array.isArray(triggeredKeys) ? triggeredKeys : []);

    const newInboxEntries: EventInboxItem[] = [];
    let addedKeys = false;

    for (const evt of calendarEvents) {
      if (evt.reminderMinutes == null || evt.isCompleted) continue;

      const resolved = resolveEventLocalDateTime(evt.date, evt.time);
      if (!resolved) continue;

      const { startDate, resolvedTime } = resolved;
      const triggerTimeMs = startDate.getTime() - evt.reminderMinutes * 60_000;

      // Must be due now
      if (nowMs < triggerTimeMs) continue;

      // Only notify/add for current day or reminders triggered today (avoid ancient backlog spam)
      const isDueToday = triggerTimeMs >= startOfTodayMs || isSameLocalCalendarDay(startDate, now);
      if (!isDueToday) continue;

      const dedupeKey = `${evt.id}::${evt.date}::${resolvedTime}::${evt.reminderMinutes}`;
      if (triggeredSet.has(dedupeKey)) continue;

      triggeredSet.add(dedupeKey);
      addedKeys = true;

      const reminderLabel = formatReminderLabel(evt.reminderMinutes);
      const inboxEntry: EventInboxItem = {
        id: `inbox-${evt.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        eventId: evt.id,
        eventTitle: evt.title,
        eventDate: evt.date,
        eventTime: resolvedTime,
        reminderMinutes: evt.reminderMinutes,
        reminderLabel,
        triggeredAt: new Date().toISOString(),
        isRead: false,
      };
      newInboxEntries.push(inboxEntry);

      void triggerBrowserPopup(
        `Reminder: ${evt.title}`,
        `${formatEventDateForNotification(evt.date)} pukul ${resolvedTime} · ${reminderLabel}`,
        dedupeKey
      );
    }

    if (addedKeys) {
      const nextKeys = Array.from(triggeredSet).slice(-MAX_TRIGGERED_KEYS);
      saveJsonStorage(TRIGGERED_REMINDERS_STORAGE_KEY, nextKeys);
    }

    if (newInboxEntries.length > 0) {
      setInboxItems((prev) => {
        const merged = [...newInboxEntries, ...prev]
          .sort((a, b) => b.triggeredAt.localeCompare(a.triggeredAt))
          .slice(0, MAX_INBOX_ITEMS);
        saveJsonStorage(EVENT_INBOX_STORAGE_KEY, merged);
        return merged;
      });
    }
  }, [calendarEvents]);

  useEffect(() => {
    syncPermission();
    checkDueReminders();

    const intervalId = window.setInterval(() => {
      checkDueReminders();
    }, CHECK_INTERVAL_MS);

    const handleResume = () => {
      syncPermission();
      if (document.visibilityState === 'visible') {
        checkDueReminders();
      }
    };

    const handleFocus = () => {
      syncPermission();
      checkDueReminders();
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleFocus);
    };
  }, [checkDueReminders, syncPermission]);

  const markAsRead = useCallback((id: string) => {
    setInboxItems((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, isRead: true } : item));
      saveJsonStorage(EVENT_INBOX_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const markAllAsRead = useCallback(() => {
    setInboxItems((prev) => {
      const next = prev.map((item) => (item.isRead ? item : { ...item, isRead: true }));
      saveJsonStorage(EVENT_INBOX_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setInboxItems([]);
    saveJsonStorage(EVENT_INBOX_STORAGE_KEY, []);
  }, []);

  const unreadCount = useMemo(
    () => inboxItems.filter((item) => !item.isRead).length,
    [inboxItems]
  );

  return {
    inboxItems,
    unreadCount,
    permission,
    syncPermission,
    requestPermission,
    sendTestNotification,
    markAsRead,
    markAllAsRead,
    clearAll,
  };
}
