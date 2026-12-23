# Angular Coding Style

On top of [frontend-coding-style.md](frontend-coding-style.md).

## Baseline

- Zoneless (`provideZonelessChangeDetection`)
- Standalone components, OnPush: the default from Angular 22, so set `ChangeDetectionStrategy.OnPush` explicitly only below v22
- `inject()`, not constructor DI
- `input()`/`output()`, not `@Input`/`@Output`
- Built-in control flow (`@if`, `@for`), not `*ngIf`/`*ngFor`

## State flow

- Stores are NgRx `signalStore` (`withState`, `withComputed`, `withMethods`)
- State changes via `patchState` with updaters from `*.updaters.ts`
- Derived values are `withComputed` in the store, not template expressions
- Store state carries loading and error for each async call
- RxJS only where a stream is the natural fit (debounce, sockets); wrap it in `rxMethod` at the store edge

## Service and store scope

- `providedIn: 'root'`: only stateless services (pure helpers) and truly app-wide state
- Route `providers`: state shared by one feature/page and its children
- Component `providers`: state owned by one component instance
- Stateful is never `providedIn: 'root'` by default; going global needs a stated reason

## Components and templates

- Page components inject the feature store, pass signals down, forward events to store methods
- Presentational components use only `input()`/`output()`; never inject stateful services
- Component class is wiring only: no business `if`s, no HTTP, no subscriptions
- Templates read signals and bind each event to one method call
- No arithmetic, formatting chains, or non-trivial `&&`/`||` in templates; make it a computed
- Template method calls only as event handlers, never to produce values

## Signals and effects

- Derived state is a `computed` (or `linkedSignal` if it must also be writable), never an effect that `set`s a signal
- Effects only push signal state outward (logging, storage, DOM, outputs)
- Create effects in the constructor, not as fields: `constructor() { effect(() => this.#logStatus(this.status())); }`; a field holding an effect looks unused to readers and to ESLint
- Keep the effect body a thin trigger; non-trivial logic lives in a pure function or a public store method, tested directly
- Wrap reads that shouldn't retrigger the effect in `untracked()`; release timers/subscriptions via `onCleanup`

## Forms

- The store owns the form model (reactive `FormGroup`); validation and submit live in the store
- Templates only bind to the store's form

## Folders

- `src/app/features/<feature>/`: `<feature>.routes.ts`, `stores/`, `views/` (page and presentational components), `services/`, `helpers/`
- `src/app/core/`: app-wide services, stores, guards, interceptors, utils
- `src/app/shared/`: reusable UI

## Naming

- `*.store.ts` / `XxxStore`: stateful, scoped
- `*.model.ts`: state and API types
- `*.updaters.ts`: `PartialStateUpdater` functions
- `*.vm.builder.ts`: maps state to a view model
- `*.routes.ts`: feature routes and route providers
- `*.service.ts`: anything else

## Testing

- Effects: change the signal, call `TestBed.tick()`, assert the side effect
- HTTP via `HttpTestingController` (`provideHttpClientTesting`); no hand-written `HttpClient` mocks
- Timers: `vi.useFakeTimers()`
