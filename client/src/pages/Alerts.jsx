import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { toast } from '../toast.js';
import { Empty, Icon, Spinner, when } from '../ui.jsx';
import ChangeCard from './ChangeCard.jsx';

// In-app alerts for the signed-in user's department (no email, no WhatsApp).
export default function Alerts({ department, onUnread }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/alerts').then((d) => { setData(d); onUnread?.(d.unread); }).catch((e) => setError(e.message));
  }, [onUnread]);
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function markRead(id) {
    try {
      await api(`/alerts/${id}/read`, { method: 'POST', body: {} });
      load();
    } catch (e) {
      toast(e.message, 'bad');
    }
  }

  if (error) return <div className="notice bad" role="alert"><Icon name="alert" />{error}</div>;
  if (!data) return <Spinner />;

  return (
    <section className="card">
      <div className="card-head">
        <div><h2>Alerts for {department}</h2><p className="sub">{data.unread} unread. These appear when a reviewer approves a change that affects your department.</p></div>
      </div>
      {data.alerts.length === 0 && <Empty icon="bell" title="No alerts yet" hint="You'll see them here as soon as a change is approved." />}
      <div className="stack">
        {data.alerts.map((a) => (
          <div key={a._id} className={`alert-item ${a.read ? 'read' : ''}`}>
            <ChangeCard change={a.change}>
              <div className="row">
                <span className="sub grow">{a.read ? 'Read' : 'New'} · {when(a.createdAt)}</span>
                {!a.read && <button className="btn sm" onClick={() => markRead(a._id)}><Icon name="check" size={14} />Mark as read</button>}
              </div>
            </ChangeCard>
          </div>
        ))}
      </div>
    </section>
  );
}
