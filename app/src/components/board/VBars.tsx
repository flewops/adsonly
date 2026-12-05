/**
 * The product's one column chart: quiet gridlines, slim bars with softly rounded tops, a value tag on the highlighted bar
 * (and on any bar you hover or focus), a caption under each. The highlighted bar is the tallest unless one is named.
 */
export function VBars({ rows, label, thin, short, highlight }: { rows: { label: string; value: number; text: string; show?: boolean }[]; label: string; thin?: boolean; short?: boolean; highlight?: number }) {
  const top = Math.max(...rows.map((r) => r.value));
  return (
    <ol className={`vb ${thin ? 'is-thin' : ''} ${short ? 'is-short' : ''}`} aria-label={label}>
      {rows.map((r, i) => (
        <li key={i} className={(highlight === undefined ? r.value === top : i === highlight) ? 'is-top' : ''} tabIndex={0} aria-label={`${r.label || 'Hour ' + i}: ${r.text}`}>
          <i aria-hidden="true">
            <b style={{ height: `${Math.max(3, (r.value / top) * 100)}%` }}>{r.show === false ? null : <em className="tabular">{r.text}</em>}</b>
          </i>
          <span>{r.label}</span>
        </li>
      ))}
    </ol>
  );
}
