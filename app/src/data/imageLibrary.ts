import { useSyncExternalStore } from 'react';
import { LIVE, mediaUrl } from '../api/config';
import { BOARD_BY_ID } from './boards';

/*
 * The image library: photos people add to a board, kept in this browser (IndexedDB) until there is a backend.
 * Each image is resized on the way in so a library of a dozen boards stays small. If IndexedDB is not
 * available the library still works for the session.
 */
export interface LibImage {
  id: string;
  boardId: string;
  name: string;
  addedAt: number;
  cover: boolean;
  blob: Blob;
  url: string;
}

export const MAX_PER_BOARD = 12;
export const MAX_FILE_MB = 15;
const LONG_EDGE = 1600;
const DB = 'adsonly-images';
const STORE = 'images';

const EMPTY: LibImage[] = [];
let byBoard = new Map<string, LibImage[]>();
let ready: Promise<void> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (boardId: string, list: LibImage[]) => {
  byBoard = new Map(byBoard).set(boardId, list);
  emit();
};

type Row = Omit<LibImage, 'url'>;

const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const tx = async <T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> => {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined; // a library that cannot persist still works for this visit
  }
};

const load = (): Promise<void> =>
  (ready ??= tx<Row[]>('readonly', (s) => s.getAll()).then((rows) => {
    const next = new Map<string, LibImage[]>();
    for (const r of (rows ?? []).sort((a, b) => a.addedAt - b.addedAt)) next.set(r.boardId, [...(next.get(r.boardId) ?? []), { ...r, url: URL.createObjectURL(r.blob) }]);
    for (const [k, v] of byBoard) next.set(k, [...(next.get(k) ?? []), ...v.filter((i) => !(next.get(k) ?? []).some((j) => j.id === i.id))]);
    byBoard = next;
    emit();
  }));

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  void load();
  return () => {
    listeners.delete(fn);
  };
};

/** With the API on, a board's photos are the ones its owner uploaded; they come with the board. */
const remote = new WeakMap<object, LibImage[]>();
const NO_BLOB = new Blob();
const remoteImages = (boardId: string): LibImage[] => {
  const photos = BOARD_BY_ID[boardId]?.photos;
  if (!photos) return EMPTY;
  let list = remote.get(photos);
  if (!list) {
    list = photos.filter((p) => p.url).map((p, i) => ({ id: p.url!, boardId, name: 'Photo', addedAt: 0, cover: i === 0, blob: NO_BLOB, url: mediaUrl(p.url!) }));
    remote.set(photos, list);
  }
  return list.length ? list : EMPTY;
};

/** Every image added to this board, oldest first. */
export const useBoardImages = (boardId: string): LibImage[] => useSyncExternalStore(subscribe, () => (LIVE && !/^(cart|own|art):/.test(boardId) ? remoteImages(boardId) : (byBoard.get(boardId) ?? EMPTY)));

/** The image that stands for the board in lists and on the map, if one was chosen. */
export const useCover = (boardId: string): LibImage | undefined => {
  const list = useBoardImages(boardId);
  return list.find((i) => i.cover) ?? list[0];
};

const shrink = async (file: File): Promise<Blob> => {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, LONG_EDGE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.86));
};

export interface AddResult {
  added: number;
  problems: string[];
}

export async function addImages(boardId: string, files: File[]): Promise<AddResult> {
  await load();
  const problems: string[] = [];
  let list = byBoard.get(boardId) ?? EMPTY;
  let added = 0;
  for (const f of files) {
    if (list.length >= MAX_PER_BOARD) {
      problems.push(`The library holds ${MAX_PER_BOARD} photos per board. Remove one to add more.`);
      break;
    }
    if (!f.type.startsWith('image/')) {
      problems.push(`${f.name} is not an image.`);
      continue;
    }
    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      problems.push(`${f.name} is over ${MAX_FILE_MB} MB.`);
      continue;
    }
    try {
      const blob = await shrink(f);
      const row: Row = { id: crypto.randomUUID(), boardId, name: f.name.replace(/\.[^.]+$/, ''), addedAt: Date.now(), cover: list.length === 0, blob };
      list = [...list, { ...row, url: URL.createObjectURL(blob) }];
      void tx('readwrite', (s) => s.put(row));
      added++;
    } catch {
      problems.push(`${f.name} could not be read.`);
    }
  }
  if (added) set(boardId, list);
  return { added, problems };
}

export async function removeImage(img: LibImage) {
  const rest = (byBoard.get(img.boardId) ?? EMPTY).filter((i) => i.id !== img.id);
  if (img.cover && rest[0]) rest[0] = { ...rest[0], cover: true };
  set(img.boardId, rest);
  URL.revokeObjectURL(img.url);
  await tx('readwrite', (s) => s.delete(img.id));
  if (img.cover && rest[0]) await tx('readwrite', (s) => s.put(toRow(rest[0])));
}

export async function setCover(img: LibImage) {
  const list = (byBoard.get(img.boardId) ?? EMPTY).map((i) => ({ ...i, cover: i.id === img.id }));
  set(img.boardId, list);
  for (const i of list) await tx('readwrite', (s) => s.put(toRow(i)));
}

const toRow = ({ url: _url, ...row }: LibImage): Row => row;

const dataUrls = new Map<string, Promise<string>>();
/** The image as a data URL, which is what a drawn scene can embed. Read once per image. */
export const dataUrlOf = (img: LibImage): Promise<string> => {
  let p = dataUrls.get(img.id);
  if (!p && img.blob.size === 0) {
    p = fetch(img.url).then((r) => r.blob()).then((b) => new Promise<string>((resolve, reject) => { const f = new FileReader(); f.onload = () => resolve(String(f.result)); f.onerror = () => reject(f.error); f.readAsDataURL(b); }));
    dataUrls.set(img.id, p);
  }
  if (!p) {
    p = new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(img.blob);
    });
    dataUrls.set(img.id, p);
  }
  return p;
};
