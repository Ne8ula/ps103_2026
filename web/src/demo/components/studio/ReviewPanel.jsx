import { useRef, useState } from 'react';
import { Play, Film, ThumbsUp, Flag, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, Badge, VideoPlayer, playVideo, Disclosure } from '../../../ui';
import { StepRail } from '../StepRail.jsx';
import { SafetyNote } from '../SafetyNote.jsx';
import { Chips } from '../Chips.jsx';
import { MEDIA } from '../../lib/useDemoData.js';
import { notesFor, stepState } from '../../lib/steps.js';
import { fmt } from '../../lib/format.js';

const STATUS_LABEL = { ok: 'Ready', warn: 'Check', crit: 'Needs you' };
const COVER_TONE = { covered: 'ok', missing: 'crit' };

export function ReviewPanel({ D, onNext }) {
  const steps = D.before.steps.steps;
  const rep = D.before.compliance;
  const [cur, setCur] = useState(0);
  const [src, setSrc] = useState('raw');
  const [verdict, setVerdict] = useState({});
  const video = useRef(null);
  const pending = useRef(null);

  const s = steps[cur];
  const notes = notesFor(rep, s.id);
  const state = stepState(s, notes);
  const needYou = steps.filter((x) => stepState(x, notesFor(rep, x.id)) === 'crit').length;
  const openQ = D.before.questions.questions.filter((q) => q.status === 'open').length;

  const play = (which) => {
    const range = which === 'raw' ? [s.start, s.end] : D.offsets[cur] && [D.offsets[cur].card, D.offsets[cur].end];
    if (!range) return;
    if (which === src) playVideo(video.current, range[0], { until: range[1] });
    else { pending.current = range; setSrc(which); }
  };
  const onLoaded = () => { if (pending.current) { const [a, b] = pending.current; pending.current = null; playVideo(video.current, a, { until: b }); } };

  return (
    <div className="dm-stack-lg">
      <div className="dm-row dm-row--between">
        <span className="dm-small"><b>{steps.length}</b> draft steps · <b className="dm-text-crit">{needYou}</b> need you</span>
        <Disclosure summary="SOP coverage" className="dm-cover">
          <ul className="dm-coverage">
            {(rep.sop_procedure || []).map((p) => (
              <li key={p.id}><span className="mono">{p.id}</span><span>{p.action}</span><Badge tone={COVER_TONE[p.status] || 'warn'}>{p.status.replace('_', ' ')}</Badge></li>
            ))}
          </ul>
        </Disclosure>
      </div>

      <div className="dm-review">
        <StepRail label="Draft steps" showProgress={false} current={cur} onSelect={setCur}
          items={steps.map((x) => ({ id: x.id, title: x.title, status: stepState(x, notesFor(rep, x.id)) }))} />
        <div className="dm-review__detail">
          <VideoPlayer key={src} ref={video} src={src === 'raw' ? MEDIA.raw : MEDIA.tutorial} cues={src === 'raw' ? D.subs.raw : D.subs.tutorial} cuesTop={src !== 'raw'} onLoadedMetadata={onLoaded} />
          <div className="dm-row dm-row--between">
            <span className="dm-detail__pos">Step {cur + 1} · {fmt(s.start)}–{fmt(s.end)}</span>
            <Badge tone={state === 'ok' ? 'ok' : state}>{STATUS_LABEL[state]}</Badge>
          </div>
          <h3 className="dm-review__title">{s.title}</h3>
          <p>{s.instruction}</p>
          <Chips items={[
            ...[...s.tools, ...s.materials].map((t) => ({ key: t, text: t })),
            ...s.missing_info.map((m) => ({ key: m.key, text: `Missing ${m.field}`, tone: m.blocking ? 'block' : 'gap' })),
          ]} />
          {notes.length > 0 && (
            <div className="dm-stack">
              {notes.map((n) => <SafetyNote key={n.id} text={n.text} tone={n.kind === 'conflict' ? 'crit' : 'warn'} source={n.kind === 'conflict' ? 'Conflicts with SOP' : 'SOP'} quote={n.citations?.[0]?.quote} />)}
            </div>
          )}
          <div className="dm-row">
            <Button size="sm" variant="secondary" icon={Film} onClick={() => play('raw')}>Original</Button>
            <Button size="sm" variant="secondary" icon={Play} disabled={!D.offsets[cur]} onClick={() => play('tutorial')}>Generated</Button>
            <span className="dm-row__spacer" />
            <Button size="sm" variant={verdict[s.id] === 'ok' ? 'primary' : 'secondary'} icon={ThumbsUp} aria-pressed={verdict[s.id] === 'ok'} onClick={() => setVerdict({ ...verdict, [s.id]: 'ok' })}>Looks right</Button>
            <Button size="sm" variant={verdict[s.id] === 'flag' ? 'primary' : 'secondary'} icon={Flag} aria-pressed={verdict[s.id] === 'flag'} onClick={() => setVerdict({ ...verdict, [s.id]: 'flag' })}>Flag</Button>
          </div>
          <div className="dm-row dm-row--between dm-review__nav">
            <Button size="sm" variant="ghost" icon={ChevronLeft} disabled={cur === 0} onClick={() => setCur(cur - 1)}>Previous</Button>
            <Button size="sm" variant="ghost" iconEnd={ChevronRight} disabled={cur === steps.length - 1} onClick={() => setCur(cur + 1)}>Next</Button>
          </div>
        </div>
      </div>

      <div className="dm-row">
        <Button iconEnd={ArrowRight} onClick={onNext}>Answer {openQ} questions</Button>
      </div>
    </div>
  );
}
