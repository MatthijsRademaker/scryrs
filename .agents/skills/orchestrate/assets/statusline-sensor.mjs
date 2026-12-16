#!/usr/bin/env node
// The usage sensor for the orchestrate launcher, a stage in front of the maintainer's status line command:
//
//   node ~/.claude/statusline-sensor.mjs | <the existing status line command>
//
// It reads the status line's input on stdin and, only when both usage windows carry a numeric `used_percentage` and
// `resets_at`, writes them with the time to ~/.claude/rate-limits.json, which the launcher reads before every run and
// worker start. It passes its input through unchanged, so the existing command renders as before. Any other input, a
// window missing or one without its numbers, leaves the file as it was, and the launcher then finds it stale in time
// instead of malformed.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const input = readFileSync(0, "utf8");
const limits = JSON.parse(input).rate_limits;
const complete = (window) => typeof window?.used_percentage === "number" && typeof window.resets_at === "number";
if (complete(limits?.five_hour) && complete(limits?.seven_day)) {
  const file = path.join(os.homedir(), ".claude/rate-limits.json");
  const sensor = { written_at: Math.floor(Date.now() / 1000), rate_limits: { five_hour: limits.five_hour, seven_day: limits.seven_day } };
  writeFileSync(`${file}.${process.pid}.tmp`, `${JSON.stringify(sensor)}\n`);
  renameSync(`${file}.${process.pid}.tmp`, file);
}
process.stdout.write(input);
