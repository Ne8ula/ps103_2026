import {CheckCircle2, ScanEye, SkipForward} from 'lucide-react';

export function Verdict({kind,title,message}) {
  const Icon=kind==='matched'?CheckCircle2:kind==='manual'?SkipForward:ScanEye;
  return <div role="status" className={'vx-verdict vx-verdict--'+kind}>
    <Icon aria-hidden="true" size={20}/><div><strong>{title}</strong>{message&&<p>{message}</p>}</div>
  </div>;
}
