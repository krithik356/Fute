// Small shared building blocks: icons, pills, empty/loading states, avatar.
const PATHS = {
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18M6 6l12 12',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  sparkles: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z',
  arrow: 'M5 12h14M12 5l7 7-7 7',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
};

export function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

// kind: ok | warn | bad | brand | muted
export const Pill = ({ kind = 'muted', children }) => <span className={`pill ${kind}`}>{children}</span>;

const KIND = {
  stated: 'ok', inferred: 'warn', uncertain: 'bad',
  APPROVED: 'ok', REJECTED: 'bad', PENDING: 'warn',
  READY: 'ok', FAILED: 'bad', PROCESSING: 'warn',
};
export const StatusPill = ({ value }) => <Pill kind={KIND[value] || 'muted'}>{value.toLowerCase()}</Pill>;

export const Empty = ({ icon = 'inbox', title, hint }) => (
  <div className="empty">
    <div className="empty-icon"><Icon name={icon} size={22} /></div>
    <strong>{title}</strong>
    {hint && <span>{hint}</span>}
  </div>
);

export const Spinner = ({ label = 'Loading…' }) => (
  <div className="loading" role="status"><span className="spinner" />{label}</div>
);

export const initials = (name = '') => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const Avatar = ({ name }) => <span className="avatar" aria-hidden="true">{initials(name)}</span>;

export const sentence = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);
export const when = (d) => new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
