#!/usr/bin/env node
'use strict'
// npx feature-wave: thin launcher. It finds Python 3.9+ and runs dist/<edition>/install.py, which owns every
// change (manifest, CLAUDE.md block, backups, rollback). Windows 10/11, macOS, Linux.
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

The installer only changes the files it installed (listed with sha256 in feature-wave-version.json) and the text
between <!-- feature-wave:start --> and <!-- feature-wave:end --> in CLAUDE.md. Everything it overwrites or
removes is saved in <target>/backups/feature-wave-<stamp>/ first; an error rolls the change back.
Needs Python 3.9+ (python3, py -3 or python). Set FW_PYTHON to pick one.`

const COMMANDS = ['install', 'upgrade', 'check', 'doctor', 'uninstall', 'restore']
const FLAGS = ['--dry-run', '--force', '--adopt', '--keep-legacy', '--no-claude-md', '--clean-legacy']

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

function findPython(dir) {
  const cands = []
  if (process.env.FW_PYTHON) cands.push([process.env.FW_PYTHON])
  if (process.platform === 'win32') {
    cands.push(['py', '-3'], ['python'], ['python3'], [path.join(dir, 'runtime', 'py31411', 'python.exe')])
  } else cands.push(['python3'], ['python'])
  for (const [cmd, ...pre] of cands) {
    if (path.isAbsolute(cmd) && !fs.existsSync(cmd)) continue
    const r = spawnSync(cmd, [...pre, '-c', 'import sys;print(sys.version_info>=(3,9))'], { encoding: 'utf8', windowsHide: true })
    if (r.status === 0 && r.stdout.trim() === 'True') return [cmd, ...pre]
    if (cmd === process.env.FW_PYTHON) throw Error(`FW_PYTHON=${cmd} is not a working Python 3.9+.`)
  }
  throw Error('Python 3.9+ not found. Install Python (Windows: python.org or `winget install Python.Python.3.12`), or set FW_PYTHON.')
}

function main(argv) {
  if (argv.length === 1 && ['--version', '-v'].includes(argv[0])) { console.log(version); return 0 }
  if (argv.length === 1 && ['--help', '-h', 'help'].includes(argv[0])) { console.log(help); return 0 }
  const { edition, pass } = parse(argv)
  const dir = configDir(pass)
  const ed = edition || installedEdition(dir) || 'solo'
  if (!['solo', 'enterprise'].includes(ed)) throw Error(`Unknown installed edition "${ed}" in ${dir}; pass --edition`)
  const installer = path.join(__dirname, 'dist', ed, 'install.py')
  if (!fs.existsSync(installer)) throw Error(`Missing ${installer}. Reinstall the package.`)
  const [py, ...pre] = findPython(dir)
  const r = spawnSync(py, [...pre, '-I', '-X', 'utf8', installer, ...pass], { stdio: 'inherit', windowsHide: true })
  if (r.error) throw r.error
  return r.status ?? 1
}

try { process.exitCode = main(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exitCode = 1 }
