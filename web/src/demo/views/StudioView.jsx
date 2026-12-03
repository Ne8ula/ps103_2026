import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Stepper, Disclosure } from '../../ui';
import { ApiConsole } from '../components/ApiConsole.jsx';
import { ProjectsScreen } from '../components/studio/ProjectsScreen.jsx';
import { ProjectPanel } from '../components/studio/ProjectPanel.jsx';
import { MaterialsPanel } from '../components/studio/MaterialsPanel.jsx';
import { AnnotatePanel } from '../components/studio/AnnotatePanel.jsx';
import { ReviewPanel } from '../components/studio/ReviewPanel.jsx';
import { PublishPanel } from '../components/studio/PublishPanel.jsx';
import { useStudio, useReviewItems, STUDIO_STEPS } from '../lib/useStudio.js';

const TITLES = ['New project', 'Add materials', 'AI annotation', 'A few questions for you', 'Finalize and publish'];

/** Studio: training leads see all their projects and turn manuals, SOPs and recordings into a reviewed course. */
export function StudioView({ D, openRaw }) {
  const items = useReviewItems(D);
  const st = useStudio(D, items);
  const [screen, setScreen] = useState('projects'); // projects | flow
  const [highlight, setHighlight] = useState(null);
  const top = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [st.step, screen]);

  const toProjects = (hl = null) => { setHighlight(hl); setScreen('projects'); };
  const openProject = (id) => { st.open(id); setScreen('flow'); };
  const newProject = () => { st.startNew(); setScreen('flow'); };
  const remove = (id) => { if (confirm('Delete this draft?')) st.projects.remove(id); };

  if (screen === 'projects') {
    return (
      <div className="dm-studio" ref={top}>
        <section className="dm-create__panel">
          <ProjectsScreen projects={st.projects} total={items.all.length} highlight={highlight} onOpen={openProject} onNew={newProject} onDelete={remove} />
        </section>
      </div>
    );
  }

  const panel = [
    <ProjectPanel key="p" project={st.rec} onCreate={st.createProject} />,
    <MaterialsPanel key="m" materials={st.materials} onAddSamples={st.addSamples} onAddFiles={st.addFiles} onRemove={st.removeMaterial} onKind={st.setKind}
      onStart={st.annotated ? () => st.go(2) : st.annotate} />,
    <AnnotatePanel key="a" D={D} stages={st.genStages} done={st.annotated} items={items} onSkip={st.skipGen} onNext={() => st.go(3)} />,
    <ReviewPanel key="r" D={D} items={items} decisions={st.decisions} onDecide={st.decide} applied={st.applied} rerunStages={st.rerunStages}
      onApply={st.apply} onSkip={st.skipRerun} />,
    <PublishPanel key="u" D={D} project={st.rec} items={items} decisions={st.decisions} published={st.published}
      onPublish={() => toProjects(st.publish())} openRaw={openRaw} />,
  ][st.published ? 4 : st.step];

  return (
    <div className="dm-studio" ref={top}>
      <button type="button" className="dm-back" onClick={() => toProjects()}><ArrowLeft aria-hidden="true" />All projects</button>
      {!st.published && (
        <div className="dm-create__stepper"><Stepper steps={STUDIO_STEPS} current={st.step} reached={st.reached} onSelect={st.go} label="Course creation" /></div>
      )}
      <section className="dm-create__panel" aria-labelledby="dm-panel-title">
        <div className="dm-panel-head">
          <h2 id="dm-panel-title" className="dm-create__title">{st.published ? st.rec.name : TITLES[st.step]}</h2>
          {st.rec && !st.published && st.step > 0 && st.step < 4 && <span className="dm-small muted">{st.rec.name}</span>}
        </div>
        {panel}
      </section>
      <Disclosure summary="API calls" meta={String(st.calls.length)} className="dm-apicalls">
        <ApiConsole calls={st.calls} />
      </Disclosure>
    </div>
  );
}
