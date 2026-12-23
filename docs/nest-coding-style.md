# Nest Coding Style

On top of [backend-coding-style.md](backend-coding-style.md).

## Vertical slices

- `src/<feature>/` holds `<feature>.module.ts`, a thin `<feature>.controller.ts`, and one file per use case: `<use-case>.handler.ts` (writes) or `<use-case>.query.ts` (reads), each with its `.dto.ts` and `.spec.ts`
- Handlers are plain `@Injectable()` classes with one `execute()` method called directly by the controller; no `@nestjs/cqrs` bus
- Handlers never call other handlers or another feature's internals
- Shared business rules are pure functions in `src/domain/`

## Data

- Prisma used directly in handlers and queries; no repository layer
- Queries select straight into the response shape
- Multiple writes run in one `$transaction`

## Testing

- `src/domain/` pure functions: thorough unit tests
- Handlers and queries: API e2e tests against a real test database
- Mock Prisma (`mockDeep<PrismaClient>()` from `vitest-mock-extended`) only to unit-test non-trivial branching in a handler
