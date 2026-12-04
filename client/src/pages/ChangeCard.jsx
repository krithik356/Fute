// One change, shown the same way on every screen.
export default function ChangeCard({ change: c, children }) {
  return (
    <article className="change">
      <strong>{c.field}</strong> <span className={`badge ${c.certainty}`}>{c.certainty}</span>{' '}
      <span className="badge dept">{c.department}</span>{' '}
      {c.status && <span className={`badge ${c.status}`}>{c.status}</span>}
      {c.projectName && <small> · {c.projectName}{c.toVersionNo ? ` · v${String(c.fromVersionNo)} → v${String(c.toVersionNo)}` : ''}</small>}
      <p>{c.oldValue || '—'} → <b>{c.newValue || '—'}</b></p>
      <small>Old: “{c.oldEvidence}” · New: “{c.newEvidence}”</small>
      {c.suggestedAction && <p><em>Suggested action:</em> {c.suggestedAction}</p>}
      {c.certainty === 'uncertain' && <p className="error">Evidence could not be verified in the documents. Check before approving.</p>}
      {children}
    </article>
  );
}
