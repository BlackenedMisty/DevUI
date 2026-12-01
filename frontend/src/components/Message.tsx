import { useState } from 'react';
import type { Message } from '../lib/types';

function renderMarkdown(text: string): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const blocks = escaped.split(/```([\s\S]*?)```/g);
  return blocks.map((block, i) => i % 2 === 1
    ? `<pre class="code-block"><code>${block.replace(/^\w+\n/, '')}</code></pre>`
    : block
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br />')
  ).join('');
}

export function MessageView({ message, onRegenerate, onEdit }: { message: Message; onRegenerate?: () => void; onEdit?: (content: string) => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() { await navigator.clipboard.writeText(message.content); setCopied(true); setTimeout(() => setCopied(false), 1000); }
  return (
    <article className={`message message--${message.role}`} aria-label={`${message.role} message`}>
      <div className="message__role">{message.role}</div>
      <div className="message__body" dangerouslySetInnerHTML={{ __html: renderMarkdown(message.content) }} />
      <div className="message__actions">
        <button className="btn btn--icon" aria-label="Copy message" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
        {message.role === 'assistant' && onRegenerate && <button className="btn btn--icon" onClick={onRegenerate}>Regenerate</button>}
        {message.role === 'user' && onEdit && <button className="btn btn--icon" onClick={() => { const next = prompt('Edit message', message.content); if (next != null) onEdit(next); }}>Edit</button>}
      </div>
    </article>
  );
}
