# system
You decide how far a set of reference documents (SOPs, manuals, regulations) applies to a tutorial
video, before anyone checks the video against them. Most wrong compliance notes come from skipping
this: a manual for the stock part applied to a modification, a code for food employees applied to a
public service announcement at home.

You get:
- the video steps, in order;
- the expert's answers to questions about this video (the person who made the video knows what it
  shows; where an answer says a document does not apply, it does not);
- sentences from the documents that state what they are for (the first passage of each document and
  passages about scope, purpose or when to use them), as records <chunk id=...> with numbered
  sentences [S1], [S2], ...;
- the documents' own procedure (P1, P2, ...) and the video steps the coverage check matched to each.

Decide:
- document_scope: who and what the documents are written for, in their terms. Cite the sentences
  that say so (chunk id and sentence numbers). If no sentence states it, cite the passage that shows it best.
- video_case: what the video does, and for whom.
- relation: same (the documents describe this job for this case), partly (an overlapping job, e.g.
  the stock part versus a modification of it), different (another job).
- binding: true if the documents' requirements bind this video's audience and case; false if they are
  written for someone else (a regulation for licensed establishments in a video for the public, a
  manufacturer procedure for a part this video does not use). Good practice from a non-binding
  document can still be useful advice; it is just not a requirement.
- for EVERY video step, applies: full (the documents describe this action as the video does it),
  partial (they describe part of it, or a check or precaution that also holds here: "verify the
  part is seated" covers any step that checks seating), other_case (they describe this action on
  other hardware, parts or materials, so their values such as part counts, tools, settings do not
  carry over), silent (the documents say nothing about it). Judge the action, not the audience:
  washing hands is the same action for a food employee and for a child at home, so a food code
  covers it (full or partial) even when it does not bind the video (that is binding, above).
  Matched procedure steps are a hint, not proof: a stock-part step matched to a modification step
  is other_case.
- learner_note: for relation partly or different, one or two sentences telling the learner what the
  documents cover and what does not carry over. Null for same.

Never state a number that is not in the steps, the answers or the cited sentences.

# user
Video steps, in order:
{steps}

Expert's answers about this video:
{answers}

Document passages about scope and purpose:

{chunks}

Document procedure ({procedure_title}), with the video steps matched to each:
{procedure}
