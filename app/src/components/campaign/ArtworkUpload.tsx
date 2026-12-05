import { Notice } from '../ui/Notice';
import { useState } from 'react';
import { LEAD } from '../../config/product';
import { artworkFit, type ArtworkFit } from '../../domain/artwork';
import { addImages } from '../../data/imageLibrary';
import type { Board } from '../../domain/types';
import { Icon } from '../Icon';

/** Pick a file, hear at once if it will be trimmed or looks small, then send it for review. The board fits the picture itself. */
export function ArtworkUpload({ board: b, placementId, onSend }: { board: Board; placementId: string; onSend: (file?: File) => void }) {
  const [file, setFile] = useState<File>();
  const [name, setName] = useState<string>();
  const [fit, setFit] = useState<ArtworkFit>();
  const [ok, setOk] = useState(false);
  const [problem, setProblem] = useState<string>();

  const pick = (file?: File) => {
    setFile(file);
    setName(file?.name);
    setFit(undefined);
    setProblem(undefined);
    setOk(false);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setOk(true); // a PDF cannot be measured here; it is checked in review
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setFit(artworkFit(b, img.naturalWidth, img.naturalHeight));
      setOk(true);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      setProblem('That file could not be opened. Try a JPEG, PNG or PDF.');
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="aw">
      <label className="btn-ghost btn-sm aw-pick">
        <Icon name="upload" size={16} />
        {name ?? 'Choose artwork'}
        <input type="file" accept="image/*,application/pdf" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {problem && (
        <Notice tone="error" title="That file could not be used">
          {problem}
        </Notice>
      )}
      {ok && !problem && (
        <>
          {fit?.notes[0] ? <Notice tone="warning">{fit.notes[0]}</Notice> : <Notice tone="success">We fit it to the board for you. You do not need an exact size.</Notice>}
        </>
      )}
      <button
        className="btn-primary btn-sm"
        disabled={!ok}
        onClick={() => {
          // the owner of the board sees this same file, so it is kept with the booking
          if (file) void addImages(`cart:${placementId}`, [file]);
          onSend(file);
        }}
      >
        Send for review
      </button>
      <p className="t-cap muted">Reviewed within {LEAD.artworkReviewDays} days. You will see approved or changes needed here.</p>
    </div>
  );
}
