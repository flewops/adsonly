import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPE } from 'react';
import { CHENNAI_VIEW } from '../../data/boards';
import { MapControls } from './MapChrome';
import { PinLayer } from './PinLayer';
import type { MapProps } from './BoardMap';

/*
 * Offline fallback: a drawn map of Chennai (coast, rivers, main roads, locality names). Used only when
 * the tile map cannot load. It is schematic, not surveyed, and says so. World units are 1000 per
 * degree of latitude, longitude scaled by cos(13°).
 */
const KX = 974;
const X = (lng: number) => (lng - 80.0) * KX;
const Y = (lat: number) => (13.25 - lat) * 1000;
const path = (pts: [number, number][]) => pts.map(([lng, lat], i) => `${i ? 'L' : 'M'}${X(lng).toFixed(1)} ${Y(lat).toFixed(1)}`).join('');

const COAST: [number, number][] = [[80.33, 13.25], [80.322, 13.17], [80.296, 13.12], [80.288, 13.08], [80.284, 13.05], [80.28, 13.03], [80.273, 13.0], [80.267, 12.98], [80.258, 12.95], [80.25, 12.91], [80.245, 12.84], [80.4, 12.84], [80.4, 13.25]];
const ROADS: { name: string; major?: boolean; pts: [number, number][] }[] = [
  { name: 'Anna Salai', major: true, pts: [[80.2706, 13.075], [80.25, 13.04], [80.22, 13.006]] },
  { name: 'Poonamallee High Rd', major: true, pts: [[80.2706, 13.082], [80.2, 13.087], [80.157, 13.04], [80.1, 13.04]] },
  { name: 'OMR', major: true, pts: [[80.246, 13.01], [80.243, 12.985], [80.236, 12.955], [80.228, 12.9]] },
  { name: 'GST Road', major: true, pts: [[80.22, 13.006], [80.17, 12.955], [80.147, 12.952], [80.1, 12.92]] },
  { name: 'ECR', pts: [[80.272, 13.0], [80.255, 12.94], [80.248, 12.88]] },
  { name: 'Inner Ring Rd', pts: [[80.2, 13.11], [80.195, 13.05], [80.2, 13.0], [80.205, 12.96]] },
  { name: 'Mount Poonamallee Rd', pts: [[80.22, 13.006], [80.18, 13.02], [80.157, 13.038]] },
];
const RIVERS: [number, number][][] = [
  [[80.1, 13.0], [80.16, 12.99], [80.2, 13.005], [80.235, 13.008], [80.257, 13.012], [80.272, 13.012]],
  [[80.12, 13.09], [80.17, 13.085], [80.21, 13.075], [80.245, 13.072], [80.2885, 13.0725]],
];
const LABELS: [string, number, number][] = [['Anna Nagar', 80.21, 13.085], ['T. Nagar', 80.234, 13.042], ['Adyar', 80.257, 13.0], ['Velachery', 80.218, 12.981], ['Guindy', 80.213, 13.0067], ['Porur', 80.1565, 13.038], ['Tambaram', 80.1, 12.925], ['Sholinganallur', 80.2279, 12.901], ['Egmore', 80.26, 13.073], ['Ambattur', 80.155, 13.114], ['Pallavaram', 80.149, 12.9675]];

interface View {
  cx: number;
  cy: number;
  w: number;
}
const CW = CHENNAI_VIEW.span * KX;
const initial = (): View => ({ cx: X(CHENNAI_VIEW.lng), cy: Y(CHENNAI_VIEW.lat), w: CW });

