import type { Map as GLMap } from 'maplibre-gl';
import { ICON_PATHS, type IconName } from '../Icon';

/**
 * One marker per kind of place, drawn from the product's own icon family: a rounded square in the category colour,
 * a ring that matches the map, and the category glyph in white. The corner radius is a quarter of the size, like the
 * icon containers everywhere else.
 */
const SIZE = 64; // drawn at 2x, shown at 32 px

const markerSvg = (icon: IconName, color: string, ring: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 32 32">` +
  `<rect x="0.5" y="0.5" width="31" height="31" rx="9" fill="${ring}"/>` +
  `<rect x="3" y="3" width="26" height="26" rx="7" fill="${color}"/>` +
  `<g transform="translate(16 16) scale(0.72) translate(-12 -12)" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATHS[icon]}"/></g>` +
  `</svg>`;

const draw = (svg: string): Promise<ImageData> =>
  new Promise((resolve, reject) => {
    const img = new Image(SIZE, SIZE);
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = SIZE;
      c.height = SIZE;
      const g = c.getContext('2d');
      if (!g) return reject(new Error('canvas'));
      g.drawImage(img, 0, 0, SIZE, SIZE);
      resolve(g.getImageData(0, 0, SIZE, SIZE));
    };
    img.onerror = () => reject(new Error('marker'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });

export const markerName = (group: string) => `poi-${group}`;

/** Adds a marker image per group to the map, if the style does not have them yet. */
export async function registerMarkers(map: GLMap, groups: { id: string; icon: IconName; color: string }[], ring: string): Promise<void> {
  await Promise.all(
    groups.map(async (g) => {
      const name = markerName(g.id);
      if (map.hasImage(name)) return;
      const data = await draw(markerSvg(g.icon, g.color, ring));
      if (!map.hasImage(name)) map.addImage(name, data, { pixelRatio: 2 });
    }),
  );
}
