# Backend Coding Style

- Controllers: route, validate, call one service or handler; no logic
- Validate request DTOs at the controller boundary
- Never return persistence entities from an API; map to a response type
- A use case with multiple writes runs in one transaction
- Inject the clock and random source
- Errors map to HTTP responses in one place
- Never log secrets or tokens
