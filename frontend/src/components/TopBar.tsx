import type { AppMode, Mode } from '../lib/types';
import { MODES } from '../lib/ui';

interface Props {
  projectName: string;
  mode: AppMode;
  gateMode: Mode;
  health: string;
  onGateMode: (mode: Mode) => void;
  onLoadModel: () => void;
  onSettings: () => void;
  onReset: () => void;
  onLeave: () => void;
  onDone: () => void;
  busy?: boolean;
}

export function TopBar({ projectName, mode, gateMode, health, onGateMode, onLoadModel, onSettings, onReset, onLeave, onDone, busy }: Props) {
  return (
    <header className="topbar">
      <div className="topbar__brand"><span className="brand">DevUI</span><span className="chip">{mode}</span></div>
      <span className="chip chip--project">{projectName || 'No project'}</span>
      <div className="segmented" role="group" aria-label="Gate mode">
        {MODES.map(value => <button key={value} aria-pressed={gateMode === value} onClick={() => onGateMode(value)}>{value}</button>)}
      </div>
      <span className="status topbar__health">health: {health}</span>
      <div className="topbar__actions">
        <button className="btn btn--primary" onClick={onLoadModel} disabled={busy}>＋ Load model</button>
        <button className="btn" onClick={onSettings}>Settings</button>
        <button className="btn" onClick={onReset} title="Reset panels, widths and center layout">Reset UI</button>
        <button className="btn" onClick={onLeave} disabled={busy}>Leave</button>
        <button className="btn btn--danger" onClick={onDone} disabled={busy}>Done</button>
      </div>
    </header>
  );
}
