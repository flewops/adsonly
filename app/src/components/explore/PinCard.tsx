import { monthlyRent } from '../../data/boards';
import { formatMoney } from '../../domain/money';
import type { Board } from '../../domain/types';
import { BoardPhoto } from '../BoardPhoto';
import { Icon, type IconName } from '../Icon';
import { litText, sizeText } from '../labels';

/**
 * The card that follows a hovered or focused chip: the picture in its own container, then the facts a buyer compares
 * on a two-by-two grid. It never takes the pointer, so it cannot flicker.
 */
export function PinCard({ board: b }: { board: Board }) {
  const facts: { icon: IconName; label: string; value: string }[] = [
    { icon: 'pin', label: 'Location', value: b.locality },
    { icon: 'frame', label: 'Size', value: sizeText(b) },
    { icon: b.format === 'DIGITAL' ? 'screen' : 'billboard', label: 'Type', value: `${b.format === 'DIGITAL' ? 'Digital' : 'Static'} · ${litText(b)}` },
    { icon: 'rupee', label: '30 days', value: formatMoney(monthlyRent(b)) },
  ];
  return (
    <div className="pc" aria-hidden="true">
      <div className="pc-photo">
        <BoardPhoto board={b} caption={false} />
      </div>
      <p className="pc-name">{b.name}</p>
      <dl className="pc-grid">
        {facts.map((f) => (
          <div key={f.label}>
            <dt>
              <Icon name={f.icon} size={14} />
              {f.label}
            </dt>
            <dd className="tabular">{f.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
