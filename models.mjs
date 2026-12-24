import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const models = [
  [
    "adtof",
    "adtof_frame_rnn",
    "189ca3c2bc7339a5f0fdc0bb11069d4bcc4fafabd142e945228c368c379b6227",
    "d0e809bb1c1b6fe8a4a00c576852117a0636ab5a",
  ],
  [
    "oaf",
    "oaf_drums",
    "23d4b05ce7e9715bdb4396823d68bc886e8a958fa9f6266c0f7132b78098b521",
    "771fd5529062b9f6f0b58f01cc4b9819db046f4a",
  ],
];
for (const [id, name, hash, revision] of models) {
  const file = "public/" + id + ".onnx";
  const valid = (path) =>
    existsSync(path) &&
    createHash("sha256").update(readFileSync(path)).digest("hex") === hash;
  if (valid(file)) continue;
  console.log("Downloading verified model", id);
  for (const ref of [revision, "main"]) {
    try {
      execFileSync(
        "curl",
        [
          "-fsSL",
          "--retry",
          "2",
          "--max-time",
          "180",
          "https://huggingface.co/thebluescreen/" +
            id +
            "-drums-onnx/resolve/" +
            ref +
            "/" +
            name +
            ".onnx",
          "-o",
          file + ".tmp",
        ],
        { stdio: "inherit" },
      );
      if (valid(file + ".tmp")) {
        renameSync(file + ".tmp", file);
        break;
      }
    } catch {}
  }
  rmSync(file + ".tmp", { force: true });
  if (!valid(file))
    throw Error(
      "Could not verify " +
        file +
        ". Check curl and Hugging Face connectivity.",
    );
}
