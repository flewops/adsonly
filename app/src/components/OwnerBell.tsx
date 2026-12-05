import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApiNotes } from '../api/notes';
import { LIVE } from '../api/config';
import { post } from '../api/client';
import { useNotifications, type Note } from '../pages/ownerData';
import { useAdvertiserNotifications } from '../pages/dashboardData';
import { Icon } from './Icon';

/** Notifications for the owner: requests from advertisers, photos to send and boards being reviewed. */
export const OwnerBell = () => <Bell notes={LIVE ? useApiNotes(true) : useNotifications()} />;
/** Notifications for the advertiser: what needs them, and what the owners did. */
export const AdvertiserBell = () => <Bell notes={LIVE ? useApiNotes(false) : useAdvertiserNotifications()} />;

function Bell({ notes }: { notes: Note[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="pm ob" ref={root}>
      <button type="button" className={`pm-btn ${open ? 'is-open' : ''}`} aria-label={`Notifications, ${notes.length} new`} aria-expanded={open} aria-controls={id} onClick={() => {
          if (LIVE && !open && notes.length > 0) void post('/notifications/read').catch(() => {});
          setOpen((v) => !v);
        }}>
        <Icon name="bell" size={18} />
        {notes.length > 0 && <span className="ob-dot tabular">{notes.length}</span>}
      </button>
      {open && (
        <div id={id} className="dd-pop is-right ob-pop" role="dialog" aria-label="Notifications">
          <p className="dd-title">Notifications</p>
          {notes.length === 0 ? (
            <p className="dd-empty">Nothing new.</p>
          ) : (
            <ul className="ob-list">
              {notes.map((n) => (
                <li key={n.id}>
                  <Link to={n.to} onClick={() => setOpen(false)}>
                    <span className="ob-ico">
                      <Icon name={n.kind === 'message' ? 'message' : n.kind === 'request' ? 'calendar' : n.kind === 'proof' ? 'camera' : n.kind === 'todo' ? 'alert' : 'clock'} size={16} />
                    </span>
                    <span>
                      <b>{n.title}</b>
                      <small>{n.body}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
