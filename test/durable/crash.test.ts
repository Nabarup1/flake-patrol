import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Journal } from "../../src/durable/journal.ts";

describe("crash and resume crash test", () => {
  it("spawns child appending to journal, kills it, resumes and completes 1..1000 with no gaps or duplicates", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fp-crash-"));
    const file = path.join(tmpDir, "crash-test.jsonl");

    const childPath = path.resolve("test/helpers/journal-child.ts");
    const child = spawn(process.execPath, [childPath, file], {
      stdio: "ignore",
      windowsHide: true,
    });

    await new Promise((resolve) => setTimeout(resolve, 200));
    child.kill("SIGKILL");

    await new Promise((resolve) => {
      child.once("exit", resolve);
    });

    const journal1 = new Journal<{ key: string; i: number }>(file);
    const partialEntries = journal1.entries();
    const lastItem = partialEntries[partialEntries.length - 1];
    const startIndex = lastItem ? lastItem.i + 1 : 1;

    for (let i = startIndex; i <= 1000; i++) {
      journal1.appendOnce(`item-${i}`, { i });
    }

    const finalEntries = journal1.entries();
    expect(finalEntries).toHaveLength(1000);

    const keys = new Set<string>();
    for (let i = 0; i < finalEntries.length; i++) {
      const entry = finalEntries[i];
      expect(entry).toBeDefined();
      expect(entry?.i).toBe(i + 1);
      expect(entry?.key).toBe(`item-${i + 1}`);
      if (entry?.key) {
        keys.add(entry.key);
      }
    }
    expect(keys.size).toBe(1000);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  }, 60000);
});
