import { Rocket } from 'lucide-react';
import { Button, VideoPlayer } from '../../../ui';
import { ChangeSummary } from './ChangeSummary.jsx';
import { MEDIA } from '../../lib/useDemoData.js';
import { ProjectOverview } from './ProjectOverview.jsx';

export function PublishPanel({ D, project, items, decisions, published, onPublish, openRaw }) {
  if (!published) {
    return (
      <div className="dm-stack-lg">
        <ChangeSummary D={D} />
        <VideoPlayer src={MEDIA.tutorial} cues={D.subs.tutorial} cuesTop className="dm-publish-video" />
        <div className="dm-row"><Button size="lg" icon={Rocket} onClick={onPublish}>Publish to Bench</Button></div>
      </div>
    );
  }
  return <ProjectOverview D={D} project={project} items={items} decisions={decisions} openRaw={openRaw} />;
}
