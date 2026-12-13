/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { supabase, isSupabaseConfigured } from './supabase';

export type RemindMinutesBefore = 15 | 30 | 60;
export type AllDayRemindHour = 6 | 7 | 8 | 9;
export const DEFAULT_PUSH_CLICK_URL = '/?tab=calendar';

export interface PushSubscriptionRecord {
  id?: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_label: string;
  is_enabled: boolean;
  remind_minutes_before: RemindMinutesBefore;
  all_day_remind_hour: AllDayRemindHour;
  created_at?: string;
  updated_at?: string;
}

export interface WebPushActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export function getVapidPublicKey(): string {
  const raw = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^['"]+|['"]+$/g, '');
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const clean = base64String.trim();
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window
    .btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isClassicIos = /iPad|iPhone|iPod/.test(ua);
  const isIpadOsDesktopMode =
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  return isClassicIos || isIpadOsDesktopMode;
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return mediaStandalone || iosStandalone;
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent || '';

  let os = 'Desktop';
  if (/iPhone/i.test(ua)) {
    os = 'iPhone';
  } else if (
    /iPad/i.test(ua) ||
    (navigator.platform === 'MacIntel' &&
      typeof navigator.maxTouchPoints === 'number' &&
      navigator.maxTouchPoints > 1)
  ) {
    os = 'iPad';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    os = 'macOS';
  } else if (/CrOS/i.test(ua)) {
    os = 'ChromeOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Browser';
  if (/Edg\//i.test(ua) || /EdgA\//i.test(ua) || /EdgiOS\//i.test(ua)) {
    browser = 'Edge';
  } else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/SamsungBrowser/i.test(ua)) {
    browser = 'Samsung Internet';
  } else if (/Firefox|FxiOS/i.test(ua)) {
    browser = 'Firefox';
  } else if (/CriOS|Chrome/i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari/i.test(ua)) {
    browser = 'Safari';
  }

  return `${os} ${browser}`.trim();
}

async function ensureServiceWorkerReady(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (!existing) {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  }
  return navigator.serviceWorker.ready;
}

function normalizeRemindMinutes(value: unknown): RemindMinutesBefore {
  const num = Number(value);
  if (num === 15 || num === 30 || num === 60) return num;
  return 30;
}

function normalizeAllDayHour(value: unknown): AllDayRemindHour {
  const num = Number(value);
  if (num === 6 || num === 7 || num === 8 || num === 9) return num;
  return 8;
}

function mapRowToRecord(row: Record<string, unknown>): PushSubscriptionRecord {
  return {
    id: typeof row.id === 'string' ? row.id : undefined,
    user_id: String(row.user_id || ''),
    endpoint: String(row.endpoint || ''),
    p256dh: String(row.p256dh || ''),
    auth: String(row.auth || ''),
    device_label: String(row.device_label || detectDeviceLabel()),
    is_enabled: row.is_enabled === undefined ? true : Boolean(row.is_enabled),
    remind_minutes_before: normalizeRemindMinutes(row.remind_minutes_before),
    all_day_remind_hour: normalizeAllDayHour(row.all_day_remind_hour),
    created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

export async function getCurrentDevicePushSubscription(
  userId?: string | null
): Promise<WebPushActionResult<PushSubscriptionRecord | null>> {
  if (!isWebPushSupported()) {
    return { success: true, data: null };
  }
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { success: true, data: null };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) {
      return { success: true, data: null };
    }
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      return { success: true, data: null };
    }

    const { data, error } = await supabase
      .from('push_subscriptions')
      .select(
        'id, user_id, endpoint, p256dh, auth, device_label, is_enabled, remind_minutes_before, all_day_remind_hour, created_at, updated_at'
      )
      .eq('endpoint', subscription.endpoint)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return { success: false, data: null, error: error.message };
    }

    if (!data) {
      return { success: true, data: null };
    }

    return {
      success: true,
      data: mapRowToRecord(data as Record<string, unknown>),
    };
  } catch (err) {
    return {
      success: false,
      data: null,
      error: err instanceof Error ? err.message : 'Gagal memeriksa langganan notifikasi perangkat.',
    };
  }
}

