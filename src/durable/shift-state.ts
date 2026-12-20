import fs from "node:fs";
import path from "node:path";
import { readJsonOrNull, writeJsonAtomic } from "./atomic-file.ts";
import { isResumable, loadCheckpoint } from "./checkpoints.ts";

export interface ShiftPaths {
  rootDir: string;
  shiftId: string;
  shiftDir: string;
  runsDir: string;
  shiftCheckpointFile: string;
  caseCheckpointFile: (caseId: string) => string;
  journalsDir: string;
  journalFile: (name: string) => string;
  subagentSessionsFile: string;
  sharedMemoryFile: string;
  lockFile: string;
  logJsonlFile: string;
  logMdFile: string;
  plugTestMdFile: string;
}

export function shiftPaths(rootDir: string, shiftId: string): ShiftPaths {
  const shiftDir = path.join(rootDir, ".flake-patrol", "shifts", shiftId);
  const runsDir = path.join(rootDir, "runs", shiftId);
  return {
    rootDir,
    shiftId,
    shiftDir,
    runsDir,
    shiftCheckpointFile: path.join(shiftDir, "shift.checkpoint.json"),
    caseCheckpointFile: (caseId: string) =>
      path.join(shiftDir, "cases", caseId, "checkpoint.json"),
    journalsDir: path.join(shiftDir, "journals"),
    journalFile: (name: string) =>
      path.join(shiftDir, "journals", `${name}.jsonl`),
    subagentSessionsFile: path.join(shiftDir, "subagent-sessions.json"),
    sharedMemoryFile: path.join(rootDir, ".flake-patrol", "memory.json"),
    lockFile: path.join(shiftDir, "lock.json"),
    logJsonlFile: path.join(runsDir, "log.jsonl"),
    logMdFile: path.join(runsDir, "log.md"),
    plugTestMdFile: path.join(runsDir, "plug-test.md"),
  };
}

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function currentShiftId(
  now: Date,
  endAt: string,
  rootDir?: string,
): string {
  const [endHourStr, endMinuteStr] = endAt.split(":");
  const endHour = Number.parseInt(endHourStr ?? "7", 10);
  const endMinute = Number.parseInt(endMinuteStr ?? "30", 10);

  if (rootDir) {
    const shiftsDir = path.join(rootDir, ".flake-patrol", "shifts");
    if (fs.existsSync(shiftsDir)) {
      try {
        const entries = fs.readdirSync(shiftsDir);
        for (const shiftId of entries) {
          const sp = shiftPaths(rootDir, shiftId);
          const saved = loadCheckpoint(sp.shiftCheckpointFile);
          if (isResumable(saved)) {
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(shiftId);
            if (match) {
              const yearPart = match[1];
              const monthPart = match[2];
              const dayPart = match[3];
              if (yearPart && monthPart && dayPart) {
                const year = Number.parseInt(yearPart, 10);
                const month = Number.parseInt(monthPart, 10);
                const day = Number.parseInt(dayPart, 10);
                const windowEnd = new Date(
                  year,
                  month - 1,
                  day + 1,
                  endHour,
                  endMinute,
                  0,
                  0,
                );
                if (now < windowEnd) {
                  return shiftId;
                }
              }
            }
          }
        }
      } catch {
        // Ignore read errors
      }
    }
  }

  const todayEnd = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    endHour,
    endMinute,
    0,
    0,
  );
  if (now < todayEnd) {
    const yesterday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
    );
    return formatLocalDate(yesterday);
  }
  return formatLocalDate(now);
}

export interface LockData {
  pid: number;
  heartbeat: string;
}

export interface AcquireLockResult {
  acquired: boolean;
  takenOver: boolean;
  previous?: LockData | null;
}

export function acquireLock(
  lockFileOrPaths: string | ShiftPaths,
  pid: number = process.pid,
): AcquireLockResult {
  const lockFilePath =
    typeof lockFileOrPaths === "string"
      ? lockFileOrPaths
      : lockFileOrPaths.lockFile;
  const previous = readJsonOrNull<LockData>(lockFilePath);

  let isDead = false;
  let isStale = false;

  if (previous) {
    if (previous.pid) {
      try {
        process.kill(previous.pid, 0);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === "ESRCH") {
          isDead = true;
        }
      }
    }

    if (previous.heartbeat) {
      const hbTime = new Date(previous.heartbeat).getTime();
      const nowTime = Date.now();
      if (!Number.isNaN(hbTime) && nowTime - hbTime > 2 * 60 * 1000) {
        isStale = true;
      }
    }
  }

  const nowIso = new Date().toISOString();

  if (!previous) {
    writeJsonAtomic(lockFilePath, { pid, heartbeat: nowIso });
    return { acquired: true, takenOver: false };
  }

  if (previous.pid === pid) {
    writeJsonAtomic(lockFilePath, { pid, heartbeat: nowIso });
    return { acquired: true, takenOver: false, previous };
  }

  if (isDead || isStale) {
    writeJsonAtomic(lockFilePath, { pid, heartbeat: nowIso });
    return { acquired: true, takenOver: true, previous };
  }

  return { acquired: false, takenOver: false, previous };
}
