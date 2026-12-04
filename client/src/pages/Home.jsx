import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Avatar, Icon, sentence } from '../ui.jsx';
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
const POLL_MS = 30000;

export default function Home({ session, onLogout }) {
  const { user, organisation } = session;
  const tabs = TABS[user.role];
  const [tab, setTab] = useState(tabs[0]);
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);
  const [badge, setBadge] = useState({ Review: 0, Alerts: 0 }); // reviewers: pending count, others: unread alerts

  useEffect(() => {
    if (user.role === 'MARKETING') return;
    api('/projects').then((d) => { setProjects(d.projects); setSelected(d.projects[0] || null); }).catch(() => {});
  }, [user.role]);

  // In-app "notification": poll the counts so a new alert or pending change shows up without a refresh.
  const refreshBadges = useCallback(async () => {
    try {
      if (user.role === 'REVIEWER') {
        const d = await api('/changes?status=PENDING&limit=200');
        setBadge((b) => ({ ...b, Review: d.changes.length }));
      } else if (user.role === 'MARKETING') {
        const d = await api('/alerts');
        setBadge((b) => ({ ...b, Alerts: d.unread }));
      }
    } catch { /* badges are a convenience; ignore failures */ }
  }, [user.role]);

  useEffect(() => {
    refreshBadges();
    const timer = setInterval(refreshBadges, POLL_MS);
    return () => clearInterval(timer);
  }, [refreshBadges]);

  useEffect(() => {
    const n = badge.Review + badge.Alerts;
    document.title = `${n ? `(${n}) ` : ''}${organisation.name} · Project Change Desk`;
  }, [badge, organisation.name]);

  async function logout() {
    await api('/auth/logout', { method: 'POST', body: {} });
    onLogout();
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="logo">{organisation.branding.logoText || organisation.name}</div>
          <div>
            <div className="org-name">{organisation.name}</div>
            <div className="org-tag">{organisation.branding.tagline}</div>
          </div>
          <span className="spacer" />
          <div className="user-chip">
            <div className="user-meta"><b>{user.name}</b><span>{sentence(user.role.toLowerCase())} · {user.department}</span></div>
            <Avatar name={user.name} />
          </div>
          <button className="btn ghost sm" onClick={logout}>Log out</button>
        </div>
        <nav className="nav">
          {tabs.map((t) => (
            <button key={t} className={`tab ${t === tab ? 'active' : ''}`} onClick={() => setTab(t)}>
              {t}{badge[t] > 0 && <span className="count">{badge[t]}</span>}
            </button>
          ))}
        </nav>
      </header>

      <main className="page">
        {tab === 'Versions' && (
          <>
            {projects.length > 1 && (
              <div className="segmented" role="tablist">
                {projects.map((p) => (
                  <button key={p._id} className={selected?._id === p._id ? 'active' : ''} onClick={() => setSelected(p)}>{p.name}</button>
                ))}
              </div>
            )}
            {selected ? <Versions project={selected} canUpload={user.role === 'DESIGNER'} /> : (
              <div className="card"><div className="empty"><div className="empty-icon"><Icon name="file" size={22} /></div><strong>No projects</strong></div></div>
            )}
          </>
        )}
        {tab === 'Review' && <Review canDecide onChanged={refreshBadges} />}
        {tab === 'Change status' && <Review canDecide={false} />}
        {tab === 'Approved feed' && <Feed />}
        {tab === 'Alerts' && <Alerts department={user.department} onUnread={(n) => setBadge((b) => ({ ...b, Alerts: n }))} />}
      </main>
    </>
  );
}
