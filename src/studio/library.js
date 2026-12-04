const prefix = 'benchmate.studio.v1.';
export const draftKey = id => prefix + 'draft.' + id;
export const publicationKey = id => prefix + 'published.' + id;
export function read(key) {
  const value = localStorage.getItem(key);
  return value ? JSON.parse(value) : null;
}
export function publications() {
  return Object.keys(localStorage).filter(k => k.startsWith(prefix + 'published.')).map(read)
    .filter(Boolean).sort((a,b)=> b.publishedAt.localeCompare(a.publishedAt));
}
export function saveDraft(project, previousRevision) {
  const key = draftKey(project.id);
  if ((read(key)?.revision ?? 0) !== previousRevision) throw new Error('This draft changed in another tab. Reload to open the latest version.');
  const next = {...project, revision:previousRevision + 1};
  localStorage.setItem(key, JSON.stringify(next));
  return next;
}
export function publish(project, previewedRevision) {
  if (project.revision !== previewedRevision || (read(draftKey(project.id))?.revision ?? 0) !== project.revision)
    throw new Error('Open the private preview of the latest draft first.');
  localStorage.setItem(publicationKey(project.id), JSON.stringify({...project, publishedAt:new Date().toISOString()}));
}
