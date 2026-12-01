import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Project } from '../lib/types';

export function ProjectPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ project_id: '', name: '', path: '', remote: 'origin', branch: 'main' });

  async function refresh() {
    try { const data = await api.projects(); setProjects(data.projects ?? []); }
    catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { refresh(); }, []);
  useEffect(() => { if (!value && projects[0]) onChange(projects[0].project_id); }, [projects, value, onChange]);

  async function create() {
    setError('');
    try {
      const item = await api.createProject(form);
      await refresh();
      onChange(item.project_id);
      setOpen(false);
      setForm({ project_id: '', name: '', path: '', remote: 'origin', branch: 'main' });
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <div className="project-picker">
      <label className="sr-only" htmlFor="project">Project</label>
      <select id="project" value={value} onChange={e => onChange(e.target.value)}>
        <option value="">No project</option>
        {projects.map(p => <option key={p.project_id} value={p.project_id}>{p.name}</option>)}
      </select>
      <button type="button" className="btn btn--icon" aria-label="New project" onClick={() => setOpen(true)}>＋</button>
      {open && (
        <div className="project-modal" role="dialog" aria-label="New project">
          <div className="project-modal__inner">
            <h3>New project</h3>
            <label>Name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value, project_id: form.project_id || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })} placeholder="Beluchis Pizza" /></label>
            <label>Project id<input value={form.project_id} onChange={e => setForm({ ...form, project_id: e.target.value })} placeholder="beluchis" /></label>
            <label>Path<input value={form.path} onChange={e => setForm({ ...form, path: e.target.value })} placeholder="/opt/dev/VibeCoding/Beluchis_pizza" /></label>
            <label>Remote<input value={form.remote} onChange={e => setForm({ ...form, remote: e.target.value })} /></label>
            <label>Branch<input value={form.branch} onChange={e => setForm({ ...form, branch: e.target.value })} /></label>
            {error && <p role="alert" className="status btn--danger">{error}</p>}
            <div className="project-modal__actions">
              <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
              <button className="btn btn--primary" onClick={create} disabled={!form.name.trim() || !form.project_id.trim() || !form.path.trim()}>Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
