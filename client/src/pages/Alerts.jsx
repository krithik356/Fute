import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import ChangeCard from './ChangeCard.jsx';

// In-app alerts for the signed-in user's department (no email, no WhatsApp).
export default function Alerts({ department }) {
  const [data, setData] = useState({ alerts: [], unread: 0 });
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/alerts').then(setData).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function markRead(id) {
    try {
      await api(`/alerts/${id}/read`, { method: 'POST', body: {} });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section className="card">
      <h2>Alerts for {department} ({data.unread} unread)</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {data.alerts.length === 0 && <p>No alerts yet.</p>}
      {data.alerts.map((a) => (
        <div key={a._id} className={a.read ? 'alert read' : 'alert'}>
          <ChangeCard change={{ ...a.change, status: undefined }}>
            <div className="row">
              <small>{new Date(a.createdAt).toLocaleString()}</small>
              {!a.read && <button onClick={() => markRead(a._id)}>Mark as read</button>}
            </div>
          </ChangeCard>
        </div>
      ))}
    </section>
  );
}
