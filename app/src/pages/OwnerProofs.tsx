import { useRef, useState } from 'react';
import { StatusChip } from '../components/Chips';
import { Icon } from '../components/Icon';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Notice } from '../components/ui/Notice';
import { BOARD_BY_ID } from '../data/boards';
import { fmtDate, fmtDateFull, isoOf } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { proofsDue, type ProofDue } from '../domain/owner';
import { sendProof, shrinkImage, useProofs } from '../sim/ownerProofs';
import { useOwner } from './ownerData';

/**
 * Proof photos. After a board is set up, the owner sends a photo of it. That photo is what lets the first half of the rent go out,
 * and the advertiser sees it too. Photos already sent are kept below.
 */
export function OwnerProofs() {
  const { boards, today } = useOwner();
  const proofs = useProofs();
  const due = proofsDue(boards, today);
  const waiting = due.filter((d) => !proofs[d.id]);
  const sent = Object.values(proofs).sort((a, b) => b.sentAt - a.sentAt);

  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<ProofDue>();
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();

  const choose = (d: ProofDue) => {
    setTarget(d);
    setError(undefined);
    input.current?.click();
  };
  const picked = async (file?: File) => {
    if (!file || !target) return;
    try {
      setPreview(await shrinkImage(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That photo could not be used.');
      setTarget(undefined);
    }
  };
  const close = () => {
    setPreview(undefined);
    setTarget(undefined);
  };
  const send = () => {
    if (!target || !preview) return;
    const kept = sendProof({ id: target.id, boardId: target.boardId, start: target.start, amount: target.amount, image: preview, sentAt: Date.now() });
    setNote(kept ? `Photo sent for ${BOARD_BY_ID[target.boardId].name}.` : `Photo sent for ${BOARD_BY_ID[target.boardId].name}. This browser had no room to keep it, so it shows only for this visit.`);
    close();
  };

  return (
    <>
      <main className="ow-page" id="main">
        <header className="ow-head">
          <div>
            <h1 className="t-large">Proof photos</h1>
            <p className="bx-line">When a board is set up, send a photo of it. Your first payment goes out after that.</p>
          </div>
        </header>

        {note && (
          <Notice tone="success" title="Photo sent">
            {note}
          </Notice>
        )}
        {error && (
          <Notice tone="error" title="That photo did not work">
            {error}
          </Notice>
        )}

        <section className="wz-card" aria-labelledby="pf-wait">
          <header>
            <h2 id="pf-wait" className="ow-h">
              Waiting for your photo
            </h2>
            <p className="ow-sub">Show the whole board with the banner up. The advertiser sees this photo too.</p>
          </header>
          {waiting.length === 0 ? (
            <p className="cv-none">No board needs a photo right now.</p>
          ) : (
            <ul className="ow-reqs">
              {waiting.map((d) => (
                <li key={d.id}>
                  <div>
                    <b>{BOARD_BY_ID[d.boardId].name}</b>
                    <small className="tabular">
                      {fmtDate(d.start)} to {fmtDate(d.end)} · {d.days} days · {formatMoney(d.amount)} to you after the photo
                    </small>
                    <small className="ow-why">{d.live ? 'Set up. Send the photo now.' : 'Starts soon. Send the photo once it is up.'}</small>
                  </div>
                  <button type="button" className="btn-primary btn-sm" onClick={() => choose(d)}>
                    <Icon name="camera" size={16} />
                    Send photo
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input ref={input} className="sr-only" type="file" accept="image/*" capture="environment" aria-label="Choose a photo of the board" tabIndex={-1} onChange={(e) => { void picked(e.target.files?.[0]); e.target.value = ''; }} />
        </section>

        <section className="wz-card" aria-labelledby="pf-sent">
          <header>
            <h2 id="pf-sent" className="ow-h">
              Photos you sent
            </h2>
            <p className="ow-sub">Kept here, and shown to the advertiser on their booking.</p>
          </header>
          {sent.length === 0 ? (
            <p className="cv-none">Nothing sent yet.</p>
          ) : (
            <ul className="pf-grid">
              {sent.map((p) => (
                <li key={p.id} className="pf-item">
                  <img src={p.image} alt={`Photo of ${BOARD_BY_ID[p.boardId].name} sent on ${fmtDateFull(isoOf(p.sentAt))}`} />
                  <div>
                    <b>{BOARD_BY_ID[p.boardId].name}</b>
                    <small className="tabular">Sent {fmtDateFull(isoOf(p.sentAt))}</small>
                    <small className="tabular">{formatMoney(p.amount)} first payment goes out after the advertiser sees it</small>
                    <StatusChip label="Sent" tone="money" icon="check" />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="ws-note">Payment is not live yet, so nothing here moves money.</p>
      </main>

      <ConfirmDialog open={!!preview} title="Send this photo?" confirmLabel="Send photo" cancelLabel="Choose another" onConfirm={send} onCancel={close}>
        {preview && target && (
          <>
            <img className="pf-preview" src={preview} alt={`Your photo of ${BOARD_BY_ID[target.boardId].name}`} />
            <p>
              {BOARD_BY_ID[target.boardId].name}. Make sure the whole board and the banner can be seen.
            </p>
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
