import fs from "node:fs";
import path from "node:path";

export class Journal<T extends { key: string }> {
  public readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  append(entry: T): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const line = `${JSON.stringify(entry)}\n`;
    const fd = fs.openSync(this.filePath, "a");
    try {
      fs.writeSync(fd, line);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  }

  entries(): T[] {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }

    let raw: string;
    try {
      raw = fs.readFileSync(this.filePath, "utf8");
    } catch {
      return [];
    }

    if (!raw) {
      return [];
    }

    const endsWithNewline = raw.endsWith("\n") || raw.endsWith("\r");
    const lines = raw.split(/\r?\n/);

    if (!endsWithNewline) {
      lines.pop();
    }

    const result: T[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]?.trim();
      if (!line) continue;

      try {
        const parsed = JSON.parse(line) as T;
        result.push(parsed);
      } catch {
        if (i === lines.length - 1) {
          break;
        }
      }
    }

    return result;
  }

  has(key: string): boolean {
    return this.entries().some((entry) => entry.key === key);
  }

  get(key: string): T | undefined {
    return this.entries().findLast((entry) => entry.key === key);
  }

  appendOnce(key: string, entry: Omit<T, "key"> | T): boolean {
    if (this.has(key)) {
      return false;
    }
    const fullEntry = { ...entry, key } as T;
    this.append(fullEntry);
    return true;
  }
}
