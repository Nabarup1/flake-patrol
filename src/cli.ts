import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { config as loadEnv } from "dotenv";
import { DEFAULT_CONFIG_PATH, loadConfig } from "./config.ts";

const MIN_NODE_MAJOR = 22;
const MIN_NODE_MINOR = 18;

const PLACEHOLDER_COMMANDS = new Set(["patrol", "status", "scout", "report"]);

type CheckResult = {
  name: string;
  ok: boolean;
  detail: string;
};

function isNodeVersionSupported(version: string): boolean {
  const parts = version.split(".").map((part) => Number.parseInt(part, 10));
  const major = parts[0] ?? 0;
  const minor = parts[1] ?? 0;
  return (
    major > MIN_NODE_MAJOR ||
    (major === MIN_NODE_MAJOR && minor >= MIN_NODE_MINOR)
  );
}

function probeBinary(
  bin: string,
  args: string[],
): { ok: true; version: string } | { ok: false; reason: string } {
  const result = spawnSync(bin, args, {
    encoding: "utf8",
    windowsHide: true,
  });

  if (result.error || result.status !== 0) {
    const reason = result.error ? "not found on PATH" : "exited non-zero";
    return { ok: false, reason };
  }

  const firstLine = `${result.stdout}\n${result.stderr}`
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  return { ok: true, version: firstLine ?? "available" };
}

function checkBinary(name: string, args: string[]): CheckResult {
  const probed = probeBinary(name, args);
  if (!probed.ok) {
    return { name, ok: false, detail: probed.reason };
  }
  return { name, ok: true, detail: probed.version };
}

function checkTirion(tirionBin: string): CheckResult {
  const candidates: Array<{ label: string; bin: string }> = [
    { label: tirionBin, bin: tirionBin },
  ];

  if (tirionBin !== "tirion") {
    candidates.push({ label: "tirion (PATH)", bin: "tirion" });
  }

  if (process.platform === "win32" && process.env.LOCALAPPDATA) {
    const defaultWinPath = join(
      process.env.LOCALAPPDATA,
      "Programs",
      "tirion",
      "tirion.exe",
    );
    if (defaultWinPath !== tirionBin && existsSync(defaultWinPath)) {
      candidates.push({ label: defaultWinPath, bin: defaultWinPath });
    }
  }

  for (const candidate of candidates) {
    const probed = probeBinary(candidate.bin, ["--version"]);
    if (probed.ok) {
      return {
        name: "tirion",
        ok: true,
        detail: `${probed.version} (${candidate.label})`,
      };
    }
  }

  const tried = candidates.map((c) => c.label).join(", ");
  return {
    name: "tirion",
    ok: false,
    detail: `not found (checked: ${tried})`,
  };
}

function runDoctor(): number {
  loadEnv({ quiet: true });

  const configExists = existsSync(DEFAULT_CONFIG_PATH);
  let tirionBin = "tirion";
  let configDetail = configExists ? "found" : "missing";
  let configOk = configExists;

  if (configExists) {
    try {
      const cfg = loadConfig(DEFAULT_CONFIG_PATH);
      tirionBin = cfg.fix.tirionBin;
    } catch (err) {
      configOk = false;
      const msg = err instanceof Error ? err.message : String(err);
      configDetail = `invalid (${msg.split(/\r?\n/)[0]})`;
    }
  }

  const nodeVersion = process.versions.node;
  const nodeOk = isNodeVersionSupported(nodeVersion);
  const checks: CheckResult[] = [
    {
      name: "node",
      ok: nodeOk,
      detail: nodeOk
        ? `v${nodeVersion} (>= ${MIN_NODE_MAJOR}.${MIN_NODE_MINOR})`
        : `v${nodeVersion} (requires >= ${MIN_NODE_MAJOR}.${MIN_NODE_MINOR})`,
    },
    checkTirion(tirionBin),
    checkBinary("git", ["--version"]),
    checkBinary("gh", ["--version"]),
    {
      name: "GROQ_API_KEY",
      ok: Boolean(process.env.GROQ_API_KEY?.trim()),
      detail: process.env.GROQ_API_KEY?.trim() ? "set" : "not set",
    },
    {
      name: DEFAULT_CONFIG_PATH,
      ok: configOk,
      detail: configDetail,
    },
  ];

  for (const check of checks) {
    const label = check.ok ? "OK" : "FAIL";
    console.log(`[${label}] ${check.name}: ${check.detail}`);
  }

  return nodeOk ? 0 : 1;
}

function main(argv: string[]): number {
  const command = argv[0];

  if (!command) {
    console.error("Usage: flake-patrol <patrol|status|scout|report|doctor>");
    return 1;
  }

  if (command === "doctor") {
    return runDoctor();
  }

  if (PLACEHOLDER_COMMANDS.has(command)) {
    console.log(`${command}: not implemented yet`);
    return 0;
  }

  console.error(`Unknown command: ${command}`);
  console.error("Usage: flake-patrol <patrol|status|scout|report|doctor>");
  return 1;
}

process.exitCode = main(process.argv.slice(2));
