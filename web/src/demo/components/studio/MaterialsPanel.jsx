import { useRef, useState } from 'react';
import { FileVideo, FileText, BookOpen, Upload, Trash2, Sparkles, PackageOpen, Box, Image } from 'lucide-react';
import {publicDemo,referenceAccept} from '../../../../../src/studio/api.js';
import { Button, Badge } from '../../../ui';

const KINDS = {
  video: { label: 'Training video', icon: FileVideo },
  sop: { label: 'SOP', icon: FileText },
  manual: { label: 'Manual', icon: BookOpen },
  cad: { label: 'Part CAD', icon: Box },
  photo: { label: 'Part photo', icon: Image },
};
const ACCEPT = 'video/*,' + referenceAccept;

function MaterialRow({ m, onRemove, onKind }) {
  const { icon: Icon } = KINDS[m.kind];
  return (
    <li className="dm-material">
      <Icon aria-hidden="true" className="dm-material__icon" />
      <div className="dm-material__body">
        <b>{m.name}</b>
        <span className="dm-small muted">{m.meta}</span>
      </div>
      {m.sample || !['sop','manual'].includes(m.kind)
        ? <Badge tone="blue">{KINDS[m.kind].label}</Badge>
        : (
          <select aria-label={`Type of ${m.name}`} value={m.kind} onChange={(e) => onKind(m.id, e.target.value)} className="dm-select">
            {['manual','sop'].map(k => <option key={k} value={k}>{KINDS[k].label}</option>)}
          </select>
        )}
      <button type="button" className="dm-icon-btn" aria-label={`Remove ${m.name}`} onClick={() => onRemove(m.id)}><Trash2 aria-hidden="true" /></button>
    </li>
  );
}

/** Upload manuals, SOPs and existing training videos into the project. */
export function MaterialsPanel({ materials, onAddSamples, onAddFiles, onRemove, onKind, onStart,busy }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  function browse(accept) {
    input.current.accept = accept;
    input.current.click();
  }
  const hasSampleVideo = materials.some((m) => m.sample && m.kind === 'video');
  const own = materials.filter((m) => !m.sample).length;

  return (
    <div className="dm-stack-lg">
      <div
        className={`dm-drop ${over ? 'is-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!publicDemo && e.dataTransfer.files.length) onAddFiles(e.dataTransfer.files); }}
      >
        <Upload aria-hidden="true" className="dm-drop__icon" />
        <b>{publicDemo?'Try the X1C repair recording':'Upload your repair footage'}</b>
        <span className="dm-small muted">{publicDemo?'Personal uploads and live AI are available by invitation.':'Optional · Manuals, SOPs, part photos and CAD (STL or OBJ)'}</span>
        <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { onAddFiles(e.target.files); e.target.value = ''; }} />
        <div className="dm-row dm-row--center">
          {!publicDemo&&<Button variant="secondary" icon={Upload} onClick={() => browse(ACCEPT)}>Browse files</Button>}
          {!hasSampleVideo && <Button variant="ghost" icon={PackageOpen} onClick={onAddSamples}>Use sample materials</Button>}
        </div>
      </div>
      {materials.some(m=>!m.sample && m.kind==='video') && !materials.some(m=>m.kind==='cad') && !dismissed &&
        <aside className="dm-cad-prompt" aria-label="CAD for motion studies">
          <Box aria-hidden="true"/><div><b>Have a model of this part?</b>
          <p>A matching CAD file gives the motion study a more accurate outline. Include the part name in its filename.</p>
          <div className="dm-row"><Button size="sm" onClick={()=>browse('.stl,.obj')}>Attach CAD</Button>
          <Button size="sm" variant="ghost" onClick={()=>setDismissed(true)}>Skip</Button></div></div>
        </aside>}

      {materials.length > 0 && (
        <ul className="dm-materials" aria-label="Project materials">
          {materials.map((m) => <MaterialRow key={m.id} m={m} onRemove={onRemove} onKind={onKind} />)}
        </ul>
      )}

      {own > 0 && <p className="dm-small muted">Studio checks the Bambu Lab wiki and community repair reports for the parts in your recording.</p>}

      <div className="dm-row">
        <Button size="lg" icon={Sparkles} disabled={busy||!materials.some(m=>m.kind==='video')} onClick={onStart}>{busy?'Preparing materials...':'Start AI annotation'}</Button>
        {!materials.some(m=>m.kind==='video') && <span className="dm-small muted">Add a recording to begin.</span>}
      </div>
    </div>
  );
}
