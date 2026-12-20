import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { shiftPaths } from "../../src/durable/shift-state.ts";
import { RunLog } from "../../src/log/run-log.ts";

describe("RunLog", () => {
  it("writes event to jsonl, md and triggers listener", () => {
    const shiftId = "2025-01-01";
    const log = new RunLog(shiftId, "runs");
    const sp = shiftPaths("runs", shiftId);

    if (fs.existsSync(sp.runsDir)) {
      fs.rmSync(sp.runsDir, { recursive: true, force: true });
    }

    let heard = false;
    const off = log.onEvent((ev) => {
      if (ev.kind === "shift.open") heard = true;
    });

    log.event({
      agent: "Scout",
      kind: "shift.open",
      summary: "Shift opened",
    });

    expect(heard).toBe(true);
    expect(fs.existsSync(sp.logJsonlFile)).toBe(true);
    expect(fs.existsSync(sp.logMdFile)).toBe(true);

    log.resumeBanner({
      at: "step 10",
      skipped: 5,
    });
    expect(fs.existsSync(sp.plugTestMdFile)).toBe(true);

    off();
    if (fs.existsSync(sp.runsDir)) {
      fs.rmSync(sp.runsDir, { recursive: true, force: true });
    }
  });
});
