import json
import sqlite3
from contextlib import closing

import cv2
import numpy as np
from fastapi.testclient import TestClient

import phone_studio as studio


def test_revision_links_notes_and_phone_access(tmp_path, monkeypatch):
    monkeypatch.setattr(studio, "LOCAL", tmp_path)
    monkeypatch.setattr(studio, "HERE", tmp_path / "deploy")
    (tmp_path / "web/dist").mkdir(parents=True)
    app = studio.host("192.168.1.2", 5443)
    author = TestClient(app, base_url="https://localhost:5443", client=("127.0.0.1", 4123))
    phone = TestClient(app, base_url="https://192.168.1.2:5443", client=("192.168.1.10", 4123))
    course = {"id":"python-nozzle-cleaning", "pipelineId":studio.PROJECT, "revision":1,
              "video":studio.API + studio.MEDIA + studio.GUIDE_MEDIA,
              "steps":[{"id":"s01", "title":"Lift the cover", "instruction":"Lift the cover clear."}]}
    shared = author.post(studio.PUB, json=course).json()
    assert author.post(studio.PUB, json=course).json() == shared
    path = studio.PUB + "/" + shared["token"]
    assert phone.get(path).json()["steps"] == course["steps"]
    project = tmp_path / "projects" / studio.PROJECT
    (project / "ingest").mkdir(parents=True)
    legacy_media = f"ingest/{studio.SOURCE_HASH}.mp4"
    (project / legacy_media).write_bytes(b"original")
    (project / studio.GUIDE_MEDIA).write_bytes(b"clean")
    legacy_course = {**course, "video": studio.API + studio.MEDIA + legacy_media}
    legacy_token = "1" * 32
    with closing(sqlite3.connect(tmp_path / "publications.sqlite")) as conn, conn:
        conn.execute("INSERT INTO publications VALUES(?,?,?)", (legacy_token, "legacy", json.dumps(legacy_course)))
    assert phone.get(studio.PUB + "/" + legacy_token + "/media/video.mp4").content == b"original"
    assert phone.get(path + "/media/video.mp4").content == b"clean"
    assert author.post(studio.PUB, json=legacy_course).status_code == 422
    assert phone.post(studio.PUB, json=course).status_code == 403
    assert phone.get(studio.API + "/projects").status_code == 403
    assert phone.get(studio.API + "/handoff", headers={"Host":"localhost:5443"}).status_code == 403
    qr = cv2.imdecode(np.frombuffer(author.get(path+"/qr").content, np.uint8), cv2.IMREAD_GRAYSCALE)
    assert cv2.QRCodeDetector().detectAndDecode(qr)[0] == shared["url"]
    note = {"id":"367011eb-2961-46b3-8be9-cb90b6f0aa02", "step":"s01", "text":"I could see the latch."}
    assert phone.post(path+"/notes", json=note, headers={"Origin":"https://elsewhere.test"}).status_code == 403
    for _ in range(2):
        assert phone.post(path+"/notes", json=note).status_code == 200
    assert phone.get(path+"/notes").status_code == 403
    assert author.get(path+"/notes").json() == [note]
    course["revision"] += 1
    course["steps"][0]["instruction"] = "Show the open frame."
    newer = author.post(studio.PUB, json=course).json()
    assert newer["token"] != shared["token"]
    assert phone.get(path).json()["steps"][0]["instruction"] == "Lift the cover clear."
    assert author.get(studio.PUB + "/" + newer["token"] + "/notes").json() == []
    assert author.get(studio.API + "/handoff").json()["latest"]["course"] == course

    name = "diagram-1-1234567890abcdef.jpg"
    image_dir = tmp_path / "projects" / studio.PROJECT / "render/visuals"
    image_dir.mkdir(parents=True)
    pixels = np.full((32, 48), 200, np.uint8)
    cv2.imwrite(str(image_dir / name), pixels)
    course["steps"][0]["motion"] = {"schematicUrl": studio.API + studio.MEDIA + "render/visuals/" + name}
    visual_link = author.post(studio.PUB, json=course).json()
    visual_path = studio.PUB + "/" + visual_link["token"]
    public_image = phone.get(visual_path).json()["steps"][0]["motion"]["schematicUrl"]
    assert public_image == visual_path + "/media/" + name
    assert phone.get(public_image).content == (image_dir / name).read_bytes()
    assert phone.get(path + "/media/" + name).status_code == 404
