import type { Note } from '../pages/ownerData';
import { useApi } from './hooks';

interface ApiNotes {
  unread: number;
  items: { id: string; kind: string; title: string; body: string; isRead: boolean; data?: { conversationId?: string } }[];
}

/** The account's notifications, as the bell shows them. Unread ones only. */
export function useApiNotes(owner: boolean): Note[] {
  const { data } = useApi<ApiNotes>('/notifications', 30_000);
  return (data?.items ?? [])
    .filter((n) => !n.isRead)
    .map((n) => ({
      id: n.id,
      kind: (n.kind === 'NEW_MESSAGE' ? 'message' : ['AWAITING_OWNER'].includes(n.kind) ? 'request' : ['AWAITING_START_PROOF', 'AWAITING_END_PROOF'].includes(n.kind) ? 'proof' : 'review') as Note['kind'],
      title: n.title,
      body: n.body,
      to: n.kind === 'NEW_MESSAGE' && n.data?.conversationId ? `/messages/${n.data.conversationId}` : owner ? '/owner' : '/dashboard/campaigns',
    }));
}
