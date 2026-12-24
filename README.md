# DrumScribe AI

[Transcription studio](https://plutarque354.github.io/DrumScribeAI/) for personal drum practice. The browser analyzes local recordings, and an optional Python engine handles media conversion and drum separation. Use audio you have permission to process.

## Models

The build downloads two models from thebluescreen on Hugging Face, checks their SHA-256 digests and serves them alongside ONNX Runtime. [ADTOF](https://huggingface.co/thebluescreen/adtof-drums-onnx) is licensed under CC BY-NC-SA 4.0 for noncommercial use. [Onsets and Frames Drums](https://huggingface.co/thebluescreen/oaf-drums-onnx) is Apache 2.0. See [notices](public/licenses).
