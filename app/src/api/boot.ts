import { createWorld } from '../domain/engine';
import type { Board, Campaign } from '../domain/types';
import { replaceBoards } from '../data/boards';
import { resetBoardOrder } from '../data/boardImages';
import { refreshLiveBoards } from '../domain/listing';
import { seedWorld } from '../sim/scenarios';
import { hydrateShortlist, setShortlistSync } from '../sim/shortlist';
import { Store } from '../sim/store';
import { getAuth, initAuth, setMe, type Me } from './auth';
import { del, get, put } from './client';
import { LIVE } from './config';

interface ApiMe {
  id: string;
  email: string;
  role: Me['role'];
  roles: string[];
  firstName: string;
  lastName: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  phone?: string | null;
  accountType?: 'advertiser' | 'owner' | null;
  onboarded?: boolean;
  phoneRequired?: boolean;
  companyName?: string | null;
}
export const toMe = (u: ApiMe): Me => ({ id: u.id, email: u.email, name: `${u.firstName} ${u.lastName}`.trim() || u.email, role: u.role, roles: u.roles, emailVerified: u.emailVerified, phoneVerified: u.phoneVerified, phone: u.phone ?? undefined, accountType: u.accountType ?? null, onboarded: u.onboarded ?? true, phoneRequired: !!u.phoneRequired, companyName: u.companyName ?? undefined });

let store: Store | undefined;
export const liveStore = (): Store | undefined => store;

/** Loads the listings from the API into the shared board arrays. Returns false when it could not. */
export async function loadBoards(): Promise<boolean> {
  try {
    const r = await get<{ boards: Board[] }>('/boards?limit=200&availability=true', { auth: false });
    replaceBoards(r.boards);
    refreshLiveBoards();
    resetBoardOrder();
    return true;
  } catch (e) {
    console.warn('Could not load boards from the API; showing the built-in listings.', e);
    return false;
  }
}

export async function loadAccount(s: Store): Promise<void> {
  if (!getAuth().authenticated) return;
  try {
    setMe(toMe(await get<ApiMe>('/users/me')));
    const [c, saved] = await Promise.all([get<{ campaigns: Campaign[] }>('/campaigns'), get<{ boardIds: string[] }>('/users/me/saved')]);
    s.setCampaigns(c.campaigns);
    hydrateShortlist(saved.boardIds);
  } catch (e) {
    console.warn('Could not load the account.', e);
  }
}

/** Starts everything the screens stand on: sign-in, listings, the account's campaigns and saved boards. */
export async function boot(): Promise<Store> {
  if (!LIVE) return Store.load(seedWorld);
  store = new Store(createWorld(Date.now()), { persist: false });
  await Promise.all([initAuth(), loadBoards()]);
  setShortlistSync((id, saved) => {
    if (!getAuth().authenticated) return;
    void (saved ? put(`/users/me/saved/${id}`) : del(`/users/me/saved/${id}`)).catch(() => {});
  });
  await loadAccount(store);
  // Things happen on their own (owners answer, the clock runs): look again every half minute, and when the tab returns.
  const refresh = () => (getAuth().authenticated ? void loadAccount(store!) : store!.touchNow());
  setInterval(refresh, 30_000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());
  return store;
}
