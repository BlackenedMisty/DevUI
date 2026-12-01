import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Project } from '../lib/types';

export function GitPanel() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>('');
  const [status, setStatus] = useState('');
  const [diff, setDiff] = useState('');
  const [message, setMessage] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const project = projects.find(p => p.project_id === projectId) ?? null;

  useEffect(() => { api.projects().then(d => { setProjects(d.projects ?? []); if (!projectId && d.projects?.[0]) setProjectId(d.projects[0].project_id); }).catch(e => setError(String(e))); }, []);
  useEffect(() => {
    if (!projectId || !open) return;
    const load = () => Promise.all([api.gitStatus(projectId), api.gitDiff(projectId)]).then(([s, d]) => { setStatus(s.stdout ?? s.error ?? ''); setDiff(d.stdout ?? ''); }).catch(e => setError(String(e)));
    load(); const id = setInterval(load, 5000); return () => clearInterval(id);
  }, [projectId, open]);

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

  if (projects.length === 0 && !error) return null;
  return (
    <section className={`git ${open ? '' : 'git--collapsed'}`} aria-label="Git">
      <div className="git__head">
        <h2 className="git__title">Git</h2>
        <button className="btn btn--icon" aria-label={open ? 'Collapse Git panel' : 'Expand Git panel'} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? '▾' : '▸'}</button>
        {open && <>
          <label className="sr-only" htmlFor="git-project">Project</label>
          <select id="git-project" value={projectId} onChange={e => setProjectId(e.target.value)}>
            {projects.map(p => <option key={p.project_id} value={p.project_id}>{p.name}</option>)}
          </select>
        </>}
      </div>
      {!open && project && <div className="status">{project.name} · {project.branch}</div>}
      {open && <>
      {project && <div className="status">{project.remote}/{project.branch}</div>}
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
      </>}
    </section>
  );
}
