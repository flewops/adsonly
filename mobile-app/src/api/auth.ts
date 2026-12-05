import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { useSyncExternalStore } from 'react';
import { KEYCLOAK, LIVE } from './config';

WebBrowser.maybeCompleteAuthSession();

export interface Me {
  id: string;
  email: string;
  name: string;
  role: 'advertiser' | 'owner' | 'admin';
  roles: string[];
  emailVerified: boolean;
  phoneVerified: boolean;
  phone?: string;
  accountType: 'advertiser' | 'owner' | null;
  onboarded: boolean;
  phoneRequired: boolean;
  companyName?: string;
}
export interface AuthState {
  ready: boolean;
  authenticated: boolean;
  me?: Me;
}

interface Saved {
  access: string;
  refresh?: string;
  /** Epoch ms when the access token stops being good. */
  expiresAt: number;
}

const KEY = 'adsonly.session';
let tokens: Saved | undefined;
let state: AuthState = { ready: !LIVE, authenticated: false };
const listeners = new Set<() => void>();
const set = (next: AuthState) => {
  state = next;
  listeners.forEach((l) => l());
};

export const useAuth = (): AuthState =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    () => state,
  );
export const getAuth = (): AuthState => state;
export const setMe = (me: Me | undefined) => set({ ...state, me });

const redirectUri = () => AuthSession.makeRedirectUri({ scheme: 'adsonly', path: 'auth' });

const keep = async (t: AuthSession.TokenResponse) => {
  tokens = { access: t.accessToken, refresh: t.refreshToken ?? tokens?.refresh, expiresAt: Date.now() + (t.expiresIn ?? 300) * 1000 };
  await SecureStore.setItemAsync(KEY, JSON.stringify(tokens)).catch(() => {});
};
const forget = async () => {
  tokens = undefined;
  await SecureStore.deleteItemAsync(KEY).catch(() => {});
};

/** Reads the saved session. A phone that signed in before is recognised without asking again. */
export async function initAuth(): Promise<void> {
  if (!LIVE) return;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (raw) tokens = JSON.parse(raw) as Saved;
  } catch {
    tokens = undefined;
  }
  set({ ready: true, authenticated: !!tokens });
}

/** A token that is good for at least half a minute, or undefined when signed out. */
export async function getToken(): Promise<string | undefined> {
  if (!tokens) return undefined;
  if (tokens.expiresAt - 30_000 > Date.now()) return tokens.access;
  if (!tokens.refresh) {
    await forget();
    set({ ...state, authenticated: false, me: undefined });
    return undefined;
  }
  try {
    await keep(await AuthSession.refreshAsync({ clientId: KEYCLOAK.clientId, refreshToken: tokens.refresh }, KEYCLOAK.endpoints));
    return tokens?.access;
  } catch {
    await forget();
    set({ ...state, authenticated: false, me: undefined });
    return undefined;
  }
}

/** Opens the sign-in page in the system browser and comes back with a session. Returns whether the person signed in. */
async function prompt(create: boolean): Promise<boolean> {
  const request = new AuthSession.AuthRequest({
    clientId: KEYCLOAK.clientId,
    redirectUri: redirectUri(),
    scopes: ['openid', 'profile', 'email'],
    usePKCE: true,
    extraParams: create ? { prompt: 'create' } : {},
  });
  const res = await request.promptAsync(KEYCLOAK.endpoints);
  if (res.type !== 'success') return false;
  const t = await AuthSession.exchangeCodeAsync(
    { clientId: KEYCLOAK.clientId, code: res.params.code, redirectUri: redirectUri(), extraParams: { code_verifier: request.codeVerifier ?? '' } },
    KEYCLOAK.endpoints,
  );
  await keep(t);
  set({ ...state, ready: true, authenticated: true });
  return true;
}
export const login = () => prompt(false);
export const register = () => prompt(true);

export async function logout(): Promise<void> {
  const hint = tokens?.refresh;
  await forget();
  set({ ready: true, authenticated: false });
  // Ends the session on the sign-in service too, so the next sign-in asks for a password again.
  if (hint) {
    try {
      await fetch(KEYCLOAK.endpoints.endSessionEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `client_id=${encodeURIComponent(KEYCLOAK.clientId)}&refresh_token=${encodeURIComponent(hint)}` });
    } catch {
      /* the phone is signed out either way */
    }
  }
}
