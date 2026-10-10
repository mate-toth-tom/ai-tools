export const meta = {
  name: 'implement-tickets',
  description: 'Implement .scratch/<feature> tickets one by one on a feature branch, review the whole branch, fix the obvious findings once, re-review; stop on a plan flaw',
  whenToUse: 'After /to-tickets on a local .scratch tracker. args: {feature: "<slug>", branch?: "<git branch>", base?: "<commit before the first ticket, only needed when asked>", baseBranch?: "<default: origin/HEAD>", typecheck?, testOne?: "<command with <test> placeholder>", testAll?: "<command>"}',
  phases: [
    { title: 'Setup', detail: 'load /implement skill, snapshot local files, find repo commands, create/switch branch, pin base commit, list open tickets in dependency order, record typecheck errors + failing tests already on HEAD (reported, never blocking)' },
    { title: 'Implement', detail: 'one fresh agent per ticket, sequential' },
    { title: 'Review', detail: 'branch-wide /code-review since the base commit, report only' },
    { title: 'Fix', detail: 'one round: fix only the obvious findings, one commit each, revert any fix that breaks the build' },
    { title: 'Re-review', detail: 'branch-wide /code-review again, report only, never followed by another fix round' },
  ],
}

const feature = args?.feature
const branch = args?.branch ?? `feat/${feature}`
if (!feature) throw new Error('args.feature is required')
const dir = `.scratch/${feature}`

const SETUP_SCHEMA = {
  type: 'object',
  properties: {
    branch: { type: 'string' },
    baseBranch: { type: 'string' },
    base: { type: 'string', description: 'full SHA of the commit before the first ticket; empty when ambiguous' },
    commitsAhead: { type: 'array', items: { type: 'string' }, description: 'git log --oneline <baseBranch>..HEAD, when base is ambiguous' },
    localFiles: { type: 'array', items: { type: 'string' }, description: 'paths from git status --porcelain taken before any change' },
    typecheck: { type: 'string', description: 'typecheck/compile command; empty if the stack has none' },
    testOne: { type: 'string', description: 'command running one test file or test, with a <test> placeholder' },
    testAll: { type: 'string', description: 'command running the full test suite' },
    implementSkillPath: { type: 'string' },
    implementSkill: { type: 'string', description: 'exact full text of the implement SKILL.md' },
    tickets: { type: 'array', items: { type: 'string' }, description: 'open ticket paths, blockers first' },
    baselineTypeErrors: { type: 'array', items: { type: 'string' }, description: 'typecheck errors already on HEAD, as "<file>: <code> <message>" without line numbers' },
    baselineFailures: { type: 'array', items: { type: 'string' }, description: 'tests already failing on HEAD, as "<file or class>: <test name>"' },
    error: { type: 'string' },
  },
  required: ['branch', 'tickets'],
}

const RESULT_SCHEMA = {
  type: 'object',
  properties: {
    outcome: { type: 'string', enum: ['done', 'plan_flaw', 'failed'] },
    summary: { type: 'string' },
    review: { type: 'string', description: 'one-line summary of the ticket /code-review: what was found, what was fixed' },
    commits: { type: 'array', items: { type: 'string' } },
    flaw: { type: 'string', description: 'plan_flaw/failed: what is wrong and which decision needs replanning' },
  },
  required: ['outcome', 'summary'],
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    standards: { type: 'string', description: 'the Standards section of the review, verbatim' },
    spec: { type: 'string', description: 'the Spec section of the review, verbatim' },
    summary: { type: 'string' },
  },
  required: ['standards', 'spec', 'summary'],
}

const FIX_SCHEMA = {
  type: 'object',
  properties: {
    fixed: { type: 'array', items: { type: 'object', properties: { finding: { type: 'string' }, commit: { type: 'string' } }, required: ['finding', 'commit'] } },
    skipped: { type: 'array', items: { type: 'object', properties: { finding: { type: 'string' }, reason: { type: 'string' } }, required: ['finding', 'reason'] } },
  },
  required: ['fixed', 'skipped'],
}

const givenOrFind =(name, value, howToFind) =>
  value ? `   ${name}: use exactly "${value}".` : `   ${name}: ${howToFind}`

