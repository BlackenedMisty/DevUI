import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Project } from '../lib/types';

export function GitSettings({ defaultProjectId }: { defaultProjectId?: string }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? '');
  const [status, setStatus] = useState('');
  const [diff, setDiff] = useState('');
  const [message, setMessage] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const project = projects.find(p => p.project_id === projectId) ?? null;

  useEffect(() => {
    api.projects().then(d => {
      setProjects(d.projects ?? []);
      if (!projectId) setProjectId(defaultProjectId || d.projects?.[0]?.project_id || '');
    }).catch(e => setError(String(e)));
  }, [defaultProjectId]);

  useEffect(() => {
    if (!projectId) return;
    const load = () => Promise.all([api.gitStatus(projectId), api.gitDiff(projectId)])
      .then(([s, d]) => { setStatus(s.stdout ?? s.error ?? ''); setDiff(d.stdout ?? ''); })
      .catch(e => setError(String(e)));
    load();
    const id = setInterval(load, 6000);
    return () => clearInterval(id);
  }, [projectId]);

  async function commit() {
    if (!projectId || !message.trim()) return;
    setBusy(true); setError(null);
    try { const r = await api.gitCommit(projectId, message.trim()); setOutput(JSON.stringify(r, null, 2)); setMessage(''); }
    catch (e) { setError(String(e)); } finally { setBusy(false); }
  }
  async function push() {
    if (!projectId) return;
    if (!confirm(`Push ${project?.branch ?? 'main'} to ${project?.remote ?? 'origin'}?`)) return;
    setBusy(true); setError(null);
    try { const r = await api.gitPush(projectId); setOutput(JSON.stringify(r, null, 2)); }
    catch (e) { setError(String(e)); } finally { setBusy(false); }
  }

  return (
    <div className="git-settings">
      <div className="git-settings__row">
        <label className="sr-only" htmlFor="git-project">Project</label>
        <select id="git-project" value={projectId} onChange={e => setProjectId(e.target.value)}>
          {projects.map(p => <option key={p.project_id} value={p.project_id}>{p.name}</option>)}
        </select>
        {project && <span className="status">{project.remote}/{project.branch}</span>}
      </div>
      <pre className="git__output">{status || 'Clean working tree'}</pre>
      {diff && <details><summary>Diff</summary><pre className="git__output">{diff}</pre></details>}
      <div className="git__commit">
        <label className="sr-only" htmlFor="git-message">Commit message</label>
        <input id="git-message" value={message} onChange={e => setMessage(e.target.value)} placeholder="Commit message" />
        <button className="btn" disabled={busy || !message.trim()} onClick={commit}>Commit</button>
        <button className="btn btn--primary" disabled={busy} onClick={push}>Push</button>
      </div>
      {output && <pre className="git__output">{output}</pre>}
      {error && <div role="alert" className="status btn--danger">{error}</div>}
    </div>
  );
}
