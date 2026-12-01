import { useState } from 'react';
import type { Conversation } from '../lib/types';

interface Props {
  conversations: Conversation[];
  activeId: string | null;
  open: boolean;
  onNew: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onToggle: () => void;
  onSettings: () => void;
}

export function Sidebar({ conversations, activeId, open, onNew, onSelect, onRename, onDelete, onToggle, onSettings }: Props) {
  return (
    <aside className="sidebar" data-open={open} aria-label="Conversations">
      <div className="sidebar__top">
        <button className="btn btn--icon" aria-label="Toggle sidebar" onClick={onToggle}>☰</button>
        <span className="brand">DevUI</span>
        <button className="btn btn--primary" onClick={onNew}>New</button>
      </div>
      <ul className="conversation-list">
        {conversations.map(c => <ConversationItem key={c.id} c={c} active={c.id === activeId} onSelect={onSelect} onRename={onRename} onDelete={onDelete} />)}
        {conversations.length === 0 && <li className="empty">No chats yet.</li>}
      </ul>
      <div className="sidebar__footer">
        <button className="btn sidebar__settings" onClick={onSettings}>⚙ Settings</button>
        <span className="status">PVT · no auth · `devui` schema</span>
      </div>
    </aside>
  );
}

function ConversationItem({ c, active, onSelect, onRename, onDelete }: { c: Conversation; active: boolean; onSelect: (id: string) => void; onRename: (id: string, title: string) => void; onDelete: (id: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(c.title);
  return (
    <li className="conversation" data-active={active}>
      {editing ? (
        <form onSubmit={e => { e.preventDefault(); onRename(c.id, draft.trim() || c.title); setEditing(false); }}>
          <label className="sr-only" htmlFor={`rename-${c.id}`}>Rename chat</label>
          <input id={`rename-${c.id}`} value={draft} onChange={e => setDraft(e.target.value)} autoFocus onBlur={() => setEditing(false)} />
        </form>
      ) : (
        <button className="conversation__open" onClick={() => onSelect(c.id)} title={c.title}>{c.title}</button>
      )}
      <button className="btn btn--icon" aria-label={`Rename ${c.title}`} onClick={() => setEditing(true)}>✎</button>
      <button className="btn btn--icon btn--danger" aria-label={`Delete ${c.title}`} onClick={() => { if (confirm(`Hard delete "${c.title}"? Messages are removed permanently.`)) onDelete(c.id); }}>🗑</button>
    </li>
  );
}
