import { Link } from 'react-router-dom';
import { monthlyRent } from '../../data/boards';
import { formatMoney } from '../../domain/money';
import type { Board } from '../../domain/types';
import { BoardPhoto } from '../BoardPhoto';
import { Icon } from '../Icon';
import { sizeText } from '../labels';

export function HeartButton({ saved, onToggle, name }: { saved: boolean; onToggle: () => void; name: string }) {
  return (
    <button className={`heart ${saved ? 'is-saved' : ''}`} aria-pressed={saved} aria-label={saved ? `Remove ${name} from saved` : `Save ${name}`} onClick={onToggle}>
      <Icon name="heart" size={18} strokeWidth={1.8} />
    </button>
  );
}

/** The one board card, kept minimal: photo with its size and format on it, name, location, price. The list and the map hover card both use it. */
export function BoardTile({ board: b, href }: { board: Board; href?: string }) {
  return (
    <>
      <div className="bt-photo">
        <BoardPhoto board={b} caption={false} />
        <div className="bt-chips">
          <span className="bt-chip">
            <Icon name="frame" size={13} />
            {sizeText(b)}
          </span>
          <span className="bt-chip">
            <Icon name={b.format === 'DIGITAL' ? 'screen' : 'billboard'} size={13} />
            {b.format === 'DIGITAL' ? 'Digital' : 'Static'}
          </span>
        </div>
      </div>
      <div className="bt-body">
        <p className="bt-name">{href ? <Link className="bt-open" to={href}>{b.name}</Link> : b.name}</p>
        <p className="bt-price tabular">
          {formatMoney(monthlyRent(b))}
          <span> / 30 days</span>
        </p>
      </div>
    </>
  );
}

interface Props {
  board: Board;
  saved: boolean;
  href: string;
  onSave: () => void;
  onHover: (id?: string) => void;
}

/** A listing in the left panel. The whole card opens the board. */
export function BoardCard({ board: b, saved, href, onSave, onHover }: Props) {
  return (
    <article className="bt" onMouseEnter={() => onHover(b.id)} onMouseLeave={() => onHover(undefined)} data-board={b.id}>
      <BoardTile board={b} href={href} />
      <HeartButton saved={saved} onToggle={onSave} name={b.name} />
    </article>
  );
}
