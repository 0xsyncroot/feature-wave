# Install, upgrade and undo

[Enterprise](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · [Solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) · [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md) · [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md) · **Install** · [Background and limits](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md) · [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md)

Requirements: [Claude Code](https://claude.com/claude-code), Node.js 20+, and [Git for Windows](https://git-scm.com/downloads/win) on Windows (without its Bash the hooks of the skills fail, and Claude Code then stops every edit). Tested on Windows 10/11 (Git Bash), macOS and Linux (including WSL). `proto-check`, `design-compare` and `acceptance-testing` also need Playwright.

```bash
npx feature-wave --dry-run                  # show the plan: files added, updated, removed; CLAUDE.md change
npx feature-wave                            # install or upgrade the solo edition into $CLAUDE_CONFIG_DIR or ~/.claude
npx feature-wave --edition enterprise       # enterprise edition
npx feature-wave --teams                    # also switch Agent Teams on, with two hooks for their members (asked once at a terminal)
npx feature-wave check                      # read-only health check
npx feature-wave restore                    # undo the last install, upgrade or uninstall
npx feature-wave uninstall                  # remove everything it installed: skills, agents, the CLAUDE.md block
```

Deleting a skill folder by hand breaks nothing: every hook passes when its script is gone. The hook in the skill and agent files refuses a script written into a wave folder. Claude Code runs such hooks for the lead and for subagents, not for members of an agent team, so `--teams` adds two hooks to `settings.json`, and only that flag or your yes does. The installer also removes 4.x hooks that point at deleted files. `check` then lists the missing files, and `uninstall` removes the rest and returns your folder to how it was before the install.

On Windows, run the same commands in PowerShell, cmd or Git Bash. `npx feature-wave@latest` always fetches the newest version. Restart Claude Code after installing.

Call a skill directly when you want one part only:

```text
/feature-wave <feature or problem description>
/feature-wave --front .wave/<slug>          # intent and prototype for a brief marked Front: yes
/acceptance-testing <what to test>          # something already built, without a wave
/acceptance-testing <feature> --wave <slug> # the test cases of a wave
```

## What the installer changes, and how to undo it

| It owns | How it is controlled |
|---|---|
| The skill and agent files it copies | Listed with their SHA-256 in `feature-wave-version.json`. An upgrade adds, updates and removes only these. A file you edited is named and saved to the backup before an upgrade, `uninstall` or `restore` replaces or removes it. Without that record the installer names every file that differs, and says when it cannot tell your edit from an older version. |
| One block in your `CLAUDE.md` | Only the text between `<!-- feature-wave:start -->` and `<!-- feature-wave:end -->`. Your own text, BOM and line endings stay as they are. Broken markers or two blocks stop the installer with nothing written. So does a block you edited by hand, as long as `feature-wave-version.json` is there to compare it with; `--force` replaces it. `--no-claude-md` leaves the file alone. |
| Agent Teams, only with your yes or `--teams` | In `settings.json`: `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` under `env` (when it was off) and two hooks. They run in every project and do nothing without a `.wave` folder: one notes which file a team member writes, one sends back a report that says DONE with open tasks or no evidence. `uninstall` takes out what was added and nothing else; `--no-teams` leaves the file alone. |
| 4.x leftovers | The 4.x `CLAUDE.md` block is replaced, with everything in it. 4.x hooks are removed from `settings.json`; other hooks and keys stay. 4.x launchers and profiles move to the backup (`--keep-legacy` skips this). |

Keep your own rules outside the block. Lines you wrote inside it leave `CLAUDE.md` with `uninstall`, with `--force` (whatever you use it for), when `feature-wave-version.json` is missing, and with a 4.x block. `restore` puts the whole `CLAUDE.md` back as it was before the run it undoes, so lines you wrote since then leave too, also those outside the block. None of these stops to ask. Each lists the lines that leave and names the copy of the old file, `backups/feature-wave-<time>/files/CLAUDE.md`; add `--dry-run` to see the list first. When the installer cannot tell your lines from its own older text, it lists both and says so.

Every run saves what it overwrites or removes in `backups/feature-wave-<time>/` with a journal, and rolls back by itself if any step fails. It never touches `packs/`, `.qa/`, `node_modules/` or your other settings. Upgrading keeps the installed edition; switching editions needs `--force`.

The installer puts exactly one edition on a machine; they never mix. Enterprise: also paste `CLAUDE-snippet.md` (printed by the installer) into the project or organisation `CLAUDE.md` and fill in the PO, policy owners, intents repo, the systems you change and which destructive actions the agent may run. Missing configuration never stops a wave. With no PO named, the agent asks who approves. With no intents repo, the product owner approves each gate by a reply in the session, recorded word for word, instead of a pull request merge.

## From source

```bash
git clone https://github.com/0xsyncroot/sdlc-native-wave.git
cd sdlc-native-wave
npm install                                 # TypeScript and esbuild, for building only
npm run build                               # writes dist/solo, dist/enterprise and zips
node cli.cjs --dry-run                      # same CLI as npx, run from the checkout
```
