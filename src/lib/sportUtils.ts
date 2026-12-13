/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CalendarEvent,
  DailyNutritionLog,
  RoutePoint,
  SportActivity,
  SportType,
  ThemeMode,
} from '../types';

export const DEFAULT_FALLBACK_WEIGHT_KG = 65;
export const MIN_ROUTE_POINT_SPACING_METERS = 5;

export interface SportTypeMeta {
  id: SportType;
  label: string;
  met: number;
  defaultTitle: string;
  supportsGps: boolean;
}

export const SPORT_TYPE_LIST: SportTypeMeta[] = [
  { id: 'run', label: 'Lari', met: 9.8, defaultTitle: 'Sesi Lari', supportsGps: true },
  { id: 'walk', label: 'Jalan Kaki', met: 3.8, defaultTitle: 'Jalan Santai', supportsGps: true },
  { id: 'ride', label: 'Sepeda', met: 7.5, defaultTitle: 'Bersepeda', supportsGps: true },
  { id: 'workout', label: 'Workout', met: 6.0, defaultTitle: 'Latihan Workout', supportsGps: false },
];

export const SPORT_META: Record<SportType, SportTypeMeta> = {
  run: SPORT_TYPE_LIST[0],
  walk: SPORT_TYPE_LIST[1],
  ride: SPORT_TYPE_LIST[2],
  workout: SPORT_TYPE_LIST[3],
};

export function normalizeSportType(value: unknown): SportType {
  if (value === 'run' || value === 'walk' || value === 'ride' || value === 'workout') {
    return value;
  }
  return 'run';
}

export function getSportRouteAccentHex(theme: ThemeMode): string {
  if (theme === 'dark-coffee') return '#B88352';
  if (theme === 'christmas') return '#10B981';
  return '#C85A32';
}

/**
 * Haversine distance between two [lat, lng] coordinates in meters.
 */
export function haversineDistanceMeters(a: RoutePoint, b: RoutePoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

export function isValidRoutePoint(pt: unknown): pt is RoutePoint {
  return (
    Array.isArray(pt) &&
    pt.length >= 2 &&
    typeof pt[0] === 'number' &&
    typeof pt[1] === 'number' &&
    Number.isFinite(pt[0]) &&
    Number.isFinite(pt[1]) &&
    pt[0] >= -90 &&
    pt[0] <= 90 &&
    pt[1] >= -180 &&
    pt[1] <= 180
  );
}

export function sanitizeRoutePoints(raw: unknown): RoutePoint[] {
  if (!Array.isArray(raw)) return [];
  const valid: RoutePoint[] = [];
  for (const item of raw) {
    if (Array.isArray(item) && item.length >= 2) {
      const lat = Number(item[0]);
      const lng = Number(item[1]);
      if (isValidRoutePoint([lat, lng])) {
        valid.push([Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6]);
      }
    } else if (item && typeof item === 'object') {
      const obj = item as { lat?: unknown; lng?: unknown; lon?: unknown };
      const lat = Number(obj.lat);
      const lng = Number(obj.lng ?? obj.lon);
      if (isValidRoutePoint([lat, lng])) {
        valid.push([Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6]);
      }
    }
  }
  return valid;
}

/**
 * Append a coordinate only if it is at least minSpacingMeters from the last saved point.
 */
export function appendFilteredRoutePoint(
  existing: RoutePoint[],
  candidate: RoutePoint,
  minSpacingMeters = MIN_ROUTE_POINT_SPACING_METERS
): { points: RoutePoint[]; addedMeters: number } {
  const rounded: RoutePoint = [
    Math.round(candidate[0] * 1e6) / 1e6,
    Math.round(candidate[1] * 1e6) / 1e6,
  ];
  if (!isValidRoutePoint(rounded)) {
    return { points: existing, addedMeters: 0 };
  }
  if (existing.length === 0) {
    return { points: [rounded], addedMeters: 0 };
  }
  const last = existing[existing.length - 1];
  const distMeters = haversineDistanceMeters(last, rounded);
  if (distMeters >= minSpacingMeters) {
    return { points: [...existing, rounded], addedMeters: distMeters };
  }
  return { points: existing, addedMeters: 0 };
}

/**
 * Filter a full route array so stored points are spaced >= minSpacingMeters apart.
 */
export function filterRoutePoints(
  rawPoints: RoutePoint[],
  minSpacingMeters = MIN_ROUTE_POINT_SPACING_METERS
): RoutePoint[] {
  if (rawPoints.length === 0) return [];
  const filtered: RoutePoint[] = [];
  for (const pt of rawPoints) {
    const res = appendFilteredRoutePoint(filtered, pt, minSpacingMeters);
    if (res.points.length > filtered.length) {
      filtered.push(res.points[res.points.length - 1]);
    }
  }
  const lastRaw = rawPoints[rawPoints.length - 1];
  if (filtered.length > 0 && lastRaw) {
    const roundedLast: RoutePoint = [
      Math.round(lastRaw[0] * 1e6) / 1e6,
      Math.round(lastRaw[1] * 1e6) / 1e6,
    ];
    const lastKept = filtered[filtered.length - 1];
    if (
      isValidRoutePoint(roundedLast) &&
      (roundedLast[0] !== lastKept[0] || roundedLast[1] !== lastKept[1]) &&
      haversineDistanceMeters(lastKept, roundedLast) >= 2
    ) {
      filtered.push(roundedLast);
    }
  }
  return filtered;
}

export function computeRouteDistanceKm(points: RoutePoint[]): number {
  if (points.length < 2) return 0;
  let totalMeters = 0;
  for (let i = 1; i < points.length; i++) {
    totalMeters += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return Math.round((totalMeters / 1000) * 1000) / 1000;
}

export function computeAvgPaceMinPerKm(
  distanceKm: number,
  durationSeconds: number
): number | null {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0.001) return null;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return null;
  const pace = durationSeconds / 60 / distanceKm;
  if (!Number.isFinite(pace) || pace <= 0) return null;
  return Math.round(pace * 100) / 100;
}

export function formatPaceMinPerKm(
  pace: number | null | undefined,
  sportType?: SportType,
  distanceKm?: number
): string {
  if (sportType === 'workout' && (distanceKm ?? 0) <= 0) {
    return '—';
  }
  if (pace == null || !Number.isFinite(pace) || pace <= 0 || (distanceKm !== undefined && distanceKm <= 0)) {
    return '—';
  }
  const totalSec = Math.round(pace * 60);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return mins > 0 ? `${hrs}j ${mins}m` : `${hrs}j`;
  }
  if (mins > 0) {
    return secs > 0 ? `${mins}m ${secs}d` : `${mins}m`;
  }
  return `${secs}d`;
}

