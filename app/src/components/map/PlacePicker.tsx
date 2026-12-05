import { Map as GLMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';

/** Ola Maps places API (search, place details, reverse lookup) for India. The map tiles stay CARTO, like the rest of the app. The key is a browser key; restrict it to your domains in the Ola console. */
export const OLA_KEY: string = (import.meta.env.VITE_OLA_MAPS_API_KEY as string | undefined) ?? '';
const STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';
setWorkerUrl(workerUrl);
const API = 'https://api.olamaps.io/places/v1';

export interface PickedPlace {
  lat: number;
  lng: number;
  /** The neighbourhood, e.g. Adyar. */
  locality: string;
  address: string;
}

interface Component {
  long_name: string;
  types: string[];
}
const part = (c: Component[] | undefined, ...types: string[]) => {
  for (const t of types) {
    const f = c?.find((x) => x.types.includes(t));
    if (f) return f.long_name;
  }
  return '';
};
const localityOf = (c: Component[] | undefined) => part(c, 'sublocality_level_1', 'sublocality', 'neighborhood', 'locality', 'administrative_area_level_2');

export async function reverse(lat: number, lng: number): Promise<Pick<PickedPlace, 'locality' | 'address'>> {
  try {
    const r = await fetch(`${API}/reverse-geocode?latlng=${lat},${lng}&api_key=${OLA_KEY}`);
    const res = ((await r.json()) as { results?: { address_components?: Component[]; formatted_address?: string }[] }).results?.[0];
    return { locality: localityOf(res?.address_components), address: res?.formatted_address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}` };
  } catch {
    return { locality: '', address: `${lat.toFixed(5)}, ${lng.toFixed(5)}` };
  }
}

interface Prediction {
  place_id: string;
  description: string;
  structured_formatting?: { main_text?: string; secondary_text?: string };
}

/** Search a place, then drag the pin to the board itself. Calls onPick with the pin's position and its neighbourhood. */
export function PlacePicker({ value, onPick }: { value?: { lat: number; lng: number }; onPick: (p: PickedPlace) => void }) {
  const [query, setQuery] = useState('');
  const [list, setList] = useState<Prediction[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<GLMap | undefined>(undefined);
  const pin = useRef<Marker | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pick = useRef(onPick);
  pick.current = onPick;

  const drop = async (lat: number, lng: number, address?: string) => {
    const r = await reverse(lat, lng);
    pick.current({ lat, lng, locality: r.locality, address: address ?? r.address });
  };

  useEffect(() => {
    if (!box.current || map.current) return;
    const start = value ?? { lat: 13.0827, lng: 80.2707 };
    const m = new GLMap({
      container: box.current, center: [start.lng, start.lat], zoom: 12, attributionControl: { compact: true },
      style: STYLE,
    });
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    const mk = new Marker({ draggable: true, color: '#121413' }).setLngLat([start.lng, start.lat]).addTo(m);
    mk.on('dragend', () => {
      const p = mk.getLngLat();
      void drop(p.lat, p.lng);
    });
    m.on('click', (e) => {
      mk.setLngLat(e.lngLat);
      void drop(e.lngLat.lat, e.lngLat.lng);
    });
    map.current = m;
    pin.current = mk;
    return () => {
      m.remove();
      map.current = undefined;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the pin where the numbers say, when they are typed or filled from the phone's location.
  useEffect(() => {
    if (!value || !pin.current || !map.current) return;
    const at = pin.current.getLngLat();
    if (Math.abs(at.lat - value.lat) > 1e-6 || Math.abs(at.lng - value.lng) > 1e-6) {
      pin.current.setLngLat([value.lng, value.lat]);
      map.current.easeTo({ center: [value.lng, value.lat] });
    }
  }, [value]);

  const search = (text: string) => {
    setQuery(text);
    clearTimeout(timer.current);
    if (text.trim().length < 3) return setList([]);
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`${API}/autocomplete?input=${encodeURIComponent(text)}&api_key=${OLA_KEY}`);
        setList(((await r.json()) as { predictions?: Prediction[] }).predictions?.slice(0, 6) ?? []);
        setNote(undefined);
      } catch {
        setList([]);
        setNote('Could not search places. Drag the pin instead.');
      }
    }, 350);
  };

  const choose = async (p: Prediction) => {
    setList([]);
    setQuery(p.structured_formatting?.main_text ?? p.description);
    setBusy(true);
    try {
      const r = await fetch(`${API}/details?place_id=${encodeURIComponent(p.place_id)}&api_key=${OLA_KEY}`);
      const d = ((await r.json()) as { result?: { geometry?: { location?: { lat: number; lng: number } }; address_components?: Component[]; formatted_address?: string } }).result;
      const loc = d?.geometry?.location;
      if (!loc) return;
      pin.current?.setLngLat([loc.lng, loc.lat]);
      map.current?.easeTo({ center: [loc.lng, loc.lat], zoom: 16 });
      pick.current({ lat: loc.lat, lng: loc.lng, locality: localityOf(d?.address_components) || p.structured_formatting?.secondary_text?.split(',')[0]?.trim() || '', address: d?.formatted_address ?? p.description });
    } catch {
      setNote('Could not load that place. Drag the pin instead.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pp">
      <div className="pp-search">
        <input value={query} onChange={(e) => search(e.target.value)} placeholder="Search the road, signal or landmark" aria-label="Search for the board's location" autoComplete="off" />
        {list.length > 0 && (
          <ul className="pp-list" role="listbox">
            {list.map((p) => (
              <li key={p.place_id}>
                <button type="button" role="option" aria-selected="false" onClick={() => void choose(p)}>
                  <b>{p.structured_formatting?.main_text ?? p.description}</b>
                  <small>{p.structured_formatting?.secondary_text}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {note && <p className="t-cap muted">{note}</p>}
      <div ref={box} className="pp-map" role="application" aria-label="Map. Drag the pin onto the board." aria-busy={busy} />
      <p className="t-cap muted">Drag the pin, or click the map, to the exact spot of the board.</p>
    </div>
  );
}
