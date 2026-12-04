import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { toast } from '../toast.js';
import { Empty, Icon, StatusPill } from '../ui.jsx';
import ChangeCard from './ChangeCard.jsx';

// Pick two versions, run the AI comparison, see the detected changes.
// FAILED comparisons stay in the run list with a Retry button.
export default function Compare({ project, versions }) {
  const [toId, setToId] = useState(versions[0]._id); // versions arrive newest first
  const [fromId, setFromId] = useState(versions[1]._id);
  const [runs, setRuns] = useState([]);
  const [detail, setDetail] = useState(null); // { comparison, changes, reused }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadRuns = useCallback(
    () => api(`/projects/${project._id}/comparisons`).then((d) => setRuns(d.comparisons)).catch(() => {}),
    [project._id]
  );
  useEffect(() => { setDetail(null); loadRuns(); }, [loadRuns]);

  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      const d = await fn();
      if (d.message) toast(d.message);
      else { setDetail(d); toast(d.reused ? 'Showing the saved result (no new AI cost)' : `${d.changes.length} change(s) found`); }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      loadRuns(); // a failed run is saved too, and stays retryable
    }
  }

  const compare = () => run(() => api(`/projects/${project._id}/comparisons`, { method: 'POST', body: { fromVersionId: fromId, toVersionId: toId } }));
  const retry = (id) => run(() => api(`/comparisons/${id}/retry`, { method: 'POST', body: {} }));
  const open = (id) => run(() => api(`/comparisons/${id}`));

  const options = versions.map((v) => <option key={v._id} value={v._id}>v{v.versionNo} · {v.filename}</option>);

  return (
    <section className="card">
      <div className="card-head">
        <div><h2>Compare versions</h2><p className="sub">AI finds what changed and quotes the evidence.</p></div>
      </div>

      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label className="field grow">Older version<select className="input" value={fromId} onChange={(e) => setFromId(e.target.value)}>{options}</select></label>
        <Icon name="arrow" size={18} />
        <label className="field grow">Newer version<select className="input" value={toId} onChange={(e) => setToId(e.target.value)}>{options}</select></label>
        <button className="btn primary" onClick={compare} disabled={busy || fromId === toId}>
          <Icon name="sparkles" size={16} />{busy ? 'Analysing…' : 'Compare with AI'}
        </button>
      </div>
      {error && <div className="notice bad" role="alert" style={{ marginTop: '0.9rem' }}><Icon name="alert" />{error}</div>}

      {runs.length > 0 && (
        <table style={{ marginTop: '1rem' }}>
          <thead><tr><th>Comparison</th><th>Status</th><th>Tokens (in/out)</th><th /></tr></thead>
          <tbody>
            {runs.map((c) => (
              <tr key={c._id}>
                <td><b>v{c.fromVersionNo} → v{c.toVersionNo}</b></td>
                <td><StatusPill value={c.status} />{c.error && <div className="sub">{c.error}</div>}</td>
                <td className="sub">{c.tokenUsage.input} / {c.tokenUsage.output}</td>
                <td className="row end">
                  {c.status === 'READY' && <button className="btn sm" disabled={busy} onClick={() => open(c._id)}>View</button>}
                  {c.status === 'FAILED' && <button className="btn sm primary" disabled={busy} onClick={() => retry(c._id)}>Retry</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {detail && (
        <div className="stack" style={{ marginTop: '1.2rem' }}>
          <h3>{detail.changes.length} change{detail.changes.length === 1 ? '' : 's'} detected</h3>
          {detail.changes.length === 0 && <Empty icon="check" title="No differences found" />}
          {detail.changes.map((c) => <ChangeCard key={c._id} change={c} showStatus />)}
        </div>
      )}
    </section>
  );
}
