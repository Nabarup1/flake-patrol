import { spawn } from "node:child_process";
import { readFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";

export interface TestResult {
  id: string;
  file: string;
  fullName: string;
  status: "passed" | "failed" | "skipped";
  durationMs: number;
  failureMessages: string[];
}

export interface SuiteResult {
  startedAt: number;
  durationMs: number;
  seed?: number;
  exitCode: number;
  tests: TestResult[];
}

export interface RunOptions {
  targetPath: string;
  shuffleSeed?: number;
  file?: string;
  testNamePattern?: string;
  env?: Record<string, string>;
  timeoutMs?: number;
}

interface VitestAssertionResult {
  fullName: string;
  status: "passed" | "failed" | "skipped";
  duration: number;
  failureMessages: string[];
}

interface VitestFileResult {
  name: string;
  startTime: number;
  endTime: number;
  assertionResults: VitestAssertionResult[];
}

interface VitestReport {
  startTime?: number;
  testResults?: VitestFileResult[];
}

export async function runSuite(
  options: RunOptions,
  deps = { spawn, readFile, unlink, clock: { now: () => Date.now() } },
): Promise<SuiteResult> {
  const { targetPath, shuffleSeed, file, testNamePattern, env, timeoutMs } =
    options;
  const startedAt = deps.clock.now();
  const tmpFile = join(
    tmpdir(),
    `vitest-report-${Math.random().toString(36).slice(2)}.json`,
  );
  const vitestMjs = resolve(targetPath, "node_modules/vitest/vitest.mjs");

  const args = [
    vitestMjs,
    "run",
    "--root",
    targetPath,
    "--reporter=json",
    `--outputFile=${tmpFile}`,
  ];
  if (shuffleSeed !== undefined) {
    args.push("--sequence.shuffle", `--sequence.seed=${shuffleSeed}`);
  } else {
    args.push("--sequence.shuffle=false");
  }
  if (file) {
    args.push(file);
  }
  if (testNamePattern) {
    args.push("-t", testNamePattern);
  }

  return new Promise((resolveResult) => {
    const proc = deps.spawn(process.execPath, args, {
      cwd: targetPath,
      env: { ...process.env, ...env },
    });

    let killed = false;
    const timer = timeoutMs
      ? setTimeout(() => {
          killed = true;
          proc.kill();
        }, timeoutMs)
      : null;

    proc.on("close", async (exitCode) => {
      if (timer) clearTimeout(timer);
      let tests: TestResult[] = [];
      let durationMs = deps.clock.now() - startedAt;

      try {
        const content = await deps.readFile(tmpFile, "utf8");
        const report = JSON.parse(content) as VitestReport;
        await deps.unlink(tmpFile);

        if (report.startTime && report.testResults) {
          durationMs =
            report.testResults.reduce(
              (acc, r) => acc + (r.endTime - r.startTime),
              0,
            ) || durationMs;
        }

        tests = (report.testResults || []).flatMap((fileResult) => {
          const normalizedTarget = targetPath.replace(/\\/g, "/");
          const normalizedFile = fileResult.name.replace(/\\/g, "/");
          const relPath = relative(normalizedTarget, normalizedFile).replace(
            /\\/g,
            "/",
          );
          return (fileResult.assertionResults || []).map((test) => ({
            id: `${relPath}::${test.fullName}`,
            file: relPath,
            fullName: test.fullName,
            status: test.status,
            durationMs: test.duration,
            failureMessages: (test.failureMessages || []).map((m: string) =>
              m.slice(0, 2000),
            ),
          }));
        });
      } catch (err) {
        if (killed) {
          tests.push(createRunnerError("Timeout"));
        } else {
          tests.push(
            createRunnerError(
              `Runner error: ${err instanceof Error ? err.message : String(err)}`,
            ),
          );
        }
      }

      const result: SuiteResult = {
        startedAt,
        durationMs,
        exitCode: exitCode ?? -1,
        tests,
      };
      if (shuffleSeed !== undefined) result.seed = shuffleSeed;
      resolveResult(result);
    });
  });
}

function createRunnerError(message: string, file = "unknown"): TestResult {
  return {
    id: `__runner__::${message}`,
    file,
    fullName: "__runner__",
    status: "failed",
    durationMs: 0,
    failureMessages: [message],
  };
}

export async function runSingleTest(
  options: {
    targetPath: string;
    file: string;
    titlePath: string[];
    timeoutMs?: number;
    shuffleSeed?: number;
  },
  deps = { spawn, readFile, unlink, clock: { now: () => Date.now() } },
): Promise<SuiteResult> {
  const pattern = `^${options.titlePath
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(" > ")}$`;
  const runOptions: RunOptions = {
    targetPath: options.targetPath,
    file: options.file,
    testNamePattern: pattern,
  };
  if (options.shuffleSeed !== undefined)
    runOptions.shuffleSeed = options.shuffleSeed;
  if (options.timeoutMs !== undefined) runOptions.timeoutMs = options.timeoutMs;

  const result = await runSuite(runOptions, deps);

  // Vitest fullName in JSON is space-joined, but -t uses " > ".
  // The check should be more robust.
  const actualTarget = result.tests.find((t) => {
    const lt = options.titlePath.at(-1);
    return lt && t.fullName.endsWith(lt);
  });

  if (actualTarget?.status === "skipped") {
    actualTarget.status = "failed";
    actualTarget.failureMessages.push(
      "Runner error: test was skipped but expected to run",
    );
  }

  return result;
}
