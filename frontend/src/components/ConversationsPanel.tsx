import { useState } from 'react';
import type { Conversation } from '../lib/types';

interface Props {
  conversations: Conversation[];
  activeId: string | null;
  onNew: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

export function ConversationsPanel({ conversations, activeId, onNew, onSelect, onRename, onDelete }: Props) {
  return (
    <section className="panel-surface" aria-label="Conversations">
      <header className="panel-surface__head">
        <strong>Conversations</strong>
        <button className="btn btn--primary" onClick={onNew}>New</button>
      </header>
      <ul className="conversation-list">
        {conversations.map(conversation => (
          <ConversationItem key={conversation.id} conversation={conversation} active={conversation.id === activeId} onSelect={onSelect} onRename={onRename} onDelete={onDelete} />
        ))}
        {conversations.length === 0 && <li className="empty">No chats yet.</li>}
      </ul>
      <footer className="panel-surface__foot status">Project locked for this session</footer>
    </section>
  );
}

function ConversationItem({ conversation, active, onSelect, onRename, onDelete }: {
  conversation: Conversation;
  active: boolean;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(conversation.title);
  return (
    <li className="conversation" data-active={active}>
      {editing ? (
        <form onSubmit={e => { e.preventDefault(); onRename(conversation.id, draft.trim() || conversation.title); setEditing(false); }}>
          <label className="sr-only" htmlFor={`rename-${conversation.id}`}>Rename chat</label>
          <input id={`rename-${conversation.id}`} value={draft} onChange={e => setDraft(e.target.value)} autoFocus onBlur={() => setEditing(false)} />
        </form>
      ) : (
        <button className="conversation__open" onClick={() => onSelect(conversation.id)} title={conversation.title}>{conversation.title}</button>
      )}
      <button className="btn btn--icon" aria-label={`Rename ${conversation.title}`} onClick={() => setEditing(true)}>✎</button>
      <button className="btn btn--icon btn--danger" aria-label={`Delete ${conversation.title}`} onClick={() => { if (confirm(`Hard delete "${conversation.title}"?`)) onDelete(conversation.id); }}>🗑</button>
    </li>
  );
}
