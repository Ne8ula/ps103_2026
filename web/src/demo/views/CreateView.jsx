import { useEffect, useRef } from 'react';
import { Stepper, Disclosure } from '../../ui';
import { ApiConsole } from '../components/ApiConsole.jsx';
import { UploadPanel } from '../components/studio/UploadPanel.jsx';
import { GeneratePanel } from '../components/studio/GeneratePanel.jsx';
import { ReviewPanel } from '../components/studio/ReviewPanel.jsx';
import { AnswerPanel } from '../components/studio/AnswerPanel.jsx';
import { PublishPanel } from '../components/studio/PublishPanel.jsx';
import { useStudio, STUDIO_STEPS } from '../lib/useStudio.js';

const TITLES = ['Add a recording', 'Generating', 'Review the draft', 'Answer the gaps', 'Published'];

/** Expert view: turn one recording + SOP into a tutorial. */
export function CreateView({ D }) {
  const st = useStudio(D);
  const top = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [st.step]);

  const panel = [
    <UploadPanel key="u" D={D} onCreate={st.create} locked={st.reached > 0} />,
    <GeneratePanel key="g" D={D} stages={st.genStages} done={st.genDone} onSkip={st.skipGen} onNext={st.review} />,
    <ReviewPanel key="r" D={D} onNext={st.answer} />,
    <AnswerPanel key="a" D={D} sent={st.sent} stages={st.rerunStages} onSend={st.send} onSkip={st.skipRerun} onPublish={st.publish} />,
    <PublishPanel key="p" D={D} />,
  ][st.step];

  return (
    <div className="dm-create">
      <div className="dm-create__main" ref={top}>
        <div className="dm-create__stepper"><Stepper steps={STUDIO_STEPS} current={st.step} reached={st.reached} onSelect={st.go} label="Tutorial creation" /></div>
        <section className="dm-create__panel" aria-labelledby="dm-panel-title">
          <h2 id="dm-panel-title" className="dm-create__title">{TITLES[st.step]}</h2>
          {panel}
        </section>
      </div>
      <aside className="dm-create__side dm-create__side--desktop" aria-label="API calls"><ApiConsole calls={st.calls} /></aside>
      <Disclosure className="dm-create__side--mobile" summary="API calls" meta={String(st.calls.length)}>
        <ApiConsole calls={st.calls} />
      </Disclosure>
    </div>
  );
}
