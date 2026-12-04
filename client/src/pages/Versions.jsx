import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { toast } from '../toast.js';
import { Empty, Icon, Spinner, when } from '../ui.jsx';
import Compare from './Compare.jsx';

// Version history for one project. Designers also get the upload area.
// The server enforces who may upload; `canUpload` only decides whether to show it.
export default function Versions({ project, canUpload }) {
  const [versions, setVersions] = useState(null);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  const load = useCallback(() => {
    api(`/projects/${project._id}/versions`)
      .then((d) => { setVersions(d.versions); setError(''); })
      .catch((e) => setError(e.message));
  }, [project._id]);

  useEffect(() => { setVersions(null); setFile(null); load(); }, [load]);

  async function upload() {
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const { version } = await api(`/projects/${project._id}/versions`, { method: 'POST', body: form });
      toast(`Uploaded as version ${version.versionNo}`);
      setFile(null);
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
        <div className="card-head">
          <div><h2>{project.name}: versions</h2><p className="sub">Each upload becomes a new, permanent version.</p></div>
        </div>

        {canUpload && (
          <div className="stack" style={{ marginBottom: '1.1rem' }}>
            <label
              className={`dropzone ${over ? 'over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); setFile(e.dataTransfer.files[0] || null); }}
            >
              <Icon name="upload" size={24} />
              <strong>{file ? file.name : 'Drop a revised brief here, or click to choose'}</strong>
              <small>TXT or text-based PDF</small>
              <input type="file" accept=".txt,.pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
            </label>
            <div className="row end">
              <button className="btn primary" onClick={upload} disabled={!file || busy}>{busy ? 'Uploading…' : 'Upload new version'}</button>
            </div>
          </div>
        )}
        {error && <div className="notice bad" role="alert" style={{ marginBottom: '0.8rem' }}><Icon name="alert" />{error}</div>}

        {!versions && !error && <Spinner />}
        {versions?.length === 0 && <Empty icon="file" title="No versions yet" hint="Upload the first brief to get started." />}
        <div className="timeline">
          {versions?.map((v, i) => (
            <details key={v._id} className="version" open={i === 0}>
              <summary>
                <span className="vbadge">v{v.versionNo}</span>
                <span className="vinfo"><b>{v.filename}</b><span>{v.uploadedBy.name} · {when(v.createdAt)}</span></span>
              </summary>
              <pre>{v.content}</pre>
            </details>
          ))}
        </div>
      </section>
      {versions?.length >= 2 && <Compare key={`${project._id}-${versions.length}`} project={project} versions={versions} />}
    </>
  );
}
