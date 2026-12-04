import { useEffect, useState } from 'react';
import { api } from './api.js';
import { subscribe } from './toast.js';
import { Icon, Spinner } from './ui.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';

function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => subscribe((t) => {
    setItems((list) => [...list, t]);
    setTimeout(() => setItems((list) => list.filter((x) => x.id !== t.id)), 3800);
  }), []);
  return (
    <div className="toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}><Icon name={t.type === 'bad' ? 'alert' : 'check'} />{t.message}</div>
      ))}
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(null); // { user, organisation }
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/auth/me').then(setSession).catch(() => setSession(null)).finally(() => setLoading(false));
  }, []);

  // The organisation's colour themes the whole app (everything is built from --brand).
  useEffect(() => {
    const color = session?.organisation.branding.primaryColor;
    if (color) document.documentElement.style.setProperty('--brand', color);
    else document.documentElement.style.removeProperty('--brand');
  }, [session]);

  return (
    <>
      {loading ? <Spinner /> : session ? <Home session={session} onLogout={() => setSession(null)} /> : <Login onLogin={setSession} />}
      <Toaster />
    </>
  );
}
