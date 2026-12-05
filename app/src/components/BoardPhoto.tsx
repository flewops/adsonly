import { memo } from 'react';
import { boardImage } from '../data/boardImages';
import { fmtDate } from '../domain/dates';
import type { Board } from '../domain/types';
import { OLD_PHOTO_DAYS, photoAgeDays } from './labels';
import { useNow } from '../sim/store';

/*
 * The board's street photograph (data/boardImages.ts). Always the real photograph: a design someone uploads to preview
 * never replaces it (that preview is ArtworkPreview). Captioned with the date it was taken so an old photo is visible.
 */
export const BoardPhoto = memo(function BoardPhoto({ board, index = 0, caption = true, eager, slot }: { board: Board; index?: number; caption?: boolean | string; eager?: boolean; /** Which of the board's photographs: 0, 1 or 2. */ slot?: number }) {
  const now = useNow();
  const photo = board.photos[index] ?? board.photos[0];
  const old = photoAgeDays(photo.takenOn, now) > OLD_PHOTO_DAYS;
  const shot = boardImage(board.id, slot ?? index);
  return (
    <figure className="photo">
      <img
        src={shot.src}
        srcSet={`${shot.sm} 560w, ${shot.src} 1400w`}
        sizes={eager ? '(min-width: 960px) 800px, 100vw' : '(min-width: 1000px) 300px, 50vw'}
        style={shot.style}
        className="is-shot"
        alt={`${board.name}, photo taken ${fmtDate(photo.takenOn)}`}
        width={800}
        height={600}
        decoding="async"
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        draggable={false}
      />
      {caption && (
        <figcaption className={old && typeof caption === 'boolean' ? 'photo-cap is-old' : 'photo-cap'}>
          {typeof caption === 'string' ? caption : old ? `Old photo · ${fmtDate(photo.takenOn)} ${photo.takenOn.slice(0, 4)}` : `Photo taken ${fmtDate(photo.takenOn)}`}
        </figcaption>
      )}
    </figure>
  );
});
