import { useEffect, useState } from 'react';
import { api } from './api.js';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';

export default function App() {
  const [session, setSession] = useState(null); // { user, organisation }
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/auth/me').then(setSession).catch(() => setSession(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="center">Loading…</p>;
  if (!session) return <Login onLogin={setSession} />;
  return <Home session={session} onLogout={() => setSession(null)} />;
}
