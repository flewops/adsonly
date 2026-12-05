import { BOARDS, BOARD_BY_ID } from '../data/boards';
import { firstOfMonth, isoOf } from '../domain/dates';
import { fmtDate } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { proofsDue, requests } from '../domain/owner';
import { useEdits } from '../sim/ownerEdits';
import { useSubmitted } from '../sim/ownerListings';
import { useProofs } from '../sim/ownerProofs';
import { useReplies } from '../sim/ownerReplies';
import { useNow, useStoreState } from '../sim/store';
import type { Board } from '../domain/types';
import type { CampaignWork } from '../components/owner/CampaignWork';

export const OWNER_ID = 'OWN-1';
const MINE = BOARDS.filter((b) => b.ownerId === OWNER_ID).slice(0, 6); // this owner's six boards

/** The signed-in owner's boards and the dates every owner page measures from. */
export function useOwner() {
  const today = isoOf(useNow());
  const edits = useEdits();
  const boards: Board[] = edits ? MINE.map((b) => b) : MINE; // the edit store writes onto the shared boards, so reading them is enough
  return { boards, all: BOARDS, today, month: firstOfMonth(today) };
}

/** Work from advertisers' campaigns that is waiting on this owner, read from the real bookings: requests to confirm, and artwork to review. */
export function useCampaignWork(): { asks: CampaignWork[]; artwork: CampaignWork[] } {
  const { world } = useStoreState();
  const mine: CampaignWork[] = world.order.flatMap((id) => (world.campaigns[id] ? world.campaigns[id].placements.map((p) => ({ c: world.campaigns[id], p })) : [])).filter(({ p }) => BOARD_BY_ID[p.boardId].ownerId === OWNER_ID);
  return {
    asks: mine.filter(({ p }) => p.state === 'AWAITING_OWNER'),
    artwork: mine.filter(({ p }) => p.state === 'CREATIVE_PENDING' && p.artwork?.submittedAt !== undefined && !p.artwork.approvedAt),
  };
}

export interface Note {
  id: string;
  kind: 'request' | 'review' | 'proof' | 'todo' | 'message';
  title: string;
  body: string;
  to: string;
}

/** What needs the owner's eye: requests sent by advertisers that are waiting, and boards that are being checked. Newest first. */
export function useNotifications(): Note[] {
  const { boards, today } = useOwner();
  const replies = useReplies();
  const submitted = useSubmitted();
  const proofs = useProofs();
  const photos: Note[] = proofsDue(boards, today)
    .filter((d) => !proofs[d.id])
    .map((d) => ({ id: d.id, kind: 'proof' as const, title: `Send a photo of ${boards.find((x) => x.id === d.boardId)!.name}`, body: `Your first payment of ${formatMoney(d.amount)} goes out after the photo.`, to: '/owner/proofs' }));
  const asks: Note[] = requests(boards, today)
    .filter((r) => !replies[r.id])
    .map((r) => {
      const b = boards.find((x) => x.id === r.boardId)!;
      return { id: r.id, kind: 'request' as const, title: `New request for ${b.name}`, body: `From ${fmtDate(r.start)}, ${r.days} days, ${formatMoney(r.amount)} to you. ${r.hoursLeft} hours left to reply.`, to: '/owner' };
    });
  const review: Note[] = [...submitted]
    .sort((a, c) => c.submittedAt - a.submittedAt)
    .map((x) => ({ id: x.id, kind: 'review' as const, title: `${x.name} is in review`, body: 'We are checking its licence and photo. It goes live once they pass.', to: '/owner/boards' }));
  const work = useCampaignWork();
  const campaign: Note[] = [
    ...work.asks.map(({ c, p }) => ({ id: p.id, kind: 'request' as const, title: `New request for ${BOARD_BY_ID[p.boardId].name}`, body: `From the campaign “${c.name}”, from ${fmtDate(p.start)}. Reply within 24 hours.`, to: '/owner' })),
    ...work.artwork.map(({ c, p }) => ({ id: `${p.id}-art`, kind: 'review' as const, title: `Artwork for ${BOARD_BY_ID[p.boardId].name}`, body: `From the campaign “${c.name}”. Approve it or ask for changes.`, to: '/owner' })),
  ];
  return [...campaign, ...photos, ...asks, ...review];
}
