import { useState } from 'react';
import { api } from '../api.js';
import { Icon } from '../ui.jsx';

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await api('/auth/login', { method: 'POST', body: { email, password } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <section className="login-hero">
        <h1>Every design change, reviewed before it reaches sales.</h1>
        <p>Upload a revised brief. AI spots what changed. The right people see the impact once an authorised reviewer approves it.</p>
        <ul>
          <li><span><Icon name="upload" size={16} /></span>Versioned briefs, never overwritten</li>
          <li><span><Icon name="sparkles" size={16} /></span>AI change detection with verified evidence</li>
          <li><span><Icon name="check" size={16} /></span>Reviewer approval with a full audit trail</li>
          <li><span><Icon name="bell" size={16} /></span>In-app alerts for Marketing and Sales</li>
        </ul>
      </section>
      <section className="login-side">
        <form className="login-card" onSubmit={submit}>
          <div>
            <h2>Welcome back</h2>
            <p className="sub">Sign in to Project Change Desk</p>
          </div>
          <label className="field">Email
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          <label className="field">Password
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && <div className="notice bad" role="alert"><Icon name="alert" />{error}</div>}
          <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </section>
    </div>
  );
}
