import { useCallback } from 'react';
import { liveStore, loadAccount } from './boot';
import { accountUrl, login, logout, refreshNow, register, useAuth } from './auth';
import { put } from './client';
import { LIVE } from './config';

/** Who is signed in, and the ways to sign in, out and switch between the advertiser and owner sides. */
export function useAccount() {
  const auth = useAuth();
  const switchTo = useCallback(
    async (role: 'advertiser' | 'owner'): Promise<string | undefined> => {
      if (!LIVE) return undefined;
      if (!auth.authenticated) {
        void login();
        return 'Sign in first.';
      }
      try {
        await put('/users/me/role', { role });
        await refreshNow(); // the new token carries the new side
        const s = liveStore();
        if (s) await loadAccount(s);
        return undefined;
      } catch (e) {
        return e instanceof Error ? e.message : 'Could not switch. Try again.';
      }
    },
    [auth.authenticated],
  );
  return {
    live: LIVE,
    ready: auth.ready,
    signedIn: auth.authenticated,
    me: auth.me,
    signIn: () => void login(),
    signUp: () => void register(),
    signOut: () => void logout(),
    manageUrl: auth.authenticated ? accountUrl() : undefined,
    switchTo,
    isOwner: auth.me?.accountType === 'owner',
    isAdvertiser: auth.me?.accountType === 'advertiser',
    needsOnboarding: !!auth.me && !auth.me.onboarded,
    needsPhone: !!auth.me && auth.me.onboarded && auth.me.phoneRequired && !auth.me.phoneVerified,
  };
}
