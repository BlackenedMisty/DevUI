import { useEffect } from 'react';
import { GitSettings } from './GitSettings';
import type { TextSize, Theme } from '../lib/types';

interface Props {
  open: boolean;
  theme: Theme;
  textSize: TextSize;
  projectId?: string;
  onTheme: (theme: Theme) => void;
  onTextSize: (size: TextSize) => void;
  onClose: () => void;
}

const THEMES: { id: Theme; label: string; hint: string }[] = [
  { id: 'opencode', label: 'OpenCode Dark', hint: 'Warm neutral dark' },
  { id: 'vscode', label: 'VS Code Dark', hint: 'Cool blue-grey dark' },
  { id: 'light', label: 'Desktop Light', hint: 'Light workspace' }
];

const SIZES: { id: TextSize; label: string }[] = [
  { id: 'small', label: 'Small' },
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Large' }
];

export function SettingsPanel({ open, theme, textSize, projectId, onTheme, onTextSize, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="panel-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="panel panel--settings" role="dialog" aria-modal="true" aria-label="Settings">
        <header className="panel__head">
          <div><h2>Settings</h2><p className="status">Appearance and Git</p></div>
          <button className="btn btn--icon" aria-label="Close settings" onClick={onClose}>×</button>
        </header>

        <section className="settings-section">
          <h3>Theme</h3>
          <div className="theme-grid" role="radiogroup" aria-label="Theme">
            {THEMES.map(item => (
              <button key={item.id} className="theme-card" role="radio" aria-checked={theme === item.id} data-active={theme === item.id} onClick={() => onTheme(item.id)}>
                <span className={`theme-swatch theme-swatch--${item.id}`} aria-hidden="true"><i /><i /><i /></span>
                <b>{item.label}</b>
                <small>{item.hint}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="settings-section">
          <h3>Text size</h3>
          <div className="segmented" role="group" aria-label="Text size">
            {SIZES.map(item => (
              <button key={item.id} aria-pressed={textSize === item.id} onClick={() => onTextSize(item.id)}>{item.label}</button>
            ))}
          </div>
          <p className="hint">Quick toggle for close-up or across-the-room reading.</p>
        </section>

        <section className="settings-section">
          <h3>Git</h3>
          <p className="hint">Status, diff, commit and push live here now.</p>
          <GitSettings defaultProjectId={projectId} />
        </section>
      </div>
    </div>
  );
}
