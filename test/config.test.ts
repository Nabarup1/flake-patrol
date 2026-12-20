import { describe, expect, it } from "vitest";
import { loadConfig, parseConfig } from "../src/config.ts";

describe("config", () => {
  it("loads the repository flake-patrol.config.json", () => {
    const config = loadConfig("flake-patrol.config.json");
    expect(config.target.framework).toBe("vitest");
    expect(config.merge.policy).toBe("auto-when-green");
    expect(config.sonar.projectKey).toBe("Nabarup1_flake-patrol-shop");
  });

  it("fills defaults for missing optional fields", () => {
    const config = parseConfig({
      target: {
        path: "../example-shop",
        github: "owner/example-shop",
      },
      sonar: {
        organization: "owner",
        projectKey: "owner_example-shop",
      },
    });

    expect(config.target).toEqual({
      path: "../example-shop",
      github: "owner/example-shop",
      baseBranch: "main",
      framework: "vitest",
    });
    expect(config.shift).toEqual({
      endAt: "07:30",
      minHours: 6.5,
      scoutRuns: 30,
      isolatedRuns: 20,
      heartbeatSeconds: 60,
    });
    expect(config.verify).toEqual({
      confidence: 0.99,
      maxRuns: 1500,
      fullSuiteShuffles: 5,
    });
    expect(config.fix).toEqual({
      maxAttempts: 3,
      tirionBin: "tirion",
      tirionTimeoutSeconds: 900,
    });
    expect(config.merge).toEqual({
      policy: "auto-when-green",
      autoMergeCategories: [
        "async-wait",
        "order-dependency",
        "randomness",
        "unordered-collection",
        "resource-port",
      ],
    });
    expect(config.models).toEqual({
      profiler: "groq:openai/gpt-oss-20b",
      reporter: "groq:openai/gpt-oss-120b",
      fallback: "cloudflare-workers-ai:@cf/openai/gpt-oss-120b",
    });
    expect(config.budget).toEqual({
      maxLlmCallsPerShift: 30,
      maxTokensPerShift: 60000,
    });
    expect(config.sonar.host).toBe("https://sonarcloud.io");
  });

  it("rejects invalid config values", () => {
    expect(() => parseConfig({})).toThrow();

    expect(() =>
      parseConfig({
        target: {
          path: "../example-shop",
          github: "owner/example-shop",
          framework: "jest",
        },
        sonar: { organization: "owner", projectKey: "owner_shop" },
      }),
    ).toThrow();

    expect(() =>
      parseConfig({
        target: { path: "../example-shop", github: "owner/example-shop" },
        shift: { endAt: "25:99" },
        sonar: { organization: "owner", projectKey: "owner_shop" },
      }),
    ).toThrow();

    expect(() =>
      parseConfig({
        target: { path: "../example-shop", github: "owner/example-shop" },
        verify: { confidence: 1 },
        sonar: { organization: "owner", projectKey: "owner_shop" },
      }),
    ).toThrow();

    expect(() =>
      parseConfig({
        target: { path: "../example-shop", github: "owner/example-shop" },
        merge: { policy: "yolo" },
        sonar: { organization: "owner", projectKey: "owner_shop" },
      }),
    ).toThrow();

    expect(() =>
      parseConfig({
        target: { path: "../example-shop", github: "owner/example-shop" },
        sonar: {
          host: "not-a-url",
          organization: "owner",
          projectKey: "owner_shop",
        },
      }),
    ).toThrow();
  });
});
