import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { SCHEMA_VERSION } from '../config/product';
import { advanceBy, advanceToNextEvent, DomainError } from '../domain/engine';
import type { Campaign, World } from '../domain/types';

export interface StoreState {
  world: World;
  /** demo-clock speed: 0 = paused, otherwise demo seconds per real second */
  speed: number;
  failNextAuth: boolean;
}

export type ActResult<T = undefined> = { ok: true; value: T } | { ok: false; error: string; code: string };

const KEY = 'adsonly.state';

/** One instance holds the simulated world. The app uses a persisted one; capture/hero/demo scenes use in-memory ones. */
export class Store {
  private state: StoreState;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private lastTick = 0;

  constructor(
    initial: World,
    private opts: { persist: boolean; seed?: () => World } = { persist: false },
  ) {
    this.state = { world: initial, speed: 0, failNextAuth: false };
  }

  static load(seed: () => World): Store {
    let world: World | undefined;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { v: number; world: World };
        if (parsed.v === SCHEMA_VERSION && parsed.world?.campaigns) world = parsed.world;
      }
    } catch {
      /* storage can be blocked or corrupt: fall back to the seed */
    }
    return new Store(world ?? seed(), { persist: true, seed });
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = (): StoreState => this.state;

  private set(next: StoreState) {
    this.state = next;
    if (this.opts.persist) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ v: SCHEMA_VERSION, world: next.world }));
      } catch {
        /* persistence is a convenience only */
      }
    }
    this.listeners.forEach((l) => l());
  }

  /** Run a domain action. Domain errors come back as data so screens can show them in place. */
  act<T = undefined>(fn: (w: World) => World | { world: World; value: T }): ActResult<T> {
    try {
      const r = fn(this.state.world);
      const isPair = (x: unknown): x is { world: World; value: T } => typeof x === 'object' && x !== null && 'world' in x && 'value' in x;
      const world = isPair(r) ? r.world : (r as World);
      this.set({ ...this.state, world });
      return { ok: true, value: (isPair(r) ? r.value : undefined) as T };
    } catch (e) {
      if (e instanceof DomainError) return { ok: false, error: e.message, code: e.code };
      throw e;
    }
  }

  /** With the API on, the campaigns here are a copy of what the server holds. */
  setCampaigns(list: Campaign[]) {
    const campaigns: Record<string, Campaign> = {};
    for (const c of list) campaigns[c.id] = c;
    this.set({ ...this.state, world: { ...this.state.world, now: Date.now(), campaigns, order: list.map((c) => c.id) } });
  }
  setCampaign(c: Campaign) {
    const w = this.state.world;
    this.set({ ...this.state, world: { ...w, now: Date.now(), campaigns: { ...w.campaigns, [c.id]: c }, order: w.order.includes(c.id) ? w.order : [c.id, ...w.order] } });
  }
  removeCampaign(id: string) {
    const w = this.state.world;
    const { [id]: _gone, ...rest } = w.campaigns;
    this.set({ ...this.state, world: { ...w, campaigns: rest, order: w.order.filter((x) => x !== id) } });
  }
  /** The clock the screens read is the real one. */
  touchNow() {
    this.set({ ...this.state, world: { ...this.state.world, now: Date.now() } });
  }

  replaceWorld(world: World) {
    this.set({ ...this.state, world });
  }

  setSpeed(speed: number) {
    this.set({ ...this.state, speed });
    this.restartTimer();
  }
  setFailNextAuth(v: boolean) {
    this.set({ ...this.state, failNextAuth: v });
  }
  jump(ms: number) {
    this.set({ ...this.state, world: advanceBy(this.state.world, ms) });
  }
  nextEvent() {
    this.set({ ...this.state, world: advanceToNextEvent(this.state.world) });
  }
  reset() {
    if (this.opts.seed) this.set({ world: this.opts.seed(), speed: 0, failNextAuth: false });
    this.restartTimer();
  }

  private restartTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    if (this.state.speed <= 0) return;
    this.lastTick = performance.now();
    this.timer = setInterval(() => {
      const t = performance.now();
      const dt = (t - this.lastTick) * this.state.speed;
      this.lastTick = t;
      this.set({ ...this.state, world: advanceBy(this.state.world, dt) });
    }, 250);
  }
  dispose() {
    if (this.timer) clearInterval(this.timer);
  }
}

const Ctx = createContext<Store | null>(null);
export const StoreProvider = ({ store, children }: { store: Store; children: ReactNode }) => <Ctx.Provider value={store}>{children}</Ctx.Provider>;

export const useStore = (): Store => {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
};
export const useStoreState = (): StoreState => {
  const s = useStore();
  return useSyncExternalStore(s.subscribe, s.getSnapshot);
};
export const useWorld = (): World => useStoreState().world;
export const useNow = (): number => useStoreState().world.now;
