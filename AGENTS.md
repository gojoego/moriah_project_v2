# AGENTS.md

## Project Mission

The Moriah Project is a platform designed to provide a safe, accessible, and supportive community for people affected by suicide loss.

Engineering decisions should prioritize user trust, privacy, accessibility, reliability, and meaningful feature delivery.

## Technology Stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui
- Backend: Node.js, Express, TypeScript
- Database: PostgreSQL hosted on Supabase
- Authentication: Application-managed JWT authentication
- Validation: Zod
- Testing: Jest and Playwright
- Deployment: Vercel and Fly.io
- CI/CD: GitHub Actions
- Observability: Sentry
- Email: Resend

Verify current versions and implementation details against the repository. Do not assume documentation is always current.

## Project Documentation

Consult relevant documentation before making changes:

- `README.md` — Project overview and development setup
- `docs/ARCHITECTURE.md` — System architecture
- `docs/ROADMAP.md` — Development priorities
- `SECURITY.md` — Security and privacy requirements
- `LICENSE` — Ownership and licensing
- `docs/context/` — Project context, implementation decisions, and verification requirements

Read only documentation relevant to the current task and the affected components.

Do not implement roadmap items unless explicitly requested.

When documentation conflicts with the implementation, verify the relevant source code and report the discrepancy.

Update documentation when the requested change affects documented behavior, architecture, requirements, or operational procedures.

## Development Priorities

Prioritize:

1. User-facing features that advance the project's mission.
2. Reliability, privacy, security, and accessibility.
3. Feedback-driven improvements.
4. Maintainability and developer experience.

Prefer incremental feature delivery over speculative architectural improvements.

Address maintenance and security issues proportionally to their demonstrated risk. Critical issues take precedence, but nonblocking improvements should not indefinitely delay feature delivery.

## Engineering Principles

Follow practical principles inspired by *Clean Code* and *The Pragmatic Programmer*.

### Simplicity and Readability

- Prefer simple, explicit, readable solutions over clever implementations.
- Use meaningful names that communicate intent.
- Keep functions and modules focused on clear responsibilities.
- Avoid unnecessary indirection, inheritance, and abstraction.
- Write comments that explain intent, constraints, and non-obvious decisions rather than restating the code.
- Follow existing repository conventions unless there is a demonstrated reason to change them.

### DRY, KISS, and YAGNI

- Avoid duplicating business rules, validation logic, and authoritative knowledge.
- Do not introduce abstractions solely to eliminate minor syntactic duplication.
- Prefer the simplest maintainable solution that satisfies current requirements.
- Do not implement speculative features or extension points.
- Introduce shared abstractions when repeated requirements demonstrate their value.

### Separation of Concerns

- Keep presentation, request handling, business logic, and database access appropriately separated.
- Follow established frontend and backend architectural patterns.
- Keep dependencies between modules explicit and minimize unnecessary coupling.
- Avoid introducing additional architectural layers without a demonstrated need.
- Prefer composition over inheritance when appropriate.

### Type Safety and Contracts

- Use TypeScript types to communicate and enforce application contracts.
- Avoid `any`, unsafe type assertions, and unnecessary suppression of compiler errors.
- Use `unknown` and appropriate type narrowing for untrusted values.
- Validate external input at application boundaries.
- Use existing Zod schemas and validation patterns.
- Maintain appropriate database constraints for data integrity.
- Handle expected failure conditions explicitly.
- Fail early when required configuration or invariants are invalid.

### Pragmatic Refactoring

- Refactor when necessary to implement the requested change safely and maintainably.
- Make small, reversible improvements within the affected scope.
- Preserve existing behavior unless a behavior change is explicitly requested.
- Do not rewrite working code solely to satisfy stylistic preferences.
- Avoid premature optimization.
- Use evidence and measurements when addressing performance concerns.
- Prefer working, understandable software over theoretical architectural perfection.

## Development Efficiency and Scope Control

Development time, AI usage, infrastructure costs, and maintenance effort are limited resources.

### Scope

- Implement only the requested feature, fix, or improvement.
- Define clear acceptance criteria before substantial implementation.
- Reuse existing components, utilities, services, middleware, and dependencies.
- Avoid unrelated refactoring, dependency upgrades, security audits, and infrastructure changes.
- Record unrelated findings as follow-up recommendations.
- Request approval before materially expanding scope.

### Execution

