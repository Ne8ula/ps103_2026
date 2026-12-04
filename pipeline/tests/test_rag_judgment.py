"""Retrieval options (heading paths, small-to-big, source mix) and the judgment layer (scope, review)."""

from __future__ import annotations

from test_compliance import hand_steps, make_project, run_stage

from tutorialgen.rag import Hit, chunk_blocks, ensure_sources, lift_to_parents, split_children
from tutorialgen.rag.chunker import parent_numbers
from tutorialgen.rag.index import embed_text
from tutorialgen.rag.judge import review_notes
from tutorialgen.rag.loaders import load_text
from tutorialgen.schemas import Answer, AnswerSet, Citation, ComplianceNote, DocChunk, SopProcedureStep

CODE = """2-3 Personal Cleanliness

2-301 Hands and Arms

2-301.11 Clean Condition.
Food employees shall keep their hands and exposed portions of their arms clean.

2-301.12 Cleaning Procedure.
Food employees shall clean their hands for at least 20 seconds. Rinse under clean, running warm water.
Apply an amount of cleaning compound. Rub together vigorously for at least 10 to 15 seconds.
"""


def test_heading_path_and_embedded_header():
    assert parent_numbers("2-301.12") == ["2-3", "2-301"] and parent_numbers("2-301") == ["2-3"]
    assert parent_numbers("3.1.2") == ["3", "3.1"] and parent_numbers("4") == []
    chunks = chunk_blocks("d01", "Food Code", load_text(CODE).blocks, max_words=40, overlap_words=0, min_words=5)
    rule = next(c for c in chunks if c.section and c.section.startswith("2-301.12"))
    assert rule.context == "2-3 Personal Cleanliness > 2-301 Hands and Arms"
    head = embed_text(rule, "path").split("\n", 1)[0]
    assert head == "Food Code > 2-3 Personal Cleanliness > 2-301 Hands and Arms > 2-301.12 Cleaning Procedure"
    assert embed_text(rule, "none") == rule.text


def test_small_to_big_children_and_lifting():
    parent = DocChunk(id="d01:4", doc_id="d01", doc_name="SOP", section="3. Wash",
                      text=" ".join(f"Sentence number {i} says something about washing hands well." for i in range(30)))
    kids = split_children([parent], max_words=40, min_words=10)
    assert len(kids) > 3 and all(k.parent_id == "d01:4" and k.id.startswith("d01:4~") for k in kids)
    assert all(len(k.text.split()) <= 40 for k in kids[:-1]) and " ".join(k.text for k in kids) == parent.text
    other = DocChunk(id="step:s01", doc_id="steps", doc_name="tutorial", text="Wet hands.")
    hits = [Hit(kids[2], 0.9, 1, 1), Hit(other, 0.8, 2, 2), Hit(kids[0], 0.7, 3, 3)]
    lifted = lift_to_parents(hits, {"d01:4": parent})
    assert [h.chunk.id for h in lifted] == ["d01:4", "step:s01"] and lifted[0].facets == [f"child:{kids[2].id}"]
    assert [h.chunk.id for h in lift_to_parents(hits[1:], {"d01:4": parent}, top_k=1)] == ["step:s01"]


def test_every_source_gets_a_place_in_the_top():
    def hit(cid):
        return Hit(DocChunk(id=cid, doc_id="x", doc_name="x", text=cid), 1.0, None, None)

    hits = [hit(i) for i in ("step:s01", "step:s02", "step:s03", "step:s04", "step:s05", "sop:d01:7", "expert:q001")]
    mixed = ensure_sources(hits, lambda h: h.chunk.id.split(":")[0], top=5)
    top = [h.chunk.id for h in mixed[:5]]
    assert top[0] == "step:s01" and "sop:d01:7" in top and "expert:q001" in top and len(mixed) == 7


def note(nid, step, kind="requirement", severity="warning", quote="Power off the printer.", sop=None, video=None, rtype=None):
    return ComplianceNote(id=nid, step_id=step, kind=kind, severity=severity, text="t", sop_value=sop, video_value=video,
                          requirement_type=rtype, citations=[Citation(chunk_id="d01:1", doc_name="SOP", quote=quote)])


STEPS = {"s01": "Remove the glass top cover.", "s05": "Fit the backing plate with two mounting screws.",
         "s09": "Run the wipe test from the touchscreen.", "s12": "Check the wiper is seated."}


