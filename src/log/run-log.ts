import crypto from "node:crypto";
import fs from "node:fs";
import type { Journal } from "../durable/journal.ts";
import { shiftPaths } from "../durable/shift-state.ts";

export type LogEventKind =
  | "shift.open"
  | "shift.close"
  | "step.start"
  | "step.end"
  | "handoff"
  | "heartbeat"
  | "resume"
  | "crash-detected"
  | "llm.call"
  | "tirion.session"
  | "sonar.gate"
  | "pr"
  | "merge"
  | "refusal"
  | "error"
  | "note";

export interface LogEventInput {
  agent: string;
  kind: LogEventKind;
  summary: string;
  caseId?: string;
  data?: Record<string, unknown>;
}

export interface LogEvent extends LogEventInput {
  eventId: string;
  shiftId: string;
  ts: string;
}

export interface ResumeBannerOptions {
  died?: string;
  resumedAt?: string;
  at: string;
  skipped: number;
  journal?: Journal<{ key: string; [key: string]: unknown }>;
}

export function getLocalIsoTimestamp(date = new Date()): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  const ms = pad(date.getMilliseconds(), 3);

  const tzOffset = -date.getTimezoneOffset();
  const diffSign = tzOffset >= 0 ? "+" : "-";
  const absOffset = Math.abs(tzOffset);
  const tzHours = pad(Math.floor(absOffset / 60));
  const tzMinutes = pad(absOffset % 60);

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}.${ms}${diffSign}${tzHours}:${tzMinutes}`;
}

export class RunLog {
  private currentHour: string | null = null;
  private listenerErrors = 0;
  private listeners: Array<(event: LogEvent) => void> = [];
  public readonly shiftId: string;
  public readonly rootDir: string;

  constructor(shiftId: string, rootDir: string = ".") {
    this.shiftId = shiftId;
    this.rootDir = rootDir;
  }

  onEvent(cb: (event: LogEvent) => void): () => void {
    this.listeners.push(cb);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== cb);
    };
  }

  get errorCount(): number {
    return this.listenerErrors;
  }

  event(input: LogEventInput): LogEvent {
    const sp = shiftPaths(this.rootDir, this.shiftId);
    fs.mkdirSync(sp.runsDir, { recursive: true });

    const now = new Date();
    const ts = getLocalIsoTimestamp(now);
    const eventId = crypto.randomUUID();

    const fullEvent: LogEvent = {
      ...input,
      eventId,
      shiftId: this.shiftId,
      ts,
    };

    const jsonlLine = `${JSON.stringify(fullEvent)}\n`;
    const jsonlFd = fs.openSync(sp.logJsonlFile, "a");
    try {
      fs.writeSync(jsonlFd, jsonlLine);
      fs.fsyncSync(jsonlFd);
    } finally {
      fs.closeSync(jsonlFd);
    }

    const hourStr = String(now.getHours()).padStart(2, "0");
    const minStr = String(now.getMinutes()).padStart(2, "0");
    const secStr = String(now.getSeconds()).padStart(2, "0");
    const timeStr = `${hourStr}:${minStr}:${secStr}`;

    const mdFd = fs.openSync(sp.logMdFile, "a");
    try {
      if (this.currentHour !== hourStr) {
        this.currentHour = hourStr;
        fs.writeSync(mdFd, `\n## ${hourStr}:00\n\n`);
      }

      const casePart = input.caseId ? ` · ${input.caseId}` : "";
      const mdLine = `\`${timeStr}\` **${input.agent}**${casePart} · ${input.summary}\n`;
      fs.writeSync(mdFd, mdLine);
      fs.fsyncSync(mdFd);
    } finally {
      fs.closeSync(mdFd);
    }

    for (const listener of this.listeners) {
      try {
        listener(fullEvent);
      } catch {
        this.listenerErrors++;
      }
    }

    return fullEvent;
  }

  resumeBanner(options: ResumeBannerOptions): LogEvent {
    const sp = shiftPaths(this.rootDir, this.shiftId);
    fs.mkdirSync(sp.runsDir, { recursive: true });

    const resumedAt = options.resumedAt ?? getLocalIsoTimestamp();
    const died = options.died ?? "unknown";

    let duplicateSideEffects = 0;
    if (options.journal) {
      const entries = options.journal.entries();
      const seen = new Set<string>();
      for (const entry of entries) {
        if (seen.has(entry.key)) {
          duplicateSideEffects++;
        } else {
          seen.add(entry.key);
        }
      }
    }

    const logEv = this.event({
      agent: "System",
      kind: "resume",
      summary: `Resumed at ${options.at}, skipped ${options.skipped} finished units`,
      data: {
        died,
        resumedAt,
        at: options.at,
        skipped: options.skipped,
        duplicateSideEffects,
      },
    });

    const bannerMd = [
      "## Resume Banner",
      "",
      `- **Previous process stopped:** ${died}`,
      `- **Resumed at:** ${resumedAt}`,
      `- **Progress resumed:** ${options.at}`,
      `- **Finished units skipped:** ${options.skipped}`,
      `- **Duplicate side effects:** ${duplicateSideEffects}`,
      "",
    ].join("\n");

    const plugFd = fs.openSync(sp.plugTestMdFile, "a");
    try {
      fs.writeSync(plugFd, bannerMd);
      fs.fsyncSync(plugFd);
    } finally {
      fs.closeSync(plugFd);
    }

    return logEv;
  }
}
