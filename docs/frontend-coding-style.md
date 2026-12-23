# Frontend Coding Style

- UI = f(state): state and logic live outside components; components render it and send back only intents
- Page components wire state to their children; presentational components take inputs and emit events, with no domain logic
- Purely visual state (dropdown open, selected tab, hover) may stay local to the component
- Derive values from state; don't store and sync them
- Every async read and write has a visible loading and error state
- `shared/` only for code with 2+ real users

## Testing

- Test state and logic directly; that's where the behaviour is
- Presentational components: only non-trivial template behaviour
- Page components: no tests
