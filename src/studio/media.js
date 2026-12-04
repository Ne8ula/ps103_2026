import footage from '../../pipeline/demo/out/media/raw.mp4?url';
import captions from '../../pipeline/demo/out/media/raw.vtt?url';
import cover from '../../pipeline/projects/x1c-wiper-mod-livestream-a21371/draft/keyframes/s01/k1.jpg?url';
import {SAMPLE} from './model.js';
const thumbnails = import.meta.glob('../../pipeline/projects/x1c-wiper-mod-livestream-a21371/draft/keyframes/*/k1.jpg', {eager:true, query:'?url', import:'default'});
export const sampleCover = cover;
export const mediaUrl = project => (project.video === 'sample' || project.id === SAMPLE) ? footage : project.video;
export const captionsUrl = project => (project.video === 'sample' || project.id === SAMPLE) ? captions : undefined;
export function thumb(project, step) {
  if ((project.video === 'sample' || project.id === SAMPLE)) return thumbnails['../../pipeline/projects/x1c-wiper-mod-livestream-a21371/draft/keyframes/' + step.sourceId + '/k1.jpg'];
  return step.thumbnail;
}
