import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { toast } from '../toast.js';
import { Empty, Icon, Spinner, StatusPill, when } from '../ui.jsx';
import ChangeCard from './ChangeCard.jsx';

const FILTERS = ['PENDING', 'APPROVED', 'REJECTED'];

// Review queue with a status filter. Reviewers get the decision form; others see read-only status.
// The server enforces who may decide; `canDecide` only controls what is shown.
export default function Review({ canDecide, onChanged }) {
  const [status, setStatus] = useState('PENDING');
  const [changes, setChanges] = useState(null);
  const [form, setForm] = useState({}); // per change: { comment, confirm }
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/changes?status=${status}`).then((d) => { setChanges(d.changes); setError(''); }).catch((e) => setError(e.message));
  }, [status]);
  useEffect(() => { setChanges(null); load(); }, [load]);

  const set = (id, patch) => setForm((f) => ({ ...f, [id]: { ...f[id], ...patch } }));

  async function decide(c, decision) {
    const { comment = '', confirm = false } = form[c._id] || {};
    setBusyId(c._id);
    setError('');
    try {
      await api(`/changes/${c._id}/decision`, { method: 'POST', body: { decision, comment, confirmUncertain: confirm } });
      toast(decision === 'APPROVED' ? 'Change approved. Alerts sent to the department' : 'Change rejected');
    } catch (e) {
      setError(e.message); // e.g. already decided, or a comment is required
      toast(e.message, 'bad');
    } finally {
      setBusyId(null);
      load();
      onChanged?.();
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>{canDecide ? 'Review changes' : 'Change status'}</h2>
          <p className="sub">{canDecide ? 'Approve or reject each detected change.' : 'Follow what happened to the changes from your uploads.'}</p>
        </div>
        <div className="segmented">
          {FILTERS.map((f) => <button key={f} className={f === status ? 'active' : ''} onClick={() => setStatus(f)}>{f.toLowerCase()}</button>)}
        </div>
      </div>

      {error && <div className="notice bad" role="alert" style={{ marginBottom: '0.8rem' }}><Icon name="alert" />{error}</div>}
      {!changes && !error && <Spinner />}
      {changes?.length === 0 && (
        <Empty icon={status === 'PENDING' ? 'check' : 'inbox'} title={`No ${status.toLowerCase()} changes`} hint={status === 'PENDING' ? "You're all caught up." : undefined} />
      )}

      <div className="stack">
        {changes?.map((c) => {
          const f = form[c._id] || {};
          const uncertain = c.certainty === 'uncertain';
          return (
            <ChangeCard key={c._id} change={c} showStatus={status === 'PENDING' ? false : true}>
              {c.decisions.length > 0 && (
                <div className="history">
                  {c.decisions.map((d, i) => (
                    <p key={i}><StatusPill value={d.decision} /> <b>{d.reviewerName}</b> · {when(d.createdAt)}{d.comment && <span>“{d.comment}”</span>}</p>
                  ))}
                </div>
              )}
              {canDecide && c.status === 'PENDING' && (
                <div className="decide">
                  <input className="input" placeholder="Add a comment (required)" value={f.comment || ''} onChange={(e) => set(c._id, { comment: e.target.value })} />
                  {uncertain && (
                    <label className="check">
                      <input type="checkbox" checked={!!f.confirm} onChange={(e) => set(c._id, { confirm: e.target.checked })} />
                      I checked the source documents and want to approve this unverified change.
                    </label>
                  )}
                  <div className="row end">
                    <button className="btn danger" disabled={busyId === c._id || !f.comment?.trim()} onClick={() => decide(c, 'REJECTED')}><Icon name="x" size={16} />Reject</button>
                    <button className="btn success" disabled={busyId === c._id || !f.comment?.trim() || (uncertain && !f.confirm)} onClick={() => decide(c, 'APPROVED')}><Icon name="check" size={16} />Approve</button>
                  </div>
                </div>
              )}
            </ChangeCard>
          );
        })}
      </div>
    </section>
  );
}
