import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Empty, Icon, Spinner, sentence, when } from '../ui.jsx';
import ChangeCard from './ChangeCard.jsx';

// Approved changes only: the current approved state, then the full approved-change feed.
export default function Feed() {
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/feed').then(setFeed).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="notice bad" role="alert"><Icon name="alert" />{error}</div>;
  if (!feed) return <Spinner />;

  return (
    <>
      <section className="card">
        <div className="card-head"><div><h2>Current approved state</h2><p className="sub">What is true right now, after approvals.</p></div></div>
        {feed.current.length === 0 ? <Empty title="Nothing approved yet" hint="Approved changes will appear here." /> : (
          <table>
            <thead><tr><th>Project</th><th>Field</th><th>Approved value</th><th>From</th></tr></thead>
            <tbody>
              {feed.current.map((c) => (
                <tr key={`${c.projectName}-${c.field}`}>
                  <td>{c.projectName}</td><td>{sentence(c.field)}</td><td><b>{c.value}</b></td><td className="sub">v{c.versionNo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <div className="card-head"><div><h2>Approved changes</h2><p className="sub">Newest first.</p></div></div>
        {feed.items.length === 0 && <Empty icon="inbox" title="No approved changes yet" />}
        <div className="stack">
          {feed.items.map((c) => (
            <ChangeCard key={c._id} change={c}>
              <p className="sub">Approved by <b>{c.approvedBy}</b> · {when(c.approvedAt)}</p>
            </ChangeCard>
          ))}
        </div>
      </section>
    </>
  );
}
