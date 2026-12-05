import { AttributionControl, LngLatBounds, Map as GLMapLib, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BOARDS } from '../../data/boards';
import type { Board } from '../../domain/types';
import { useTheme } from '../../theme';
import { MapControls, MapLoading } from './MapChrome';
import { blankStyle, brandStyle, loadBaseStyle } from './mapStyle';
import { PinLayer } from './PinLayer';
import { SchematicMap } from './SchematicMap';

export interface MapProps {
  boards: Board[]; // ranked, best first
  crowd?: boolean;
  nicheIds: Set<string>;
  savedIds?: Set<string>;
  selectedId?: string;
  hoverId?: string;
  highlightId?: string;
  onSelect: (id: string) => void;
  onHover: (id?: string) => void;
  onBounds?: (ids: Set<string>) => void;
}

// The worker is bundled with the app, so the map also works from a built site.
setWorkerUrl(workerUrl);

/** Greater Chennai and its edges: Ennore to Chengalpattu, Poonamallee to the sea. */
const METRO: [[number, number], [number, number]] = [
  [79.85, 12.6],
  [80.6, 13.5],
];
const lngs = BOARDS.map((b) => b.lng);
const lats = BOARDS.map((b) => b.lat);
const ALL: [[number, number], [number, number]] = [
  [Math.min(...lngs), Math.min(...lats)],
  [Math.max(...lngs), Math.max(...lats)],
];
/** The map is its own card beside the list, so boards fit inside it with an even margin. */
const fit = () => ({ padding: 56, maxZoom: 11.9 });

const hasWebGL = (): boolean => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};

export function BoardMap(props: MapProps) {
  const [failed, setFailed] = useState(() => !hasWebGL());
  return failed ? <SchematicMap {...props} /> : <GLMap {...props} onFail={() => setFailed(true)} />;
}

function GLMap({ boards, crowd, nicheIds, savedIds, selectedId, hoverId, highlightId, onSelect, onHover, onBounds, onFail }: MapProps & { onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GLMapLib | undefined>(undefined);
  const [theme] = useTheme();
  const themeRef = useRef(theme);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [tick, setTick] = useState(0);
  const [ready, setReady] = useState(false); // the map can place pins
  const [styled, setStyled] = useState(false); // streets are drawn
  const raf = useRef(0);
  const boardsRef = useRef(boards);
  boardsRef.current = boards;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let alive = true;
    let loaded = false;
    // Start on a land-coloured canvas so pins appear at once; the streets arrive when the style does.
    const map = new GLMapLib({
      container: el,
      style: blankStyle(themeRef.current),
      bounds: ALL,
      fitBoundsOptions: fit(),
      minZoom: 8.6,
      maxBounds: METRO,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: false,
      fadeDuration: 150,
    });
    mapRef.current = map;
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    map.touchZoomRotate.disableRotation();
    const schedule = () => {
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => setTick((t) => t + 1));
    };
    // While the map moves, chips follow it straight in the DOM (no React render per frame); clusters regroup when it settles.
    const root = el.parentElement!;
    const follow = () => {
      root.classList.add('is-moving');
      for (const n of root.querySelectorAll<HTMLElement>('.pins [data-ll]')) {
        const [lng, lat] = n.dataset.ll!.split(',').map(Number);
        const p = map.project([lng, lat]);
        n.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      }
    };
    map.on('move', follow);
    map.on('moveend', () => {
      root.classList.remove('is-moving');
      schedule();
    });
    map.on('resize', schedule);
    map.on('load', () => {
      setReady(true);
      schedule();
    });
    loadBaseStyle()
      .then((s) => {
        if (!alive) return;
        map.setStyle(brandStyle(s, themeRef.current));
        map.once('idle', () => {
          loaded = true;
          if (alive) setStyled(true);
        });
      })
      .catch(() => alive && onFail()); // the style could not be fetched: fall back to the drawn map
    map.on('error', () => {
      if (!loaded) onFail();
    });
    const timer = window.setTimeout(() => !loaded && onFail(), 12000);
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
      map.resize();
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => {
      alive = false;
      clearTimeout(timer);
      cancelAnimationFrame(raf.current);
      ro.disconnect();
      map.remove();
      mapRef.current = undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (themeRef.current === theme) return;
    themeRef.current = theme;
    loadBaseStyle()
      .then((s) => mapRef.current?.setStyle(brandStyle(s, theme)))
      .catch(() => {});
  }, [theme]);

  // "Search as I move the map": report which boards are inside the frame once movement settles.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !onBounds) return;
    const report = () => {
      const b = map.getBounds();
      onBounds(new Set(boardsRef.current.filter((x) => b.contains([x.lng, x.lat])).map((x) => x.id)));
    };
    report();
    map.on('moveend', report);
    return () => {
      map.off('moveend', report);
    };
  }, [ready, onBounds, boards]);

  const project = useMemo(
    () => (lng: number, lat: number) => {
      const p = mapRef.current?.project([lng, lat]);
      return p ? { x: p.x, y: p.y } : { x: -999, y: -999 };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick, ready],
  );
  const reset = useCallback(() => mapRef.current?.fitBounds(ALL, { ...fit(), duration: 600 }), []);
  const zoomTo = useCallback((m: { lng: number; lat: number }[]) => {
    const map = mapRef.current;
    if (!map) return;
    const b = new LngLatBounds([m[0].lng, m[0].lat], [m[0].lng, m[0].lat]);
    m.forEach((x) => b.extend([x.lng, x.lat]));
    map.fitBounds(b, { padding: 140, maxZoom: Math.min(map.getZoom() + 2.5, 15), duration: 500 });
  }, []);

  return (
    <div className="map">
      <div ref={box} className="map-gl" role="application" aria-label="Map of Chennai. Use arrow keys to pan, plus and minus to zoom." />
      {ready && <PinLayer boards={boards} project={project} size={size} crowd={crowd} nicheIds={nicheIds} savedIds={savedIds} selectedId={selectedId} hoverId={hoverId} highlightId={highlightId} onSelect={onSelect} onHover={onHover} onCluster={zoomTo} />}
      {!styled && <MapLoading />}
      <MapControls onIn={() => mapRef.current?.zoomIn({ duration: 250 })} onOut={() => mapRef.current?.zoomOut({ duration: 250 })} onReset={reset} />
    </div>
  );
}
