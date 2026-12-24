# DrumScribe AI

[Open the studio](https://plutarque354.github.io/DrumScribeAI/) · [Test results and evaluation guide](BENCHMARKS.md) · [Model and dependency notices](public/licenses)

DrumScribe turns a recording into a first draft of a percussion score. Play the original recording, watch the kit, fix notes on a staff or a piano roll, and take the score into Guitar Pro 7. Browser analysis is free of API keys and server accounts.

**Start with High and ADTOF for personal practice.** ADTOF is licensed for noncommercial use. For commercial projects, review all relevant licenses before use. Fast and High with Onsets & Frames bypass ADTOF inference. Only import recordings you are allowed to process.

## First session

1. Open the studio in a current desktop Chrome or Edge browser. Give it time to download the model and WebAssembly runtime. It transcribes **Studio Take**, an original 20-second audio demo. The photo is cover art. Every note in the starter session is computed from the recording.
2. Select **Import**. Drop one or more files or click the drop area to browse. For a YouTube performance, paste its URL and attach a matching audio file you are authorized to use. The app embeds the muted video. It never downloads the YouTube soundtrack. Click the pencil by the title to adjust the video offset in seconds.
3. Select the processing mode and click **Transcribe**. For a full band, try the optional local separator below. Check the kit in **Settings** first if your setup differs from the default.
4. Verify the first downbeat and tempo before editing individual hits. Click **BPM** for tap tempo, half/double time, meter, first downbeat, fixed tempo and changes by bar. **Use playhead** anchors the first downbeat. Earlier hits stay in a pickup. **Apply & requantize** updates the entire score. Choose a finer grid for fast fills. The grid menu includes 64ths, triplets, quintuplets and septuplets.
5. In **Review**, inspect low scores, off-grid events, grace notes and video changes. Click a hit to select it, then edit its instrument, velocity, accent, ghost flag or maximum duration in steps. Shift-click selects several notes. Arrows move a selection by a grid step. Delete removes the selection. Ctrl/Cmd+Z undoes edits. Add a hit at the playhead, or click a piano-roll lane to insert and drag a note to move it.
6. Press Space to play or pause. Use the waveform to seek. Click **A** and **B** at the start and end of a passage. The repeat button toggles looping. The mixer has independent original, score and click levels. Stems appear after separation. Playback supports 25% to 150%. Frame stepping uses 1/30 second. The browser preserves pitch where supported.
7. Click **Export → Guitar Pro 7**. In Guitar Pro 7, use **File → Open** and select the downloaded **.gp** file. Check the opening downbeat, instrument sounds, busy fills and the last measure against the source before relying on it.

### Improve results with a local video

Pause on a clear view. Open **Project options (…) → Analyze video strike zones**. Select a drum or cymbal and click the center of its playing surface. Place another zone in the same instrument family, such as crash and ride. Adjust the radius before clicking. Run the analysis and check **Review → Video changes**. Undo reverses the pass.

The module measures frame-to-frame motion near existing audio onsets. It requires a fixed angle with visible pads. It cannot track hidden sticks, reject every camera cut, see inside YouTube embeds or add an onset that the audio missed. Motion from another limb can change a label incorrectly. The video pass is optional for any model.

## Run on Windows

The hosted app works immediately for recordings the browser can decode. The optional local engine adds FFmpeg and Demucs. It binds only to the computer running it.

1. Install 64-bit Python 3.12 with the Windows Python launcher. Python 3.11 also works with the launcher. If using the prebuilt **DrumScribeAI-Windows.zip**, extract it completely to a writable local folder. No Node installation is needed for this package.
2. If starting with **Code → Download ZIP** from GitHub, also install Node.js 24 LTS with npm. Extract the source ZIP first. Check that Windows curl is available. The launcher builds the frontend if the dist folder is missing.
3. Double-click **Start-Engine.cmd**. On first use it creates an isolated Python environment and installs dependencies. Keep the terminal open. The local app opens at [127.0.0.1:8765](http://127.0.0.1:8765/). Stop it with Ctrl+C.
4. For separation, close the engine, run **Install-Separation.cmd** once, then restart **Start-Engine.cmd**. Allow disk space and time for CPU PyTorch and Demucs. On the first separation, Demucs downloads its HTDemucs checkpoint. Select **Settings → Check connection**, then **Import → Isolate drums first with Demucs**. Import the recording. Both stem WAVs become available in Export.
5. To use the public site with the engine, keep the engine running, use the default address in Settings and allow local network access if your browser asks. If the browser blocks that connection, use the locally opened app. The hosted and local libraries are separate. Transfer projects with a backup ZIP.

### Storage and privacy

Dashboard shows recent sessions. My Library supports search, sort, favorites, folders, duplicate, backup and delete. The pencil in Studio edits the title, artist and folder. **Project options → Reprocess recording** replaces analysis and edits. Duplicate or back up first.

Recordings, corrections, settings and playback positions live in IndexedDB and local storage in this browser profile. The optional engine receives the file over loopback only for conversion or separation. It uses a temporary directory and returns the resulting files. YouTube links contact Google for metadata, thumbnails and the embed. No private recordings or generated transcriptions are published to this repository.

Browser storage is scoped to an origin, including other sites hosted under the same GitHub Pages hostname. Use the local app for sensitive work. The app has no project-count limit. Browser quota, available RAM, storage eviction and file size are practical limits. **Settings → Request persistent storage** can reduce eviction risk. Export **Project backup** regularly. The ZIP contains your recording and any stems, so keep it private. Use Import to restore it under a new project ID.

## Processing modes and limitations

| Mode | Implementation | Best starting point |
| --- | --- | --- |
| Fast | Three-band energy changes and adaptive thresholds | Quick rough kick, snare and hi-hat candidates |
| High, ADTOF | Frame_RNN, 100 frames per second, per-class local peaks | Full mixes or drums, broad drum families |
| High, Onsets & Frames | Drum onset and velocity networks, eight outputs | Isolated drums, testing ride and crash distinctions |
| Maximum | Both models with longer overlap and event matching within 40 ms | Inspect agreement and dynamics when extra processing is acceptable |

- The ADTOF outputs correspond to kick, snare, toms, hats and cymbals including ride. The default tom and crash labels are representative assignments. Onsets & Frames adds ride, bell or cowbell, crash and clave outputs. The kit can restrict these labels. Detailed tom sizes, side stick, rimshot, half-open hats, China, stacks, chokes, double-pedal feet and auxiliary percussion require review. A second pedal changes the display. Neither model reliably identifies which foot was used.
- Velocity comes from a model head or short-window amplitude and onset strength. Ghost and accent suggestions are estimates. Confidence is an uncalibrated ranking signal. Amber means below 0.60. Off-grid means over 42 ms from the nearest grid point.
- Beat, downbeat, swing and meter detection use heuristics. The app estimates an initial meter and checks local tempo every four measures. It can miss changes, select half or double time, and confuse compound meters. Enter meter changes manually. The global grid cannot describe every mixture of tuplets. Repeated strokes squeezed onto one pad in one cell become grace notes. Check that interpretation for rolls, flams and drags.
- Score playback uses short samples from the original demo grouped by family. It is a reference for comparing rhythmic placement. Some samples contain cymbal bleed. Isolated audio is a model estimate. The tick layer uses a short hat sample.
- Video codecs vary by browser and OS. MP4, MOV, WEBM, MP3, WAV, FLAC and M4A have been checked through FFmpeg. A video may play as audio only if the browser lacks its video codec. Embedding restrictions, ads and buffering can affect YouTube synchronization.

## Export formats

| File | What it carries |
| --- | --- |
| Guitar Pro 7, .gp | Native version 7 archive with GPIF score, indexed drum articulations, two percussion voices, rests, measures, tempo changes, meters, tuplets, grace notes, accents, ghost flags and dynamics. BPM is rounded, and dynamics are shared per chord. |
| MIDI, .mid | Standard MIDI file, channel 10, 3,360 ticks per quarter, tempo and time signatures. Dynamics use note velocity. |
| MusicXML, .musicxml | Unpitched voices, instrument definitions, rhythm, time changes and expressive marks. Engraving varies between readers. |
| PDF | Export opens the browser print dialog. Choose Save as PDF. |
| JSON | Detected times, edited times, snapped positions, model scores and settings. Use a project ZIP to also keep media. |
| WAV | Isolated drums or remaining accompaniment from a separated project. |

Guitar Pro 7 uses the .gp extension. GPX is the earlier GP6 container. The implementation pins alphaTab 1.5.0 for its Gp7Exporter. PyGuitarPro handles older GP3–5 formats. The app verifies archive version and reads each .gp back to check percussion mappings, bars and notes before download. Automated round-trips cannot guarantee playback in the proprietary application. **Manual opening in Guitar Pro 7 is still required.** Stack falls back to China and half-open hat to open hat for MIDI. General MIDI sounds may differ across players.

## Build and develop

Use Node 24, npm, curl and FFmpeg on PATH. Python 3.12 is recommended for optional engine and validation tools.

```sh
npm ci
npm run build
npm test
npm run preview
```

For hot reload run `npm run dev`. The build downloads both ONNX files using `models.mjs`, verifies SHA-256 and stages the ONNX Runtime Web assets from npm. The Git repository excludes weights, builds, private media and exports. To rebuild from source on Windows, run `npm run build` before restarting the engine.

For macOS or Linux, after building the frontend run the following.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r engine/requirements.txt
.venv/bin/python engine/app.py --open
```

Optional CPU separation on Linux uses the following additional installs. On a supported NVIDIA machine, substitute matching PyTorch and torchaudio CUDA wheels from PyTorch. The engine uses CUDA when available. Browser inference uses CPU WebAssembly for compatibility.

```sh
.venv/bin/python -m pip install torch==2.5.1 torchaudio==2.5.1 --index-url https://download.pytorch.org/whl/cpu
.venv/bin/python -m pip install -r engine/separation.txt
```

No environment variables are required. See [.env.example](.env.example) for optional shell variables. The Python server is intended for loopback only. It has no cloud authentication or remote storage service.

## Architecture and deployment

- **src/main.tsx, library.ts** manage imports, metadata, project history, browser storage and ZIP backups. Files are processed sequentially. Web Audio decodes to 44.1 kHz mono. FFmpeg handles fallback conversion.
- **engine/app.py** provides GET /health and POST /process for local media. The local model optionally separates stems, then the browser classifies hits.
- **src/worker.ts, recognize.ts** handle normalized PCM, windowed model inference, independent multi-label onset detection, confidence, velocity and kit constraints. **vision.ts** optionally revises a label based on motion. Replace the motion scorer to add tracking later.
- **src/rhythm.ts** estimates pulse and phase, builds bar boundaries and groups non-destructive snapped events into two voices. **Studio.tsx, player.tsx, Kit.tsx and Score.tsx** connect editing, playback and VexFlow rendering.
- **src/guitar.ts, formats.ts** build downloadable score files from the same bar layout. See [evaluation](BENCHMARKS.md) for independent validation.
- **.github/workflows/pages.yml** runs the build, tests and export checks on main, then uploads only dist to GitHub Pages. Set Settings → Pages → Source to GitHub Actions. **vite.config.ts** applies /DrumScribeAI/ in Actions and relative paths locally. Pages serves static files. Run Python locally when needed.

## Troubleshooting

| Symptom | Next step |
| --- | --- |
| No hits or missing cymbals | Check enabled pads. Try ADTOF on the original mix and compare with a separated duplicate. |
| Browser cannot decode audio | Start the local engine. For video playback, use a browser-compatible H.264/AAC MP4 or VP9/Opus WebM. |
| Engine unreachable | Check [local health](http://127.0.0.1:8765/health), the terminal, port 8765 and browser permission. Open the local app if needed. |
| Model download failed | Check Internet access to Hugging Face, curl and available disk space. Run node models.mjs. Keep digest verification enabled. |
| An edit or video disappeared | Check browser profile and site address. Restore the most recent project backup. |
| Long files are slow | Work on shorter excerpts. Decoded audio, video, stems, notation and backups all consume memory. |
| A score looks too dense | Verify BPM and first downbeat. Try a coarser grid, then review grace notes and triplets. |
| A .gp file looks wrong in Guitar Pro | Keep the original project backup. Compare MIDI and MusicXML, then report the Guitar Pro build and affected measure without posting your private media. |

## Credits and licenses

- [ADTOF Frame_RNN](https://huggingface.co/thebluescreen/adtof-drums-onnx) by M. Zehren, M. Alunno and P. Bientinesi, converted to ONNX by the Silly MIDI Tools project. CC BY-NC-SA 4.0. [Attribution and changes](public/licenses/adtof-NOTICE.md.txt).
- [Onsets and Frames Drums](https://huggingface.co/thebluescreen/oaf-drums-onnx) by L. Callender, C. Hawthorne and J. Engel, converted for ONNX. Apache 2.0. [Attribution](public/licenses/oaf-NOTICE.md.txt).
- [Demucs](https://github.com/facebookresearch/demucs) is optional. Review its model and code terms. FFmpeg licensing depends on the installed build. [alphaTab](https://www.alphatab.net/) is MPL 2.0. See [dependency notices](public/licenses) for VexFlow, Inter, React, ONNX Runtime and other libraries.
- Studio Take and the cover image are original AI-generated demonstration assets. No reference transcription is bundled. The optional [Groove MIDI Dataset](https://magenta.tensorflow.org/datasets/groove), Gillick et al., is CC BY 4.0 and is not distributed with this project.

