"""Download the extra eval corpora into eval/.cache/ (gitignored). Usage, from pipeline/:

    python eval/fetch_corpora.py

bambu-x1-manual: 20 Bambu Lab wiki pages on X1 maintenance, as one multi-document SOP for the X1C
question set (``--corpus manual``). The wiper page alone is 3 chunks, so retrieving from it is trivial;
in the manual, the right page competes with near neighbours (cleaning the wipe area, the hotend, the
silicone sock, the cutter) the way a real uploaded manual would. Bambu Lab owns the text: it is
fetched for local testing and never committed.
"""

from __future__ import annotations

import subprocess
import sys
import time
import urllib.request
from pathlib import Path

PIPELINE = Path(__file__).resolve().parents[1]
MANUAL = PIPELINE / "eval" / ".cache" / "bambu-x1-manual"
WIKI = "https://wiki.bambulab.com/en/x1/maintenance/"
PAGES = [
    "replace-nozzle-wiper", "clean-nozzle-wipe-area", "basic-maintenance", "replace-hotend",
    "replace-silicone-sock-for-hotend", "replace-cutter", "replace-cutter-lever", "replace-extruder",
    "replace-build-sheet", "replace-carbon-filter", "replace-ptfe-tube", "replace-aux-part-cooling-fan",
    "replace-the-heatbed-force-sensor", "replace-chamber-camera", "replace-micro-lidar", "belt-tension",
    "replace-the-front-door", "replace-front-cover", "Replacing-the-heat-bed", "replace-z-motor",
]


def main() -> int:
    MANUAL.mkdir(parents=True, exist_ok=True)
    for slug in PAGES:
        md = MANUAL / f"{slug}.md"
        if md.exists():
            continue
        url = WIKI + slug
        html = MANUAL / f"{slug}.html"
        print(f"fetching {url}")
        req = urllib.request.Request(url, headers={"User-Agent": "tutorialgen-dev/0.1 (research prototype)"})
        with urllib.request.urlopen(req, timeout=60) as resp:
            html.write_bytes(resp.read())
        title = slug.replace("-", " ").replace("_", " ").capitalize()
        # Isolated interpreter: the converter reads downloaded HTML.
        subprocess.run([sys.executable, "-I", str(PIPELINE / "samples" / "html2md.py"), str(html), str(md), url,
                        f"Bambu Lab X1 Series: {title}"], check=True)
        html.unlink()
        time.sleep(1.0)
    print(f"{len(list(MANUAL.glob('*.md')))} pages in {MANUAL.relative_to(PIPELINE)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
