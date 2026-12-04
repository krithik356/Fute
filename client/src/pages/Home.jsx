import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Versions from './Versions.jsx';

// Placeholder menu for screens built in later phases. The server decides what is really allowed.
const COMING = {
  DESIGNER: [],
  REVIEWER: ['Pending review', 'Decision history', 'Approved changes'],
  MARKETING: ['Approved changes', 'Alerts'],
};
const CAN_SEE_VERSIONS = ['DESIGNER', 'REVIEWER'];

export default function Home({ session, onLogout }) {
  const { user, organisation } = session;
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api('/projects')
      .then((d) => { setProjects(d.projects); setSelected(d.projects[0] || null); })
      .catch(() => setProjects([]));
  }, []);

  async function logout() {
    await api('/auth/logout', { method: 'POST', body: {} });
    onLogout();
  }

  return (
    <>
      <header style={{ background: organisation.branding.primaryColor }}>
        <strong>{organisation.branding.logoText || organisation.name}</strong>
        <span>{organisation.name} — {organisation.branding.tagline}</span>
        <span className="spacer" />
        <span>{user.name} ({user.role.toLowerCase()})</span>
        <button onClick={logout}>Log out</button>
      </header>
      <main>
        <section className="card">
          <h2>Projects</h2>
          <div className="row">
            {projects.map((p) => (
              <button key={p._id} className={selected?._id === p._id ? 'active' : ''} onClick={() => setSelected(p)}>
                {p.name}
              </button>
            ))}
          </div>
        </section>

        {selected && CAN_SEE_VERSIONS.includes(user.role) && (
          <Versions project={selected} canUpload={user.role === 'DESIGNER'} />
        )}

        {COMING[user.role].length > 0 && (
          <section className="card">
            <h2>Your workspace</h2>
            <ul>{COMING[user.role].map((m) => <li key={m}>{m} <em>(coming in a later phase)</em></li>)}</ul>
          </section>
        )}
      </main>
    </>
  );
}
