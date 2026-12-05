import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAccount } from '../api/account';
import { ApiError, get, post } from '../api/client';
import { useApi } from '../api/hooks';
import { Icon } from '../components/Icon';
import { Notice } from '../components/ui/Notice';

interface Thread {
  id: string;
  boardId: string;
  boardName: string;
  with: { name?: string; company?: string };
  lastMessage?: string;
  lastAt?: string;
  unread: number;
}
interface Msg {
  id: number;
  mine: boolean;
  body: string;
  at: string;
}
interface Open {
  messages: Msg[];
  board: { id: string; name: string };
  with: { name?: string; company?: string };
}

const who = (w: { name?: string; company?: string }) => w.company || w.name || 'Someone';
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

/** Messages: your threads on the left, the open one on the right. Advertisers talk to the owner of a board; owners answer. */
export function MessagesPage() {
  const { id } = useParams();
  const acct = useAccount();
  const list = useApi<{ conversations: Thread[] }>('/chat/conversations', 8_000);
  const threads = list.data?.conversations ?? [];
  return (
    <div className="bp">
      <main className="bp-in msg" id="main">
        <nav className="bp-nav" aria-label="Breadcrumb">
          <Link className="back" to={acct.isOwner ? '/owner' : '/dashboard'}>
            <Icon name="chevron-left" size={18} />
            {acct.isOwner ? 'Back to overview' : 'Back to dashboard'}
          </Link>
        </nav>
        <h1 className="t-large">Messages</h1>
        <div className={`msg-grid ${id ? 'has-open' : ''}`}>
          <section className="wz-card msg-list" aria-label="Conversations">
            {list.error && <Notice tone="error">{list.error}</Notice>}
            {!list.data && !list.error && <p className="muted">Loading…</p>}
            {list.data && threads.length === 0 && (
              <p className="muted">{acct.isOwner ? 'No one has written to you yet. Advertisers message you from your board pages.' : 'No messages yet. Open a board and choose Message owner to ask a question.'}</p>
            )}
            <ul>
              {threads.map((t) => (
                <li key={t.id}>
                  <Link to={`/messages/${t.id}`} className={t.id === id ? 'is-on' : ''}>
                    <span className="msg-who">
                      <b>{who(t.with)}</b>
                      {t.unread > 0 && <span className="ob-dot tabular">{t.unread}</span>}
                    </span>
                    <small>{t.boardName}</small>
                    {t.lastMessage && <small className="msg-last">{t.lastMessage}</small>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="wz-card msg-thread" aria-label="Conversation">
            {id ? <Thread key={id} id={id} onSent={() => void list.reload()} /> : <p className="muted msg-empty">Choose a conversation.</p>}
          </section>
        </div>
      </main>
    </div>
  );
}

function Thread({ id, onSent }: { id: string; onSent: () => void }) {
  const [open, setOpen] = useState<Open>();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const last = useRef(0);

  // Reads what is new every few seconds while the thread is open, and marks it read.
  useEffect(() => {
    let alive = true;
    const pull = async () => {
      try {
        const r = await get<Open>(`/chat/conversations/${id}/messages?after=${last.current}`);
        if (!alive) return;
        setOpen(r);
        if (r.messages.length) {
          last.current = r.messages[r.messages.length - 1].id;
          setMsgs((m) => [...m, ...r.messages]);
          void post(`/chat/conversations/${id}/read`).then(() => onSent()).catch(() => {});
        }
      } catch (e) {
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load this conversation.');
      }
    };
    void pull();
    const t = window.setInterval(() => void pull(), 4000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [id]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs.length]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setError(undefined);
    try {
      await post(`/chat/conversations/${id}/messages`, { body });
      setText('');
      const r = await get<Open>(`/chat/conversations/${id}/messages?after=${last.current}`);
      if (r.messages.length) {
        last.current = r.messages[r.messages.length - 1].id;
        setMsgs((m) => [...m, ...r.messages]);
      }
      onSent();
    } catch (x) {
      setError(x instanceof ApiError ? x.message : 'Could not send. Try again.');
    }
    setBusy(false);
  };

  if (!open) return error ? <Notice tone="error">{error}</Notice> : <p className="muted">Loading…</p>;
  return (
    <>
      <header className="msg-head">
        <b>{who(open.with)}</b>
        <Link to={`/boards/${open.board.id}`} className="link">
          {open.board.name}
        </Link>
      </header>
      <ol className="msg-log" aria-live="polite">
        {msgs.length === 0 && <li className="muted">Say hello. Ask about dates, price or the site.</li>}
        {msgs.map((m) => (
          <li key={m.id} className={m.mine ? 'is-mine' : ''}>
            <p>{m.body}</p>
            <small>{when(m.at)}</small>
          </li>
        ))}
        <div ref={end} />
      </ol>
      {error && <Notice tone="error">{error}</Notice>}
      <form className="msg-send" onSubmit={send}>
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Write a message" aria-label="Message" autoComplete="off" />
        <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>
          Send
        </button>
      </form>
    </>
  );
}

/** From a board page: opens (or reuses) the thread with that board's owner. */
export function useMessageOwner(boardId: string) {
  const nav = useNavigate();
  const acct = useAccount();
  const [error, setError] = useState<string>();
  const go = async () => {
    if (!acct.signedIn) return acct.signIn();
    try {
      const r = await post<{ id: string }>('/chat/conversations', { boardId });
      nav(`/messages/${r.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the conversation.');
    }
  };
  return { go, error };
}
