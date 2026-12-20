import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkpointSaver,
  isResumable,
  loadCheckpoint,
} from "../../src/durable/checkpoints.ts";

describe("checkpoint saver", () => {
  it("round-trips checkpoint and writes history", () => {
    const cpFile = path.join("runs", "test-cp.json");
    const historyFile = `${cpFile}.history.jsonl`;
    if (fs.existsSync(cpFile)) fs.unlinkSync(cpFile);
    if (fs.existsSync(historyFile)) fs.unlinkSync(historyFile);

    const saver = checkpointSaver(cpFile);
    saver({
      kind: "workflow.checkpointed",
      workflowRunId: "run-1",
      checkpoint: {
        phase: "running",
        superstep: 2,
        completed: ["step1"],
        next: ["step2"],
      },
    });

    const loaded = loadCheckpoint(cpFile);
    expect(loaded).not.toBeNull();
    expect(loaded?.workflowRunId).toBe("run-1");
    expect(loaded?.checkpoint.phase).toBe("running");
    expect(isResumable(loaded)).toBe(true);

    const histContent = fs.readFileSync(historyFile, "utf8");
    expect(histContent).toContain("superstep");

    if (fs.existsSync(cpFile)) fs.unlinkSync(cpFile);
    if (fs.existsSync(historyFile)) fs.unlinkSync(historyFile);
  });
});
