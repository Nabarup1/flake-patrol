import { Journal } from "../../src/durable/journal.ts";

const filePath = process.argv[2];
if (!filePath) {
  process.exit(1);
}

const journal = new Journal<{ key: string; i: number }>(filePath);

async function run() {
  for (let i = 1; i <= 1000; i++) {
    journal.appendOnce(`item-${i}`, { i });
    const start = Date.now();
    while (Date.now() - start < 1) {
      // spin
    }
  }
}

run().catch(() => {});
