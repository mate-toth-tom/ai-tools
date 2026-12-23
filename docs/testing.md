# Testing

- A fix is unverified until you can name the test that fails without it
- One behaviour per test
- Test edge cases and error paths
- Test names state the behaviour: `refunds the stake when the match is voided`
- Deterministic: no real wall-clock or randomness; inject or fake the clock and random source
- Test through a module's interface, not its internals
- Pass fakes in through constructors or factories; no module mocking (`vi.mock`, `mock.module`)
