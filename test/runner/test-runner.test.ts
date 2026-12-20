import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { runSingleTest, runSuite } from "../../src/runner/test-runner.ts";

describe("test-runner", () => {
  const mockDeps = (reportContent: string) => ({
    spawn: vi.fn().mockReturnValue({
      on: vi.fn().mockImplementation((event, cb) => {
        if (event === "close") cb(0);
      }),
      kill: vi.fn(),
    }),
    readFile: vi.fn().mockResolvedValue(reportContent),
    unlink: vi.fn().mockResolvedValue(undefined),
    clock: { now: vi.fn().mockReturnValue(1000) },
  });

  it("parses vitest JSON report", async () => {
    const fixture = await readFile(
      join(__dirname, "../fixtures/vitest-report.json"),
      "utf8",
    );
    const deps = mockDeps(fixture);

    // biome-ignore lint/suspicious/noExplicitAny: mock
    const result = await runSuite({ targetPath: "C:/fake" }, deps as any);

    expect(result.tests.length).toBeGreaterThan(20);
    const first = result.tests[0];
    expect(first.id).toContain("test/cart/cart.test.ts::");
    expect(first.status).toBe("passed");
  });

  it("handles failures and trims messages", async () => {
    const report = {
      testResults: [
        {
          name: "C:/fake/test/fail.test.ts",
          assertionResults: [
            {
              fullName: "fail",
              status: "failed",
              duration: 10,
              failureMessages: ["A".repeat(3000)],
            },
          ],
        },
      ],
    };
    const deps = mockDeps(JSON.stringify(report));
    // biome-ignore lint/suspicious/noExplicitAny: mock
    const result = await runSuite({ targetPath: "C:/fake" }, deps as any);

    expect(result.tests[0].failureMessages[0].length).toBe(2000);
  });

  it("runSingleTest escapes and anchors pattern", async () => {
    const deps = mockDeps(JSON.stringify({ testResults: [] }));
    await runSingleTest(
      {
        targetPath: "C:/fake",
        file: "test/a.ts",
        titlePath: ["describe", "it(test)"],
      },
      // biome-ignore lint/suspicious/noExplicitAny: mock
      deps as any,
    );

    // biome-ignore lint/suspicious/noExplicitAny: mock
    const args = (deps.spawn as any).mock.calls[0][1];
    expect(args).toContain("-t");
    expect(args).toContain("^describe > it\\(test\\)$");
  });

  it("marks skipped target test as failed in runSingleTest", async () => {
    const report = {
      testResults: [
        {
          name: "C:/fake/test/a.ts",
          assertionResults: [
            {
              fullName: "describe it",
              status: "skipped",
              duration: 0,
              failureMessages: [],
            },
          ],
        },
      ],
    };
    const deps = mockDeps(JSON.stringify(report));
    const result = await runSingleTest(
      {
        targetPath: "C:/fake",
        file: "test/a.ts",
        titlePath: ["describe", "it"],
      },
      // biome-ignore lint/suspicious/noExplicitAny: mock
      deps as any,
    );

    expect(result.tests[0].status).toBe("failed");
    expect(result.tests[0].failureMessages[0]).toContain("skipped");
  });
});

describe("integration", () => {
  it.skipIf(!process.env.FP_TARGET)("runs real shop suite", async () => {
    const targetPath = process.env.FP_TARGET || "";
    const result = await runSuite({ targetPath });
    if (result.tests.length < 20) {
      console.log("Result Tests:", JSON.stringify(result.tests, null, 2));
    }
    expect(result.tests.length).toBeGreaterThan(20);
    console.log(`Parsed ${result.tests.length} tests`);
  });
});
