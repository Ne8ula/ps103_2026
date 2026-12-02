import { useState } from 'react';
import { FileVideo, FileText, Sparkles } from 'lucide-react';
import { Button, Disclosure } from '../../../ui';

function FileTile({ icon: Icon, label, name, meta, children }) {
  return (
    <div className="dm-file">
      <Icon aria-hidden="true" className="dm-file__icon" />
      <div className="dm-file__body">
        <span className="dm-file__label">{label}</span>
        <b className="dm-file__name">{name}</b>
        {meta && <span className="dm-file__meta">{meta}</span>}
        {children}
      </div>
    </div>
  );
}

export function UploadPanel({ D, onCreate, locked = false }) {
  const [name, setName] = useState('SteinWipe install');
  const [busy, setBusy] = useState(false);
  return (
    <div className="dm-stack-lg">
      <label className="dm-field">
        <span>Tutorial name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="dm-grid2">
        <FileTile icon={FileVideo} label="Recording" name="x1c-steinwipe-livestream.mp4" meta={`${D.raw.channel} · excerpt ${D.raw.excerpt}`} />
        <FileTile icon={FileText} label="Procedure (SOP)" name="bambu-x1-replace-nozzle-wiper.md" meta="Bambu Lab wiki">
          <Disclosure summary="View document" className="dm-file__doc"><pre className="dm-sop">{D.sop}</pre></Disclosure>
        </FileTile>
      </div>
      <div className="dm-row">
        <Button size="lg" icon={Sparkles} disabled={locked || busy || !name.trim()} onClick={() => { setBusy(true); onCreate(name.trim()); }}>Generate tutorial</Button>
      </div>
    </div>
  );
}
