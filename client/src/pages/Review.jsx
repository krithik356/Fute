import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import ChangeCard from './ChangeCard.jsx';

const FILTERS = ['PENDING', 'APPROVED', 'REJECTED'];

// Review queue with a status filter. Reviewers get the decision form; others see read-only status.
// The server enforces who may decide; `canDecide` only controls what is shown.
export default function Review({ canDecide }) {
  const [status, setStatus] = useState('PENDING');
  const [changes, setChanges] = useState([]);
  const [comments, setComments] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/changes?status=${status}`).then((d) => { setChanges(d.changes); setError(''); }).catch((e) => setError(e.message));
  }, [status]);
  useEffect(load, [load]);

  async function decide(id, decision) {
    setBusyId(id);
    setError('');
    try {
      await api(`/changes/${id}/decision`, { method: 'POST', body: { decision, comment: comments[id] || '' } });
    } catch (e) {
      setError(e.message); // e.g. "already decided" or "a comment is required"
    } finally {
      setBusyId(null);
      load();
    }
  }

  return (
    <section className="card">
      <h2>{canDecide ? 'Review changes' : 'Change status'}</h2>
      <div className="row">
        {FILTERS.map((f) => (
          <button key={f} className={f === status ? 'active' : ''} onClick={() => setStatus(f)}>{f.toLowerCase()}</button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {changes.length === 0 && !error && <p>No {status.toLowerCase()} changes.</p>}

      {changes.map((c) => (
        <ChangeCard key={c._id} change={c}>
          {c.decisions.map((d, i) => (
            <p key={i} className="history">
              <b>{d.decision}</b> by {d.reviewerName}, {new Date(d.createdAt).toLocaleString()}{d.comment && <>: “{d.comment}”</>}
            </p>
          ))}
          {canDecide && c.status === 'PENDING' && (
            <div className="row">
              <input
                placeholder="Comment (required)"
                value={comments[c._id] || ''}
                onChange={(e) => setComments({ ...comments, [c._id]: e.target.value })}
              />
              <button disabled={busyId === c._id} onClick={() => decide(c._id, 'APPROVED')}>Approve</button>
              <button disabled={busyId === c._id} onClick={() => decide(c._id, 'REJECTED')}>Reject</button>
            </div>
          )}
        </ChangeCard>
      ))}
    </section>
  );
}
