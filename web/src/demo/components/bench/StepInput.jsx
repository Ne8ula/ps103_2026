import { Camera, MessageSquarePlus, Trash2 } from 'lucide-react';
import { FeedbackForm } from './FeedbackForm.jsx';
import { FEEDBACK_KINDS } from '../../lib/useBenchActivity.js';

const kindLabel = Object.fromEntries(FEEDBACK_KINDS.map((k) => [k.id, k.label]));

/** The trainee's own action area for a step: add a photo or feedback, see what they added. ui: from useStepInput. */
export function WorkPanel({ ui }) {
  const { feedback, photos } = ui.activity.forStep(ui.step.id);
  const remove = (list, id) => ui.activity.remove(ui.step.id, list, id);
  return (
    <section className="dm-work" aria-labelledby="dm-work-title">
      <h3 id="dm-work-title" className="dm-work__title">How did step {ui.stepNo} go?</h3>
      <div className="dm-work__btns">
        <input ref={ui.fileInput} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => ui.addPhotos(e.target.files)} />
        <button type="button" className="dm-work__btn" disabled={ui.busy} onClick={() => ui.fileInput.current?.click()}>
          <Camera aria-hidden="true" /><span>{ui.busy ? 'Adding…' : 'Add photo'}</span>
        </button>
        <button type="button" className={`dm-work__btn ${ui.writing ? 'is-on' : ''}`} aria-expanded={ui.writing} onClick={() => ui.setWriting(!ui.writing)}>
          <MessageSquarePlus aria-hidden="true" /><span>Give feedback</span>
        </button>
      </div>
      {ui.msg && <p className="dm-small dm-input__msg" role="status">{ui.msg}</p>}
      {ui.writing && <FeedbackForm stepNo={ui.stepNo} onCancel={() => ui.setWriting(false)} onSend={ui.sendFeedback} />}
      {photos.length > 0 && (
        <ul className="dm-photos">
          {photos.map((p) => (
            <li key={p.id}>
              <img src={p.src} alt={`Your work on step ${ui.stepNo}: ${p.name}`} />
              <button type="button" className="dm-photos__del" aria-label={`Remove ${p.name}`} onClick={() => remove('photos', p.id)}><Trash2 aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      {feedback.length > 0 && (
        <ul className="dm-fblist">
          {feedback.map((f) => (
            <li key={f.id}>
              <span className={`dm-kind dm-kind--${f.kind} is-on is-static`}>{kindLabel[f.kind]}</span>
              <p>{f.text}</p>
              <button type="button" className="dm-icon-btn" aria-label="Delete feedback" onClick={() => remove('feedback', f.id)}><Trash2 aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
