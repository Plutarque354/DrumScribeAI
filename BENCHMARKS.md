# Evaluating DrumScribe

## What was checked

The local suite ran with Node 24, Python 3.12, ONNX Runtime Web on CPU, FFmpeg and HTDemucs. The following checks were run on the rebuilt application.

- Ten TypeScript tests pass. They exercise both neural networks on recorded audio, Fast mode, silent input, kit filtering, simultaneous detection, meter and grid combinations, changing tempo, pickup timing, visual scoring, grace notes and file export.
- Six Python engine tests pass with TEST_DEMUCS=1. They cover engine health, rejected invalid inputs and origins, audio conversion, all seven requested file extensions, and real CPU separation into distinct drum and backing WAVs.
- A separate Python parser checks note times, mappings and durations across the three score formats. The example has 96 hits, nine measures and 105 BPM. All 96 matched between GP7, MIDI and MusicXML.
- The public site loaded the studio, processed the demo, played it, switched to the piano roll, accepted and undid a note edit, and downloaded the .gp file. The browser file picker test was interrupted. An actual Windows launch, visual accuracy on a real drummer, YouTube sync and opening in the desktop Guitar Pro 7 program still need manual checks.

## Diagnostic run on the demo

This is **one short, clean, AI-generated drum take**. The 97 reference hits were manually marked using the recording and 10 ms spectral energy windows, after inspecting predictions. Timing and overlapping hat annotations are approximate. The soft initial kick is especially uncertain. This was a development check, with no blind or independent annotations. It does not establish accuracy on other performers, recordings or full mixes. No external dataset score is claimed for the current build.

The table counts a match when the instrument family agrees and the predicted attack is within 50 ms of an unused reference attack. Pooled F1 gives equal weight to each event, so hi-hats have a large influence here. The reference BPM was 105. Every mode estimated 105 BPM within the 4% tolerance.

| Mode | Predictions | Matches | Precision | Recall | F1 | Mean absolute error for matches |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fast | 98 | 62 | 63.27% | 63.92% | 63.59% | 5.16 ms |
| High, ADTOF | 96 | 96 | 100% | 98.97% | 99.48% | 2.08 ms |
| High, Onsets & Frames | 36 | 35 | 97.22% | 36.08% | 52.63% | 3.43 ms |
| Maximum | 96 | 96 | 100% | 98.97% | 99.48% | 2.08 ms |

ADTOF matched 15 of 16 kicks, 16 of 16 snares, 4 of 4 toms, 60 of 60 hats and 1 of 1 cymbal attacks. The kick F1 was 96.77%. Each of the other represented families had F1 of 100% on this clip alone. No auxiliary percussion was present. Onsets & Frames identified no hi-hats on this particular take. This drove the choice of ADTOF as the default.

After grouping attacks within 30 ms, the default matched all 66 distinct onset times, including 30 of 31 simultaneous instrument sets, with one kick absent. Simultaneous-set F1 was 98.36%. Nine nominal downbeats matched within 70 ms with a mean absolute difference of 26.19 ms. These measurements say nothing about ride versus crash classification, velocity, tom pitch, detected sticking or the correctness of a written arrangement. Only aggregate diagnostics are published. The local annotations and all generated transcriptions stay out of Git.

## Repeat the automated checks

Run from the repository root. Install FFmpeg on PATH and prepare a virtual environment first. The following example uses a POSIX shell. On Windows use .venv\\Scripts\\python.exe in place of .venv/bin/python and set environment variables with PowerShell.

```sh
npm ci
npm run build
.venv/bin/python -m pip install -r engine/test-requirements.txt
SAMPLE_DIR=benchmark-data/exports npm test
.venv/bin/python tests/inspect_exports.py benchmark-data/exports
.venv/bin/python tests/test_engine.py -v
```

After installing the optional dependencies, run `TEST_DEMUCS=1 .venv/bin/python tests/test_engine.py -v` to include actual source separation. It downloads the model if needed. CI skips that optional test. Compare a generated file in Guitar Pro 7 with the demo recording, checking bar count, tempo, drum mapping and the last fill. The native program is not installed in the development environment.

## Evaluate an authorized local dataset

Use matching WAV and MIDI files with identical stems and folders. For example, use recordings you are authorized to analyze from the [Groove MIDI Dataset](https://magenta.tensorflow.org/datasets/groove), Gillick et al., CC BY 4.0. The preparation helper reads files you supply locally. It maps common Groove drum pitches into five families and omits unsupported MIDI keys. Use separate directories for development and test sets. Where possible, hold out entire performers and report genre, recording context, clip counts, overlap with model training data and per-family sample sizes.

```sh
.venv/bin/python tests/prepare_groove.py /path/to/paired-takes benchmark-data/reference
node --import tsx tests/benchmark.ts benchmark-data/reference adtof
node --import tsx tests/benchmark.ts benchmark-data/reference oaf
node --import tsx tests/benchmark.ts benchmark-data/reference maximum
node --import tsx tests/benchmark.ts benchmark-data/reference fast
```

The evaluator also accepts a directory of JSON reference files with an audio path, an array named hits of objects containing onset seconds t and General MIDI pitch k, optional bpm, and optional downbeats in seconds. It uses one-to-one nearest matching within the stated tolerances, reports precision, recall, F1, absolute timing error and exact simultaneous family sets, and never feeds labels to the model. For constant tempo and meter, the preparation helper assumes MIDI tick zero is a downbeat. Override the downbeat list for pickups, count-ins or off-grid takes. Inspect tempo maps manually for files with changes. Use this runner to distinguish an actual gain in recognition from an export or engraving change.