- Inspect relevant files before making changes.
- Avoid repeatedly reading unchanged files and documentation.
- Reuse established context and verification evidence when it remains valid.
- Avoid redundant planning, analysis, and verification.
- Keep intermediate reports concise.
- Make reasonable implementation decisions within the agreed scope.
- Ask questions when missing requirements materially affect correctness, privacy, architecture, or user experience.
- After two unsuccessful focused repair attempts for the same problem, report the blocker rather than continuing an open-ended repair loop.

### Dependencies and Cost

- Prefer existing dependencies and platform capabilities.
- Consider native language or framework functionality before introducing another dependency.
- Evaluate new dependencies for maintenance, security, compatibility, and operational cost.
- Request approval before introducing new dependencies or paid infrastructure.
- Respect existing hosting and service budget constraints.
- Avoid unnecessary external API calls, background jobs, and infrastructure complexity.

## Development Workflow

Define the intended outcome, inspect the affected code, and verify the change with the repository’s tests and tools. Keep the effort proportional to the risk.

### Risk-Based Development

Apply development and verification effort proportionally to the risk of the change.

**Lightweight changes**

Examples: styling, documentation, copy changes, and isolated UI improvements.

- Keep planning concise.
- Inspect affected files and required context.
- Perform focused verification.

**Standard changes**

Examples: new features, REST endpoints, reusable components, and business logic.

- Define acceptance criteria.
- Review relevant architecture and implementation context.
- Add targeted automated tests.
- Complete required repository verification.

**High-assurance changes**

Examples: authentication, authorization, database migrations, sensitive data handling, security controls, and production infrastructure.

- Identify relevant risks and failure modes.
- Capture baseline evidence where applicable.
- Verify security and data integrity requirements.
- Include appropriate integration and regression tests.
- Document deployment and rollback considerations when applicable.

For mixed-risk tasks, apply higher-assurance verification to affected high-risk components rather than expanding unrelated portions of the task.

Required repository checks and CI gates apply at every risk level.

### Context Management

- Use `docs/context/INDEX.md` to identify relevant component records.
- Include the shared Verification document when applicable.
- Maintain required project context records.
- Capture relevant baseline evidence before implementing fixes.
- Reuse existing valid context and verification evidence.
- Keep context updates focused on the requested change.

### Workflow Integrity

- Run `npm run typecheck:isolated`, `npm run lint`, `npm test`, and `npm run build:isolated` from the repository root for final verification. See `docs/context/verification.md` for prerequisites and additional checks.
- Do not fabricate verification evidence.
- Do not bypass required checks.
- For bug fixes, demonstrate the failing behavior before the fix and verify the regression test passes afterward. Report any limits on reproduction.
- Do not repeatedly restart workflows or rerun unchanged verification without a specific reason.
- Report workflow blockers and distinguish completed work from unverified work.

## Frontend Development

- Follow existing Next.js App Router conventions.
- Prefer Server Components where client-side interactivity is unnecessary.
- Introduce Client Components only when required.
- Reuse existing UI components, typography, colors, and design patterns.
- Preserve responsive layouts and mobile usability.
- Handle loading, empty, success, and error states where applicable.
- Use accessible semantic HTML, labels, keyboard navigation, and focus management.
- Avoid unnecessary client-side state, effects, and network requests.
- Preserve existing authentication and protected-route conventions.
- Do not expose sensitive information through client-side configuration.

## Backend Development

- Follow established Express route, controller, service, and database query conventions.
- Keep HTTP request handling separate from business logic and persistence.
- Validate request data at the appropriate boundaries.
- Use parameterized SQL queries.
- Derive authenticated identity from verified server-side authentication, not client-supplied identifiers.
- Enforce authorization on the backend.
- Use appropriate HTTP status codes and consistent response structures.
- Return safe, actionable error messages without exposing internal implementation details.
- Apply existing rate-limiting and abuse-prevention patterns where appropriate.
- Avoid returning unnecessary or sensitive data.

## Database Development

- Manage schema changes through version-controlled migrations.
- Use appropriate primary keys, foreign keys, constraints, and indexes.
- Preserve data integrity and explicitly consider deletion behavior.
- Follow existing RLS and least-privilege database access conventions.
- Grant only the permissions required by the application.
- Preserve existing restricted database roles and security boundaries.
- Consider migration compatibility with deployed application versions.
- Test migrations locally before production deployment.
- Document required migration ordering and rollback considerations.
- Do not modify production databases without explicit approval.

