#!/usr/bin/env node
'use strict'
// npx feature-wave — installs the solo or enterprise edition into the Claude Code config dir.
// The real work is done by dist/<edition>/install.py (backup first, never deletes, never edits CLAUDE.md).
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { version } = require('./package.json')

const help = `Feature Wave ${version}: intent and prototype first, then autonomous build, for Claude Code.

  npx feature-wave [install] [--edition solo|enterprise] [--target DIR] [--dry-run] [--clean-legacy] [--force]
  npx feature-wave --version | --help

  --edition       solo (default): one developer, no checkpoints. enterprise: PO approves Gate 1 and Gate 2.
  --target        Claude config dir. Default: $CLAUDE_CONFIG_DIR, else ~/.claude.
  --dry-run       show what would be copied, change nothing.
  --clean-legacy  upgrading from 4.x: move 4.x-only files and hooks to backups/ (nothing is deleted).
  --force         replace an install of the other edition.

Needs Python 3.9+ (python3, py -3 or python). Set FW_PYTHON to pick one.`

function parse(argv) {
  const out = { edition: 'solo', pass: [] }
  const args = [...argv]
  if (args[0] === 'install' || args[0] === 'upgrade') args.shift()
  while (args.length) {
    const a = args.shift()
    if (a === '--edition') out.edition = args.shift()
    else if (a.startsWith('--edition=')) out.edition = a.slice(10)
    else if (a === '--target') { const t = args.shift(); if (!t) throw Error('--target needs a folder'); out.pass.push('--target', path.resolve(t)) }
    else if (['--dry-run', '--clean-legacy', '--force'].includes(a)) out.pass.push(a)
    else throw Error(`Unknown argument: ${a}\n\n${help}`)
  }
  if (!['solo', 'enterprise'].includes(out.edition)) throw Error('--edition must be solo or enterprise')
  return out
}

function findPython() {
  const home = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')
  const cands = []
  if (process.env.FW_PYTHON) cands.push([process.env.FW_PYTHON])
  if (process.platform === 'win32') {
    cands.push([path.join(home, 'runtime', 'py31411', 'python.exe')], ['py', '-3'], ['python'], ['python3'])
  } else cands.push(['python3'], ['python'])
  for (const [cmd, ...pre] of cands) {
    if (path.isAbsolute(cmd) && !fs.existsSync(cmd)) continue
    const r = spawnSync(cmd, [...pre, '-c', 'import sys;print(sys.version_info>=(3,9))'], { encoding: 'utf8', windowsHide: true })
    if (r.status === 0 && r.stdout.trim() === 'True') return [cmd, ...pre]
  }
  throw Error('Python 3.9+ not found. Install Python, or set FW_PYTHON to its path.')
}

function main(argv) {
  if (argv.length === 1 && ['--version', '-v'].includes(argv[0])) { console.log(version); return 0 }
  if (argv.length === 1 && ['--help', '-h', 'help'].includes(argv[0])) { console.log(help); return 0 }
  const { edition, pass } = parse(argv)
  const installer = path.join(__dirname, 'dist', edition, 'install.py')
  if (!fs.existsSync(installer)) throw Error(`Missing ${installer}. Reinstall the package.`)
  const [py, ...pre] = findPython()
  const r = spawnSync(py, [...pre, '-I', '-X', 'utf8', installer, ...pass], { stdio: 'inherit', windowsHide: true })
  if (r.error) throw r.error
  return r.status ?? 1
}

try { process.exitCode = main(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exitCode = 1 }