export function formatDistanceKm(distanceKm: number): string {
  const safe = Math.max(0, Number(distanceKm) || 0);
  if (safe === 0) return '0 km';
  return `${safe.toFixed(2)} km`;
}

/**
 * Retrieve the latest recorded body weight (kg) from Nutrition logs.
 * Falls back to 65 kg when no weight has been logged yet.
 */
export function resolveLatestUserWeightKg(nutritionLogs: DailyNutritionLog[]): number {
  const sorted = [...nutritionLogs].sort((a, b) => b.date.localeCompare(a.date));
  for (const log of sorted) {
    if (typeof log.weightKg === 'number' && Number.isFinite(log.weightKg) && log.weightKg > 0) {
      return log.weightKg;
    }
  }
  return DEFAULT_FALLBACK_WEIGHT_KG;
}

export function estimateSportCalories(
  sportType: SportType,
  durationSeconds: number,
  weightKg: number
): number {
  const safeWeight =
    Number.isFinite(weightKg) && weightKg > 0 ? weightKg : DEFAULT_FALLBACK_WEIGHT_KG;
  const hours = Math.max(0, Number(durationSeconds) || 0) / 3600;
  const met = SPORT_META[sportType].met;
  return Math.max(0, Math.round(met * safeWeight * hours));
}

