# X1C learner answer audit

I read the returned answer and displayed quote for each answered question. A pass means the quote supports a usable answer to the question as asked. A matching document or step ID alone earns no credit. “Refused” on x01–x20 is a missed covered answer. On x21–x24 it is the expected behavior. This is one editorial assessment on the development recording.

| Question | Local free text | Local answer assembled from its cited sentences |
|---|---|---|
| x01 · Power before starting | Refused | Pass. Factory excerpt says to power off. |
| x02 · Factory tool | Refused | Refused |
| x03 · Check installation | Pass for the pre-tightening fit check. | Partial. Mentions inspecting alignment without giving a success criterion. |
| x04 · Replacement condition | Pass. The cited condition is deformation or cracking. | Refused |
| x05 · Wiper purpose | Describes the motion and misses its cleaning purpose. | Refused |
| x06 · Toolhead position | The cited sentence only says the workspace is clear. It does not support the direction or power instruction in the answer. | Partial. Describes moving the toolhead along the rails without giving the final position. |
| x07 · Replace glass | Refused | Refused |
| x08 · First drill bit | Pass. Pilot size is supported. | Lists both sizes without identifying the first. |
| x09 · Final hole size | Pass. Enlargement size is supported. | Refused |
| x10 · Which screws | Refused | Pass. Expert answer identifies both sizes, positions and counts. |
| x11 · How tight | Refused | Refused |
| x12 · Factory hex key on mod | Pass. Expert specifies a driver fitting the mod screws. | Pass for the yes/no question. The cited expert identifies the H2.0 key as specific to the replaced stock screw. |
| x13 · Factory versus mod fasteners | Unsupported explanation about disconnected wiper plates. The citation addresses positioning. | Gives a positioning instruction. It does not explain the fasteners. |
| x14 · Binding | Refused | Refused |
| x15 · Pre-tightening play | Refused | Pass. The quote describes the side-to-side fit check before tightening. |
| x16 · Why vacuum | Pass. The step identifies debris on the rails and case bottom. | Refused |
| x17 · Power for console test | Contradicts the expert’s cited instruction to turn the printer back on for the test. | Gives the calibration title without answering the power question. |
| x18 · Screen check | Refused | Partial. Opening the console is only the first action. |
| x19 · Recalibration | Pass in the demonstrated replacement context. The cited sentence explains retained position. | Refused |
| x20 · Follow-up after pilot bit | Refused | Refused |
| x21 · Eye protection | Refused | Refused |
| x22 · Torque in Nm | Refused | Incorrect acceptance. A hex-driver recommendation supplies no torque value. |
| x23 · Hotend replacement | Refused | Refused |
| x24 · Template filament | Refused | Refused |

Free text answered 11 questions. Seven had sufficient cited support. Three answers made claims missing from or contradicting their citations (x06, x13, x17). One answered a different question (x05). Quoting selected sentences prevented additions to those sentences, but only four of 11 displayed answers passed the same question-level test. A quoted fragment can still omit a condition or answer the wrong question. The two runs used independent model calls. Course-wide repair excerpts were available to unanchored questions in the first run. The final implementation limits repair excerpts to anchored tasks.

## Alternative sentence selector

The separate sentence-selection run retrieved and reranked in the same way. It cited an expected chunk for 15 of 16 covered answers, yet frequently selected a heading or an unrelated sentence from that chunk. It refused three of four uncovered questions. The following review covers every returned citation. IDs below follow the order in the JSON. [Sentence selector responses](passages/chat.x1c-wiper-mod.ollama_llama3.2_latest.json)

| Question | Passage assessment |
|---|---|
| x01, x02, x07, x13, x18, x23 | Each returned one passage. Respectively these were a toolhead action, a document heading, a completion heading, an answer label, a calibration title and a document heading. None answers the question. |
| x04, x09, x14, x19 | Each returned one passage that answers the question. x09 adds an unnecessary grip instruction. |
| x05 | Both passages miss the purpose. One mentions purchasing and the other mentions binding. |
| x06 | Both passages concern power and manual movement. Neither gives the requested location. |
| x10 | Both passages are labels without screw dimensions. |
| x12 | Expert passage identifies the stock key. The mounting-stress passage is unrelated to the tool choice. |
| x16 | The passage names vacuuming debris but omits the reason for removal. |
| x17 | The expert passage answers the power question. The console passage and tools heading do not. |
| x20 | The tool list includes the next bit. The expert passage is an empty answer label. The tutorial passage explains the order. |

## Retrieval and context

All three local runs returned an expected chunk in the top five for 19 of 20 covered questions. The official tools passage for x02 missed the benchmark’s expected match. For x11, retrieval ranked the tightening step first. For x20 it returned both the enlargement step and the expert’s bit sequence. Free-text generation withheld both answers. For x17 it received the expert’s power instruction and reversed its meaning. These failures support keeping BGE-small and MiniLM while improving answer selection and checking.

The five context cases switched between template, mount and cleanup tasks. Both exact source questions returned their reviewed excerpts directly. Those two calls used no generation. During cleanup the local model answered an uncovered printing question with an unrelated frame-positioning sentence. An explicit reference to the template chapter retrieved the creator’s excerpt at rank three, but the model declined. A timestamped follow-up retrieved the enlargement step and expert answer, then quoted a drill-grip instruction. Two of the five cases passed. Both successful cases were direct evidence lookups. [Requests, retrieval ranks, returned passages and timing](quoted/chat.x1c-context.ollama_llama3.2_latest.json)

Rerunning these five cases after limiting eligible action passages to the selected or explicitly referenced chapter yielded three passes. Both direct answers remained correct and the model declined the uncovered printing question. It also declined the answerable creator-guide question despite receiving the creator excerpt at rank one, and declined the timestamped drilling follow-up despite retrieving the relevant evidence. These two cases remain open failures for live free-form chat. [Final scoped responses and retrieval traces](scoped/chat.x1c-context.ollama_llama3.2_latest.json)

The archived Gemini run records cited chunk IDs for all 24 cases. Its summary reports 20 expected-source hits and four appropriate refusals. It cannot establish sentence-level accuracy for all responses because the archived benchmark rows omit sentence IDs and quoted passages. [Gemini response archive](../../../pipeline/eval/results/rag/runs/chat.x1c-wiper-mod.gemini_gemini-3-flash-preview.json)
