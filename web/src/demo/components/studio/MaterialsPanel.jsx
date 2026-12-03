import { useRef, useState } from 'react';
import { FileVideo, FileText, BookOpen, Upload, Trash2, Sparkles, PackageOpen } from 'lucide-react';
import { Button, Badge } from '../../../ui';

const KINDS = {
  video: { label: 'Training video', icon: FileVideo },
  sop: { label: 'SOP', icon: FileText },
  manual: { label: 'Manual', icon: BookOpen },
};
const ACCEPT = 'video/*,.pdf,.doc,.docx,.md,.txt';

function MaterialRow({ m, onRemove, onKind }) {
  const { icon: Icon } = KINDS[m.kind];
  return (
    <li className="dm-material">
      <Icon aria-hidden="true" className="dm-material__icon" />
      <div className="dm-material__body">
        <b>{m.name}</b>
        <span className="dm-small muted">{m.meta}</span>
      </div>
      {m.sample
        ? <Badge tone="blue">{KINDS[m.kind].label}</Badge>
        : (
          <select aria-label={`Type of ${m.name}`} value={m.kind} onChange={(e) => onKind(m.id, e.target.value)} className="dm-select">
            {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        )}
      <button type="button" className="dm-icon-btn" aria-label={`Remove ${m.name}`} onClick={() => onRemove(m.id)}><Trash2 aria-hidden="true" /></button>
    </li>
  );
}

/** Upload manuals, SOPs and existing training videos into the project. */
export function MaterialsPanel({ materials, onAddSamples, onAddFiles, onRemove, onKind, onStart }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const hasSampleVideo = materials.some((m) => m.sample && m.kind === 'video');
  const own = materials.filter((m) => !m.sample).length;

  return (
    <div className="dm-stack-lg">
      <div
        className={`dm-drop ${over ? 'is-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onAddFiles(e.dataTransfer.files); }}
      >
        <Upload aria-hidden="true" className="dm-drop__icon" />
        <b>Drop videos, SOPs or manuals</b>
        <span className="dm-small muted">MP4, MOV, PDF, DOCX, MD, TXT</span>
        <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { onAddFiles(e.target.files); e.target.value = ''; }} />
        <div className="dm-row dm-row--center">
          <Button variant="secondary" icon={Upload} onClick={() => input.current?.click()}>Browse files</Button>
          {!hasSampleVideo && <Button variant="ghost" icon={PackageOpen} onClick={onAddSamples}>Use sample materials</Button>}
        </div>
      </div>

      {materials.length > 0 && (
        <ul className="dm-materials" aria-label="Project materials">
          {materials.map((m) => <MaterialRow key={m.id} m={m} onRemove={onRemove} onKind={onKind} />)}
        </ul>
      )}

      {own > 0 && <p className="dm-small muted">Your files stay in this browser. The demo annotates the sample recording and SOP.</p>}

      <div className="dm-row">
        <Button size="lg" icon={Sparkles} disabled={!hasSampleVideo} onClick={onStart}>Start AI annotation</Button>
        {!hasSampleVideo && <span className="dm-small muted">Add the sample materials to run the demo.</span>}
      </div>
    </div>
  );
}
