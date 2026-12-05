import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { SCHEMA_VERSION } from './core/config/product';
import { DomainError } from './core/domain/engine';
import type { World } from './core/domain/types';
import { seedWorld } from './core/sim/scenarios';
import type { Campaign } from './core/domain/types';

/**
 * The simulated world, the same engine as the web product, kept on the phone. It is loaded once at start (the splash waits for it)
 * and saved a moment after every change. Nothing leaves the device.
 */
const KEY = 'adsonly.world';
let world: World = seedWorld();
let loaded = false;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

const emit = () => listeners.forEach((l) => l());
/** With the API on, the server owns the campaigns: the phone only mirrors them and saves nothing of its own. */
let live = false;
const save = () => {
  if (live) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void AsyncStorage.setItem(KEY, JSON.stringify({ v: SCHEMA_VERSION, world })).catch(() => {}), 250);
};

export function startLive() {
  live = true;
  world = { now: Date.now(), seq: 0, campaigns: {}, order: [], audit: [] };
  loaded = true;
  emit();
}
export function setCampaigns(list: Campaign[]) {
  const campaigns: Record<string, Campaign> = {};
  for (const c of list) campaigns[c.id] = c;
  world = { ...world, now: Date.now(), campaigns, order: list.map((c) => c.id) };
  emit();
}
export function setCampaign(c: Campaign) {
  world = { ...world, now: Date.now(), campaigns: { ...world.campaigns, [c.id]: c }, order: world.order.includes(c.id) ? world.order : [c.id, ...world.order] };
  emit();
}
export function removeCampaign(id: string) {
  const { [id]: _gone, ...rest } = world.campaigns;
  world = { ...world, campaigns: rest, order: world.order.filter((x) => x !== id) };
  emit();
}
/** The clock the screens read is the real one. */
export function touchNow() {
  world = { ...world, now: Date.now() };
  emit();
}

export async function loadWorld(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { v: number; world: World };
      if (parsed.v === SCHEMA_VERSION && parsed.world?.campaigns) world = parsed.world;
    }
  } catch {
    /* a corrupt save falls back to the seed */
  }
  loaded = true;
  emit();
}
export const isLoaded = () => loaded;

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const useWorld = (): World => useSyncExternalStore(subscribe, () => world);
export const useNow = (): number => useSyncExternalStore(subscribe, () => world.now);
export const getWorld = (): World => world;

export type ActResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Run a domain action. A refusal from the engine comes back as data so a screen can say it in place. */
export function act<T = undefined>(fn: (w: World) => World | { world: World; value: T }): ActResult<T> {
  try {
    const out = fn(world);
    const pair = typeof out === 'object' && out !== null && 'world' in out && 'value' in out;
    world = pair ? (out as { world: World }).world : (out as World);
    save();
    emit();
    return { ok: true, value: (pair ? (out as { value: T }).value : undefined) as T };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: e.message };
    throw e;
  }
}

export function resetWorld() {
  world = seedWorld();
  save();
  emit();
}

// ---- saved boards ----
const SAVED = 'adsonly.saved';
let saved: string[] = [];
const savedListeners = new Set<() => void>();
export async function loadSaved() {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(SAVED)) ?? '[]');
    if (Array.isArray(v)) saved = v.filter((x) => typeof x === 'string');
  } catch {
    /* start empty */
  }
  savedListeners.forEach((l) => l());
}
export const useSaved = (): string[] =>
  useSyncExternalStore(
    (f) => {
      savedListeners.add(f);
      return () => {
        savedListeners.delete(f);
      };
    },
    () => saved,
  );
let savedSync: ((id: string, saved: boolean) => void) | undefined;
export const setSavedSync = (fn: typeof savedSync) => {
  savedSync = fn;
};
/** The account's saved boards, from the server. */
export function hydrateSaved(ids: string[]) {
  saved = ids;
  savedListeners.forEach((l) => l());
}
export function toggleSaved(id: string) {
  saved = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
  void AsyncStorage.setItem(SAVED, JSON.stringify(saved));
  savedSync?.(id, saved.includes(id));
  savedListeners.forEach((l) => l());
}
