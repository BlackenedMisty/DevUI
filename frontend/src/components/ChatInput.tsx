interface Target { value: string; label: string }

export function ChatInput({ value, onChange, disabled, streaming, targets, target, onTarget, onSend, onStop }: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  streaming: boolean;
  targets: Target[];
  target: string;
  onTarget: (value: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  function submit() { const text = value.trim(); if (!text || disabled) return; onSend(text); }
  return (
    <form className="composer" onSubmit={e => { e.preventDefault(); submit(); }}>
      <div className="composer__target">
        <label htmlFor="send-to">Send to</label>
        <select id="send-to" value={target} onChange={e => onTarget(e.target.value)}>
          {targets.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <span className="composer__hint">The composer is the only place that sends to a model.</span>
      </div>
      <div className="composer__inner">
        <label className="sr-only" htmlFor="composer">Message</label>
        <textarea id="composer" value={value} placeholder="Message DevUI…" onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} rows={1} />
        {streaming ? <button type="button" className="btn btn--danger" onClick={onStop}>Stop</button> : <button type="submit" className="btn btn--primary" disabled={disabled || !value.trim()}>Send</button>}
      </div>
      <div className="hint">Enter sends · Shift+Enter newline · Stop cancels upstream + pending gates</div>
    </form>
  );
}