phase('Setup')
const setup = await agent(
  `Load the /implement skill, snapshot local files, find the repo's commands, prepare the git branch "${branch}", pin the base commit and list tickets. Do not change any code.
1. Find the implement skill. Use the first path that exists:
   a. .claude/skills/implement/SKILL.md in the current directory, then in the git top-level directory
   b. ~/.claude/skills/implement/SKILL.md
   c. ~/.claude/plugins/cache/*/mattpocock-skills/<version>/skills/**/implement/SKILL.md, highest <version> wins
   Return its path in "implementSkillPath" and its exact full text in "implementSkill". If none exists, set "error" to "implement skill not found" and stop.
2. Run git status --porcelain and return every listed path in "localFiles". These are the user's local setup.
3. Find the commands, preferring what AGENTS.md, CLAUDE.md, CONTRIBUTING.md or README document over what the build file (package.json, pom.xml, build.gradle, go.mod, Makefile, ...) suggests:
${givenOrFind('typecheck', args?.typecheck, 'the typecheck/compile command (e.g. tsc --noEmit, go vet ./..., mvn -q compile); empty if the stack has none.')}
${givenOrFind('testOne', args?.testOne, 'a command running a single test file or test, with a literal <test> placeholder (e.g. go test ./pkg/... -run <test>, mvn test -Dtest=<test>). Include any env vars the docs require.')}
${givenOrFind('testAll', args?.testAll, 'the command running the full test suite.')}
   If testOne or testAll cannot be determined, set "error" and stop. Do not guess.
4. If the current branch is not "${branch}": create it from the current HEAD (or switch to it if it exists). Carry the local files from step 2 over untouched; never commit, stash or revert them. Never push.
5. Base branch: ${args?.baseBranch ? `"${args.baseBranch}"` : 'the remote default branch (git symbolic-ref --short refs/remotes/origin/HEAD, without the "origin/" prefix)'}. Return it in "baseBranch".
6. Pin the base commit (the last commit before the first ticket):
${args?.base
    ? `   Use "${args.base}". Resolve it with git rev-parse --verify; if it does not resolve, set "error".`
    : `   If you created "${branch}" in step 4, or git rev-list --count <baseBranch>..HEAD is 0, use the current HEAD.
   Otherwise leave "base" empty and return git log --oneline <baseBranch>..HEAD in "commitsAhead".`}
   Return "base" as a full SHA.
7. Read every file in ${dir}/issues/. Return the paths of tickets whose Status is not "done" ("blocked" tickets count as open: retry them), ordered so every ticket comes after all tickets in its "Blocked by" line.
8. Baseline, only if "tickets" is non-empty: on the current HEAD run the typecheck (if any), then the full suite. Do not fix anything. Errors and failing tests here are pre-existing and do NOT stop the run: return them in "baselineTypeErrors" and "baselineFailures" (empty lists when green). Only if a command cannot run at all (unknown command, missing env, crash before any test runs) set "error" to "baseline cannot run: <command>" followed by the first 50 lines of its output.
If the branch cannot be prepared, set "error" and return an empty list.`,
  { label: 'setup', phase: 'Setup', schema: SETUP_SCHEMA, effort: 'low' },
)
const baseline = { baselineTypeErrors: setup.baselineTypeErrors ?? [], baselineFailures: setup.baselineFailures ?? [] }
if (setup.error) return { stopped: 'setup', error: setup.error, ...baseline }
if (!setup.base) {
  return {
    stopped: 'setup',
    error: `"${setup.branch}" already has commits ahead of ${setup.baseBranch}, so the base commit is ambiguous. Re-run with args.base = the commit before the first ticket.`,
    commitsAhead: setup.commitsAhead,
    ...baseline,
  }
}
log(`skill ${setup.implementSkillPath}, branch ${setup.branch}, base ${setup.base}, ${setup.tickets.length} open ticket(s): ${setup.tickets.join(', ')}`)
log(`typecheck: ${setup.typecheck || '(none)'} | testOne: ${setup.testOne} | testAll: ${setup.testAll}`)
if (baseline.baselineTypeErrors.length || baseline.baselineFailures.length) {
  log(`WARNING: already broken before any change (continuing anyway): ${baseline.baselineTypeErrors.length} typecheck error(s), ${baseline.baselineFailures.length} failing test(s): ${[...baseline.baselineTypeErrors, ...baseline.baselineFailures].join(' | ')}`)
}

const localFiles = setup.localFiles?.length ? setup.localFiles.join(', ') : '(none)'
const commitRules = `atomic, repo commit rules, NO Co-Authored-By or any AI attribution line. Never stage, stash or revert the user's local files: ${localFiles}. Never push.`
const typecheck = setup.typecheck || 'this stack has no separate typecheck; rely on the tests'
const listOrNone = (items) => (items.length ? items.join('; ') : '(none)')
const greenRule = `"Green" means no typecheck error and no failing test beyond these, which were already broken before any change: typecheck errors: ${listOrNone(baseline.baselineTypeErrors)}; failing tests: ${listOrNone(baseline.baselineFailures)}. Do not try to fix them (out of scope); if one gets fixed as a side effect, say so in your summary.`

