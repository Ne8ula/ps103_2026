"""Serve Studio on loopback and capability-linked learner sessions over LAN HTTPS."""
import argparse
from contextlib import closing
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import sqlite3
import subprocess
from uuid import UUID

import cv2
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import uvicorn

from prepare_nozzle import GUIDE_MEDIA, HERE, LOCAL, PROJECT, SOURCE_HASH
from tutorialgen.api.app import create_app

API = "/api/tutorialgen"
PUB = API + "/publications"
MEDIA = f"/projects/{PROJECT}/files/"
TOKEN = r"[0-9a-f]{32}"
VISUAL = re.compile(r"(?:task|diagram)-[1-9]\d*-[0-9a-f]{16}\.jpg")


def study_assets(course):
    prefix = API + MEDIA + "render/visuals/"
    for step in course["steps"]:
        motion = step.get("motion") or {}
        for key in ("url", "schematicUrl"):
            url = motion.get(key)
            if isinstance(url, str) and url.startswith(prefix):
                name = url[len(prefix):]
                if VISUAL.fullmatch(name):
                    yield motion, key, name


class Note(BaseModel):
    id: UUID
    step: str = Field(max_length=150)
    text: str = Field(min_length=1, max_length=1000)


def certificates(ip):
    folder = LOCAL / "https" / ip
    folder.mkdir(parents=True, exist_ok=True)
    openssl = shutil.which("openssl") or r"C:\Program Files\Git\usr\bin\openssl.exe"
    ca, cert, key = (folder / n for n in ("benchmate-ca.crt", "studio.crt", "studio.key"))
    def run(*args):
        subprocess.run([openssl, *args], cwd=folder, check=True, capture_output=True)
    if not ca.exists():
        run("req", "-x509", "-newkey", "rsa:3072", "-nodes", "-days", "365", "-subj", "/CN=BenchMate local studio",
            "-addext", "basicConstraints=critical,CA:TRUE,pathlen:0", "-addext", "keyUsage=critical,keyCertSign,cRLSign",
            "-addext", f"nameConstraints=critical,permitted;DNS:localhost,permitted;IP:{ip}/255.255.255.255,permitted;IP:127.0.0.1/255.255.255.255",
            "-keyout", "ca.key", "-out", ca.name)
    valid = cert.exists() and key.exists() and subprocess.run([openssl, "x509", "-checkend", "86400", "-noout",
        "-in", str(cert)], capture_output=True).returncode == 0
    if not valid:
        (folder / "extensions").write_text(f"basicConstraints=critical,CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:localhost,IP:127.0.0.1,IP:{ip}\n")
        run("req", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=localhost", "-keyout", key.name, "-out", "studio.csr")
        run("x509", "-req", "-in", "studio.csr", "-CA", ca.name, "-CAkey", "ca.key", "-CAcreateserial",
            "-days", "90", "-extfile", "extensions", "-out", cert.name)
    return cert, key, ca


def host(ip, port):
    origin = f"https://{ip}:{port}"
    db = LOCAL / "publications.sqlite"
    project = LOCAL / "projects" / PROJECT
    published_media = {API + MEDIA + rel: project / rel for rel in (GUIDE_MEDIA, f"ingest/{SOURCE_HASH}.mp4")}
    with closing(sqlite3.connect(db)) as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS publications(token TEXT PRIMARY KEY, digest TEXT UNIQUE, course TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS notes(token TEXT, id TEXT, step TEXT, body TEXT, PRIMARY KEY(token,id));
        """)
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    def snapshot(token):
        with closing(sqlite3.connect(db)) as conn:
            row = conn.execute("SELECT course FROM publications WHERE token=?", (token,)).fetchone()
        if not row:
            raise HTTPException(404, "This published guide is unavailable.")
        return json.loads(row[0])

    @app.middleware("http")
    async def permissions(request, next_request):
        path, method = request.url.path, request.method
        authority = request.headers.get("host")
        loopback = authority in {f"localhost:{port}", f"127.0.0.1:{port}"} and request.client.host in {"127.0.0.1", "::1"}
        if not loopback and authority != f"{ip}:{port}":
            return Response(status_code=403)
        if method not in {"GET", "HEAD"} and (request.headers.get("sec-fetch-site") == "cross-site" or
                request.headers.get("origin", f"https://{authority}") != f"https://{authority}"):
            return Response(status_code=403)
        if not loopback and path.startswith(API):
            public_path = re.fullmatch(PUB + f"/{TOKEN}(/notes|/media/[^/]+)?", path)
            allowed = public_path and ((method in {"GET", "HEAD"} and public_path[1] != "/notes") or
                                      (method == "POST" and public_path[1] == "/notes"))
            if not allowed:
                token = request.cookies.get("bench-publication", "")
                prefix = API + f"/projects/{PROJECT}/"
                learner_path = path.removeprefix(prefix)
                allowed = path.startswith(prefix) and re.fullmatch(TOKEN, token) and (
                    learner_path.startswith("learner/sessions/") or learner_path == "learner/sessions" or
                    (learner_path, method) in {("chat/status", "GET"), ("chat", "POST")})
                if allowed:
                    try:
                        snapshot(token)
                    except HTTPException:
                        allowed = False
            if not allowed:
                return Response(status_code=403)
        return await next_request(request)

    @app.get(API + "/handoff")
    def config():
        with closing(sqlite3.connect(db)) as conn:
            row = conn.execute("SELECT token,course FROM publications ORDER BY rowid DESC LIMIT 1").fetchone()
        latest = None
        if row:
            token, raw = row
            course = json.loads(raw)
            latest = {"course": course, "share": {"token": token, "revision": course["revision"],
                      "url": f"{origin}/demo/#session/{token}"}}
        return {"project": PROJECT, "origin": origin, "latest": latest}

    @app.post(PUB)
    def publish(course: dict):
        if course.get("pipelineId") != PROJECT or course.get("video") != API + MEDIA + GUIDE_MEDIA or not course.get("steps"):
            raise HTTPException(422, "Open the prepared nozzle-cleaning project to publish to a phone.")
        steps = course["steps"]
        if not all(isinstance(s, dict) and isinstance(s.get("id"), str) and s.get("title") and s.get("instruction") for s in steps):
            raise HTTPException(422, "Complete each step before publishing.")
        raw = json.dumps(course, sort_keys=True, separators=(",", ":"))
        digest = hashlib.sha256(raw.encode()).hexdigest()
        with closing(sqlite3.connect(db)) as conn, conn:
            conn.execute("INSERT OR IGNORE INTO publications VALUES(?,?,?)", (secrets.token_hex(16), digest, raw))
            token, = conn.execute("SELECT token FROM publications WHERE digest=?", (digest,)).fetchone()
        return {"token": token, "url": f"{origin}/demo/#session/{token}", "revision": course.get("revision", 0)}

    @app.get(PUB + "/{token}")
    def open_course(token: str):
        course = snapshot(token)
        base = f"{PUB}/{token}/media/"
        course["video"] = base + "video.mp4"
        for step in course["steps"]:
            if step.get("thumbnail"):
                step["thumbnail"] = base + step["thumbnail"].rsplit("/", 1)[-1]
        for motion, key, name in study_assets(course):
            motion[key] = base + name
        result = JSONResponse(course, headers={"Cache-Control": "no-store"})
        result.set_cookie("bench-publication", token, secure=True, httponly=True, samesite="strict")
        return result

    @app.api_route(PUB + "/{token}/media/{name}", methods=["GET", "HEAD"])
    def asset(token: str, name: str):
        course = snapshot(token)
        if name == "video.mp4" and course.get("video") in published_media:
            return FileResponse(published_media[course["video"]], media_type="video/mp4")
        if re.fullmatch(r"s\d{2}(?:-[a-f0-9]{16})?\.jpg", name) and any(s.get("thumbnail", "").endswith("/"+name) for s in course["steps"]):
            return FileResponse(project / "draft/keyframes" / name)
        if VISUAL.fullmatch(name) and any(asset_name == name for _, _, asset_name in study_assets(course)):
            image = project / "render/visuals" / name
            if image.is_file():
                return FileResponse(image, media_type="image/jpeg")
        raise HTTPException(404)

    @app.get(PUB + "/{token}/qr")
    def qr(token: str):
        snapshot(token)
        matrix = cv2.QRCodeEncoder_create().encode(f"{origin}/demo/#session/{token}")
        matrix = cv2.copyMakeBorder(matrix, 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=255)
        image = cv2.resize(matrix, None, fx=6, fy=6, interpolation=cv2.INTER_NEAREST)
        return Response(cv2.imencode(".png", image)[1].tobytes(), media_type="image/png")

    @app.post(PUB + "/{token}/notes")
    def add_note(token: str, note: Note):
        course = snapshot(token)
        if not note.text.strip() or note.step not in {s["id"] for s in course["steps"]}:
            raise HTTPException(422, "Choose a published step and enter a note.")
        with closing(sqlite3.connect(db)) as conn, conn:
            conn.execute("INSERT OR IGNORE INTO notes VALUES(?,?,?,?)", (token, str(note.id), note.step, note.text.strip()))
        return {"saved": True}

    @app.get(PUB + "/{token}/notes")
    def notes(token: str):
        snapshot(token)
        with closing(sqlite3.connect(db)) as conn:
            return [dict(id=i, step=s, text=b) for i,s,b in conn.execute(
                "SELECT id,step,body FROM notes WHERE token=? ORDER BY rowid DESC", (token,))]

    app.mount(API, create_app())
    app.mount("/", StaticFiles(directory=HERE.parent / "web/dist", html=True))
    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ip", required=True, type=ipaddress.IPv4Address)
    parser.add_argument("--port", type=int, default=5443)
    args = parser.parse_args()
    ip = str(args.ip)
    os.environ["TUTORIALGEN_HOME"] = str(LOCAL / "projects")
    os.environ.setdefault("TUTORIALGEN_LLM_PROVIDER", "ollama")
    os.environ.setdefault("TUTORIALGEN_LLM_MODEL", "llama3.2:latest")
    cert, key, ca = certificates(ip)
    print(f"Studio: https://localhost:{args.port}/demo/#studio\nPhone CA: {ca}", flush=True)
    uvicorn.run(host(ip, args.port), host="0.0.0.0", port=args.port, ssl_certfile=str(cert), ssl_keyfile=str(key), proxy_headers=False)
