# ai-tools

Claude Code workflows, skills and shared agent docs, plus `ati`, a small installer that copies them into projects.

## ati

One-time setup, which links `ati` into `~/.local/bin`:

```sh
./install.sh --link
```

Run these from the project directory that should get the workflow or skill. That's the directory holding its `.claude/`, which may be a subfolder of the git repo.

| Command | What it does |
|---|---|
| `ati` | help |
| `ati ls` | list available workflows and skills |
| `ati <name>` | copy it into `./.claude/workflows/` or `./.claude/skills/`; if a different version is already there, show a diff and ask before overwriting |
| `ati rm <name>` | remove it; ask first if it was edited locally |
| `ati docs [stack...]` | copy the shared agent docs into `./docs/` and create a starter `AGENTS.md` and `CLAUDE.md` if missing; see [Agent docs](#agent-docs) |
| `ati plugins` | install `ponytail` and `mattpocock-skills` for this project only (`claude plugin install --scope local`, lands in `.claude/settings.local.json`) |
| `ati mcp playwright` | add the Playwright MCP server for this project only, using the Brave flatpak since Chromium isn't installed |
| `ati mcp angular` | add the Angular CLI MCP server (`angular-cli`) for this project only |

`ati` copies files rather than symlinking them, so the result is safe to commit. Edit the workflow here, then re-run `ati <workflow>` in each project to update it.

To add a workflow, create `<name>/<name>.js`; to add a skill, create `<name>/SKILL.md`. `ati ls` picks up both.

## Agent docs

Shared coding rules in `docs/`, one layer per file, each rule in one layer only.

| Stack | Installs, on top of `coding-style.md` and `testing.md` |
|---|---|
| none | nothing more |
| `frontend` / `backend` | `<stack>-coding-style.md` |
| `angular` | `frontend` + `angular` |
| `spring`, `nest` | `backend` + the stack |

Example: `ati docs angular nest`. Run it from the project root.

- Edit shared rules here, then re-run `ati docs <stack...>` in each project; changed docs show a diff and ask first.
- Project-specific rules go in the project's `AGENTS.md`, so the shared docs stay safe to overwrite.
- An existing `AGENTS.md` or `CLAUDE.md` is never changed; `ati` prints the lines to add. So edits to `docs/AGENTS.template.md` only reach new projects.

## Workflows

### implement-tickets

Implements a feature's tickets one at a time on a feature branch, reviews the whole branch, fixes the obvious findings once, then reviews again. Each ticket gets a fresh agent that follows mattpocock's `/implement` skill.

**Needs**
- The `mattpocock-skills` plugin. Setup looks for the `implement` skill in this order: `.claude/skills/` in the project, then `~/.claude/skills/`, then the plugin cache (highest version wins).
- `.scratch/<feature>/spec.md` and `.scratch/<feature>/issues/*` (from `/to-spec` and `/to-tickets`); `concerns.md` is optional.
- Test commands that can be found: put them in `AGENTS.md`/`CLAUDE.md`, or pass them as args. Without them, setup stops instead of guessing.

**Run**: ask Claude to "run the implement-tickets workflow" with args, and watch it with `/workflows`.

| Arg | Default | |
|---|---|---|
| `feature` | required | `.scratch/<feature>` slug |
| `branch` | `feat/<feature>` | created from HEAD if it doesn't exist |
| `base` | worked out | the commit before the first ticket; only needed when setup asks for it |
| `baseBranch` | `origin/HEAD` | used to tell whether the branch already has work on it |
| `typecheck`, `testOne`, `testAll` | found from docs/build files | `testOne` takes a `<test>` placeholder |

**Phases**
1. **Setup**: loads the skill text, snapshots the files that already have uncommitted changes (these are never committed), finds the commands, creates or switches to the branch, pins the base commit, lists open tickets with blockers first, and runs the typecheck and full suite once to record what's already broken. Pre-existing typecheck errors and failing tests don't block the run: they get a warning in the log and come back as `baselineTypeErrors` / `baselineFailures`. Later phases treat them as known (no new failures allowed, no fixing old ones).
2. **Implement**: one agent per ticket, in order. Each one checks the plan first, then follows `/implement` (TDD, tests, a `/code-review` of that ticket with its obvious findings fixed, commit), then marks the ticket done.
3. **Review**: only when every ticket is done. Runs `/code-review` from the base commit to HEAD against the spec. It reports only and changes nothing.
4. **Fix**: one round, fixing only the obvious findings: a requirement that's missing or wrong with a clear spec line, or a breach of a documented rule. It skips judgement calls, scope creep, anything that needs a spec decision, and anything touching many files. Each fix gets its own commit once the typecheck and full suite pass; a fix that breaks them is reverted and marked skipped.
5. **Re-review**: if anything was fixed, `/code-review` runs once more. It reports only and never triggers another fix round, so there's no loop.

Result: `baselineTypeErrors`, `baselineFailures` (also on early stops), `results` (per ticket, with a `review` summary), `review`, `fixes: {fixed: [{finding, commit}], skipped: [{finding, reason}]}`, `finalReview`.

**Stops when**
- the skill is missing, the commands can't be found, or the typecheck/suite can't run at all (`baseline cannot run`; failing tests alone don't stop it)
- the base commit is ambiguous because the branch already has commits ahead of `baseBranch`; re-run with `args.base`
- a ticket returns `plan_flaw` (replan, then re-run; tickets marked done are skipped) or `failed`

It never pushes, and never adds AI attribution to commits.

## Skills

Copied from the `in-progress` folder of mattpocock-skills (v1.2.3) and renamed with a `beta-` prefix.

- **beta-retro**: retrospective on a coding session; suggests changes to the agent's environment. Only runs when you invoke it. Calls `writing-for-agents`, so the plugin needs to be installed.
- **beta-pr**: template for PR bodies (summary visual, before/after evidence, merge danger).

## License

[MIT](LICENSE), except the third-party parts:

- `beta-retro` and `beta-pr`: modified copies from [mattpocock/skills](https://github.com/mattpocock/skills), [MIT](licenses/mattpocock-skills-MIT.txt)
- "The shape of the change" in `beta-pr`: adapted from `show-me` in [humanlayer/humanlayer](https://github.com/humanlayer/humanlayer), [Apache-2.0](licenses/humanlayer-Apache-2.0.txt)
