import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { acquireLock } from "../../src/durable/shift-state.ts";

describe("lock takeover", () => {
  it("takes over lock when pid is dead or stale", () => {
    const lockFile = path.join("runs", "test-lock.json");
    if (fs.existsSync(lockFile)) fs.unlinkSync(lockFile);

    const dir = path.dirname(lockFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    // Write lock with a dead pid (e.g. 999999)
    fs.writeFileSync(
      lockFile,
      JSON.stringify({ pid: 999999, heartbeat: new Date().toISOString() }),
    );

    const res = acquireLock(lockFile, process.pid);
    expect(res.acquired).toBe(true);
    expect(res.takenOver).toBe(true);
    expect(res.previous?.pid).toBe(999999);

    if (fs.existsSync(lockFile)) fs.unlinkSync(lockFile);
  });
});