const reviewBranch = (label, phaseTitle) =>
  agent(
    `Review all work on the branch "${branch}" with the Skill tool ("mattpocock-skills:code-review"). This is report-only: do not change, stage or commit anything.
Answers to everything that skill would ask the user:
- Fixed point: ${setup.base}
- Spec: ${dir}/spec.md, with the tickets in ${dir}/issues/. There is no docs/agents/issue-tracker.md; do not ask for it.
- Standards sources: whichever of AGENTS.md, CLAUDE.md, CONTRIBUTING.md and docs/ exist, including uncommitted local ones.
Return the skill's Standards and Spec sections verbatim and its one-line summary.`,
    { label, phase: phaseTitle, schema: REVIEW_SCHEMA },
  )

phase('Implement')
const results = []
for (const ticket of setup.tickets) {
  const result = await agent(
    `Implement the ticket ${ticket} on the current branch "${branch}". The spec is ${dir}/spec.md; known concerns in ${dir}/concerns.md.

Step 1, plan check (before any code change): read the ticket, the spec and the code it touches. If the plan is flawed, STOP without changing code and return outcome "plan_flaw". Flawed means: it contradicts the code, relies on a seam or behaviour that does not exist, conflicts with an earlier ticket's result, needs to commit one of the user's local files (listed below), or needs a decision the spec does not make. Explain the flaw and the decision that is needed in "flaw".

Step 2, implement with the /implement skill. The Skill tool refuses it (disable-model-invocation), so its exact text is below; follow it to the letter for this ticket. Wherever it says /tdd or /code-review, invoke them with the Skill tool ("mattpocock-skills:tdd", "mattpocock-skills:code-review").
<implement-skill>
${setup.implementSkill}
</implement-skill>
Repo specifics for that procedure:
- Typecheck: ${typecheck}.
- Single test: ${setup.testOne} (replace <test>). Full suite: ${setup.testAll}.
- Seams: the spec's Testing Decisions.
- ${greenRule}
- /code-review: the fixed point is the HEAD before you started this ticket; the spec is ${dir}/spec.md and the ticket ${ticket} (there is no docs/agents/issue-tracker.md, do not ask for it). Before committing, fix only its obvious findings (a requirement missing or wrong per a clear spec/ticket line with a local fix, or a breach of a documented repo rule); leave the rest. Summarize found/fixed in "review".
- Commit: stage only files you changed for this ticket; ${commitRules}
After that, set the ticket's Status line to "done", remove any "**Blocked because:**" line, and tick its acceptance criteria (the .scratch file stays uncommitted).

If during step 2 you discover the plan is flawed (same meaning as above), stop, leave the partial work uncommitted, and return "plan_flaw". If you are blocked for any other reason (tests you cannot make pass, broken build), return "failed" with the details.
Before returning "plan_flaw" or "failed", set the ticket's Status line to "blocked" and add a line right below it: "**Blocked because:** <the flaw or failure, one sentence>" (replace any existing one; the .scratch file stays uncommitted).`,
    { label: ticket.split('/').pop(), phase: 'Implement', schema: RESULT_SCHEMA },
  )
  results.push({ ticket, ...(result ?? { outcome: 'failed', summary: 'agent died or was skipped' }) })
  const last = results[results.length - 1]
  log(`${ticket}: ${last.outcome}`)
  if (last.outcome !== 'done') {
    return { stopped: ticket, reason: last.outcome, flaw: last.flaw, results, ...baseline }
  }
}

phase('Review')
const review = await reviewBranch('review', 'Review')
if (!review) return { stopped: 'review', results, error: 'review agent died or was skipped', ...baseline }

phase('Fix')
const fixes = await agent(
  `One fix round for the branch "${branch}" (spec ${dir}/spec.md). Below is a code review of the branch. Fix ONLY the obvious findings; this is the only fix round, nothing re-checks your choices except a final report.
<review>
## Standards
${review.standards}
## Spec
${review.spec}
</review>
Obvious means one of:
- a Spec finding that a requirement is missing or wrong, backed by a clear spec line, and the fix stays local
- a Standards finding that breaks a documented repo rule
Skip, with the reason: baseline smells / judgement calls, scope creep (removing it is the user's call), anything that needs a decision the spec does not make, anything touching many files. When unsure, skip.
For each fix, one at a time: make the change, run the typecheck (${typecheck}) and the full suite (${setup.testAll}). ${greenRule} Green: commit it alone (${commitRules}). Red: revert only that change and mark it skipped with the failure.
Return every finding in exactly one of "fixed" (with its commit SHA) or "skipped".`,
  { label: 'fix', phase: 'Fix', schema: FIX_SCHEMA },
)
if (!fixes) return { stopped: 'fix', results, review, error: 'fix agent died or was skipped', ...baseline }
log(`fixed ${fixes.fixed.length}, skipped ${fixes.skipped.length}`)

phase('Re-review')
const finalReview = fixes.fixed.length ? await reviewBranch('re-review', 'Re-review') : review
return { stopped: null, ...baseline, results, review, fixes, finalReview: finalReview ?? { summary: 're-review agent died or was skipped' } }
