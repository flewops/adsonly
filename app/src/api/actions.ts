import { useMemo } from 'react';
import {
  acceptProposedDates,
  authorise,
  cancelCampaign,
  cancelPlacement,
  confirmDelivery,
  createCampaign,
  dropPlacement,
  removeDraftPlacement,
  renameCampaign,
  reserveSlot,
  sendEnquiry,
  submitArtwork,
  raiseDispute,
  swapPlacement,
  type DraftInput,
} from '../domain/engine';
import type { Campaign, DisputeReason } from '../domain/types';
import { useStore, type ActResult, type Store } from '../sim/store';
import { getAuth, login } from './auth';
import { ApiError, api, post, del, upload } from './client';
import { LIVE } from './config';
import { payWithRazorpay, type RazorpayCheckout } from './razorpay';

type R<T = undefined> = Promise<ActResult<T>>;
type View = Campaign | { deleted: true };

const fail = (e: unknown): ActResult<never> =>
  e instanceof ApiError ? { ok: false, error: e.message, code: e.code } : { ok: false, error: 'Something went wrong. Try again.', code: 'ERROR' };

/**
 * Everything a person can do to a campaign. With the API on, each call goes to the server and the screens show what it
 * says back; with it off, the same call runs on the built-in simulation, so a screen does not care which one it has.
 */
export function makeActions(store: Store) {
  /** Sends a call that changes one campaign, then shows the campaign the server returns. */
  const call = async <T = undefined>(id: string, run: () => Promise<View & { notice?: string }>, value?: T): R<T> => {
    if (!getAuth().authenticated) {
      void login();
      return { ok: false, error: 'Sign in to continue. Taking you there now.', code: 'SIGN_IN' };
    }
    try {
      const v = await run();
      if ('deleted' in v) store.removeCampaign(id);
      else store.setCampaign(v);
      return { ok: true, value: value as T };
    } catch (e) {
      return fail(e);
    }
  };
  const sim = <T = undefined>(fn: Parameters<Store['act']>[0]): R<T> => Promise.resolve(store.act(fn) as ActResult<T>);
  const base = (cid: string) => `/campaigns/${cid}`;
  const item = (d: DraftInput) => ({ boardId: d.boardId, start: d.start, periods: d.periods, periodDays: d.periodDays, services: d.services });

  return {
    async createCampaign(input: { name: string; drafts: DraftInput[]; multi?: boolean }): R<string> {
      if (!LIVE) return sim<string>((w) => { const r = createCampaign(w, input); return { world: r.world, value: r.id }; });
      if (!getAuth().authenticated) {
        void login();
        return { ok: false, error: 'Sign in to continue. Taking you there now.', code: 'SIGN_IN' };
      }
      try {
        const c = await post<Campaign>('/campaigns', { name: input.name, multi: !!input.multi, items: input.drafts.map(item) });
        store.setCampaign(c);
        return { ok: true, value: c.id };
      } catch (e) {
        return fail(e);
      }
    },
    reserve: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/reserve`)) : sim((w) => reserveSlot(w, pid))),
    enquiry: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/enquiry`)) : sim((w) => sendEnquiry(w, pid))),
    /** Holds the money. With Razorpay the payment window opens first; Stripe's card form is not built here. */
    async authorise(cid: string, opts?: { fail?: boolean }): R {
      if (!LIVE) return sim((w) => authorise(w, cid, opts));
      return call(cid, async () => {
        const r = await post<Campaign & { clientSecret?: string; checkout?: RazorpayCheckout }>(`${base(cid)}/authorise`);
        if (r.clientSecret) throw new ApiError('Card payments with Stripe need the card form, which this app does not have yet.', 501, 'CARD_FORM');
        if (!r.checkout) return r;
        try {
          await payWithRazorpay(r.checkout, 'Billboard booking');
        } catch (e) {
          throw new ApiError(e instanceof Error ? e.message : 'The payment did not go through.', 402, 'PAYMENT');
        }
        // Razorpay tells the server the hold exists; look until the campaign shows it.
        for (let i = 0; i < 20; i++) {
          const c = await api<Campaign>('GET', base(cid));
          if (c.payment.state !== 'NONE') return c;
          await new Promise((res) => setTimeout(res, 1500));
        }
        throw new ApiError('Your payment is authorised but is still being confirmed. Check the campaign in a minute.', 202, 'PENDING');
      });
    },
    removeDraft: (cid: string, pid: string): R => (LIVE ? call(cid, () => del<View>(`${base(cid)}/placements/${pid}`)) : sim((w) => removeDraftPlacement(w, pid))),
    cancelCampaign: (cid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/cancel`)) : sim((w) => cancelCampaign(w, cid))),
    cancelPlacement: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/cancel`)) : sim((w) => cancelPlacement(w, cid, pid))),
    drop: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/drop`)) : sim((w) => dropPlacement(w, cid, pid))),
    acceptDates: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/accept-dates`)) : sim((w) => acceptProposedDates(w, cid, pid))),
    swap: (cid: string, pid: string, boardId: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/swap`, { boardId })) : sim((w) => swapPlacement(w, cid, pid, boardId))),
    rename: (cid: string, name: string): R => (LIVE ? call(cid, () => patchName(cid, name)) : sim((w) => renameCampaign(w, cid, name))),
    /** The advertiser's artwork file for one board. */
    artwork(cid: string, pid: string, file?: File): R {
      if (!LIVE) return sim((w) => submitArtwork(w, pid, file?.name));
      if (!file) return Promise.resolve({ ok: false, error: 'Choose the artwork file first.', code: 'NO_FILE' });
      const form = new FormData();
      form.append('file', file);
      return call(cid, () => upload<Campaign>(`${base(cid)}/placements/${pid}/artwork`, form));
    },
    confirmDelivery: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/confirm-delivery`)) : sim((w) => confirmDelivery(w, pid))),
    dispute: (cid: string, pid: string, reason: DisputeReason, description: string): R =>
      LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/dispute`, { reason, description })) : sim((w) => raiseDispute(w, pid, reason, description)),
  };
}

const patchName = (cid: string, name: string): Promise<Campaign> => api<Campaign>('PATCH', `/campaigns/${cid}`, { name });

export type Actions = ReturnType<typeof makeActions>;
/** The actions for the store the app runs on. */
export const useActions = (): Actions => {
  const store = useStore();
  return useMemo(() => makeActions(store), [store]);
};
