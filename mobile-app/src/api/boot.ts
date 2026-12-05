import { AppState } from 'react-native';
import { replaceBoards } from '../core/data/boards';
import { refreshLiveBoards } from '../core/domain/listing';
import type { Board, Campaign } from '../core/domain/types';
import { resetBoardOrder } from '../photos';
import { hydrateSaved, loadSaved, loadWorld, setCampaigns, setSavedSync, startLive, touchNow } from '../store';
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
const toMe = (u: ApiMe): Me => ({ id: u.id, email: u.email, name: `${u.firstName} ${u.lastName}`.trim() || u.email, role: u.role, roles: u.roles, emailVerified: u.emailVerified, phoneVerified: u.phoneVerified, phone: u.phone ?? undefined, accountType: u.accountType ?? null, onboarded: u.onboarded ?? true, phoneRequired: !!u.phoneRequired, companyName: u.companyName ?? undefined });

/** Loads the listings from the API into the shared board arrays. When it cannot, the built-in listings stay. */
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

/** The signed-in person's profile, campaigns and saved boards. */
export async function loadAccount(): Promise<void> {
  if (!getAuth().authenticated) {
    setCampaigns([]);
    return;
  }
  try {
    setMe(toMe(await get<ApiMe>('/users/me')));
    const [c, saved] = await Promise.all([get<{ campaigns: Campaign[] }>('/campaigns'), get<{ boardIds: string[] }>('/users/me/saved')]);
    setCampaigns(c.campaigns);
    hydrateSaved(saved.boardIds);
  } catch (e) {
    console.warn('Could not load the account.', e);
  }
}

/** Starts everything the screens stand on. With the API off this is the old local start. */
export async function boot(): Promise<void> {
  if (!LIVE) {
    await Promise.all([loadWorld(), loadSaved()]);
    return;
  }
  startLive();
  await Promise.all([initAuth(), loadBoards()]);
  setSavedSync((id, saved) => {
    if (!getAuth().authenticated) return;
    void (saved ? put(`/users/me/saved/${id}`) : del(`/users/me/saved/${id}`)).catch(() => {});
  });
  await loadAccount();
  // Things happen on their own (owners answer, the clock runs): look again every half minute, and when the app returns.
  const refresh = () => (getAuth().authenticated ? void loadAccount() : touchNow());
  setInterval(refresh, 30_000);
  AppState.addEventListener('change', (s) => s === 'active' && refresh());
}