## Security and Privacy

The Moriah Project handles potentially sensitive personal information and remembrance content.

- Follow `SECURITY.md` and applicable project security requirements.
- Apply least privilege and deny access by default.
- Never rely solely on frontend authorization.
- Never commit credentials, secrets, tokens, or private configuration.
- Do not log passwords, authentication tokens, private remembrance content, feedback messages, or unnecessary personal information.
- Preserve existing telemetry privacy protections.
- Collect only information necessary for the requested functionality.
- Respect account deletion and content retention requirements.
- Use synthetic data for development, testing, and verification.
- Do not access or transmit real user data without explicit authorization.
- Treat user-generated content and external input as untrusted.
- Address demonstrated security and privacy risks introduced by the current change.
- Report unrelated security findings without initiating an unsolicited comprehensive audit.

## Community Safety and Accessibility

- Use respectful, compassionate, and nonjudgmental language.
- Preserve the dignity and privacy of users and the people they remember.
- Avoid presenting the platform as a substitute for professional mental health care or emergency services.
- Clearly communicate the limitations of support and feedback channels.
- Consider abuse prevention when implementing community interaction features.
- Preserve moderation, reporting, and content visibility boundaries.
- Follow accessible design practices and applicable WCAG guidance.
- Avoid manipulative engagement patterns and unnecessary notifications.

## Testing and Verification

Testing should provide meaningful confidence in the requested change.

- Follow existing Jest, Playwright, and repository verification conventions.
- Test observable behavior rather than unnecessary implementation details.
- Add regression tests for confirmed defects when practical.
- Cover relevant successful, invalid, unauthorized, and failure scenarios.
- Use integration tests when behavior depends on database constraints, permissions, transactions, or external boundaries.
- Mock external services appropriately.
- Use synthetic fixtures and disposable test environments.
- Run targeted tests during implementation.
- Consolidate broader required checks into a final verification pass where practical.
- Run required lint, type checking, build, and automated test checks.
- Do not weaken tests or skip required checks merely to obtain a passing result.
- Distinguish confirmed failures, intermittent failures, and unverified behavior.
- Report actual verification results and remaining limitations.

## Code Review

Evaluate automated and human review findings based on evidence, severity, correctness, and relevance.

Prioritize findings involving:

- Functional defects.
- Security vulnerabilities.
- Privacy violations.
- Data loss or corruption.
- Authentication or authorization failures.
- Accessibility regressions.
- Broken tests or deployment failures.

Defer nonblocking findings involving:

- Stylistic preferences.
- Speculative architectural improvements.
- Premature performance optimization.
- Unrelated refactoring.
- Hypothetical problems without sufficient supporting evidence.

Do not automatically implement every automated review suggestion.

Verify findings against the implementation before making changes. Document meaningful deferred improvements.

## Git and Deployment

- Work on the appropriate feature or fix branch.
- Inspect the working tree before making changes.
- Preserve existing user changes.
- Keep changes focused and reviewable.
- Use logical, atomic commits with descriptive messages.
- Avoid mixing unrelated features and refactors in the same commit.
- Create local commits when authorized by the task.
- Do not commit directly to `main` without explicit approval.
- Do not push, merge, deploy, or apply production migrations without explicit approval.
- Document required deployment ordering and configuration changes.
- Do not claim production verification unless it was actually performed.

## Documentation and Knowledge Transfer

- Keep documentation accurate, concise, and relevant.
- Document important architectural decisions and their rationale.
- Explain non-obvious implementation tradeoffs.
- Avoid duplicating information across multiple documents unnecessarily.
- Update relevant project context records.
- When requested, explain implementation details in a way that supports the developer's learning.
- Distinguish existing behavior, newly implemented behavior, assumptions, and proposed improvements.

## Definition of Done

A task is complete when:

- The requested acceptance criteria are satisfied.
- Relevant automated tests and required verification checks pass.
- Applicable security, privacy, accessibility, and data integrity requirements are satisfied.
- Necessary documentation and project context records are updated.
- Changes are focused, maintainable, and reviewable.
- Remaining limitations, blockers, and deployment requirements are documented.

The final report should include:

1. Implemented functionality.
2. Important implementation decisions.
3. Relevant verification results.
4. Local commits, if created.
5. Remaining blockers or limitations.
6. Required deployment or follow-up actions.

Stop when the requested work is complete. Do not continue searching for unrelated improvements.