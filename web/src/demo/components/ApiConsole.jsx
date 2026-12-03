import { Terminal } from 'lucide-react';

function body(entry) {
  const out = [];
  if (entry.request) out.push('request:\n' + JSON.stringify(entry.request, null, 1));
  const r = entry.response;
  let txt = r?._truncated ? `${r.preview}\n… (${r._bytes.toLocaleString()} bytes)` : JSON.stringify(r, null, 1);
  if (txt && txt.length > 4000) txt = txt.slice(0, 4000) + '\n…';
  out.push('response:\n' + txt);
  return out.join('\n\n');
}

/** Live list of API calls the studio makes (recorded = real response, emulated = rebuilt from the run's files). */
export function ApiConsole({ calls }) {
  return (
    <div className="dm-console">
      <div className="dm-console__head">
        <Terminal aria-hidden="true" />
        <b>API calls</b>
        <span className="dm-console__count mono">{calls.length}</span>
      </div>
      <div className="dm-console__list">
        {calls.length === 0 && <p className="dm-console__empty">Calls appear as you go.</p>}
        {calls.map((c) => (
          <details key={c.n} className="dm-call">
            <summary>
              <span className={`dm-call__m is-${c.method}`}>{c.method}</span>
              <span className="dm-call__p">{c.path}</span>
              <span className={`dm-call__src is-${c.source}`} title={c.source === 'recorded' ? 'Real response from the API' : 'Rebuilt from the real run'}>{c.source}</span>
            </summary>
            <pre>{body(c)}</pre>
          </details>
        ))}
      </div>
    </div>
  );
}
