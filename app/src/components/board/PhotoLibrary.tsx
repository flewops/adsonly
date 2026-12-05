import { Notice } from '../ui/Notice';
import { useEffect, useRef, useState } from 'react';
import { addImages, MAX_FILE_MB, MAX_PER_BOARD, removeImage, setCover, useBoardImages } from '../../data/imageLibrary';
import type { Board } from '../../domain/types';
import { Icon } from '../Icon';

/** Photos for one board: add, see them at once in the gallery, choose the cover, remove. Kept in this browser. */
export function PhotoLibrary({ board: b, onClose }: { board: Board; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const images = useBoardImages(b.id);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const take = async (files: FileList | File[]) => {
    setBusy(true);
    const r = await addImages(b.id, [...files]);
    setNotes(r.problems);
    setBusy(false);
  };

  return (
    <dialog ref={ref} className="lib" aria-labelledby="lib-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="lib-in">
        <header className="lib-head">
          <div>
            <h2 id="lib-title" className="t-title2">
              Your artwork
            </h2>
            <p className="muted t-foot tabular">
              {b.name} · {images.length} of {MAX_PER_BOARD}
            </p>
          </div>
          <button className="px-icon-btn" onClick={() => ref.current?.close()} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <div
          className={`lib-drop ${over ? 'is-over' : ''}`}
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
          <p>Drop your artwork here to see it on the billboard</p>
          <button className="px-btn" onClick={() => input.current?.click()} disabled={busy || images.length >= MAX_PER_BOARD}>
            {busy ? 'Adding…' : 'Choose artwork'}
          </button>
          <input
            ref={input}
            id="lib-files"
            aria-label="Add photos"
            name="photos"
            className="sr-only"
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files) void take(e.target.files);
              e.target.value = '';
            }}
          />
          <p className="t-foot muted">JPEG, PNG or WebP, up to {MAX_FILE_MB} MB each. It is drawn onto the board to preview it, and stays in this browser; nothing is uploaded.</p>
        </div>

        <div aria-live="polite">
          {notes.map((n) => (
            <Notice key={n} tone="warning">{n}</Notice>
          ))}
        </div>

        {images.length === 0 ? (
          <p className="muted lib-empty">No artwork added yet. Add one to see it on the billboard.</p>
        ) : (
          <ul className="lib-grid">
            {images.map((i) => (
              <li key={i.id} className={i.cover ? 'is-cover' : ''}>
                <img src={i.url} alt={i.name} />
                <div className="lib-actions">
                  {i.cover ? (
                    <span className="lib-badge">Cover</span>
                  ) : (
                    <button onClick={() => void setCover(i)} aria-label={`Use ${i.name} as the cover`}>
                      Make cover
                    </button>
                  )}
                  <button onClick={() => void removeImage(i)} aria-label={`Remove ${i.name}`}>
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}
