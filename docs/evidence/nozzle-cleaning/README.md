# Nozzle-cleaning demo

[View the approved and unconfirmed screens](review.html). The green receipt explains what the camera matched. The amber receipt keeps the same chapter on screen and offers a retry or a confirmed manual advance.

The 3 min 36 s source recording shows two filament-cleaning passes on a Bambu X1 Carbon. The 14 chapters cover source time 0:03–3:35. They follow the recording's on-screen directions and remain editable in Studio. The temperature settings describe the procedure shown with that printer and filament. [Original recording](https://www.youtube.com/watch?v=4Z7fkiYbQqc) · [Reviewed chapter times and checks](../../../deploy/nozzle-guide.json)

All 14 chapters use the X1C wiper guide’s illustrated motion studies and timed action list. Scrub the drawing, select an action to jump to it, or choose **Compare with recorded movement** to play the expert excerpt. [Phone layout](filament-study.png) · [Desktop layout](filament-study-desktop.png)

## Run on the laptop

The demo uses a silent 1632 × 918 crop that removes the recording’s white instructions. Bench’s **CC** control toggles the timed action overlay. Chapter thumbnails and motion-study excerpts use the same framing. [Preview the learner video](clean-playback.png)

Install FFmpeg with the libx264 encoder to prepare the recording.

Use the repository's Python 3.12 pipeline environment and installed web dependencies. The HTTPS launcher also uses OpenSSL (Git for Windows includes it). For camera comparisons, run Ollama on the laptop with `qwen3-vl:8b-instruct` installed. The default local chat model is `llama3.2:latest`.

From the repo root in PowerShell, prepare the supplied file and build the frontend.

```powershell
$recording = Get-Item "$env:USERPROFILE\Downloads\YTSave.to_YouTube_Media_4Z7fkiYbQqc_How-To-Clean-Your-3D-Printer-Nozzle-The-Easy-Way-Fast-Nozzle-Cleaning-on-Bambu-L_001_1080p.mp4"
.\.venv\Scripts\python.exe -X utf8 deploy/prepare_nozzle.py $recording.FullName
npm.cmd run build
```

Start the host using the laptop's Wi-Fi IPv4 address. Use its address on the network where the rehearsal will take place.

```powershell
$wifi = (Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.InterfaceAlias -eq 'Wi-Fi' }).IPv4Address.IPAddress
.\.venv\Scripts\python.exe -X utf8 deploy/phone_studio.py --ip $wifi
```

1. Use the public `benchmate-ca.crt` printed by the launcher to establish certificate trust on the laptop and phone. Transfer only that certificate to the phone using a trusted channel. The key files stay on the laptop. A different Wi-Fi address uses a different certificate directory.
2. Open [Studio on the laptop](https://localhost:5443/demo/#studio). Choose **Open nozzle-cleaning task**, then **Edit footage**. Edit an instruction, return to the project, open **Private preview**, return to finalize and choose **Publish to Bench**.
3. Scan the QR code from the same Wi-Fi. The phone opens step one of that exact revision. **Send note** sends feedback on the current step to the published project in Studio. Port 5443 must be reachable between the two devices.
4. Turn the camera on and play the guide. The expert pauses at each chapter boundary. A visible match starts the next chapter. An unclear view offers **Retry check** and **Override**. At the last chapter, **Finish session** shows which steps were camera-approved, advanced manually or unchecked.

The recording, generated keys, database and practice sessions live under the ignored `pipeline/.local-demo/` directory. Published links continue to work after restarting the host on the same Wi-Fi address and port.

## Browser verification

Two isolated browser contexts used different HTTPS origins on the laptop. The expert changed the first instruction, published it, and received a step-specific note from the learner context. A QR decoding test checked that the encoded URL opens the saved revision. Publication tests covered retries, immutable revisions and feedback isolation.

Both screenshots use the local Qwen model and the Bench camera pipeline. The positive input is a replay of the source cover-removal clip. The negative input shows a hand wiping an unrelated object. The accepted result advanced to step four. The rejected result held step three. The guide and camera each measured 358 × 201.375 CSS pixels at a 390 px viewport and 498 × 280.125 at a 1440 px viewport.

## Physical rehearsal for later

| Try at the printer | Record |
| --- | --- |
| Have a second person scan the published QR and identify the edited instruction on their phone. | Device, browser, revision, time to first playable frame |
| Film a one-handed, cold-printer action such as switching on the printer and showing its display. For a cover lift or a task that needs both hands, mount the phone or have the teammate film. | Chapter, visible action, decision, seconds from pause to verdict |
| Repeat with the relevant part out of frame, then bring it back for a retry. Cancel one override and confirm another. | Whether Bench stayed on the step, retry outcome, manual entry on the summary |
| Send a note about the camera angle and find it in the expert's published project. | Step title and time until the note appears |

The physical phone-and-printer rehearsal is pending. The recorded-input checks exercise the interaction and the model response. They do not establish repair success or recognition accuracy on a different printer, learner or camera angle.
