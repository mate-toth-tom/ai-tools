export const meta = {
  name: 'implement-tickets',
  description: 'Implement .scratch/<feature> tickets one by one on a feature branch, then review the whole branch; stop on a plan flaw',
  whenToUse: 'After /to-tickets on a local .scratch tracker. args: {feature: "<slug>", branch?: "<git branch>", base?: "<commit before the first ticket, only needed when asked>", baseBranch?: "<default: origin/HEAD>", typecheck?, testOne?: "<command with <test> placeholder>", testAll?: "<command>"}',
  phases: [
    { title: 'Setup', detail: 'load /implement skill, snapshot local files, find repo commands, create/switch branch, pin base commit, list open tickets in dependency order, check typecheck + full suite are green' },
    { title: 'Implement', detail: 'one fresh agent per ticket, sequential' },
    { title: 'Review', detail: 'branch-wide /code-review since the base commit, report only' },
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
    error: { type: 'string' },
  },
  required: ['branch', 'tickets'],
}

const RESULT_SCHEMA = {
  type: 'object',
  properties: {
    outcome: { type: 'string', enum: ['done', 'plan_flaw', 'failed'] },
    summary: { type: 'string' },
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

const givenOrFind = (name, value, howToFind) =>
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
7. Read every file in ${dir}/issues/. Return the paths of tickets whose Status is not "done", ordered so every ticket comes after all tickets in its "Blocked by" line.
8. Baseline check, only if "tickets" is non-empty: on the current HEAD run the typecheck (if any), then the full suite. Do not fix anything. If either fails, set "error" to "baseline red: <command>" followed by the first 50 lines of its relevant failure output.
If the branch cannot be prepared, set "error" and return an empty list.`,
  { label: 'setup', phase: 'Setup', schema: SETUP_SCHEMA, effort: 'low' },
)
if (setup.error) return { stopped: 'setup', error: setup.error }
if (!setup.base) {
  return {
    stopped: 'setup',
    error: `"${setup.branch}" already has commits ahead of ${setup.baseBranch}, so the base commit is ambiguous. Re-run with args.base = the commit before the first ticket.`,
    commitsAhead: setup.commitsAhead,
  }
}
log(`skill ${setup.implementSkillPath}, branch ${setup.branch}, base ${setup.base}, ${setup.tickets.length} open ticket(s): ${setup.tickets.join(', ')}`)
log(`typecheck: ${setup.typecheck || '(none)'} | testOne: ${setup.testOne} | testAll: ${setup.testAll}`)

const localFiles = setup.localFiles?.length ? setup.localFiles.join(', ') : '(none)'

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
- Typecheck: ${setup.typecheck || 'this stack has no separate typecheck; rely on the tests'}.
- Single test: ${setup.testOne} (replace <test>). Full suite: ${setup.testAll}.
- Seams: the spec's Testing Decisions.
- /code-review: the fixed point is the HEAD before you started this ticket; the spec is ${dir}/spec.md and the ticket ${ticket} (there is no docs/agents/issue-tracker.md, do not ask for it).
- Commit: atomic, repo commit rules, NO Co-Authored-By or any AI attribution line. Stage only files you changed for this ticket. Never stage, stash or revert the user's local files: ${localFiles}. Never push.
After that, set the ticket's Status line to "done" and tick its acceptance criteria (the .scratch file stays uncommitted).

If during step 2 you discover the plan is flawed (same meaning as above), stop, leave the partial work uncommitted, and return "plan_flaw". If you are blocked for any other reason (tests you cannot make pass, broken build), return "failed" with the details.`,
    { label: ticket.split('/').pop(), phase: 'Implement', schema: RESULT_SCHEMA },
  )
  results.push({ ticket, ...(result ?? { outcome: 'failed', summary: 'agent died or was skipped' }) })
  const last = results[results.length - 1]
  log(`${ticket}: ${last.outcome}`)
  if (last.outcome !== 'done') {
    return { stopped: ticket, reason: last.outcome, flaw: last.flaw, results }
  }
}

phase('Review')
const review = await agent(
  `Review all work on the branch "${branch}" with the Skill tool ("mattpocock-skills:code-review"). This is report-only: do not change, stage or commit anything.
Answers to everything that skill would ask the user:
- Fixed point: ${setup.base}
- Spec: ${dir}/spec.md, with the tickets in ${dir}/issues/. There is no docs/agents/issue-tracker.md; do not ask for it.
- Standards sources: whichever of AGENTS.md, CLAUDE.md, CONTRIBUTING.md and docs/ exist, including uncommitted local ones.
Return the skill's Standards and Spec sections verbatim and its one-line summary.`,
  { label: 'review', phase: 'Review', schema: REVIEW_SCHEMA },
)
return { stopped: null, results, review: review ?? { summary: 'review agent died or was skipped' } }
