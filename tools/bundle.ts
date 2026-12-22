// Bundles src/<name>.ts into one readable .mjs per script, for Node 20 and later. Nothing to install on the user's machine.
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** One bundle per script; install.ts goes beside the payload. */
const SCRIPTS: Record<string, string> = {
  wave: "skills/feature-wave/scripts/wave.mjs",
  "phase-a": "skills/feature-wave/scripts/phase-a.mjs",
  "living-spec": "skills/feature-wave/scripts/living-spec.mjs",
  "wave-cost": "skills/feature-wave/scripts/wave-cost.mjs",
  brief: "skills/task-brief/scripts/brief.mjs",
  qa: "skills/acceptance-testing/scripts/qa.mjs",
};
/** Packages inside a bundle; their licence texts go with them. */
const PACKAGES: Record<string, string[]> = { qa: ["js-yaml"] };
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const licences = (name: string): string => (PACKAGES[name] ?? []).map((p) => `/*! Contains ${p}:\n${readFileSync(path.join(ROOT, "node_modules", p, "LICENSE"), "utf8")}*/\n`).join("");

/** Writes the scripts of one edition below `out`. */
export async function bundle(out: string, edition: string, only = Object.keys(SCRIPTS)): Promise<void> {
  await Promise.all(only.map((n) => build({
    entryPoints: [path.join(ROOT, "src", n + ".ts")], outfile: path.join(out, SCRIPTS[n] ?? n + ".mjs"),
    bundle: true, platform: "node", format: "esm", target: "node20", charset: "utf8", legalComments: "inline", logLevel: "error",
    define: { __EDITION__: JSON.stringify(edition) },
    banner: { js: `#!/usr/bin/env node\n// Generated from src/${n}.ts: https://github.com/0xsyncroot/sdlc-native-wave. Do not edit.\n${licences(n)}import { createRequire as __cr } from "node:module";\nconst require = __cr(import.meta.url);` },
  })));
}
