import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

// Pick two versions, run the AI comparison, see the detected changes.
// FAILED comparisons stay in the list with a Retry button.
export default function Compare({ project, versions }) {
  const [toId, setToId] = useState(versions[0]._id); // versions arrive newest first
  const [fromId, setFromId] = useState(versions[1]._id);
  const [list, setList] = useState([]);
  const [detail, setDetail] = useState(null); // { comparison, changes }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const loadList = useCallback(
    () => api(`/projects/${project._id}/comparisons`).then((d) => setList(d.comparisons)).catch(() => {}),
    [project._id]
  );
  useEffect(() => { setDetail(null); loadList(); }, [loadList]);

  async function run(fn) {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const d = await fn();
      if (d.message) setNote(d.message);
      else setDetail(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      loadList(); // a failed run still created a retryable record
    }
  }

  const compare = () => run(() => api(`/projects/${project._id}/comparisons`, { method: 'POST', body: { fromVersionId: fromId, toVersionId: toId } }));
  const retry = (id) => run(() => api(`/comparisons/${id}/retry`, { method: 'POST', body: {} }));
  const open = (id) => run(() => api(`/comparisons/${id}`));

  const options = versions.map((v) => <option key={v._id} value={v._id}>v{v.versionNo} · {v.filename}</option>);

  return (
    <section className="card">
      <h2>Compare versions (AI)</h2>
      <div className="row">
        <label>From (older)<select value={fromId} onChange={(e) => setFromId(e.target.value)}>{options}</select></label>
        <label>To (newer)<select value={toId} onChange={(e) => setToId(e.target.value)}>{options}</select></label>
        <button onClick={compare} disabled={busy || fromId === toId}>{busy ? 'Working…' : 'Compare'}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}

      {list.length > 0 && (
        <table>
          <thead><tr><th>Comparison</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c._id}>
                <td>v{c.fromVersionNo} → v{c.toVersionNo}</td>
                <td><span className={`badge ${c.status}`}>{c.status}</span> {c.error && <small>{c.error}</small>}</td>
                <td>
                  {c.status === 'READY' && <button disabled={busy} onClick={() => open(c._id)}>View</button>}
                  {c.status === 'FAILED' && <button disabled={busy} onClick={() => retry(c._id)}>Retry</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {detail && (
        <>
          <h3>{detail.changes.length} change(s) found{detail.reused ? ' (saved result, no new AI cost)' : ''}</h3>
          {detail.changes.map((c) => (
            <article key={c._id} className="change">
              <strong>{c.field}</strong> <span className={`badge ${c.certainty}`}>{c.certainty}</span>{' '}
              <span className="badge dept">{c.department}</span>
              <p>{c.oldValue || '—'} → <b>{c.newValue || '—'}</b></p>
              <small>Old: “{c.oldEvidence}” · New: “{c.newEvidence}”</small>
              <p><em>Suggested action:</em> {c.suggestedAction}</p>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
