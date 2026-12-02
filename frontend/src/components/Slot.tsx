import { useRef } from 'react';
import type { ReactNode } from 'react';

interface Props {
  side: 'left' | 'right';
  width: number;
  open: boolean;
  label: string;
  onWidth: (width: number) => void;
  onToggle: () => void;
  onDropPanel: (key: string) => void;
  children: ReactNode;
}

const MIN = 220;
const MAX = 620;

export function Slot({ side, width, open, label, onWidth, onToggle, onDropPanel, children }: Props) {
  const start = useRef<{ x: number; width: number } | null>(null);

  function beginResize(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    start.current = { x: event.clientX, width };
    document.body.style.userSelect = 'none';
    const move = (e: PointerEvent) => {
      if (!start.current) return;
      const delta = side === 'left' ? e.clientX - start.current.x : start.current.x - e.clientX;
      onWidth(Math.max(MIN, Math.min(MAX, start.current.width + delta)));
    };
    const up = () => {
      start.current = null;
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  if (!open) {
    return (
      <aside className={`slot slot--${side} slot--collapsed`} aria-label={`${label} panel collapsed`}>
        <button className="btn btn--icon" aria-label={`Open ${label} panel`} onClick={onToggle}>{side === 'left' ? '▶' : '◀'}</button>
        <span className="slot__rail">{label}</span>
      </aside>
    );
  }

  return (
    <aside
      className={`slot slot--${side}`}
      aria-label={`${label} panel`}
      onDragOver={event => { if (event.dataTransfer.types.includes('text/panel-key')) event.preventDefault(); }}
      onDrop={event => { const key = event.dataTransfer.getData('text/panel-key'); if (key) { event.preventDefault(); onDropPanel(key); } }}
    >
      <div className="slot__inner" style={{ width }}>
        <button className={`btn btn--icon slot__collapse slot__collapse--${side}`} aria-label={`Collapse ${label} panel`} onClick={onToggle}>{side === 'left' ? '◀' : '▶'}</button>
        {children}
      </div>
      <div className={`slot__resizer slot__resizer--${side}`} role="separator" aria-orientation="vertical" aria-label={`Resize ${label} panel`} onPointerDown={beginResize} />
    </aside>
  );
}
