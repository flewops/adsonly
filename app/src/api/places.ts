/**
 * Ola Maps places API: search a place as you type, and read its position. Free to start and built for India.
 * The key is a browser key (VITE_OLA_MAPS_API_KEY); restrict it to your own domains in the Ola console.
 */
export const OLA_KEY: string = (import.meta.env.VITE_OLA_MAPS_API_KEY as string | undefined) ?? '';
export const PLACES_ON = OLA_KEY !== '';
const API = 'https://api.olamaps.io/places/v1';

export interface PlaceHit {
  id: string;
  title: string;
  detail: string;
}

/** Up to six places for what was typed. Returns nothing (never throws) when the service is unreachable. */
export async function searchPlaces(text: string, signal?: AbortSignal): Promise<PlaceHit[]> {
  if (!PLACES_ON || text.trim().length < 3) return [];
  try {
    const r = await fetch(`${API}/autocomplete?input=${encodeURIComponent(text)}&api_key=${OLA_KEY}`, { signal });
    if (!r.ok) return [];
    const j = (await r.json()) as { predictions?: { place_id: string; description: string; structured_formatting?: { main_text?: string; secondary_text?: string } }[] };
    return (j.predictions ?? []).slice(0, 6).map((p) => ({ id: p.place_id, title: p.structured_formatting?.main_text ?? p.description, detail: p.structured_formatting?.secondary_text ?? '' }));
  } catch {
    return [];
  }
}

/** The position of a place found by `searchPlaces`. */
export async function placePosition(id: string): Promise<{ lat: number; lng: number } | undefined> {
  try {
    const r = await fetch(`${API}/details?place_id=${encodeURIComponent(id)}&api_key=${OLA_KEY}`);
    if (!r.ok) return undefined;
    const loc = ((await r.json()) as { result?: { geometry?: { location?: { lat: number; lng: number } } } }).result?.geometry?.location;
    return loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng) ? { lat: loc.lat, lng: loc.lng } : undefined;
  } catch {
    return undefined;
  }
}