export interface ParsedGpxResult {
  title: string;
  activityDate: string;
  startTime: string;
  durationSeconds: number;
  distanceKm: number;
  routePoints: RoutePoint[];
  rawPointCount: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatLocalTime(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * Parse a .GPX XML file on the client: reads <trkpt lat="..." lon="..."> (or <rtept>) and <time>,
 * filters points at >= 5 meters spacing, and computes total distance, duration, date, and start time.
 */
export function parseGpxContent(xmlText: string, fileName?: string): ParsedGpxResult {
  const trimmed = xmlText.trim();
  if (!trimmed) {
    throw new Error('File GPX kosong.');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Format XML file .gpx tidak valid atau rusak.');
  }

  let ptElements = Array.from(doc.getElementsByTagName('trkpt'));
  if (ptElements.length === 0) {
    ptElements = Array.from(doc.getElementsByTagName('rtept'));
  }

  const rawPoints: RoutePoint[] = [];
  const timestampsMs: number[] = [];

  for (const el of ptElements) {
    const lat = Number.parseFloat(el.getAttribute('lat') || '');
    const lon = Number.parseFloat(el.getAttribute('lon') || '');
    if (!isValidRoutePoint([lat, lon])) continue;
    rawPoints.push([lat, lon]);

    const timeEl = el.getElementsByTagName('time')[0];
    const timeText = timeEl?.textContent?.trim();
    if (timeText) {
      const parsedMs = Date.parse(timeText);
      if (Number.isFinite(parsedMs)) {
        timestampsMs.push(parsedMs);
      }
    }
  }

  if (rawPoints.length === 0) {
    throw new Error('Tidak ditemukan titik koordinat <trkpt> yang valid di dalam file .gpx.');
  }

  const filteredPoints = filterRoutePoints(rawPoints, MIN_ROUTE_POINT_SPACING_METERS);
  const distanceKm = computeRouteDistanceKm(filteredPoints);

  let durationSeconds = 0;
  if (timestampsMs.length >= 2) {
    const minMs = Math.min(...timestampsMs);
    const maxMs = Math.max(...timestampsMs);
    durationSeconds = Math.max(0, Math.round((maxMs - minMs) / 1000));
  }

  const firstDate = timestampsMs.length > 0 ? new Date(timestampsMs[0]) : new Date();
  const trkName = doc.querySelector('trk > name')?.textContent?.trim();
  const metaName = doc.querySelector('metadata > name')?.textContent?.trim();
  const cleanedFileName = fileName
    ? fileName.replace(/\.gpx$/i, '').replace(/[_-]+/g, ' ').trim()
    : '';
  const title = trkName || metaName || cleanedFileName || 'Rute Impor GPX';

  return {
    title,
    activityDate: formatLocalDate(firstDate),
    startTime: formatLocalTime(firstDate),
    durationSeconds,
    distanceKm,
    routePoints: filteredPoints,
    rawPointCount: rawPoints.length,
  };
}

export function getCurrentWeekBounds(referenceDate = new Date()): {
  startDate: string;
  endDate: string;
} {
  const local = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const day = local.getDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(local);
  monday.setDate(local.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  return {
    startDate: formatLocalDate(monday),
    endDate: formatLocalDate(sunday),
  };
}

export interface WeeklySportSummary {
  startDate: string;
  endDate: string;
  sessionCount: number;
  totalDistanceKm: number;
  totalDurationSeconds: number;
  totalCalories: number;
}

export function computeWeeklySportSummary(
  activities: SportActivity[],
  referenceDate = new Date()
): WeeklySportSummary {
  const { startDate, endDate } = getCurrentWeekBounds(referenceDate);
  const weekly = activities.filter(
    (act) => act.activityDate >= startDate && act.activityDate <= endDate
  );

  let totalDistanceKm = 0;
  let totalDurationSeconds = 0;
  let totalCalories = 0;

  for (const act of weekly) {
    totalDistanceKm += Number(act.distanceKm) || 0;
    totalDurationSeconds += Number(act.durationSeconds) || 0;
    totalCalories += Number(act.caloriesBurned) || 0;
  }

  return {
    startDate,
    endDate,
    sessionCount: weekly.length,
    totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
    totalDurationSeconds,
    totalCalories: Math.round(totalCalories),
  };
}

export interface SportPersonalBests {
  longestDistance: SportActivity | null;
  fastestPace: SportActivity | null;
  longestDuration: SportActivity | null;
}

export function computeSportPersonalBests(activities: SportActivity[]): SportPersonalBests {
  let longestDistance: SportActivity | null = null;
  let fastestPace: SportActivity | null = null;
  let longestDuration: SportActivity | null = null;

  for (const act of activities) {
    if (act.distanceKm > 0) {
      if (!longestDistance || act.distanceKm > longestDistance.distanceKm) {
        longestDistance = act;
      }
      const pace =
        act.avgPaceMinPerKm ?? computeAvgPaceMinPerKm(act.distanceKm, act.durationSeconds);
      if (pace != null && pace > 0) {
        const bestPace = fastestPace
          ? fastestPace.avgPaceMinPerKm ??
            computeAvgPaceMinPerKm(fastestPace.distanceKm, fastestPace.durationSeconds)
          : null;
        if (bestPace == null || pace < bestPace) {
          fastestPace = act;
        }
      }
    }

    if (act.durationSeconds > 0) {
      if (!longestDuration || act.durationSeconds > longestDuration.durationSeconds) {
        longestDuration = act;
      }
    }
  }

  return {
    longestDistance,
    fastestPace,
    longestDuration,
  };
}

export function buildCalendarEventPayloadForSport(
  activity: SportActivity
): Omit<CalendarEvent, 'id'> {
  const meta = SPORT_META[activity.sportType];
  const parts: string[] = [];
  if (activity.distanceKm > 0) {
    parts.push(`${activity.distanceKm.toFixed(2)} km`);
  }
  parts.push(formatDurationCompact(activity.durationSeconds));
  if (activity.caloriesBurned > 0) {
    parts.push(`${activity.caloriesBurned} kcal`);
  }

  return {
    title: `${meta.label}: ${activity.title}`,
    date: activity.activityDate,
    time: activity.startTime || undefined,
    category: 'personal',
    description: parts.join(' · '),
    relatedId: activity.id,
    isCompleted: true,
  };
}

export function formatIndonesianShortDate(dateStr: string): string {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const [y, m, d] = parts;
  return `${d} ${months[(m - 1) % 12] || ''} ${y}`;
}
