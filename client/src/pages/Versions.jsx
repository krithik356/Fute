import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import Compare from './Compare.jsx';

// Version history for one project. Designers also get the upload form.
// The server enforces who may upload; `canUpload` only decides whether to show the form.
export default function Versions({ project, canUpload }) {
  const [versions, setVersions] = useState([]);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    api(`/projects/${project._id}/versions`)
      .then((d) => { setVersions(d.versions); setError(''); })
      .catch((e) => setError(e.message));
  }, [project._id]);

  useEffect(() => { setMessage(''); load(); }, [load]);

  async function upload(e) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const form = new FormData();
      form.append('file', file);
      const { version } = await api(`/projects/${project._id}/versions`, { method: 'POST', body: form });
      setMessage(`Uploaded as version ${version.versionNo}`);
      setFile(null);
      e.target.reset();
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <section className="card">
      <h2>{project.name}: versions</h2>

      {canUpload && (
        <form onSubmit={upload} className="row">
          <input type="file" accept=".txt,.pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
          <button disabled={!file || busy}>{busy ? 'Uploading…' : 'Upload new version'}</button>
        </form>
      )}
      {message && <p className="ok" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {versions.length === 0 && !error && <p>No versions yet.</p>}
      {versions.map((v) => (
        <details key={v._id} open={v === versions[0]}>
          <summary>
            <strong>v{v.versionNo}</strong> · {v.filename} · {v.uploadedBy.name} · {new Date(v.createdAt).toLocaleString()}
          </summary>
          <pre>{v.content}</pre>
        </details>
      ))}
    </section>
    {versions.length >= 2 && <Compare key={`${project._id}-${versions.length}`} project={project} versions={versions} />}
    </>
  );
}
