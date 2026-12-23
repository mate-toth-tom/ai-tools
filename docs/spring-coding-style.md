# Spring Coding Style

On top of [backend-coding-style.md](backend-coding-style.md).

Older code may predate these rules; apply them to new and touched code.

- Constructor injection into `final` fields via Lombok `@RequiredArgsConstructor`; no field `@Autowired`
- Group settings in `@ConfigurationProperties` classes, not scattered `@Value`
- DTOs are records; Lombok accessors and builders only on entities
- `@Valid` on every `@RequestBody`
- `@Transactional` on service methods, not controllers or repositories
- Throw one application exception type carrying an error code; map it to HTTP in one `@RestControllerAdvice`
- Inject a `Clock` bean: `Instant.now(clock)`, never a bare `.now()`
- Log with `@Slf4j`, passing the exception as the last argument; no `System.out` or `printStackTrace`

## Testing

- Default to plain JUnit + Mockito, no Spring context
- Mock external collaborators (database, devices, remote APIs); keep real in-memory state real
- Start a Spring context (`@WebMvcTest`, `@SpringBootTest`) only to test the wiring itself: routing, validation, security, config
- Time: `Clock.fixed(...)`
