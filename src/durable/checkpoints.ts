import fs from "node:fs";
import path from "node:path";
import { readJsonOrNull, writeJsonAtomic } from "./atomic-file.ts";

export interface WorkflowCheckpoint {
  phase: string;
  superstep: number;
  completedNodeIds?: string[];
  completed?: string[];
  nextNodeIds?: string[];
  next?: string[];
  state?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface WorkflowCheckpointedEvent {
  kind?: string;
  workflowRunId?: string;
  checkpoint?: WorkflowCheckpoint;
  [key: string]: unknown;
}

export interface SavedCheckpoint {
  workflowRunId: string;
  checkpoint: WorkflowCheckpoint;
  savedAt: string;
}

export function checkpointSaver(file: string) {
  return (event: WorkflowCheckpointedEvent): void => {
    if (event.kind !== "workflow.checkpointed" || !event.checkpoint) {
      return;
    }

    const workflowRunId = event.workflowRunId ?? "";
    const checkpoint = event.checkpoint;
    const savedAt = new Date().toISOString();

    writeJsonAtomic(file, { workflowRunId, checkpoint, savedAt });

    const completed = checkpoint.completed ?? checkpoint.completedNodeIds ?? [];
    const next = checkpoint.next ?? checkpoint.nextNodeIds ?? [];
    const summary = {
      phase: checkpoint.phase,
      superstep: checkpoint.superstep,
      completed,
      next,
    };

    const historyFile = `${file}.history.jsonl`;
    const dir = path.dirname(historyFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const fd = fs.openSync(historyFile, "a");
    try {
      fs.writeSync(fd, `${JSON.stringify(summary)}\n`);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  };
}

export function loadCheckpoint(file: string): SavedCheckpoint | null {
  return readJsonOrNull<SavedCheckpoint>(file);
}

export function isResumable(
  saved: SavedCheckpoint | null | undefined,
): boolean {
  if (!saved?.checkpoint || typeof saved.checkpoint.phase !== "string") {
    return false;
  }
  return saved.checkpoint.phase !== "finished";
}
