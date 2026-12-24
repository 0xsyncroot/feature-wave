#!/usr/bin/env node
'use strict'
// npx feature-wave: thin launcher. It runs dist/<edition>/install.mjs, which owns every change (manifest, CLAUDE.md
// block, backups, rollback). Windows 10/11, macOS, Linux. Needs Node 20 or later and nothing else.
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { version } = require('./package.json')

const help = `Feature Wave ${version}: intent and prototype first, then autonomous build, for Claude Code.

  npx feature-wave [install]     install or upgrade (same command)
  npx feature-wave check         read-only health check: platform, files, CLAUDE.md block, 4.x leftovers
  npx feature-wave uninstall     remove the installed files and the CLAUDE.md block (backed up)
  npx feature-wave restore [STAMP]  undo the last (or the given) install, upgrade, uninstall or restore

Options
  --edition solo|enterprise  solo (default): one developer, no checkpoints. enterprise: PO approves Gate 1 and Gate 2.
  --target DIR       Claude config dir. Default: $CLAUDE_CONFIG_DIR, else ~/.claude.
  --dry-run          show the plan, change nothing.
  --force            replace the other edition, downgrade, or replace a hand-edited CLAUDE.md block.
  --adopt            replace your own files at paths the package ships (saved; put back by uninstall).
  --keep-legacy      leave 4.x leftovers and hooks in place.
  --no-claude-md     never touch CLAUDE.md.
  --teams            settings.json: switch Claude Code's Agent Teams on and add two hooks for their members.
  --no-teams         leave settings.json alone and do not ask. Without either flag a terminal is asked once.

The installer only changes the files it installed (listed with sha256 in feature-wave-version.json), the text
between <!-- feature-wave:start --> and <!-- feature-wave:end --> in CLAUDE.md, and what --teams adds to settings.json. Everything it overwrites or
removes is saved in <target>/backups/feature-wave-<stamp>/ first; an error rolls the change back.
Needs Node 20 or later.`

const COMMANDS = ['install', 'upgrade', 'check', 'doctor', 'uninstall', 'restore']
const FLAGS = ['--dry-run', '--force', '--adopt', '--keep-legacy', '--no-claude-md', '--teams', '--no-teams', '--clean-legacy']

function parse(argv) {
  const out = { edition: null, pass: [] }
  const args = [...argv]
  if (args[0] && !args[0].startsWith('-')) {
    const cmd = args.shift()
    if (!COMMANDS.includes(cmd)) throw Error(`Unknown command: ${cmd}\n\n${help}`)
    out.pass.push(cmd)
    if (cmd === 'restore' && args[0] && !args[0].startsWith('-')) out.pass.push(args.shift())
  }
  while (args.length) {
    const a = args.shift()
    if (a === '--edition' || a.startsWith('--edition=')) {
      out.edition = a.includes('=') ? a.slice(10) : args.shift()
      if (!out.edition) throw Error('--edition needs solo or enterprise')
    } else if (a === '--target' || a.startsWith('--target=')) {
      const t = a.includes('=') ? a.slice(9) : args.shift()
      if (!t) throw Error('--target needs a folder')
      out.pass.push('--target', path.resolve(expandHome(t)))
    }
    else if (FLAGS.includes(a)) out.pass.push(a)
    else throw Error(`Unknown argument: ${a}\n\n${help}`)
  }
  if (out.edition && !['solo', 'enterprise'].includes(out.edition)) throw Error('--edition must be solo or enterprise')
  return out
}

function expandHome(p) {
  return p === '~' || /^~[\\/]/.test(p) ? path.join(os.homedir(), p.slice(1)) : p
}

function configDir(pass) {
  const i = pass.indexOf('--target')
  return i >= 0 ? pass[i + 1] : path.resolve(expandHome(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')))
}

// Without --edition, keep the edition already installed (so `npx feature-wave` upgrades enterprise as enterprise).
function installedEdition(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'feature-wave-version.json'), 'utf8').replace(/^\uFEFF/, '')).edition } catch { return null }
}

function main(argv) {
  if (Number(process.versions.node.split('.')[0]) < 20) throw Error(`Feature Wave needs Node 20 or later; this is ${process.version}.`)
  if (argv.length === 1 && ['--version', '-v'].includes(argv[0])) { console.log(version); return 0 }
  if (argv.length === 1 && ['--help', '-h', 'help'].includes(argv[0])) { console.log(help); return 0 }
  const { edition, pass } = parse(argv)
  const dir = configDir(pass)
  const ed = edition || installedEdition(dir) || 'solo'
  if (!['solo', 'enterprise'].includes(ed)) throw Error(`Unknown installed edition "${ed}" in ${dir}; pass --edition`)
  const installer = path.join(__dirname, 'dist', ed, 'install.mjs')
  if (!fs.existsSync(installer)) throw Error(`Missing ${installer}. Reinstall the package.`)
  const r = spawnSync(process.execPath, [installer, ...pass], { stdio: 'inherit', windowsHide: true })
  if (r.error) throw r.error
  return r.status ?? 1
}

try { process.exitCode = main(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exitCode = 1 }
