import Keycloak from 'keycloak-js';
import { useSyncExternalStore } from 'react';
import { KEYCLOAK, LIVE } from './config';

export interface Me {
  id: string;
  email: string;
  name: string;
  /** The side they are acting as. */
  role: 'advertiser' | 'owner' | 'admin';
  roles: string[];
  emailVerified: boolean;
  phoneVerified: boolean;
  phone?: string;
  /** Chosen once, at the start, and never changed. Null until chosen. */
  accountType: 'advertiser' | 'owner' | null;
  onboarded: boolean;
  /** The deployment wants a confirmed mobile number before anything else. */
  phoneRequired: boolean;
  companyName?: string;
}

export interface AuthState {
  ready: boolean;
  authenticated: boolean;
  me?: Me;
}

let kc: Keycloak | undefined;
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
      return () => listeners.delete(f);
    },
    () => state,
  );
export const getAuth = (): AuthState => state;

/** Starts sign-in checks. A person already signed in to Keycloak is recognised without leaving the page. */
export async function initAuth(): Promise<void> {
  if (!LIVE) return;
  kc = new Keycloak(KEYCLOAK);
  try {
    const authenticated = await kc.init({
      onLoad: 'check-sso',
      pkceMethod: 'S256',
      silentCheckSsoRedirectUri: `${location.origin}${import.meta.env.BASE_URL}silent-check-sso.html`,
      checkLoginIframe: false,
    });
    set({ ready: true, authenticated });
  } catch {
    // The sign-in service is down: the public pages still work.
    set({ ready: true, authenticated: false });
  }
}

/** A token that is good for at least half a minute, or undefined when signed out. */
export async function getToken(): Promise<string | undefined> {
  if (!kc?.authenticated) return undefined;
  try {
    await kc.updateToken(30);
  } catch {
    set({ ...state, authenticated: false, me: undefined });
    return undefined;
  }
  return kc.token;
}

/** After the account gains the owner side, the token must be renewed to carry it. */
export async function refreshNow(): Promise<void> {
  try {
    await kc?.updateToken(-1);
  } catch {
    /* the next call finds out */
  }
}

export const setMe = (me: Me | undefined) => set({ ...state, me });
export const login = (redirect = location.href): Promise<void> | undefined => kc?.login({ redirectUri: redirect });
export const register = (redirect = location.href): Promise<void> | undefined => kc?.register({ redirectUri: redirect });
export const logout = (): Promise<void> | undefined => kc?.logout({ redirectUri: location.origin });
export const accountUrl = (): string | undefined => kc?.createAccountUrl();
