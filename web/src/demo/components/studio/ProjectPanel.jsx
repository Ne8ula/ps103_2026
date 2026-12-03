import { useState } from 'react';
import { FolderPlus, Folder } from 'lucide-react';
import { Button } from '../../../ui';

/** Project space: name the training project before adding materials. */
export function ProjectPanel({ project, onCreate }) {
  const [name, setName] = useState('');
  const [equipment, setEquipment] = useState('');
  if (project) {
    return (
      <div className="dm-project-done">
        <Folder aria-hidden="true" />
        <div><b>{project.name}</b><span className="muted dm-small">{project.equipment}</span></div>
      </div>
    );
  }
  const submit = (e) => { e.preventDefault(); if (name.trim()) onCreate({ name: name.trim(), equipment: equipment.trim() }); };
  return (
    <form className="dm-stack-lg" onSubmit={submit}>
      <div className="dm-grid2">
        <label className="dm-field"><span>Project name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Laser cutter safety" required autoFocus /></label>
        <label className="dm-field"><span>Equipment or line</span><input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="e.g. Epilog Fusion Pro" /></label>
      </div>
      <div className="dm-row"><Button type="submit" size="lg" icon={FolderPlus} disabled={!name.trim()}>Create project</Button></div>
    </form>
  );
}
