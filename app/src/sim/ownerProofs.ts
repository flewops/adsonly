import { useSyncExternalStore } from 'react';
import type { ISODate, Money } from '../domain/types';

/**
 * The photo an owner sends once a board is set up: it shows the banner is up, and the first half of the rent can then go out.
 * Kept in this browser. The photo is shrunk first so a few of them fit in storage.
 */
export interface Proof {
  id: string; // the booking it belongs to, from proofsDue
  boardId: string;
  start: ISODate;
  amount: Money;
  image: string; // a data URL
  sentAt: number;
}
const KEY = 'adsonly.owner.proofs';
const load = (): Record<string, Proof> => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};
let proofs = load();
const subs = new Set<() => void>();
export const useProofs = (): Record<string, Proof> =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => proofs,
  );

/** Returns false if the browser had no room to keep the photo (it still shows for this visit). */
export function sendProof(p: Proof): boolean {
  proofs = { ...proofs, [p.id]: p };
  let kept = true;
  try {
    localStorage.setItem(KEY, JSON.stringify(proofs));
  } catch {
    kept = false;
  }
  subs.forEach((f) => f());
  return kept;
}

export const MAX_PROOF_MB = 15;
/** An image file, shrunk to at most 1280 px on its long side as a JPEG. */
export function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Choose a photo (JPEG, PNG or WebP).'));
    if (file.size > MAX_PROOF_MB * 1024 * 1024) return reject(new Error(`That photo is over ${MAX_PROOF_MB} MB. Choose a smaller one.`));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file could not be opened as a photo.'));
    };
    img.src = url;
  });
}
