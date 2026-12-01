import { useRef, useState } from 'react';

export function ChatInput({ disabled, streaming, onSend, onStop }: { disabled: boolean; streaming: boolean; onSend: (text: string) => void; onStop: () => void }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  function submit() { const value = text.trim(); if (!value || disabled) return; onSend(value); setText(''); }
  return (
    <form className="composer" onSubmit={e => { e.preventDefault(); submit(); }}>
      <div className="composer__inner">
        <label className="sr-only" htmlFor="composer">Message</label>
        <textarea id="composer" ref={ref} value={text} placeholder="Message DevUI…" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} rows={1} />
        {streaming ? <button type="button" className="btn btn--danger" onClick={onStop}>Stop</button> : <button type="submit" className="btn btn--primary" disabled={disabled || !text.trim()}>Send</button>}
      </div>
      <div className="hint">Enter sends · Shift+Enter newline · Stop cancels upstream + pending gates</div>
    </form>
  );
}