export async function subscribeDeviceToWebPush(
  userId: string
): Promise<WebPushActionResult<PushSubscriptionRecord>> {
  if (!userId) {
    return { success: false, error: 'Silakan masuk dengan akun Anda terlebih dahulu.' };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Koneksi Supabase Cloud belum terkonfigurasi.' };
  }
  if (!isWebPushSupported()) {
    if (isIosDevice() && !isStandaloneDisplayMode()) {
      return {
        success: false,
        error:
          'Tambahkan Notomee ke Home Screen terlebih dahulu melalui menu Bagikan Safari, lalu buka dari Home Screen.',
      };
    }
    return { success: false, error: 'Browser atau perangkat ini belum mendukung Web Push.' };
  }

  const vapidPublicKey = getVapidPublicKey();
  if (!vapidPublicKey) {
    return {
      success: false,
      error: 'Kunci publik VAPID (VITE_VAPID_PUBLIC_KEY) belum diatur pada lingkungan aplikasi.',
    };
  }

  if (Notification.permission === 'denied') {
    return {
      success: false,
      error:
        'Izin notifikasi diblokir browser. Buka pengaturan situs browser Anda dan izinkan Notifikasi.',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        success: false,
        error:
          permission === 'denied'
            ? 'Izin notifikasi ditolak. Aktifkan izin notifikasi di pengaturan browser.'
            : 'Izin notifikasi belum disetujui.',
      };
    }

    const registration = await ensureServiceWorkerReady();
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
      });
    }

    const json = subscription.toJSON();
    const p256dh =
      json.keys?.p256dh || arrayBufferToBase64Url(subscription.getKey('p256dh'));
    const auth = json.keys?.auth || arrayBufferToBase64Url(subscription.getKey('auth'));

    if (!subscription.endpoint || !p256dh || !auth) {
      return {
        success: false,
        error: 'Browser gagal menghasilkan kunci enkripsi langganan push (p256dh/auth).',
      };
    }

    // Preserve device preferences if endpoint row already exists
    const { data: existingRow } = await supabase
      .from('push_subscriptions')
      .select('remind_minutes_before, all_day_remind_hour')
      .eq('endpoint', subscription.endpoint)
      .maybeSingle();

    const remindMinutesBefore = normalizeRemindMinutes(
      (existingRow as Record<string, unknown> | null)?.remind_minutes_before
    );
    const allDayRemindHour = normalizeAllDayHour(
      (existingRow as Record<string, unknown> | null)?.all_day_remind_hour
    );

    const payload = {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh,
      auth,
      device_label: detectDeviceLabel(),
      is_enabled: true,
      remind_minutes_before: remindMinutesBefore,
      all_day_remind_hour: allDayRemindHour,
    };

    const { data: savedRow, error: upsertError } = await supabase
      .from('push_subscriptions')
      .upsert(payload, { onConflict: 'endpoint' })
      .select(
        'id, user_id, endpoint, p256dh, auth, device_label, is_enabled, remind_minutes_before, all_day_remind_hour, created_at, updated_at'
      )
      .single();

    if (upsertError) {
      return { success: false, error: upsertError.message };
    }

    return {
      success: true,
      data: mapRowToRecord(savedRow as Record<string, unknown>),
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal mendaftarkan perangkat untuk notifikasi push.',
    };
  }
}

export async function unsubscribeDeviceFromWebPush(): Promise<WebPushActionResult> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { success: false, error: 'Service Worker tidak tersedia di perangkat ini.' };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    const readyRegistration = registration || (await navigator.serviceWorker.ready);
    const subscription = await readyRegistration.pushManager.getSubscription();
    const endpoint = subscription?.endpoint || null;

    if (subscription) {
      await subscription.unsubscribe();
    }

    if (endpoint && isSupabaseConfigured && supabase) {
      const { error: deleteError } = await supabase
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', endpoint);

      if (deleteError) {
        return { success: false, error: deleteError.message };
      }
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal menonaktifkan notifikasi push pada perangkat ini.',
    };
  }
}

export async function updateDevicePushPreferences(
  endpoint: string,
  updates: Partial<
    Pick<
      PushSubscriptionRecord,
      'is_enabled' | 'remind_minutes_before' | 'all_day_remind_hour'
    >
  >
): Promise<WebPushActionResult<PushSubscriptionRecord>> {
  if (!endpoint) {
    return { success: false, error: 'Endpoint langganan perangkat tidak ditemukan.' };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Koneksi Supabase Cloud belum terkonfigurasi.' };
  }

  try {
    const { data, error } = await supabase
      .from('push_subscriptions')
      .update(updates)
      .eq('endpoint', endpoint)
      .select(
        'id, user_id, endpoint, p256dh, auth, device_label, is_enabled, remind_minutes_before, all_day_remind_hour, created_at, updated_at'
      )
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return {
      success: true,
      data: mapRowToRecord(data as Record<string, unknown>),
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : 'Gagal menyimpan preferensi pengingat perangkat.',
    };
  }
}

export async function sendTestWebPush(endpoint: string): Promise<WebPushActionResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Koneksi Supabase Cloud belum terkonfigurasi.' };
  }

  try {
    const { data, error } = await supabase.functions.invoke('send-web-push', {
      body: { test: true, endpoint, url: DEFAULT_PUSH_CLICK_URL },
    });

    if (error) {
      return { success: false, error: error.message };
    }

    if (data && typeof data === 'object' && 'error' in data && data.error) {
      return { success: false, error: String(data.error) };
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal memanggil fungsi pengiriman tes notifikasi.',
    };
  }
}
