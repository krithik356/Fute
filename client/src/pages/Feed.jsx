import { useEffect, useState } from 'react';
import { api } from '../api.js';
import ChangeCard from './ChangeCard.jsx';

// Approved changes only: the current approved state, then the full approved-change feed.
export default function Feed() {
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/feed').then(setFeed).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!feed) return <p>Loading…</p>;

  return (
    <>
      <section className="card">
        <h2>Current approved state</h2>
        {feed.current.length === 0 ? <p>Nothing approved yet.</p> : (
          <table>
            <thead><tr><th>Project</th><th>Field</th><th>Approved value</th><th>From version</th></tr></thead>
            <tbody>
              {feed.current.map((c) => (
                <tr key={`${c.projectName}-${c.field}`}><td>{c.projectName}</td><td>{c.field}</td><td><b>{c.value}</b></td><td>v{c.versionNo}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="card">
        <h2>Approved changes</h2>
        {feed.items.map((c) => (
          <ChangeCard key={c._id} change={{ ...c, status: undefined }}>
            <p className="history">Approved by {c.approvedBy}, {new Date(c.approvedAt).toLocaleString()}</p>
          </ChangeCard>
        ))}
      </section>
    </>
  );
}
