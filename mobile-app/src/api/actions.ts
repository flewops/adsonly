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
} from '../core/domain/engine';
import type { Campaign, DisputeReason } from '../core/domain/types';
import { act, removeCampaign, setCampaign, type ActResult } from '../store';
import { getAuth, login } from './auth';
import * as WebBrowser from 'expo-web-browser';
import { ApiError, del, get, patch, post, upload } from './client';
import { API_URL, LIVE } from './config';
import { loadAccount } from './boot';

type R<T = undefined> = Promise<ActResult<T>>;
type View = Campaign | { deleted: true };

const fail = (e: unknown): ActResult<never> => (e instanceof ApiError ? { ok: false, error: e.message } : { ok: false, error: 'Something went wrong. Try again.' });
const SIGN_IN: ActResult<never> = { ok: false, error: 'Sign in to continue. Open Profile and choose Sign in.' };
const sim = <T = undefined>(fn: Parameters<typeof act>[0]): R<T> => Promise.resolve(act(fn) as ActResult<T>);
const base = (cid: string) => `/campaigns/${cid}`;
const item = (d: DraftInput) => ({ boardId: d.boardId, start: d.start, periods: d.periods, periodDays: d.periodDays, services: d.services });

/** Sends a call that changes one campaign, then shows the campaign the server returns. */
async function call<T = undefined>(id: string, run: () => Promise<View>): R<T> {
  if (!getAuth().authenticated) return SIGN_IN;
  try {
    const v = await run();
    if ('deleted' in v) removeCampaign(id);
    else setCampaign(v);
    return { ok: true, value: undefined as T };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Everything a person can do to a campaign. With the API on, each call goes to the server and the screens show what it
 * says back; with it off, the same call runs on the built-in simulation, so a screen does not care which one it has.
 */
export const actions = {
  async createCampaign(input: { name: string; drafts: DraftInput[]; multi?: boolean }): R<string> {
    if (!LIVE) return sim<string>((w) => { const r = createCampaign(w, input); return { world: r.world, value: r.id }; });
    if (!getAuth().authenticated) return SIGN_IN;
    try {
      const c = await post<Campaign>('/campaigns', { name: input.name, multi: !!input.multi, items: input.drafts.map(item) });
      setCampaign(c);
      return { ok: true, value: c.id };
    } catch (e) {
      return fail(e);
    }
  },
  reserve: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/reserve`)) : sim((w) => reserveSlot(w, pid))),
  enquiry: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/enquiry`)) : sim((w) => sendEnquiry(w, pid))),
  /** Holds the money. With Razorpay the payment page opens first; Stripe's card form is not built here. */
  async authorise(cid: string): R {
    if (!LIVE) return sim((w) => authorise(w, cid));
    return call(cid, async () => {
      const r = await post<Campaign & { clientSecret?: string; checkout?: { orderId: string } }>(`${base(cid)}/authorise`);
      if (r.clientSecret) throw new ApiError('Card payments with Stripe need the card form, which this app does not have yet.', 501, 'CARD_FORM');
      if (!r.checkout) return r;
      // Razorpay's window runs on a page of ours in the system browser, which sends the phone back with the outcome.
      const out = await WebBrowser.openAuthSessionAsync(`${API_URL}/api/v1/pay/razorpay?order=${encodeURIComponent(r.checkout.orderId)}`, 'adsonly://pay');
      if (out.type !== 'success' || !out.url.includes('status=paid')) throw new ApiError(out.type === 'success' && out.url.includes('status=failed') ? 'The payment did not go through. Nothing was charged.' : 'Payment was not completed. Nothing was charged.', 402, 'PAYMENT');
      // Razorpay tells the server the hold exists; look until the campaign shows it.
      for (let i = 0; i < 20; i++) {
        const c = await get<Campaign>(base(cid));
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
  rename: (cid: string, name: string): R => (LIVE ? call(cid, () => patch<Campaign>(base(cid), { name })) : sim((w) => renameCampaign(w, cid, name))),
  /** The advertiser's artwork file for one board, picked from the photo library. */
  artwork(cid: string, pid: string, file?: { uri: string; name: string; type: string }): R {
    if (!LIVE) return sim((w) => submitArtwork(w, pid, file?.name));
    if (!file) return Promise.resolve({ ok: false, error: 'Choose the artwork file first.' });
    const form = new FormData();
    // React Native sends a file from its uri; the field is typed as a Blob only for the web.
    form.append('file', file as unknown as Blob);
    return call(cid, () => upload<Campaign>(`${base(cid)}/placements/${pid}/artwork`, form));
  },
  confirmDelivery: (cid: string, pid: string): R => (LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/confirm-delivery`)) : sim((w) => confirmDelivery(w, pid))),
  dispute: (cid: string, pid: string, reason: DisputeReason, description: string): R =>
    LIVE ? call(cid, () => post<Campaign>(`${base(cid)}/placements/${pid}/dispute`, { reason, description })) : sim((w) => raiseDispute(w, pid, reason, description)),
  /** Looks at the server again, for a screen that wants fresh numbers. */
  refresh: () => (LIVE ? loadAccount() : Promise.resolve()),
};
