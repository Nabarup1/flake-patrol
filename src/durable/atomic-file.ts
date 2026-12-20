import fs from "node:fs";
import path from "node:path";

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function writeJsonAtomic(filePath: string, value: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const tmpPath = `${filePath}.tmp`;
  const content = JSON.stringify(value, null, 2);

  const fd = fs.openSync(tmpPath, "w");
  try {
    fs.writeFileSync(fd, content, "utf8");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }

  let attempts = 0;
  while (true) {
    try {
      fs.renameSync(tmpPath, filePath);
      break;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if ((code === "EPERM" || code === "EBUSY") && attempts < 5) {
        attempts++;
        sleepSync(20);
        continue;
      }
      throw err;
    }
  }
}

export function readJsonOrNull<T = unknown>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const content = fs.readFileSync(filePath, "utf8");
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}
