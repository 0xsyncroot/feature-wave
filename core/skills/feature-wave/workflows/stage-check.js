export const meta = {
  name: 'feature-wave-stage-check',
  description: 'Check one built stage: review, security, audit on the real app, then a second look at each blocking finding',
  phases: [
    { title: 'Check', detail: 'every checker the stage needs, at the same time, on one build' },
    { title: 'Challenge', detail: 'one agent tries to refute the blocking findings of the reviewers' },
  ],
}
// Input: `args` as printed by `wave stage-check SLUG Sn`. This workflow only checks: it repairs nothing and writes no product
// code. Save the result with `wave stage-check SLUG Sn --save <result file>`, which writes the reports `wave verify` reads.
const text = { type: 'string' }
const FINDING = {
  type: 'object',
  required: ['id', 'severity', 'where', 'problem', 'evidence', 'fix'],
  properties: {
    id: { type: 'string', description: 'short stable ID such as ITEM-ORDER; reuse the ID of the earlier report when the same defect is still there' },
    severity: { enum: ['P0', 'P1', 'P2'], description: 'P0 and P1 block the stage, P2 is a suggestion' },
    where: { type: 'string', description: 'path:line' },
    problem: text,
    evidence: { type: 'string', description: 'the triggering input or state, expected against actual' },
    fix: text,
  },
}
const REPORT = {
  type: 'object',
  required: ['summary', 'looked_at', 'findings', 'not_checked'],
  properties: {
    summary: text,
    looked_at: { type: 'array', items: text, description: 'files and flows you actually read' },
    findings: { type: 'array', items: FINDING },
    not_checked: { type: 'array', items: text, description: 'what you could not judge and what is missing for it; empty when nothing' },
  },
}
const AUDIT = {
  type: 'object',
  required: ['verdict', 'audit_file', 'p0_file', 'gaps', 'not_checked'],
  properties: {
    verdict: { enum: ['PASS', 'GAPS'] },
    audit_file: text,
    p0_file: text,
    gaps: { type: 'array', items: FINDING },
    not_checked: { type: 'array', items: text },
  },
}
const VERDICTS = {
  type: 'object',
  required: ['verdicts'],
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        required: ['key', 'verdict', 'reason'],
        properties: { key: text, verdict: { enum: ['stands', 'refuted'] }, reason: { type: 'string', description: 'path:line that proves it' } },
      },
    },
  },
}

const { stage, snapshot, jobs, challenge } = args
if (!snapshot || !Array.isArray(jobs) || !jobs.length) throw new Error('Pass the args printed by `wave stage-check` unchanged')

phase('Check')
const done = await parallel(jobs.map((j) => () =>
  agent(j.prompt, { label: `${j.kind} ${stage}`, phase: 'Check', agentType: j.agentType, schema: j.kind === 'audit' ? AUDIT : REPORT })))
const checks = jobs.map((j, i) => ({ kind: j.kind, agentType: j.agentType, result: done[i] ?? null }))
for (const c of checks) if (!c.result) log(`${c.kind}: no result. It is not checked; run it again.`)

// Reading only: the auditor ran the app, so its gaps are observations and are not put to a vote.
const blocking = checks.filter((c) => c.result && c.kind !== 'audit')
  .flatMap((c) => c.result.findings.filter((f) => f.severity !== 'P2').map((f, n) => ({ key: `${c.kind}-${n + 1}`, ...f })))
let verdicts = []
if (blocking.length) {
  phase('Challenge')
  const answer = await agent(`${challenge}\n\nFindings:\n${JSON.stringify(blocking, null, 1)}`,
    { label: `challenge ${blocking.length}`, phase: 'Challenge', agentType: 'code-reviewer', schema: VERDICTS })
  verdicts = answer?.verdicts ?? []
  if (!answer) log('The second look gave no result: every finding stands.')
}
return { stage, snapshot, checks, verdicts }
