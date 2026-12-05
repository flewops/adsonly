import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { monthlyRent } from '../../data/boards';
import { formatCompact, formatMoney } from '../../domain/money';
import type { Board } from '../../domain/types';
import { PinCard } from '../explore/PinCard';

export interface Pt {
  x: number;
  y: number;
}

export interface PinLayerProps {
  boards: Board[]; // ranked, best first
  project: (lng: number, lat: number) => Pt;
  size: { w: number; h: number };
  crowd?: boolean;
  nicheIds: Set<string>;
  savedIds?: Set<string>;
  selectedId?: string;
  hoverId?: string;
  /** Lit like a hovered chip, but with no card: used when the pointer is on the list instead. */
  highlightId?: string;
  onSelect: (id: string) => void;
  onHover: (id?: string) => void;
  /** Given, nearby pins merge into a count bubble; pressing it asks the map to zoom to its boards. */
  onCluster?: (members: { lng: number; lat: number }[]) => void;
}

const KM_LNG = (lat: number) => 1 / (111.32 * Math.cos((lat * Math.PI) / 180));
const CLUSTER_X = 72; // a price chip is about this wide
const CLUSTER_Y = 40;

const at = (p: Pt) => `translate3d(${p.x}px, ${p.y}px, 0)`;

/**
 * A price chip per board, drawn over any map. Each element carries its coordinates in data-ll so the map
 * can reposition them straight in the DOM on every frame of a pan or zoom, without a React render.
 * Grouping into clusters is recomputed when the movement settles. Hover never changes a chip's size.
 */
export function PinLayer({ boards, project, size, crowd, nicheIds, savedIds, selectedId, hoverId, highlightId, onSelect, onHover, onCluster }: PinLayerProps) {
  const placed = useMemo(() => boards.map((b) => ({ b, p: project(b.lng, b.lat) })), [boards, project]);

  // Selected and saved boards stay single, and hover is ignored, so nothing regroups under the pointer.
  const { singles, clusters } = useMemo(() => {
    const groups: { x: number; y: number; items: typeof placed }[] = [];
    const singles: typeof placed = [];
    for (const it of placed) {
      const off = it.p.x < 0 || it.p.y < 0 || it.p.x > size.w || it.p.y > size.h;
      if (!onCluster || off || it.b.id === selectedId || savedIds?.has(it.b.id)) {
        singles.push(it);
        continue;
      }
      const g = groups.find((c) => Math.abs(c.x - it.p.x) < CLUSTER_X && Math.abs(c.y - it.p.y) < CLUSTER_Y);
      if (g) {
        g.items.push(it);
        g.x = g.items.reduce((a, i) => a + i.p.x, 0) / g.items.length;
        g.y = g.items.reduce((a, i) => a + i.p.y, 0) / g.items.length;
      } else groups.push({ x: it.p.x, y: it.p.y, items: [it] });
    }
    for (const g of groups) if (g.items.length === 1) singles.push(g.items[0]);
    return { singles, clusters: groups.filter((g) => g.items.length > 1) };
  }, [placed, size, onCluster, selectedId, savedIds]);

  const hovered = hoverId && hoverId !== selectedId ? placed.find((x) => x.b.id === hoverId) : undefined;

  // the card is measured, then placed beside the chip on the side with room, and kept inside the map
  const cardRef = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ w: 288, h: 340 });
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (el && (el.offsetWidth !== dim.w || el.offsetHeight !== dim.h)) setDim({ w: el.offsetWidth, h: el.offsetHeight });
  }, [hoverId, hovered, dim.w, dim.h]);
  const GAP = 28;
  const MARGIN = 12;
  const place = (pt: Pt) => {
    const room = { right: size.w - pt.x - GAP - MARGIN, left: pt.x - GAP - MARGIN };
    const right = room.right >= dim.w || room.right >= room.left;
    const left = right ? GAP : -(GAP + dim.w);
    const top = Math.min(Math.max(pt.y - dim.h / 2, MARGIN), Math.max(MARGIN, size.h - dim.h - MARGIN)) - pt.y;
    return { left, top };
  };

  return (
    <div className="pins">
      {crowd && (
        <svg className="zones" width={size.w} height={size.h} aria-hidden="true">
          {placed
            .filter(({ b }) => nicheIds.has(b.id))
            .map(({ b, p }) => {
              const r = Math.abs(project(b.lng + 0.8 * KM_LNG(b.lat), b.lat).x - p.x);
              return <circle key={b.id} cx={p.x} cy={p.y} r={r} className="zone" />;
            })}
        </svg>
      )}
      {singles.map(({ b, p }) => {
        const saved = !!savedIds?.has(b.id);
        const cls = ['pin', saved && 'is-saved', b.id === selectedId && 'is-selected', (b.id === hoverId || b.id === highlightId) && 'is-hover', crowd && !nicheIds.has(b.id) && 'is-dim'].filter(Boolean).join(' ');
        return (
          <button
            key={b.id}
            className={cls}
            data-ll={`${b.lng},${b.lat}`}
            style={{ transform: at(p), zIndex: b.id === selectedId ? 5 : b.id === hoverId || b.id === highlightId ? 4 : 3 }}
            onClick={() => onSelect(b.id)}
            onMouseEnter={() => onHover(b.id)}
            onMouseLeave={() => onHover(undefined)}
            onFocus={() => onHover(b.id)}
            onBlur={() => onHover(undefined)}
            aria-label={`${formatCompact(monthlyRent(b))}, ${b.locality}, ${formatMoney(monthlyRent(b))} for 30 days${saved ? ', saved' : ''}`}
            aria-pressed={b.id === selectedId}
          >
            <span className="pin-face tabular" aria-hidden="true">
              {formatCompact(monthlyRent(b))}
            </span>
          </button>
        );
      })}
      {clusters.map((g) => {
        const lng = g.items.reduce((a, i) => a + i.b.lng, 0) / g.items.length;
        const lat = g.items.reduce((a, i) => a + i.b.lat, 0) / g.items.length;
        return (
          <button
            key={g.items.map((i) => i.b.id).join()}
            className={`cluster ${highlightId && g.items.some((i) => i.b.id === highlightId) ? 'is-hover' : ''}`}
            data-ll={`${lng},${lat}`}
            style={{ transform: at(project(lng, lat)) }}
            onClick={() => onCluster?.(g.items.map((i) => i.b))}
            aria-label={`${g.items.length} boards close together. Zoom in`}
          >
            <span className="cluster-face tabular">{g.items.length}</span>
          </button>
        );
      })}
      {hovered && (
        <div className="pin-card-wrap" data-ll={`${hovered.b.lng},${hovered.b.lat}`} style={{ transform: at(hovered.p) }}>
          <div ref={cardRef} className="pin-card-pos" style={place(hovered.p)}>
            <PinCard board={hovered.b} />
          </div>
        </div>
      )}
    </div>
  );
}
