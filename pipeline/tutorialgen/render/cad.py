"""Render an animated orientation study from a matched part mesh."""
from __future__ import annotations

import hashlib
import json
import re
import struct
from pathlib import Path
from urllib.parse import quote

import cv2
import numpy as np
from PIL import Image

from ..repair_sources import NETWORK_ERRORS, fetch, parts, words
from .schematics import GRID

MODEL_TYPES = {".stl", ".obj"}
MAX_FACES = 150_000
REV = "0fb12db2029d38b100d9498c2af309c347a40946"


def mesh(path):
    data = path.read_bytes()
    if path.suffix.lower() == ".stl":
        count = struct.unpack_from("<I", data, 80)[0] if len(data) >= 84 else 0
        if count and len(data) == 84 + count * 50:
            if count > MAX_FACES:
                raise ValueError("Export a model with at most 150,000 triangles.")
            records = np.frombuffer(data, offset=84, dtype=[("normal", "<f4", 3), ("points", "<f4", (3, 3)), ("attr", "<u2")])
            triangles = records["points"]
        else:
            vertices = re.findall(rb"(?im)^\s*vertex\s+([^\r\n]+)", data)
            if not vertices or len(vertices) > 3 * MAX_FACES:
                raise ValueError("Choose an STL mesh with 1 to 150,000 triangles.")
            triangles = np.array([v.split() for v in vertices], dtype=float).reshape(-1, 3, 3)
    else:
        vertices, faces = [], []
        for line in data.splitlines():
            fields = line.partition(b"#")[0].split()
            if fields[:1] == [b"v"]:
                vertices.append([float(v) for v in fields[1:4]])
            elif fields[:1] == [b"f"]:
                indices = [int(v.split(b"/")[0]) for v in fields[1:]]
                indices = [n-1 if n > 0 else len(vertices)+n for n in indices if n != 0]
                if len(indices) != len(fields)-1 or any(n < 0 or n >= len(vertices) for n in indices):
                    raise ValueError("Invalid OBJ face indices.")
                if len(faces) + len(indices)-2 > MAX_FACES:
                    raise ValueError("Export a model with at most 150,000 triangles.")
                faces.extend([indices[0], a, b] for a, b in zip(indices[1:], indices[2:]))
        if not faces:
            raise ValueError("Choose an OBJ with polygon faces.")
        triangles = np.asarray(vertices, dtype=float)[faces]
    if triangles.shape[1:] != (3, 3) or not np.isfinite(triangles).all() or not len(triangles):
        raise ValueError("The model contains invalid geometry.")
    triangles = triangles.astype(np.float64)
    low, high = triangles.min(axis=(0, 1)), triangles.max(axis=(0, 1))
    if not 0 < (high-low).max() < 1e30:
        raise ValueError("The model bounds are invalid.")
    return (triangles - (low+high)/2) / (high-low).max()


