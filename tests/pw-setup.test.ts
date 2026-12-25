import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";

// Playwright shares its browsers between projects and, on an install, removes those it takes for unused.
test("pw-setup.sh keeps the browsers of other projects", { skip: process.platform === "win32" && "needs stub commands on PATH" }, () => {
  const root = mkdtempSync(join(tmpdir(), "pw-setup-"));
  try {
    const bin = join(root, "bin"), log = join(root, "log");
    mkdirSync(bin); mkdirSync(join(root, ".qa"));
    writeFileSync(join(root, ".qa", "playwright.config.ts"), "");
    for (const cmd of ["npm", "npx"]) {
      writeFileSync(join(bin, cmd), `#!/bin/sh\necho "${cmd} gc=$PLAYWRIGHT_SKIP_BROWSER_GC $*" >> "${log}"\n`);
      chmodSync(join(bin, cmd), 0o755);
    }
    const run = spawnSync("bash", [resolve("base/skills/acceptance-testing/scripts/pw-setup.sh"), root],
      { encoding: "utf8", env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: "", PATH: bin + delimiter + process.env.PATH } });
    assert.equal(run.status, 0, run.stderr);
    assert.match(readFileSync(log, "utf8"), /^npx gc=1 .*playwright install chromium$/m);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
