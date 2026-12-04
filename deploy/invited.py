"""Same-origin Studio and API for invited users. Run behind HTTPS."""
import base64
import binascii
import hashlib
import json
import os
import secrets
import shutil
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from tutorialgen.api.app import create_app
from tutorialgen.project import invite_home, projects_home


ROOT = Path(__file__).resolve().parents[1]
SAMPLE = "x1c-wiper-mod-livestream-a21371"


def create_host():
    invites = json.loads(os.environ["BENCHMATE_INVITES"])
    if not isinstance(invites, dict) or not invites or not all(
        isinstance(k, str) and k and isinstance(v, str) and v.strip() for k, v in invites.items()
    ):
        raise ValueError("Configure BENCHMATE_INVITES as a mapping of invite names to passwords.")
    if not any(os.environ.get(k) for k in ("GEMINI_API_KEY", "OPENAI_API_KEY")):
        raise RuntimeError("Configure a model key in the private server environment.")
    base = projects_home()
    for name in invites:
        home = base / hashlib.sha256(name.encode()).hexdigest()
        sample = home / SAMPLE
        source = ROOT / "pipeline/demo/capture/home" / SAMPLE
        # Only bundle the reviewed evidence used by chat. Each invite owns its edits.
        for rel in ("refine/steps.json", "questions/questions.json", "inputs/answers.json"):
            if (source / rel).is_file() and not (sample / rel).exists():
                (sample / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source / rel, sample / rel)
        if not (sample / "project.json").exists():
            manifest = json.loads((source / "project.json").read_text())
            manifest.update(video=None, documents=[], references=[], stages={})
            (sample / "project.json").write_text(json.dumps(manifest))

    api = create_app()
    @asynccontextmanager
    async def lifespan(_):
        async with api.router.lifespan_context(api):
            yield

    host = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

    @host.middleware("http")
    async def invitation(request: Request, next_request):
        if request.url.path == "/healthz":
            return PlainTextResponse("ok")
        try:
            scheme, data = request.headers.get("authorization", "").split(" ", 1)
            name, password = base64.b64decode(data, validate=True).decode().split(":", 1)
        except (ValueError, UnicodeError, binascii.Error):
            scheme, name, password = "", "", ""
        expected = invites.get(name)
        if scheme.lower() != "basic" or not expected or not secrets.compare_digest(password.encode(), expected.encode()):
            return PlainTextResponse("Invitation required", status_code=401, headers={
                "WWW-Authenticate": 'Basic realm="BenchMate invited workspace", charset="UTF-8"', "Cache-Control":"no-store"})
        origin = request.headers.get("origin")
        if request.method not in {"GET","HEAD","OPTIONS"} and (
            request.headers.get("sec-fetch-site") == "cross-site" or
            (origin and urlsplit(origin).netloc != request.headers.get("host"))
        ):
            return PlainTextResponse("Cross-site request refused", status_code=403)
        sample_path = "/api/tutorialgen/projects/" + SAMPLE
        if (request.url.path == sample_path or request.url.path.startswith(sample_path + "/")) and (
            request.method not in {"GET","HEAD"} and request.url.path not in {sample_path+"/chat", sample_path+"/chat/guidance"}
            # the learner camera: hand positions, kept in this invite's own copy and deletable by the learner
            and not request.url.path.startswith(sample_path+"/learner/sessions")
        ):
            return PlainTextResponse("Create a new project to process your own recording.", status_code=403)
        scope = invite_home.set(base / hashlib.sha256(name.encode()).hexdigest())
        try:
            response = await next_request(request)
            response.headers["Cache-Control"] = "private, no-store"
            response.headers["Referrer-Policy"] = "same-origin"
            return response
        finally:
            invite_home.reset(scope)

    host.mount("/api/tutorialgen", api)
    host.mount("/", StaticFiles(directory=ROOT / "web/dist", html=True))
    return host