def validate_reference(path):
    if path.suffix.lower() in MODEL_TYPES:
        mesh(path)
        return
    try:
        with Image.open(path) as image:
            if image.width * image.height > 20_000_000:
                raise ValueError("Choose a photo smaller than 20 megapixels.")
            image.verify()
    except (OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Choose a readable JPEG, PNG or WebP photo.") from exc


def render_mesh(triangles, dest):
    """Use depth-sorted faces and visible crease lines, with a fixed camera scale."""
    tiles = []
    for yaw in np.linspace(-.72, .72, GRID * GRID):
        x = triangles[:, :, 0] * np.cos(yaw) - triangles[:, :, 1] * np.sin(yaw)
        y = triangles[:, :, 0] * np.sin(yaw) + triangles[:, :, 1] * np.cos(yaw)
        z = triangles[:, :, 2]
        screen = np.stack([x, y*.55-z*.835, y*.835+z*.55], axis=2)
        normals = np.cross(screen[:, 1]-screen[:, 0], screen[:, 2]-screen[:, 0])
        normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
        shades = np.uint8(160 + 70 * abs(normals @ [.28, -.45, .82]))
        pixels = np.int32(screen[:, :, :2] * 158 + [192, 112])
        layer = np.full((224, 384), 255, np.uint8)
        for i in screen[:, :, 2].mean(axis=1).argsort():
            cv2.fillConvexPoly(layer, pixels[i], int(shades[i]))
        edges = cv2.Canny(layer, 25, 70)
        tile = cv2.cvtColor(np.uint8(201 + layer*.20), cv2.COLOR_GRAY2BGR)
        tile[edges > 0] = (109, 91, 63)
        tiles.append(tile)
    sheet = np.vstack([np.hstack(tiles[n:n+GRID]) for n in range(0, len(tiles), GRID)])
    if not cv2.imwrite(str(dest), sheet):
        raise OSError("Could not write CAD study")


def public_model(topic, context):
    if topic == "build plate":
        repo, rev, path = "bambulab/BambuStudio", REV, "resources/profiles/BBL/bbl-3dp-X1.stl"
        return {"name": "X1 build plate", "kind": "official", "repo": repo, "rev": rev, "path": path}
    # Only reuse an explicitly X1-compatible, licensed repository and a named part mesh.
    query = quote(f"X1C {topic} in:name,description")
    repos = json.loads(fetch(f"https://api.github.com/search/repositories?q={query}&per_page=4"))
    for repo in repos.get("items", []):
        license_id = (repo.get("license") or {}).get("spdx_id")
        if not license_id or license_id == "NOASSERTION":
            continue
        name = repo["full_name"]
        commit = json.loads(fetch(f"https://api.github.com/repos/{name}/commits/{quote(repo['default_branch'], safe='')}"))
        tree = json.loads(fetch(f"https://api.github.com/repos/{name}/git/trees/{commit['commit']['tree']['sha']}?recursive=1"))
        for item in tree.get("tree", []):
            path = Path(item["path"])
            if path.suffix.lower() not in MODEL_TYPES or not 0 < item.get("size", 0) <= 6_000_000:
                continue
            stem = path.stem.lower().replace("_", " ").replace("-", " ")
            # Do not substitute a jig, adapter or modification for the stock part.
            tokens = words(stem) - {"bambu", "lab", "x1c", "x1", "model", "carbon", "stl", "obj"}
            if topic not in parts(stem) or tokens - (words(context) | words(topic)):
                continue
            return {"name": path.stem, "kind": "community", "repo": name, "rev": commit["sha"],
                    "path": item["path"], "license": license_id}
    return None


def add_cad_studies(project, guide, directory):
    attached = [r for r in project.manifest.references if Path(r.name).suffix.lower() in MODEL_TYPES]
    cache, rendered = {}, {}
    for task in guide["tasks"]:
        motion = task["motion"]
        if not motion:
            continue
        context = task["title"] + " " + task["focus"]
        topics = parts(context)
        candidates = []
        for ref in attached:
            name = Path(ref.name).stem.replace("_", " ").replace("-", " ")
            named_parts = set(parts(name))
            named_words = words(name) - {"lab", "model", "mesh"}
            if named_parts.intersection(topics) or (not named_parts and named_words and named_words <= words(context)):
                candidates.append((project.path(ref.path), {"name": ref.name, "kind": "expert"}))
        for topic in ([] if candidates else topics):
            if topic not in cache:
                cache[topic] = None
                try:
                    info = public_model(topic, context)
                    if info:
                        ref = f"{info['repo']}/{info['rev']}/{quote(info['path'])}"
                        url = f"https://raw.githubusercontent.com/{ref}"
                        path = project.stage_dir("render/cad") / (hashlib.sha256(url.encode()).hexdigest()[:16] + Path(info["path"]).suffix.lower())
                        if not path.exists():
                            path.write_bytes(fetch(url, 6_000_000))
                        cache[topic] = (path, {"name": info["name"], "kind": info["kind"], "license": info.get("license"),
                                             "url": f"https://github.com/{info['repo']}/blob/{info['rev']}/{quote(info['path'])}"})
                except NETWORK_ERRORS:
                    continue
            if cache[topic]:
                candidates.append(cache[topic])
                break
        for path, source in candidates:
            if path not in rendered:
                dest = directory / f"cad-{len(rendered)+1}.jpg"
                try:
                    render_mesh(mesh(path), dest)
                except (ValueError, OSError):
                    continue
                rendered[path] = dest.name
            motion["cad"] = {**source, "file": rendered[path]}
            break
