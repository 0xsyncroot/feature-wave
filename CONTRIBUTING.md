# Contributing

Bug reports, corrections and pull requests are welcome, in English or Vietnamese.

- **Something is broken:** [open an issue](https://github.com/0xsyncroot/sdlc-native-wave/issues/new/choose).
- **A security problem:** report it privately, see [SECURITY.md](SECURITY.md).
- **A small fix:** send a pull request.
- **A new rule, step or feature:** open an issue first. The skills are kept short on purpose, and you should not build something that then does not fit.

## Set up

You need Node.js 20 or newer and Git. On Windows, put Git Bash first on `PATH`.

```bash
git clone https://github.com/<you>/sdlc-native-wave.git
cd sdlc-native-wave
npm ci
npm run build    # writes dist/, which the lint and the tests read
npm run lint
npm test         # under a minute on a fast machine
```

Six tests need a browser and are skipped without one. CI runs them. To run them yourself, install [Playwright](https://playwright.dev/) in any folder and set `PW_PATH` to its `node_modules/playwright`.

To try your build without touching your own Claude Code setup, install it into an empty folder and start Claude Code there:

```bash
node cli.cjs install --edition solo --target /tmp/fw-try
CLAUDE_CONFIG_DIR=/tmp/fw-try claude
```

## Where things are

| Path | What it holds |
|---|---|
| `core/` | The skill texts of both editions: intent, requirement and prototype |
| `base/` | The texts for build, test and the job titles |
| `editions/` | What differs between solo and enterprise |
| `src/`, `cli.cjs` | The scripts and the installer, in TypeScript |
| `tests/` | One file per topic |
| `tools/` | Build, lint and the drawing of the pictures |
| `dist/` | Built. Never edit it, and never commit it |

[MAINTENANCE.md](MAINTENANCE.md) records why the rules are the way they are. Search it before you change one: many were tried the other way first.

## What a good change looks like

- **One problem per pull request.**
- **A script change comes with a test** that fails without it.
- **A change to a skill text comes with evidence:** the run in which the agent went wrong, and the run after the change. Describe what happened; do not paste private material.
- **It is as short as it can be.** The lint sets line budgets for several skill files. Remove something before you raise a budget.
- **No private names.** Use invented products in examples and tests.
- **Leave the version alone.** The maintainer sets it when publishing.

`README.md` and `README.vi.md` tell the same facts and change together. The Vietnamese page is written, not translated. If you do not write Vietnamese, say so in the pull request and the maintainer adds it.

You may use AI agents. You are the author all the same: read every line, and be able to explain it.

## What happens to your pull request

1. **Labels** are set from the files you changed. `review: security` means the change runs on users' machines or shapes the package, so it is read line by line.
2. **CI** builds, lints and tests on Linux and Windows (macOS follows after the merge), runs the browser tests, installs the packed package, and checks workflows and new dependencies. For your first contribution, the maintainer has to start it.
3. **Review.** [@0xsyncroot](https://github.com/0xsyncroot) is asked automatically. The pull request can be merged when the check `CI passed` is green, the maintainer has approved and every comment is resolved. A new push needs a new approval.
4. **Merge and release.** The maintainer merges, and publishes to npm separately. A merged change is not released yet.

One person maintains this project, so an answer can take a while. A friendly reminder after two weeks is fine.

## Licence and conduct

You license your contribution under the [MIT License](LICENSE) of this project. Everyone here follows the [Code of Conduct](CODE_OF_CONDUCT.md).
