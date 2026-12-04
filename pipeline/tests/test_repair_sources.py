from types import SimpleNamespace

import cv2
import numpy as np
from fastapi.testclient import TestClient

from tutorialgen import repair_sources as sources
from tutorialgen.api import create_app
from tutorialgen.project import Project
from tutorialgen.render import cad


def test_research_attempts_both_and_keeps_partial_evidence(monkeypatch):
    def offline(*args):
        raise TimeoutError()
    monkeypatch.setattr(sources, "official", offline)
    monkeypatch.setattr(sources, "community", lambda *args: {
        "kind": "community", "title": "User report", "url": "https://forum.bambulab.com/t/123/2", "excerpt": "A repair report."})
    segments = [SimpleNamespace(id="s1", summary="Clean the textured PEI plate"),
                SimpleNamespace(id="s2", summary="Open the lid")]
    result = sources.research("Plate care", segments)
    assert [c["status"] for c in result["checks"]] == ["unavailable", "found"]
    assert result["by_step"] == {"s1": ["r1"], "s2": []}
    assert sources.parts("replace nozzle wiper") == ["wiper"]


def test_optional_mesh_roundtrip_and_precedence(monkeypatch):
    def unexpected(*args):
        raise AssertionError("A matching uploaded part should take precedence")
    monkeypatch.setattr(cad, "public_model", unexpected)
    with TestClient(create_app()) as client:
        pid = client.post("/projects", json={"name": "Plate", "equipment_profile": "x1c"}).json()["id"]
        base = f"/projects/{pid}/references"
        data = b"v 0 0 0\nv 2 0 0\nv 0 1 0\nf 1 2 3\n"
        file = {"file": ("textured-pei-plate.obj", data)}
        assert client.post(base, files=file).status_code == 201
        assert client.post(base, files=file).status_code == 200
        assert client.post(base, files={"file": ("bad.stl", b"no mesh")}).status_code == 422
        project = Project.load(pid)
        assert len(project.manifest.references) == 1 and not project.manifest.documents
        guide = {"tasks": [{"title": "Wash the build plate", "focus": "Textured PEI plate", "motion": {"grid": cad.GRID}}]}
        dest = project.stage_dir("render/visuals")
        cad.add_cad_studies(project, guide, dest)
        study = guide["tasks"][0]["motion"]["cad"]
        assert study["kind"] == "expert"
        sheet = cv2.imread(str(dest / study["file"]))
        assert sheet.shape[:2] == (224*cad.GRID, 384*cad.GRID)
        assert not np.array_equal(sheet[:224, :384], sheet[-224:, -384:])
