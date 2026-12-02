import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { audio } from '../lib/audio';

export function VoiceTestPanel() {
  const [text, setText] = useState('Hello. This is the current Kokoro voice.');
  const [voice, setVoice] = useState('af_heart');
  const [speed, setSpeed] = useState(1);
  const [voices, setVoices] = useState<string[]>([]);
  const [status, setStatus] = useState<{ device: string; provider: string | null; error: string | null; available: boolean } | null>(null);
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.ttsVoices()
      .then(data => { setVoices(data.voices ?? []); return api.ttsStatus(); })
      .then(data => setStatus(data))
      .catch(e => setResult(String(e)));
  }, []);

  async function play() {
    audio.unlock();
    setBusy(true);
    setResult('speaking…');
    try {
      const response = await audio.speak({ characterId: 'voice-test', text, kokoroVoice: voice, speed, maxWords: null });
      setResult(response.status === 'ended' ? `Played with ${voice}.` : `Result: ${response.status}`);
    } catch (exc) {
      setResult(String(exc));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-section voice-test">
      <h3>Voice test</h3>
      <p className="hint">
        Type text, choose a Kokoro voice, and listen. {status ? `Engine: ${status.device.toUpperCase()}${status.provider ? ` · ${status.provider}` : ''}.` : 'Checking engine…'}
      </p>
      {status?.error && <p className="status btn--danger">{status.error}</p>}
      <label className="config-field">
        <span>Text</span>
        <textarea rows={3} value={text} onChange={e => setText(e.target.value)} />
      </label>
      <div className="config-grid">
        <label className="config-field">
          <span>Kokoro voice</span>
          <select value={voice} onChange={e => setVoice(e.target.value)}>
            {voices.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="config-field">
          <span>Speed · {speed.toFixed(2)}</span>
          <input type="range" min={0.7} max={1.5} step={0.05} value={speed} onChange={e => setSpeed(Number(e.target.value))} />
        </label>
      </div>
      <div className="panel__actions">
        <button className="btn btn--primary" onClick={() => void play()} disabled={busy || !text.trim()}>{busy ? 'Playing…' : 'Play'}</button>
        <button className="btn" onClick={() => { audio.cancel(); setBusy(false); setResult('Stopped.'); }}>Stop</button>
        {result && <span className="status">{result}</span>}
      </div>
    </section>
  );
}
