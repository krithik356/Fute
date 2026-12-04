import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Versions from './Versions.jsx';
import Review from './Review.jsx';
import Feed from './Feed.jsx';
import Alerts from './Alerts.jsx';

// Tabs per role. These only decide what is SHOWN; the server enforces what is allowed.
const TABS = {
  DESIGNER: ['Versions', 'Change status', 'Approved feed'],
  REVIEWER: ['Review', 'Versions', 'Approved feed'],
  MARKETING: ['Approved feed', 'Alerts'],
};

export default function Home({ session, onLogout }) {
  const { user, organisation } = session;
  const tabs = TABS[user.role];
  const [tab, setTab] = useState(tabs[0]);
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
        <span>{user.name} ({user.role.toLowerCase()}, {user.department})</span>
        <button onClick={logout}>Log out</button>
      </header>
      <nav className="tabs">
        {tabs.map((t) => <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
      <main>
        {tab === 'Versions' && (
          <>
            <section className="card">
              <h2>Projects</h2>
              <div className="row">
                {projects.map((p) => (
                  <button key={p._id} className={selected?._id === p._id ? 'active' : ''} onClick={() => setSelected(p)}>{p.name}</button>
                ))}
              </div>
            </section>
            {selected && <Versions project={selected} canUpload={user.role === 'DESIGNER'} />}
          </>
        )}
        {tab === 'Review' && <Review canDecide />}
        {tab === 'Change status' && <Review canDecide={false} />}
        {tab === 'Approved feed' && <Feed />}
        {tab === 'Alerts' && <Alerts department={user.department} />}
      </main>
    </>
  );
}
