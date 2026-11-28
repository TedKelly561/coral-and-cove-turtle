import { WeatherMood } from '../types/game';

/** Progress kept in this browser so a reload or a closed tab never loses the journey. */
export interface LocalSave {
  version: 1;
  savedAt: string;
  collectibles: { id: string; by?: 'mom' | 'baby' | 'both' }[];
  landmarkIds: string[];
  wildlife: { id: string; befriended: boolean }[];
  seaweedEaten: number;
  dayTimeHours: number;
  weatherMood: WeatherMood;
  momPosition?: [number, number, number];
  babyPosition?: [number, number, number];
  completionCelebrated: boolean;
  /**
   * How many things there were to find when the celebration was last shown. When the game
   * gains new things to find, the total rises above this and the celebration can play
   * again. Missing in saves from before this field existed.
   */
  celebratedTotal?: number;
}

const KEY = 'coral-and-cove:save:v1';

const isPosition = (value: unknown): value is [number, number, number] =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n));

const WEATHER_MOODS: readonly string[] = [
  'sunlit_calm',
  'gentle_rain',
  'misty_morning',
  'gentle_currents',
  'golden_shimmer',
];

/**
 * Turns whatever was read from storage into a save the game can trust, or null when it is
 * not a save at all. A damaged or half-written entry loses only its damaged parts; it must
 * never stop the game from starting.
 */
export function sanitizeSave(input: unknown): LocalSave | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  if (raw.version !== 1 || !Array.isArray(raw.collectibles)) return null;

  const collectibles: LocalSave['collectibles'] = [];
  for (const entry of raw.collectibles as unknown[]) {
    const e = entry as { id?: unknown; by?: unknown } | null;
    if (!e || typeof e.id !== 'string') continue;
    const by = e.by === 'mom' || e.by === 'baby' || e.by === 'both' ? e.by : undefined;
    collectibles.push(by ? { id: e.id, by } : { id: e.id });
  }

  const landmarkIds = Array.isArray(raw.landmarkIds)
    ? (raw.landmarkIds as unknown[]).filter((id): id is string => typeof id === 'string')
    : [];

  const wildlife: LocalSave['wildlife'] = [];
  if (Array.isArray(raw.wildlife)) {
    for (const entry of raw.wildlife as unknown[]) {
      const e = entry as { id?: unknown; befriended?: unknown } | null;
      if (!e || typeof e.id !== 'string') continue;
      wildlife.push({ id: e.id, befriended: e.befriended === true });
    }
  }

  const finite = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const hasPositions = isPosition(raw.momPosition) && isPosition(raw.babyPosition);
  const celebratedTotal = finite(raw.celebratedTotal, -1);

  return {
    version: 1,
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
    collectibles,
    landmarkIds,
    wildlife,
    seaweedEaten: Math.max(0, Math.floor(finite(raw.seaweedEaten, 0))),
    dayTimeHours: Math.min(23.9, Math.max(0, finite(raw.dayTimeHours, 10.5))),
    weatherMood: (WEATHER_MOODS.includes(raw.weatherMood as string)
      ? raw.weatherMood
      : 'sunlit_calm') as WeatherMood,
    ...(hasPositions
      ? {
          momPosition: raw.momPosition as [number, number, number],
          babyPosition: raw.babyPosition as [number, number, number],
        }
      : {}),
    completionCelebrated: raw.completionCelebrated === true,
    ...(celebratedTotal >= 0 ? { celebratedTotal } : {}),
  };
}

export function loadLocalSave(): LocalSave | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    return sanitizeSave(JSON.parse(raw));
  } catch {
    // Private browsing, blocked storage or a damaged entry: start fresh.
    return null;
  }
}

export function writeLocalSave(save: LocalSave): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Storage unavailable or full. The game keeps running; this session just is not saved.
  }
}

export function clearLocalSave(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

export function hasProgress(save: LocalSave | null): boolean {
  return Boolean(
    save && (save.collectibles.length || save.landmarkIds.length || save.wildlife.length)
  );
}
