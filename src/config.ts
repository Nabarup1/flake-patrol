import { readFileSync } from "node:fs";
import { z } from "zod";

const DEFAULT_AUTO_MERGE_CATEGORIES = [
  "async-wait",
  "order-dependency",
  "randomness",
  "unordered-collection",
  "resource-port",
];

const targetSchema = z.object({
  path: z.string().min(1),
  github: z.string().min(1),
  baseBranch: z.string().min(1).default("main"),
  framework: z.literal("vitest").default("vitest"),
});

const shiftDefaults = {
  endAt: "07:30",
  minHours: 6.5,
  scoutRuns: 30,
  isolatedRuns: 20,
  heartbeatSeconds: 60,
};

const shiftSchema = z
  .object({
    endAt: z
      .string()
      .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "must be HH:MM (24-hour)")
      .default(shiftDefaults.endAt),
    minHours: z.number().positive().default(shiftDefaults.minHours),
    scoutRuns: z.number().int().positive().default(shiftDefaults.scoutRuns),
    isolatedRuns: z
      .number()
      .int()
      .positive()
      .default(shiftDefaults.isolatedRuns),
    heartbeatSeconds: z
      .number()
      .int()
      .positive()
      .default(shiftDefaults.heartbeatSeconds),
  })
  .default(shiftDefaults);

const verifyDefaults = {
  confidence: 0.99,
  maxRuns: 1500,
  fullSuiteShuffles: 5,
};

const verifySchema = z
  .object({
    confidence: z.number().gt(0).lt(1).default(verifyDefaults.confidence),
    maxRuns: z.number().int().positive().default(verifyDefaults.maxRuns),
    fullSuiteShuffles: z
      .number()
      .int()
      .nonnegative()
      .default(verifyDefaults.fullSuiteShuffles),
  })
  .default(verifyDefaults);

const fixDefaults = {
  maxAttempts: 3,
  tirionBin: "tirion",
  tirionTimeoutSeconds: 900,
};

const fixSchema = z
  .object({
    maxAttempts: z.number().int().positive().default(fixDefaults.maxAttempts),
    tirionBin: z.string().min(1).default(fixDefaults.tirionBin),
    tirionTimeoutSeconds: z
      .number()
      .int()
      .positive()
      .default(fixDefaults.tirionTimeoutSeconds),
  })
  .default(fixDefaults);

const mergeDefaults = {
  policy: "auto-when-green" as const,
  autoMergeCategories: DEFAULT_AUTO_MERGE_CATEGORIES,
};

const mergeSchema = z
  .object({
    policy: z.enum(["auto-when-green", "human"]).default(mergeDefaults.policy),
    autoMergeCategories: z
      .array(z.string().min(1))
      .default(DEFAULT_AUTO_MERGE_CATEGORIES),
  })
  .default(mergeDefaults);

const modelsDefaults = {
  profiler: "groq:openai/gpt-oss-20b",
  reporter: "groq:openai/gpt-oss-120b",
  fallback: "cloudflare-workers-ai:@cf/openai/gpt-oss-120b",
};

const modelsSchema = z
  .object({
    profiler: z.string().min(1).default(modelsDefaults.profiler),
    reporter: z.string().min(1).default(modelsDefaults.reporter),
    fallback: z.string().min(1).default(modelsDefaults.fallback),
  })
  .default(modelsDefaults);

const budgetDefaults = {
  maxLlmCallsPerShift: 30,
  maxTokensPerShift: 60000,
};

const budgetSchema = z
  .object({
    maxLlmCallsPerShift: z
      .number()
      .int()
      .positive()
      .default(budgetDefaults.maxLlmCallsPerShift),
    maxTokensPerShift: z
      .number()
      .int()
      .positive()
      .default(budgetDefaults.maxTokensPerShift),
  })
  .default(budgetDefaults);

const sonarSchema = z.object({
  host: z.string().url().default("https://sonarcloud.io"),
  organization: z.string().min(1),
  projectKey: z.string().min(1),
});

export const configSchema = z.object({
  target: targetSchema,
  shift: shiftSchema,
  verify: verifySchema,
  fix: fixSchema,
  merge: mergeSchema,
  models: modelsSchema,
  budget: budgetSchema,
  sonar: sonarSchema,
});

export type FlakePatrolConfig = z.infer<typeof configSchema>;

export const DEFAULT_CONFIG_PATH = "flake-patrol.config.json";

export function parseConfig(raw: unknown): FlakePatrolConfig {
  return configSchema.parse(raw);
}

export function loadConfig(
  filePath: string = DEFAULT_CONFIG_PATH,
): FlakePatrolConfig {
  const contents = readFileSync(filePath, "utf8");
  const parsed: unknown = JSON.parse(contents);
  return parseConfig(parsed);
}