def test_review_rules():
    proc = [SopProcedureStep(id="P1", action="Power off", mandatory=True, video_step_ids=["s01"],
                             citations=[Citation(chunk_id="d01:1", doc_name="SOP", quote="Power off the printer.")])]
    notes = [
        note("a", "s01"),                                                    # home step: kept
        note("b", "s09", "conflict", "critical", sop="Power off the printer", video="touchscreen"),  # P1 belongs to s01
        note("c", "s05", "conflict", "warning", quote="Remove 1 screw.", sop="1 screw", video="mounting screws",
             rtype="quantity"),                                              # no number on the video side
        note("d", "s05", "caution", "critical", quote="Hot surfaces can burn."),  # nothing required -> warning
        note("e", "s12", "requirement", quote="Check the wiper is seated.", sop="Check the wiper is seated"),
        note("f", "s05", "caution", "warning", quote="Hot surfaces can burn."),  # repeats d
    ]
    rv = review_notes(notes, STEPS, procedure=proc)
    kept = {n.id: n for n in rv.notes}
    assert set(kept) == {"a", "c", "d"}
    assert kept["c"].kind == "requirement" and kept["c"].video_value is None
    assert kept["d"].severity == "warning"
    assert any(x.startswith("b: dropped (its sentences belong to step(s) s01)") for x in rv.changes)
    assert any(x.startswith("e: dropped (the step already says") for x in rv.changes)

    scoped = review_notes([note("g", "s05", sop="1 screw"), note("h", "s05", "caution", "critical", quote="Do not touch the hot nozzle.")],
                          STEPS, applies={"s05": "other_case"})
    assert [n.id for n in scoped.notes] == ["h"] and scoped.notes[0].severity == "warning"
    loose = review_notes([note("i", None, "missing_step", "critical", quote="Employees shall use a handwashing sink.")],
                         STEPS, binding=False)
    assert loose.notes[0].severity == "warning"
    bound = review_notes([note("i", None, "missing_step", "critical", quote="Employees shall use a handwashing sink.")], STEPS)
    assert bound.notes[0].severity == "critical"


def test_stage_reads_expert_answers_and_scopes_the_documents(tmp_path):
    p = make_project(tmp_path, hand_steps(scrub_seconds=5))
    p.write("inputs/answers.json", AnswerSet(answers=[Answer(
        id="a-q001-x", question_id="q001", created_at="2026-12-03T00:00:00+00:00",
        text="The kitchen SOP only applies to kitchen staff; at home rub hands together with soap as long as you like.")]))
    report = run_stage(p)
    by_step = {s.step_id: s for s in report.steps}
    assert report.scope is not None and report.scope.relation == "partly"
    assert by_step["s03"].applies == "other_case"
    assert not any(n.kind == "conflict" for n in by_step["s03"].notes)  # the 5 s scrub is not held to the kitchen rule
    assert report.global_notes[0].kind == "scope" and report.global_notes[0].citations
    assert any(r.startswith("c-s03-") for r in report.reviewed)
    assert by_step["s07"].applies == "silent"


def test_empty_findings_and_references_follow_their_home_step():
    proc = [SopProcedureStep(id="P1", action="Power off", mandatory=True, video_step_ids=["s01"],
                             citations=[Citation(chunk_id="d01:1", doc_name="SOP", quote="Power off the printer.")])]
    empty = note("j", "s05", "requirement", quote="Use the supplied screws.")
    empty.text = "The documents do not specify how many screws to use."
    finding = note("k", "s05", "caution", quote="Hot surfaces can burn.")
    finding.text = "The video does not mention letting the hotend cool first."
    ref = note("l", "s09", "reference")                       # cites P1's sentence, belongs to s01
    rv = review_notes([empty, finding, ref], STEPS, procedure=proc)
    assert [n.id for n in rv.notes] == ["k"]
    assert any(x.startswith("j: dropped (says nothing applies") for x in rv.changes)
    assert any(x.startswith("l: dropped (its sentences belong to step(s) s01)") for x in rv.changes)


