import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Journal } from "../../src/durable/journal.ts";

describe("journal", () => {
  it("appends and reads entries ignoring truncated last line", () => {
    const file = path.join("runs", "test-journal.jsonl");
    if (fs.existsSync(file)) fs.unlinkSync(file);

    const j = new Journal<{ key: string; val: number }>(file);
    j.append({ key: "k1", val: 1 });
    j.append({ key: "k2", val: 2 });

    // Append a truncated last line without newline
    fs.appendFileSync(file, '{"key": "k3", "val": 3', "utf8");

    const entries = j.entries();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({ key: "k1", val: 1 });
    expect(entries[1]).toEqual({ key: "k2", val: 2 });

    expect(j.has("k1")).toBe(true);
    expect(j.has("k3")).toBe(false);
    expect(j.get("k2")).toEqual({ key: "k2", val: 2 });

    if (fs.existsSync(file)) fs.unlinkSync(file);
  });

  it("appendOnce is idempotent across two Journal instances on the same file", () => {
    const file = path.join("runs", "test-journal-once.jsonl");
    if (fs.existsSync(file)) fs.unlinkSync(file);

    const j1 = new Journal<{ key: string; data: string }>(file);
    const j2 = new Journal<{ key: string; data: string }>(file);

    const appended1 = j1.appendOnce("item-1", { data: "first" });
    expect(appended1).toBe(true);

    const appended2 = j2.appendOnce("item-1", { data: "second" });
    expect(appended2).toBe(false);

    const appended3 = j2.appendOnce("item-2", { data: "other" });
    expect(appended3).toBe(true);

    const entries = j1.entries();
    expect(entries).toHaveLength(2);
    expect(entries[0]?.data).toBe("first");
    expect(entries[1]?.data).toBe("other");

    if (fs.existsSync(file)) fs.unlinkSync(file);
  });
});
