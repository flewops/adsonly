/**
 * Scroll-triggered reveal for every page, user and owner side. Components start a little low and transparent; as each one comes
 * into view it slides up into place, a beat (50ms) after the one before it in the same moment. Anything that mounts later (a new
 * route, a filter change, "Show all") is picked up too. Once an element has arrived its reveal styling is removed, so it carries on
 * with its own hover and press transitions. Off entirely when the person prefers reduced motion.
 */
const TARGETS = [
  // listing and saved
  '.px-bar-slot',
  '.px-list-head',
  '.px-cards > *',
  // board page, booking flow, checkout, campaign
  '.bp-in > .bp-nav',
  '.bp-in > .bp-title',
  '.bp-in > .wz-head',
  '.bp-main > :not(.bx)',
  // inside the sections: Overview, Around the board and Who sees this board reveal part by part
  '.bx > :not(.am):not(.ad)',
  '.am > :not(.ap)',
  '.ap > *',
  '.ad > :not(.ad-panel)', // the Who / How / Busy hours / Good for card swaps in place, so it is left out
  '.bp-side',
  '.more-grid > *',
  '.wz-rail > li',
  '.wz-main > :not(.pl-long)', // the list of boards is far taller than the screen, so it never reaches the share of itself that must show
  '.wz-side',
  // dashboards and the owner area
  '.ow-page > *',
  '.ow-kpis > li',
  '.ol-page .ot-wrap',
].join(',');

const STEP = 50; // ms between components that arrive together
const MAX_QUEUE = 10; // after this many, the rest arrive together so a long page never makes anyone wait
const DURATION = 600;

export function startReveal(): void {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(max-width: 720px)').matches) return; // the phone has its own motion: pages slide in, sheets rise
  document.documentElement.dataset.reveal = '1';

  const io = new IntersectionObserver(
    (entries) => {
      const arriving = entries
        .filter((e) => e.isIntersecting)
        .map((e) => e.target as HTMLElement)
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      arriving.forEach((el, i) => {
        const delay = Math.min(i, MAX_QUEUE) * STEP;
        el.style.transitionDelay = `${delay}ms`;
        el.classList.add('is-in');
        io.unobserve(el);
        window.setTimeout(() => {
          el.removeAttribute('data-rv');
          el.classList.remove('is-in');
          el.style.transitionDelay = '';
        }, delay + DURATION + 80);
      });
    },
    { rootMargin: '0px 0px -4% 0px', threshold: 0.04 },
  );

  const scan = (root: ParentNode) => {
    root.querySelectorAll<HTMLElement>(TARGETS).forEach((el) => {
      if (el.hasAttribute('data-rv') || el.closest('dialog')) return;
      el.setAttribute('data-rv', '');
      io.observe(el);
    });
  };
  scan(document);
  new MutationObserver((muts) => {
    for (const m of muts) m.addedNodes.forEach((n) => n instanceof HTMLElement && (n.matches(TARGETS) || n.querySelector(TARGETS)) && scan(n.parentElement ?? document));
  }).observe(document.body, { childList: true, subtree: true });
}
