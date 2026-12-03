import { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Card, Disclosure, VideoPlayer, playVideo, Button } from '../../ui';
import { Timeline } from '../components/Timeline.jsx';
import { VersionCard } from '../components/VersionCard.jsx';
import { EditLegend } from '../components/EditStrip.jsx';
import { MEDIA } from '../lib/useDemoData.js';
import { editTotals } from '../lib/steps.js';
import { fmt } from '../lib/format.js';

function useCompareRows(D) {
  const steps = D.after.steps.steps;
  const ea = D.eval.after;
  const t = editTotals(D);
  const calls = Object.values(D.llm_by_task).reduce((a, b) => a + b, 0);
  return [
    ['Length', fmt(D.duration), fmt(D.tutorial_duration), fmt(D.curated.duration)],
    ['Edits', 'None (one take)', D.edl.enabled ? `Cut ${fmt(t.cut)}, sped up ${fmt(t.speed)} at 3×` : 'Not edited', `${Math.round((D.curated.cuts_per_min * D.curated.duration) / 60)} cuts`],
    ['Steps a learner sees', 'None', `${steps.length} numbered steps`, '12 spoken sections'],
    ['Key facts (1/16″, 1/8″, M3×6, M3×8, snug, deburr, G28)', 'Spoken, scattered', `${ea.facts_stated} in the steps`, 'Most spoken; G28 not shown'],
    ['Power off before working inside (SOP)', 'Not mentioned', 'Flagged and answered (sample data)', 'Not mentioned'],
    ['Open questions for the uploader', '—', `${ea.questions.open} (${ea.questions.blocking} blocking)`, '—'],
    ['Hand-pose data', 'None', 'Saved, skeleton overlay', 'None'],
    ['Effort', 'Live, unedited', `~${calls} LLM calls + CPU`, "Creator's own editing"],
  ];
}

/** Evidence view: the raw livestream vs BenchMate's tutorial vs the creator's own edit. */
export function CompareView({ D, rawSeek, active }) {
  const steps = D.after.steps.steps;
  const video = useRef(null);
  const playerBox = useRef(null);
  const [now, setNow] = useState(0);
  const rows = useCompareRows(D);

  useEffect(() => {
    if (!rawSeek) return;
    playVideo(video.current, rawSeek.t);
    playerBox.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [rawSeek]);
  useEffect(() => { if (!active) video.current?.pause(); }, [active]);

  const seek = (t) => playVideo(video.current, t);
  const lanes = [
    { name: 'Hand labels', count: D.labels.length, segs: D.labels.map((s) => ({ start: s.start, end: s.end, label: s.label, cls: 'is-label' })) },
    { name: 'BenchMate steps', count: steps.length, segs: steps.map((s, i) => ({ start: s.start, end: s.end, label: String(i + 1), cls: 'is-ours' })) },
    ...(D.edl.enabled ? [{ name: 'Edit', thin: true, bars: D.edl.steps.flat().map(([a, b, action, , reason]) => ({ start: a, end: b, cls: `is-${action}`, title: `${action}: ${reason}` })) }] : []),
    { name: 'Narration', thin: true, bars: D.transcript.map((s) => ({ start: s.start, end: s.end, cls: 'is-speech' })) },
    { name: 'Hands visible', thin: true, bars: D.hands.map((v, i) => ({ start: i * 2, end: i * 2 + 2, h: v, cls: 'is-hands' })) },
  ];

  return (
    <div className="dm-compare">
      <div className="dm-versions">
        <VersionCard label="Raw" title="Uncut livestream" stats={[['Length', fmt(D.duration)], ['Editing', 'One take'], ['Structure', 'None']]} />
        <VersionCard label="BenchMate" highlight title="Generated tutorial" stats={[['Length', fmt(D.tutorial_duration)], ['Editing', 'Automatic'], ['Structure', `${steps.length} steps`]]}
          action={<Button size="sm" href="#bench">Open in Bench</Button>} />
        <VersionCard label="Curated" title="Creator's edit" stats={[['Length', fmt(D.curated.duration)], ['Editing', `${D.curated.cuts_per_min} cuts/min`], ['Structure', 'Spoken sections']]}
          action={<Button size="sm" variant="secondary" iconEnd={ExternalLink} href={D.curated.url} target="_blank" rel="noopener">YouTube</Button>} />
      </div>

      <section className="dm-panel" ref={playerBox} aria-labelledby="dm-raw-title">
        <div className="dm-panel__head">
          <h2 id="dm-raw-title">Raw recording, mapped</h2>
          <EditLegend />
        </div>
        <div className="dm-compare__player">
          <VideoPlayer ref={video} src={MEDIA.raw} cues={D.subs.raw} cueLabel="Narration" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} />
          <p className="dm-caption">{D.raw.channel} · <a href={D.raw.url} target="_blank" rel="noopener">{D.raw.title}</a> · {D.raw.license} · excerpt {D.raw.excerpt}</p>
        </div>
        <Card padded={false} className="dm-timeline-card">
          <Timeline lanes={lanes} duration={D.duration} playhead={now} onSeek={seek} />
        </Card>
      </section>

      <section className="dm-panel" aria-labelledby="dm-table-title">
        <h2 id="dm-table-title">Side by side</h2>
        <Card padded={false} className="dm-table-card">
          <table className="dm-table">
            <thead><tr><th scope="col"><span className="sr-only">Measure</span></th><th scope="col">Raw</th><th scope="col" className="is-ours">BenchMate</th><th scope="col">Curated</th></tr></thead>
            <tbody>
              {rows.map(([k, ...cells]) => (
                <tr key={k}><th scope="row">{k}</th>{cells.map((c, i) => <td key={i} className={i === 1 ? 'is-ours' : ''}>{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <Disclosure summary="Curated tutorial outline" meta={`${D.curated.channel} · ${D.curated.views.toLocaleString()} views`}>
        <ol className="dm-outline">
          {D.curated.outline.map(([t, txt]) => (
            <li key={t}><a href={`${D.curated.url}&t=${t}s`} target="_blank" rel="noopener"><span className="mono">{fmt(t)}</span><span>{txt}</span></a></li>
          ))}
        </ol>
        <p className="dm-caption">{D.curated.title} · {D.curated.license}</p>
      </Disclosure>
    </div>
  );
}
