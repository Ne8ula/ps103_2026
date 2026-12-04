# Benchmate

Open the local [role picker](http://127.0.0.1:5180/demo/) and choose **Studio** for expert work or **Bench** for the learner workspace. These cards act as the demo sign-in. **Switch role** returns to the picker. Both workspaces support desktop and mobile.

## Nozzle-cleaning phone demo

Use the supplied Bambu nozzle-cleaning recording for a 14-step guide with camera checks, a confirmed manual override, and feedback from a learner phone to Studio. [Local HTTPS setup and physical rehearsal](docs/evidence/nozzle-cleaning/README.md) · [Approved and unconfirmed screens](docs/evidence/nozzle-cleaning/review.html)

## Expert Studio

The first expert visit opens a guided tour of the editor. Follow the highlighted controls with **Next**, or choose **Skip tour** to start editing. Reopen **Editor tour** from the Studio header at any time.

Run `npm run dev` after `npm ci` and fetching Git LFS media. Studio opens Eva's project list. Open the published **X1C nozzle wiper install** sample and choose **Edit footage**, or create a project and follow **Project / Materials / Annotate / Questions / Publish**. In Annotate, choose **Review footage** to open the editor and its tour. **Continue to questions** carries the edited clips into review. The sample includes the 13:30 source excerpt, 22 generated steps, transcript, expert questions, and SOP notes.

- Scrub the source monitor and drag either highlighted edge of the clip to trim it. **Start time** and **End time** in Step details accept seconds. With a trim handle focused, the arrow keys adjust it by 0.05 seconds, or one second with Shift. **Split** divides a step at the playhead. **Add step** creates a segment there.
- Choose **Export video** below the sequence, then **Download** to save the edited footage. Studio renders the clips in sequence with their trims, cuts, and speed changes. The file includes the recording’s audio at normal speed and silence in sped-up sections. Encoding runs in the browser and produces MP4 or WebM according to the available codecs.
- Drag steps or use the up/down buttons to change learner playback order. Delete and undo are available below the sequence. On mobile, switch between **Sequence** and **Step details** below the monitor.
- Review the transcript, change individual **Keep**, **Cut**, or **Speed up** decisions, and answer expert questions. Edits preserve the source footage.
- Open **Private preview** to see the edited sequence in Bench. Return to Finalize and choose **Publish to Bench**. After an edit, preview that revision again. Learners can select the published course in Bench, add feedback, and share work photos. Reopening the published project in Studio shows that activity.

With the demo running and FFmpeg and ffprobe on your PATH, `npm run test:video-export` checks mouse and touch trimming, undo, and an exported cut against the original frames and audio. Set `BENCHMATE_FULL_EXPORT=1` to check the full seven-task export too.

### Learner tasks and motion studies

In Studio’s project list, **Review experimental X1C chapters** opens the Qwen proposal and **Review corrected X1C guide** opens the version aligned to the human timestamps. Each saves as its own draft. The original published sample remains available. The [X1C evaluation report](docs/evidence/x1c-study/REPORT.md) includes the guides, citation audit, model availability and reproduction commands.

The X1C guide groups the 22 captured actions into seven main tasks. Each has a replayable, scrubbable motion study. Five also have an illustrated movement diagram, with the recorded motion available for comparison. The learner video uses the original camera image. Spoken tips appear below the player at their source times and can be replayed from the glossary. The sample outline and excerpts are reviewed examples. Rebuild its visuals with `python pipeline/demo/build_learner_sample.py` from a pipeline environment.

New recordings use the configured text model to group actions, select a phase and supported movement illustration, and identify spoken remarks by transcript segment. The offline provider uses deterministic grouping and cue matching. The renderer supplies recorded motion for other actions. The generated guide lives in `render/tutorial.json` and its image sequences in `render/visuals/`. An expert can approve the outline at once, or review footage to rename tasks, adjust a focal label, or hide a diagram or glossary entry before private preview.

### Process another recording

With uv, Python 3.12+, FFmpeg/ffprobe, and Node installed, run the following in PowerShell from the repo root. The first two lines are one-time setup.

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe -e "./pipeline[dev]"
npm run studio
```

With the service running, open **Studio / New project** and add one X1C hardware recording. Manuals (PDF, DOCX, MD or TXT), part photos (JPEG, PNG or WebP) and named CAD meshes (STL or OBJ) are optional. Each upload uses the same Bench layout. Studio checks the Bambu Lab wiki and community repair posts for relevant components, shows their sources separately and flags gaps during expert review. An unavailable lookup appears in the course references.

Name CAD files after the depicted part. Matched uploads take priority over public models. The motion study offers an animated CAD orientation, the repair movement and the recorded excerpt. Studio can retrieve the build plate from Bambu Lab’s X1 Carbon profile and search licensed GitHub models for other parts. Without a suitable mesh, the footage-based study remains available. **Use sample materials** replays the captured project. **Python projects** also opens existing projects and accepts a source URL. Preview the course privately before publishing to Bench.

The launcher serves the UI on loopback port 5174 and the Python API on 8000. The pipeline can download models on first use and uses a deterministic text provider when no live provider is configured. See the [pipeline README](pipeline/README.md) for provider setup. Desktop and mobile browser profiles have separate drafts and libraries.

Run `npm test` and `npm run build`. With `npm run dev` running on 5180, `npm run test:browser` exercises course creation, the editor tour, revision-gated publishing, learner playback, feedback and Little Cat at desktop and mobile widths. Use `BENCHMATE_URL` for another origin and `BENCHMATE_BROWSER` for another Chromium channel. Set `BENCHMATE_TEST_VIDEO` to a small local video to exercise the Python upload, or `BENCHMATE_TEST_API` with that video to use an isolated test service.

## Learner prototype

In Bench, choose **Your camera → Turn camera on** to practice alongside the expert. The guide pauses before the next step. Connected Studio compares four practice stills with four frames of the edited demonstration using Ollama on the Studio host. One visible working hand is sufficient when the action and result are clear. A match resumes the guide. Use **Retry check** for another attempt, or **Override → Move to next step** to continue manually. The public demo supports the overlay and manual advance. Open **Hand data** to inspect or delete the landmark session. [Learner camera setup and API](pipeline/LEARNER_VISION.md)

In Bench, select a task and open **Ask about this task**. The video pauses where you opened the chat. The public demo uses the selected task’s instructions, completion check, expert answers, and relevant recorded questions. For example, the drilling task covers bit sizes, and the cleanup task explains why to vacuum. **Watch at** replays a cited action in that task. [Chatbot evaluation and API](https://github.com/Ne8ula/ps103_2026/pull/2)

Free-form questions use the Python service and a configured model. Type `@1:30` or select `@Chapter 2` to reference the edited guide. The client sends the question, conversation history, recording position and referenced moments to `/projects/{id}/chat`.

To try live questions on your computer, install the Node and Python dependencies above, open Ollama, and run `ollama pull llama3.2` once. From the repo root, run `npm run studio:local` and open [the live X1C learner demo](http://127.0.0.1:5186/demo/#bench). Select a task, open **Ask about this task**, and type a question. The chat panel shows **Live · project evidence** when connected. Keep Ollama and the launcher running while using the demo.

In Studio, open **Finalize and publish → Tune and test chat → Expert guidance** to add, edit or remove reviewed answers. Saving creates a version of the course’s chat evidence. Test it in the same workbench, then preview and publish the revision to share it through Bench. Exact reviewed questions can be answered by the running API without a model credential. Other live questions use the project’s configured model and retrieval index.

In Bench, **Little Cat guided project** opens the R9 journey in React, Vite and Three.js. The guided project takes a maker from preparation through troubleshooting and completion.

![Implemented Benchmate Home](docs/evidence/brand-refresh/01-home-393.png)

Independent prototype. Bambu Lab is the equipment manufacturer, not a sponsor or partner. This is a browser app, not a native iOS build. No printer connection, printable cat model or physical validation is implied.

## Run

Node 22.12+ and npm are required. This workspace was tested with Node 24.14.0.

```powershell
npm ci
npm run dev -- --port 5174 --strictPort
```

Open **http://127.0.0.1:5174/**. The implementation session uses 5174 because 5173 was already occupied. No credentials, environment variables or paid services are needed. Fonts, geometry, icons and the demonstration image are local.

```powershell
npm test
npm run build
npm run preview -- --port 4174 --strictPort
```

Production preview: **http://127.0.0.1:4174/**. Browser storage is separate for each origin, including each port.

## Explore

- **Home → Bambu Projects → Little Cat → Start This Project**. Name the cat, choose My Desk or A Gift, review setup, plate and material, then enter the Bambu Studio handoff demonstration.
- Accept the first-layer illustration, continue to the demo finish, review cooling and release, and check **both** object and workspace items. Completion creates a local Collection record. Add a note and download the text record.
- At **Something Looks Wrong**, select a photo, open the camera, or choose **Use Demo Image**. The same image remains through processing and review. Arbitrary photos are explicitly **not analyzed**. Only the synthetic demonstration illustrates a possible lifting edge.
- **Review Next Step** opens end-job/cooling confirmations, cleaning, reviewed setup and repeat preparation. **Get More Help** preserves the issue and offers a downloadable summary and official support link.
- **Save And Pause** preserves the exact checkpoint, issue, photo and recovery confirmations through reload. It never pauses the physical printer.
- Collection supports saved ideas and completed records. Ripple Tray and Cable Pebble are explicit previews without guides. Profile edits, reduced-motion preference, fictional Community appreciations and local discussion drafts persist.
- **Share Your Make → Preview Post** creates a reviewable private preview. Nothing is uploaded or published.

## Verification

**17 state/persistence tests pass. Production build passes.** The lazy Three.js chunk produces a nonblocking size warning (about 131 KB gzip).

The production browser suite passed the complete main path, both issue branches, image selection/errors, cancellation, demo processing, Help/disclosures, pause/reload/resume, collection records, actual downloads, profile, private share preview and local community interactions. It captured **393 × 852**, **320 × 740**, **430 × 932** and **1440 × 1000** views, exercised keyboard focus and reduced motion, and forced non-WebGL fallback. No application exceptions were observed.

Camera capture and cancellation were tested with a **synthetic browser media stream**, including released tracks; permission rejection was simulated. A physical camera, real iPhone/Safari, virtual keyboard and screen reader were not tested.

- [Implementation Gallery — All Eight R9 Chapters](docs/evidence/brand-refresh/review.html)
- [Desktop](docs/evidence/brand-refresh/showcase-home-1440.png) · [393px Home](docs/evidence/brand-refresh/01-home-393.png) · [320px Home](docs/evidence/brand-refresh/showcase-home-320.png)
- [Photo Help](docs/evidence/brand-refresh/board-4.png) · [Recovery](docs/evidence/brand-refresh/board-5.png) · [Completion And Sharing](docs/evidence/brand-refresh/board-7.png)
- [Machine-Readable Browser Results](docs/evidence/brand-refresh/verification.json) · [Brand Refresh And Verification](docs/evidence/brand-refresh/REVIEW.md)

To repeat the browser checks, install Playwright's Chromium once, build and start the production preview above, then run:

```powershell
npx playwright install chromium
npm run test:guided
node scripts/verify-brand.mjs
npm run evidence:gallery
```

Alternatively, set `BENCHMATE_CHROME` to an existing Chromium executable. `BENCHMATE_URL` overrides the default `http://127.0.0.1:4174`. Tests use an isolated browser profile; they do not reset your regular browser's project.

## Local Data

Schema version 2 retains the original storage key, `benchmate.project.v1`. Version 1 projects migrate without losing names, notes, checkpoints or unresolved issues; the original is backed up as `benchmate.project.v1.backup`. Unsupported/corrupt data is copied to a timestamped recovery key with a visible notice. Failed backups prevent overwriting the original.

Completed records are independent of the next guide. **Profile → Preferences → Reset Current Guide** resets only the current guide after confirmation, preserving records, saved ideas, identity and local drafts. Clearing site data removes local records and photos. Exports are text only and exclude image bytes. There is no cross-device sync or offline-installable PWA.

## Implementation And Limits

| Implemented | Local Simulation Or Remaining Limit |
|---|---|
| Connected R9 navigation and state-derived phase markers | Guide acknowledgments do not prove physical progress |
| Editable identity, saved ideas, records and drafts | No authentication, remote accounts, posting or messaging |
| Browser file picker, camera flow and consistent image review | No vision backend, diagnosis or confidence score |
| Source-linked help, bounded recovery and support export | No machine control, sensing, timing or temperature feeds |
| Live reusable 3D cat, printer, seated plate, spool and preview forms | Schematic geometry, not manufacturer CAD or a validated print mesh |
| Glass components, matrix edges, keyboard focus and reduced effects | Real iPhone/Safari and assistive-technology testing remains |
| On-demand rendering, GPU cleanup and SVG fallback | No continuous animation or simulated live printer telemetry |

Equipment guidance retains the original [source register](docs/source-register.md), read on 13 October 2026: X1 Carbon, assumed 0.4 mm nozzle, loaded Bambu PLA Basic external spool and X1 Textured PEI plate. No new temperature, duration, print profile or safety threshold was invented.

## Structure

```text
src/MobileApp.jsx                 Navigation, persistence, task shell and sheets
src/components/UI.jsx            Glass, actions, rows, disclosures, phase rail, tabs
src/components/Browse.jsx         Home, catalog, collection, community, profile, sharing
src/components/GuideContent.jsx   Tasks, recovery, pause and completion
src/components/PhotoHelp.jsx      File/camera lifecycle and consistent photo display
src/components/Sheets.jsx         Contextual help, source links and local settings
src/components/ProductScene.jsx  Lazy 3D mount and accessible SVG fallback
src/scene/createScene.js          Original procedural geometry and materials
src/state.js                     Versioned reducer, migration, records and exports
src/data/                        Equipment authority and authored presentation
src/mobile.css                   Glass, matrix and responsive layout
src/brand.css                    Final brand tokens and three local font families
public/brand/                    Supplied logo, wordmark and asset provenance
public/fonts/                    Space Grotesk, Space Mono and Silkscreen
public/demo-first-layer.svg      Original synthetic first-layer example
scripts/verify-r9.mjs            Isolated production-browser verification
scripts/evidence-gallery.mjs     Gallery of actual implementation captures
```

The original PANDA archive and all R1–R9 concept packets remain intact. R9 **reference** images stay in [the original concept packet](docs/design/revisions/benchmate-20261014-workflow-r9/review.html); current implementation evidence is separate. Historical R2 source/document snapshots are in [the implementation baseline](docs/evidence/r9-implementation/baseline/). See [design.md](design.md) and [planning.md](planning.md) for current decisions and validation boundaries.