export function SchematicMap({ boards, crowd, nicheIds, savedIds, selectedId, hoverId, highlightId, onSelect, onHover, onBounds }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<View>(initial);
  const drag = useRef<{ px: number; py: number; v: View } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const vh = (view.w * size.h) / size.w;
  const vx = view.cx - view.w / 2;
  const vy = view.cy - vh / 2;
  const scale = size.w / view.w;
  const u = 1 / scale;
  const project = useCallback((lng: number, lat: number) => ({ x: (X(lng) - vx) * scale, y: (Y(lat) - vy) * scale }), [vx, vy, scale]);

  const clamp = (v: View): View => ({
    w: Math.min(Math.max(v.w, CW * 0.18), CW * 1.5),
    cx: Math.min(Math.max(v.cx, X(80.05)), X(80.35)),
    cy: Math.min(Math.max(v.cy, Y(13.2)), Y(12.85)),
  });
  const zoomAt = (factor: number, mx = size.w / 2, my = size.h / 2) =>
    setView((v) => {
      const w = Math.min(Math.max(v.w * factor, CW * 0.18), CW * 1.5);
      const h0 = (v.w * size.h) / size.w;
      const wx = v.cx - v.w / 2 + (mx / size.w) * v.w;
      const wy = v.cy - h0 / 2 + (my / size.h) * h0;
      const h1 = (w * size.h) / size.w;
      return clamp({ w, cx: wx - (mx / size.w) * w + w / 2, cy: wy - (my / size.h) * h1 + h1 / 2 });
    });

  const onDown = (e: RPE) => {
    if ((e.target as HTMLElement).closest('.pin, .map-ctl')) return;
    box.current?.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, v: view };
  };
  const onMove = (e: RPE) => {
    const d = drag.current;
    if (d) setView(clamp({ ...d.v, cx: d.v.cx - (e.clientX - d.px) / scale, cy: d.v.cy - (e.clientY - d.py) / scale }));
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  const onKey = (e: KeyboardEvent) => {
    const step = view.w * 0.1;
    if (e.key === '+' || e.key === '=') zoomAt(0.8);
    else if (e.key === '-') zoomAt(1.25);
    else if (e.key === 'ArrowLeft') setView((v) => clamp({ ...v, cx: v.cx - step }));
    else if (e.key === 'ArrowRight') setView((v) => clamp({ ...v, cx: v.cx + step }));
    else if (e.key === 'ArrowUp') setView((v) => clamp({ ...v, cy: v.cy - step }));
    else if (e.key === 'ArrowDown') setView((v) => clamp({ ...v, cy: v.cy + step }));
    else return;
    e.preventDefault();
  };

  useEffect(() => {
    onBounds?.(new Set(boards.filter((b) => X(b.lng) >= vx && X(b.lng) <= vx + view.w && Y(b.lat) >= vy && Y(b.lat) <= vy + vh).map((b) => b.id)));
  }, [boards, vx, vy, view.w, vh, onBounds]);

  return (
    <div className="map" ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} onKeyDown={onKey} tabIndex={0} role="application" aria-label="Map of Chennai. Use arrow keys to pan, plus and minus to zoom.">
      <svg viewBox={`${vx} ${vy} ${view.w} ${vh}`} className="map-svg" aria-hidden="true">
        <rect x={-500} y={-500} width={2000} height={2000} fill="var(--map-other)" />
        <path d={`${path(COAST)}Z`} fill="var(--map-sea)" />
        {RIVERS.map((r, i) => (
          <path key={i} d={path(r)} fill="none" stroke="var(--map-water)" strokeWidth={5 * u} strokeLinecap="round" />
        ))}
        {ROADS.map((r) => (
          <g key={r.name}>
            <path d={path(r.pts)} fill="none" stroke={r.major ? 'var(--map-major-edge)' : 'var(--map-road-edge)'} strokeWidth={(r.major ? 7 : 5) * u} strokeLinecap="round" strokeLinejoin="round" />
            <path d={path(r.pts)} fill="none" stroke={r.major ? 'var(--map-major)' : 'var(--map-road)'} strokeWidth={(r.major ? 5 : 3.5) * u} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
        {LABELS.map(([name, lng, lat]) => (
          <text key={name} x={X(lng)} y={Y(lat)} fontSize={12 * u} strokeWidth={3 * u} className="map-label" textAnchor="middle">
            {name}
          </text>
        ))}
      </svg>
      <PinLayer boards={boards} project={project} size={size} crowd={crowd} nicheIds={nicheIds} savedIds={savedIds} selectedId={selectedId} hoverId={hoverId} highlightId={highlightId} onSelect={onSelect} onHover={onHover} />
      <MapControls onIn={() => zoomAt(0.8)} onOut={() => zoomAt(1.25)} onReset={() => setView(initial())} />
      <p className="map-note t-cap">Offline map · schematic, not to scale</p>
    </div>
  );
}
