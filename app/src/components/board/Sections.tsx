import type { Board } from '../../domain/types';
import { litText, sizeText } from '../labels';



export function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: React.ReactNode }) {
  return (
    <section className="sec" aria-labelledby={id}>
      <div className="sec-head">
        <h2 id={id} className="t-title2">
          {title}
        </h2>
        {lead && <p className="muted t-callout">{lead}</p>}
      </div>
      {children}
    </section>
  );
}

export function Facts({ b }: { b: Board }) {
  return (
    <dl className="facts">
      <div>
        <dt>Size</dt>
        <dd>{sizeText(b)}</dd>
      </div>
      <div>
        <dt>Format</dt>
        <dd>{b.format === 'DIGITAL' ? 'Digital screen' : 'Static'}</dd>
      </div>
      <div>
        <dt>Lighting</dt>
        <dd>{litText(b)}</dd>
      </div>
      <div>
        <dt>Face area</dt>
        <dd className="tabular">{b.sizeFt.w * b.sizeFt.h}&nbsp;sq&nbsp;ft</dd>
      </div>
    </dl>
  );
}
