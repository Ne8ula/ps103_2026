import { Rocket } from 'lucide-react';
import { Button, VideoPlayer } from '../../../ui';
import { ChangeSummary } from './ChangeSummary.jsx';

import { ProjectOverview } from './ProjectOverview.jsx';

export function PublishPanel({ D, project, items, decisions, published, onPublish, openRaw,course,valid,reviewed,onEdit,onPreview }) {
  if (!published) {
    return (
      <div className="dm-stack-lg">
        {!project.pipelineId&&<ChangeSummary D={D} />}

        <div className="dm-row"><Button variant="secondary" onClick={onEdit}>Edit footage</Button><Button variant="secondary" disabled={!valid} onClick={onPreview}>Private preview</Button><Button size="lg" icon={Rocket} disabled={!valid||!reviewed} onClick={onPublish}>Publish to Bench</Button></div>
      </div>
    );
  }
  if(project.share)return <Button variant="secondary" onClick={onEdit}>Edit footage</Button>;
  return <div className="dm-stack"><div className="dm-row"><Button variant="secondary" onClick={onEdit}>Edit footage</Button></div><ProjectOverview D={D} project={project} items={items} decisions={decisions} openRaw={openRaw} /></div>;
}
