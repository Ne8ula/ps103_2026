import { FolderPlus, Folder, FolderOpen, ChevronRight, Trash2, Camera, MessageSquare } from 'lucide-react';
import { Button, Badge } from '../../../ui';
import { STUDIO_STEPS } from '../../lib/useStudio.js';
import { useBenchActivity } from '../../lib/useBenchActivity.js';

const ago = (t) => {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
};

function ProjectRow({ p, total, highlight, onOpen, onDelete, activity }) {
  const live = p.status === 'published';
  const answered = Object.keys(p.decisions || {}).length;
  const where = live
    ? `Published ${ago(p.publishedAt || p.updatedAt)}`
    : `Stopped at ${STUDIO_STEPS[p.step] || 'Project'}${p.step >= 3 ? ` · ${answered} of ${total} answered` : ''} · ${ago(p.updatedAt)}`;
  return (
    <li className={`dm-prow ${highlight ? 'is-new' : ''}`}>
      <button type="button" className="dm-prow__main" onClick={() => onOpen(p.id)}>
        {live ? <Folder aria-hidden="true" className="dm-prow__icon" /> : <FolderOpen aria-hidden="true" className="dm-prow__icon is-draft" />}
        <span className="dm-prow__body">
          <b>{p.name}</b>
          <span className="dm-small muted">{p.equipment ? `${p.equipment} · ` : ''}{where}</span>
        </span>
        {p.sample && (activity.totals.photos + activity.totals.feedback > 0) && (
          <span className="dm-prow__counts dm-small" aria-label={`${activity.totals.photos} photos, ${activity.totals.feedback} feedback from trainees`}>
            <Camera aria-hidden="true" />{activity.totals.photos}<MessageSquare aria-hidden="true" />{activity.totals.feedback}
          </span>
        )}
        <Badge tone={live ? 'ok' : 'neutral'}>{live ? 'Live' : 'Draft'}</Badge>
        <ChevronRight aria-hidden="true" className="dm-prow__go" />
      </button>
      {!live && <button type="button" className="dm-icon-btn" aria-label={`Delete draft ${p.name}`} onClick={() => onDelete(p.id)}><Trash2 aria-hidden="true" /></button>}
    </li>
  );
}

/** Studio home: every project, published first, then drafts. */
export function ProjectsScreen({ projects, total, highlight, onOpen, onNew, onDelete, onImport }) {
  const activity = useBenchActivity();
  const section = (title, list, empty) => (
    <section className="dm-psection" aria-labelledby={`ps-${title}`}>
      <h3 id={`ps-${title}`} className="dm-psection__title">{title}<span className="mono">{list.length}</span></h3>
      {list.length
        ? <ul className="dm-plist">{list.map((p) => <ProjectRow key={p.id} p={p} total={total} highlight={p.id === highlight} onOpen={onOpen} onDelete={onDelete} activity={activity} />)}</ul>
        : <p className="dm-small muted">{empty}</p>}
    </section>
  );
  return (
    <div className="dm-projects">
      <div className="dm-projects__head">
        <h2 className="dm-create__title">Projects</h2>
        <div className="dm-row"><Button variant="secondary" onClick={onImport}>Python projects</Button><Button icon={FolderPlus} onClick={onNew}>New project</Button></div>
      </div>
      {section('Published', projects.published, 'Nothing published yet.')}
      {section('Drafts', projects.drafts, 'No drafts. Start a new project to turn your materials into a course.')}
    </div>
  );
}