def test_a_caution_without_a_hazard_is_a_requirement():
    proc = [SopProcedureStep(id="P3", action="Swap the wiper", mandatory=True, video_step_ids=["s05"],
                             citations=[Citation(chunk_id="d01:1", doc_name="SOP", quote="Remove only one screw.")])]
    dressed = note("m", "s09", "caution", quote="Remove only one screw.")
    dressed.text = "The video does not mention the caution to remove only one screw."
    real = note("n", "s09", "caution", quote="The heatbed can be hot.")
    rv = review_notes([dressed, real], STEPS, procedure=proc)
    assert [n.id for n in rv.notes] == ["n"]
    assert any(x.startswith("m: caution -> requirement") for x in rv.changes)


def test_a_safety_precondition_survives_a_silent_step():
    power = note("p", "s09", quote="Power off the printer before moving the toolhead by hand.")
    power.text = "Ensure the printer is powered off before guiding the toolhead by hand."
    seated = note("q", "s09", quote="Check the wiper is seated.")
    seated.text = "Check that the wiper is properly seated."
    rv = review_notes([power, seated], STEPS, applies={"s09": "silent"})
    assert [(n.id, n.kind) for n in rv.notes] == [("p", "caution")]
    assert any(x.startswith("p: requirement -> caution (a safety precondition") for x in rv.changes)
    assert any(x.startswith("q: dropped (requirement on a step the documents cover not at all)") for x in rv.changes)


class _Scripted:
    """Answers compliance_support calls from a dict: note text -> SupportOutput."""

    def __init__(self, answers):
        self.answers, self.seen = answers, []

    def call(self, request):
        self.seen.append(request)
        return self.answers[request.context["note"]["text"]], f"k{len(self.seen)}"


def test_the_support_check_drops_and_revises_notes():
    from tutorialgen.rag.notes import ClaimCheck, SentenceRef, SupportOutput
    from tutorialgen.rag.support import check_support

    code = DocChunk(id="d01:7", doc_id="d01", doc_name="Code", text=(
        "Research has shown a minimum 10-15 second scrub is necessary. Rinse under clean, running warm water. "
        "Dry hands with a paper towel."))
    stale = note("a", "s02", "conflict", quote="Research has shown a minimum 10-15 second scrub is necessary.",
                 sop="at least 15 seconds", video="5 seconds")
    stale.citations[0].chunk_id = "d01:99"      # an index rebuilt since: found again by its quote
    stale.text = "The documents require at least 15 seconds of scrubbing; the video shows 5 seconds."
    made_up = note("b", "s03", quote="Rinse under clean, running warm water.")
    made_up.text = "The video does not mention rinsing."
    padded = note("c", "s03", quote="Rinse under clean, running warm water.")
    padded.text = "Rinse under running water for 30 seconds."
    fine = note("d", "s03", quote="Rinse under clean, running warm water.")
    fine.text = "Rinse and dry: the code says to dry hands with a paper towel."

    def out(verdict, revised=None, support=()):
        return SupportOutput(claims=[ClaimCheck(claim="x", about="documents", holds=verdict == "supported",
                                                sentence_ids=[], chunk_id=None)],
                             verdict=verdict, revised_text=revised,
                             support=[SentenceRef(chunk_id="d01:7", sentence_ids=list(support))] if support else [])

    llm = _Scripted({
        stale.text: out("partial", "The code says a 10-15 second scrub is the minimum; the video shows 5 seconds.", [1]),
        made_up.text: out("unsupported"),
        padded.text: out("partial", "Rinse for 30 seconds under running water."),
        fine.text: out("supported", support=[2, 3]),
    })
    steps = {"s02": "s02. Scrub for 5 seconds.", "s03": "s03. Rinse your hands and dry them."}
    res = check_support(llm, [stale, made_up, padded, fine], {"d01:7": code}, steps, "\n".join(steps.values()))
    assert [n.id for n in res.notes] == ["a", "d"]
    a, d = res.notes
    assert a.kind == "requirement" and a.video_value is None and a.text.startswith("The code says a 10-15")
    assert [c.chunk_id for c in a.citations] == ["d01:7"] and a.sop_value is None     # "15" alone is not cited
    assert "[S1] (cited) Research" in llm.seen[0].user and "[S2] Rinse" in llm.seen[0].user
    assert d.citations[0].sentence_ids == [2, 3] and "paper towel" in d.citations[0].quote
    assert any(c.startswith("b: dropped (not supported") for c in res.changes)
    assert any(c.startswith("c: dropped (partly supported; revision adds numbers ['30']") for c in res.changes)
    assert res.verdicts == {"a": "partial", "b": "unsupported", "c": "partial", "d": "supported"}
