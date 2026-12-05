import { DESIGN_PACKAGES, BOARD_BY_ID } from '../../data/boards';
import type { Placement } from '../../domain/types';
import { BoardPhoto } from '../BoardPhoto';
import { placementDates, sizeText } from '../labels';

export const servicesText = (p: Placement): string => {
  const s = p.services;
  const parts = [s.design ? `Design · ${DESIGN_PACKAGES.find((d) => d.id === s.design)?.name ?? ''}` : '', s.printing ? 'Printing' : '', s.mounting ? 'Installation' : '', s.removal ? 'Removal' : ''].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Rent only, you send your own artwork';
};

/** One booked board: where, when, what is included. */
export function PlacementSummary({ p, children }: { p: Placement; children?: React.ReactNode }) {
  const b = BOARD_BY_ID[p.boardId];
  return (
    <article className="pl">
      <div className="pl-photo">
        <BoardPhoto board={b} caption={false} />
      </div>
      <div className="pl-body">
        <h3 className="t-callout strong">{b.name}</h3>
        <p className="t-foot muted">
          {b.locality} · {sizeText(b)} · {b.format === 'DIGITAL' ? 'Digital' : 'Static'}
        </p>
        <p className="t-callout tabular">{placementDates(p)}</p>
        <p className="t-foot muted">{servicesText(p)}</p>
        {children}
      </div>
    </article>
  );
}
