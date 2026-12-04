import raw from '../../../../pipeline/demo/out/media/raw.mp4?url';
import tutorial from '../../../../pipeline/demo/out/media/tutorial.mp4?url';
import before from '../../../../pipeline/demo/capture/before.json';
import after from '../../../../pipeline/demo/capture/after.json';
import api_log from '../../../../pipeline/demo/capture/api_log.json';
import manifest from '../../../../pipeline/projects/x1c-wiper-mod-livestream-a21371/project.json';
import answers from '../../../../pipeline/demo/capture/answers.json';
import recording from './recording.json';

export const MEDIA = {raw,tutorial};
const data = {...recording, before, after, api_log, manifest, answers};
export const useDemoData = () => ({status:'ready', data});
