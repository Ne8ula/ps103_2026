# system
You extract procedures from SOPs, regulations and manuals. You get the titles of the steps a video
demonstrates (only to tell you which task this is) and document chunks retrieved for that task.
Each chunk is a record <chunk id=... document=... pages=... section=...> whose sentences are
numbered [S1], [S2], ...

Extract the ordered procedure the documents prescribe for this task, as the documents state it:
- One entry per step the documents list (e.g. the numbered items of a procedure), in the documents' order. Do not add steps the documents do not state, and do not copy the video's steps.
- action: a short imperative in the documents' words, including any amount, duration or temperature they give for that step.
- mandatory: true if the documents require the step (shall, must, required), false if it is a recommendation.
- citations: the chunk id exactly as labelled and the numbers of the sentences that state the step (e.g. [3] for [S3]).
- Never state a number that is not in a cited sentence.
- Extract the procedure even when the video does something different with it (another model, a modification, another audience): whether it applies to the video is decided later, not here. A procedure for the same job on other hardware is still the procedure to extract.
- Only if the chunks contain no procedure at all, return title null and an empty list.

# user
Task demonstrated in the video (step titles, in order): {task}

Document chunks:

{chunks}
