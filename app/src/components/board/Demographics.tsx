import { lazy, Suspense, useEffect, useRef, useState } from 'react';

import type { Board } from '../../domain/types';
const AroundMap = lazy(() => import('./AroundMap'));

/** The map and what is around the board. Loads when it scrolls near the screen. */
export function AroundBlock({ b }: { b: Board }) {
  return (
    <>
      <WhenVisible>
        <Suspense fallback={<div className="b3d" aria-busy="true" />}>
          <AroundMap board={b} />
        </Suspense>
      </WhenVisible>
      <p className="b3d-note">Places come from OpenStreetMap. Press a category to see only those places.</p>
    </>
  );
}

/** Mounts the map once it scrolls near the screen, so it does not load until it is needed. */
function WhenVisible({ children }: { children: React.ReactNode }) {
  const [seen, setSeen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return <div ref={ref}>{seen ? children : <div className="b3d" aria-busy="true" />}</div>;
}
