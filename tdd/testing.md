# Testing levels

Integration-heavy, a few unit tests for pure logic, 1-3 Playwright journeys. Nothing else. Which behaviours get test-first is decided by `implement`; the done checks are in [conventions](../conventions/references/verify.md). Stack picks live in [stack-defaults/tech-stack.md](../stack-defaults/tech-stack.md); this page says what to write at each level.

## Which level

| Level | Use for | Effort | Example |
|---|---|---|---|
| Unit | Pure logic with real branching: pricing, date rules, validation, parsing | ~20% | `calculateQuote()` returns 15 for these items |
| Integration | Anything touching the DB, auth, RLS, webhooks, API routes. Real Postgres, mock only Stripe/Resend | ~60% | POST `/api/orders` as user A, user B can't read it |
| Component (RTL) | Only components with real logic (validation, conditional states) | ~10% | Form shows an error on invalid email |
| E2E (Playwright) | The 1-3 journeys that cost the client money if broken | ~10% | Contact form to confirmation. Sign in, pay, see receipt |

Integration is the layer that earns its keep: it catches the bugs that actually ship (bad query, missing RLS policy, broken webhook) and survives refactors.

## By project

| Project | Do | Skip |
|---|---|---|
| Marketing site (Astro) | Build passes, phone-width smoke, contact form journey, seo launch checks | Unit and component tests |
| App with auth/DB | Integration on auth, RLS, business rules. 1-3 journeys | Testing every component |
| Payments | Webhook signature and idempotency (a replayed event doesn't fulfill twice), Stripe test mode, one checkout journey | Mocking your own payment code |

Short job (under a week): build, smoke, contact form journey only. Anything with a security boundary (RLS, roles) always gets integration tests, whatever the budget.

## Rules

- Agree the seams before writing any test (see [SKILL.md](SKILL.md)).
- Every bug fix starts with a failing regression test.
- Test what must not break: business rules, authorization, money. Not layout, copy or glue.
- No coverage targets, no snapshot tests. [browser-e2e](../browser-e2e/SKILL.md) covers how it looks; Playwright conventions are in [browser-e2e/e2e.md](../browser-e2e/e2e.md).
- Mock only at system boundaries ([mocking.md](mocking.md)).

## Not worth a test
- UI decisions (layout, copy, styling)
- Duplicates of a test at another level
- Mirrors of the code (the test restates the implementation)
- Internal-call checks ("X was called with Y" on your own code)
- Whole-structure equality (assert the fields that matter)
- Framework wiring (that the router or ORM works)
- Config values
- Timing-dependent tests (sleeps, wall-clock races)

A bug-repro test is kept only if it isn't on this list. Existing tests that are on it are listed as cleanup candidates, never deleted without asking.

## Always tested
- Contracts (API shapes, public interfaces)
- Invariants
- Auth and ownership
- Money
- External calls that are the outcome (webhook sent, email queued)
- Areas with past escaped bugs
