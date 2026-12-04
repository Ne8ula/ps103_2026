import {defineConfig} from 'vite';
import fs from 'node:fs';
import {projectFromArtifacts, SAMPLE} from './src/studio/model.js';

const sample = 'pipeline/projects/x1c-wiper-mod-livestream-a21371';
const json = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const proxy = {'/api/tutorialgen': {target:process.env.TUTORIALGEN_API_URL || 'http://127.0.0.1:8000', rewrite:path=>path.replace(/^\/api\/tutorialgen/, '')}};

export default defineConfig({
  server:{proxy}, preview:{proxy},
  plugins:[{
    name:'benchmate-studio-sample',
    resolveId(id) { if (id === 'virtual:studio-sample') return '\0studio-sample'; },
    load(id) {
      if (id !== '\0studio-sample') return;
      const read = name => json('./' + sample + '/' + name);
      const project = projectFromArtifacts({
        id:SAMPLE, title:'X1 Carbon wiper mod', meta:read('ingest/meta.json'),
        steps:read('refine/steps.json'), edl:read('edit/edl.json'), compliance:read('compliance/compliance.json'),
        questions:read('questions/questions.json'), transcript:read('transcript/transcript.json'), video:'sample'
      });
      return 'export default ' + JSON.stringify(project);
    }
  }]
});
