import { useEffect, useRef, useState } from 'react';
import { addImages, dataUrlOf, removeImage, useBoardImages } from '../../data/imageLibrary';
import { artworkFit } from '../../domain/artwork';
import type { Board } from '../../domain/types';
import { Icon } from '../Icon';
import { Notice } from '../ui/Notice';
import { ArtworkPreview } from './ArtworkPreview';

/** A design uploaded for a booking is kept under its own key, so it shows only in this preview and never replaces the board's photographs. */
export const artKey = (boardId: string): string => `art:${boardId}`;

/**
 * Add your design and see it on the real billboard, in one place. The whole field is the button: click it or drop an image on
 * it. The design is laid onto the billboard face in the board's own photograph, trimmed to the board's shape. It stays in this
 * preview: nothing else on the site changes. It can be deleted from the preview itself.
 */
export function ArtworkStep({ board: b }: { board: Board }) {
  const images = useBoardImages(artKey(b.id));
  const art = images[0];
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [url, setUrl] = useState<string>();
  const [fit, setFit] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    setUrl(undefined);
    setFit([]);
    if (!art) return;
    void dataUrlOf(art)
      .then((d) => {
        if (!alive) return;
        setUrl(d);
        const i = new Image();
        i.onload = () => alive && setFit(artworkFit(b, i.naturalWidth, i.naturalHeight).notes);
        i.src = d;
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [art, b]);

  const take = async (files: FileList | File[]) => {
    setBusy(true);
    for (const old of images) await removeImage(old); // one design per booking
    const r = await addImages(artKey(b.id), [...files].slice(0, 1));
    setProblems(r.problems);
    setBusy(false);
  };

  return (
    <div className="as">
      <div className="as-preview">
        <ArtworkPreview board={b} art={url} alt={url ? `${b.name} with your design on the billboard` : `${b.name}, the billboard your design will go on`} />
        {art && (
          <button type="button" className="as-remove" onClick={() => void removeImage(art)} aria-label="Delete your artwork" title="Delete">
            <Icon name="trash" size={16} />
          </button>
        )}
      </div>

      <button
        type="button"
        className={`lib-drop as-drop ${over ? 'is-over' : ''}`}
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void take(e.dataTransfer.files);
        }}
      >
        <Icon name="image" size={24} strokeWidth={1.4} />
        <span>{busy ? 'Adding…' : art ? 'Click or drop to use another design' : 'Click or drop your design here'}</span>
      </button>
      <input
        ref={input}
        name="artwork"
        aria-label="Upload your artwork"
        className="sr-only"
        type="file"
        accept="image/*"
        tabIndex={-1}
        onChange={(e) => {
          if (e.target.files) void take(e.target.files);
          e.target.value = '';
        }}
      />
      {problems[0] ? <Notice tone="warning">{problems[0]}</Notice> : fit[0] ? <Notice tone="info">{fit[0]}</Notice> : null}
    </div>
  );
}
