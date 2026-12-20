import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  readJsonOrNull,
  writeJsonAtomic,
} from "../../src/durable/atomic-file.ts";

describe("atomic-file", () => {
  it("writes json atomically and reads it back", () => {
    const tmp = path.join("runs", "test-atomic.json");
    writeJsonAtomic(tmp, { hello: "world" });
    expect(readJsonOrNull(tmp)).toEqual({ hello: "world" });
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  });

  it("reader sees previous value if temp exists without rename", () => {
    const tmp = path.join("runs", "test-atomic-prev.json");
    writeJsonAtomic(tmp, { version: 1 });

    const filePath = tmp;
    const tempPath = `${filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify({ version: 2 }), "utf8");

    // Reader reading main file should still see version 1
    expect(readJsonOrNull(filePath)).toEqual({ version: 1 });

    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  });
});
