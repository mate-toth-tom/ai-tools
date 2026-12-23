# Agent Instructions

<What this project is, for whom, and its stack, in one or two sentences.>

- Layout: <where the main parts live>
- Commands: <the non-obvious ones, and what must pass before committing>

## Docs

{{DOC_LINKS}}

## Comments

Default is **no comment**. Write one only when it carries information the code cannot:

- **Why**, never what: a non-obvious reason, tradeoff, or constraint.
- A workaround, with the thing being worked around named.
- An invariant or unit that isn't visible at the call site (`ms`, `caller holds the lock`).
- A `shortcut:` marker naming a deliberate shortcut's ceiling.

Never write: a comment restating the line below it, section-header banners (`// --- helpers ---`), docstrings for self-evident functions, `// TODO` without an owner or issue, or a comment on a type whose field names already say it.

If a comment is needed to explain _what_ the code does, rename things instead.

## Guardrails

- No global installs; tooling is local to the project
- Never print secrets or tokens

## Workflow

- Fix bugs and review findings at the root cause with the smallest change; if that needs a redesign, propose it first
- Never push without explicit permission

## Commits

- Conventional Commits: `<type>(<scope>): <subject>`; type = feat|fix|docs|style|refactor|test|chore|perf
- Subject: imperative, ≤50 chars, no period
- Body only for complex changes: what/why, 72-char lines, reference issues
- Atomic: one logical change per commit
- No `Co-Authored-By` or AI attribution
