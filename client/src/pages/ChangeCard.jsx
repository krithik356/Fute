import { Icon, Pill, StatusPill, sentence } from '../ui.jsx';

// One change, shown the same way on every screen. Left stripe colour = how certain the AI was.
export default function ChangeCard({ change: c, showStatus = false, children }) {
  const versions = c.toVersionNo ? ` · v${c.fromVersionNo} → v${c.toVersionNo}` : '';
  return (
    <article className={`change ${c.certainty}`}>
      <div className="change-top">
        <div>
          <h3 className="change-title">{sentence(c.field)}</h3>
          {c.projectName && <div className="change-meta">{c.projectName}{versions}</div>}
        </div>
        <div className="pills">
          {showStatus && <StatusPill value={c.status} />}
          <Pill kind="brand">{c.department}</Pill>
          <StatusPill value={c.certainty} />
        </div>
      </div>

      <div className="diff">
        <span className="val old">{c.oldValue || 'none'}</span>
        <Icon name="arrow" size={16} />
        <span className="val new">{c.newValue || 'none'}</span>
      </div>

      <div className="quotes">
        <p className="quote"><b>Before</b>{c.oldEvidence ? `“${c.oldEvidence}”` : '—'}</p>
        <p className="quote"><b>After</b>{c.newEvidence ? `“${c.newEvidence}”` : '—'}</p>
      </div>

      {c.suggestedAction && <p className="action"><Icon name="sparkles" size={16} /><span><b>Suggested action:</b> {c.suggestedAction}</span></p>}
      {c.certainty === 'uncertain' && (
        <div className="notice bad"><Icon name="alert" />The quoted evidence could not be found in the documents. Check the source before approving.</div>
      )}
      {children}
    </article>
  );
}
