# Coding Style

- Small functions that do one thing; split on unrelated concerns, not length ("needs 'and' to describe" is a hint)
- Complex or sequential logic (parsing, state machines, business rules) may stay long; don't fragment it to hit a size target
- Optimize for top-to-bottom readability; shorter-but-cryptic is a regression
- YAGNI: build for the current requirement; no config, layers, or generic interfaces for hypothetical needs
- Duplicate once; extract on the second real reuse, and only if both change for the same reason
- Code bigger than the task needs → cut abstraction, boilerplate, duplication; never compress logic into denser lines
- Delete dead code; no commented-out code
- Names say what it is/does, clear without reading the implementation; avoid `data`, `handleThing`, `process`
- No magic numbers; name constants
- No boolean flags on public methods where the call reads as `send(x, true)`; use separate methods or an enum
- Fail loudly and early: no swallowed errors, silent fallbacks, or catch-and-continue; surface problems, don't work around them
- Validate inputs at the program's edges: API requests, argv, env vars, external responses
