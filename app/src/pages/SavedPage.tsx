import { Link } from 'react-router-dom';
import { BoardCard } from '../components/explore/BoardCard';
import { Icon } from '../components/Icon';
import { BOARD_BY_ID } from '../data/boards';
import { toggleShortlist, useShortlist } from '../sim/shortlist';

/** Every board you have saved, in one place: open it, remove it, or run a campaign with all of them. */
export function SavedPage() {
  const ids = useShortlist();
  const boards = ids.map((id) => BOARD_BY_ID[id]).filter(Boolean);
  return (
    <main className="ow-page" id="main">
        <header className="ow-head ow-row">
          <div>
            <h1 className="t-large">Saved boards</h1>
            <p className="bx-line">{boards.length === 0 ? 'Boards you save show up here.' : `${boards.length} saved. Open one, or run a campaign with all of them.`}</p>
          </div>
          {boards.length > 0 && (
            <Link className="btn-primary" to="/campaigns/new?saved=1">
              Run a campaign
            </Link>
          )}
        </header>
        {boards.length === 0 ? (
          <div className="empty is-mid">
            <Icon name="heart" size={28} strokeWidth={1.4} />
            <h2 className="t-title3">Nothing saved yet.</h2>
            <p className="muted">Press the heart on a board to keep it here.</p>
            <Link className="btn-primary" to="/find">
              Find boards
            </Link>
          </div>
        ) : (
          <div className="px-cards">
            {boards.map((b) => (
              <BoardCard key={b.id} board={b} saved href={`/boards/${b.id}`} onSave={() => toggleShortlist(b.id)} onHover={() => {}} />
            ))}
          </div>
        )}
      </main>
  );
}
