---
name: tdd
description: Test-driven development. Use for test-first work, red-green-refactor or integration tests, or when `implement` calls for it.
---

# Test-Driven Development

TDD is the red → green loop. This skill is the reference that makes that loop produce tests worth keeping: what a good test is, where tests go, the anti-patterns, and the rules of the loop. Every section applies on every cycle: consult them before and during the loop, not after.

Use it where test-first pays: business logic, algorithms, state machines, validation, money or security invariants, and regression bugs. `implement` decides that per behaviour; CRUD, styling and exploratory work don't need it.

When exploring the codebase, read `GLOSSARY.md` (if it exists) so test names and interface vocabulary match the project's domain language, and respect ADRs in `docs/decisions/` for the area you're touching.

## What a good test is

Tests verify behavior through public interfaces, not implementation details. Code can change entirely; tests shouldn't. A good test reads like a specification: "user can checkout with valid cart" tells you exactly what capability exists, and it survives refactors because it doesn't care about internal structure.

See [tests.md](tests.md) for examples, [mocking.md](mocking.md) for mocking guidelines and [testing.md](testing.md) for which level (unit, integration, E2E) to write.

## Seams: where tests go

A **seam** is the public boundary you test at: the interface where you observe behavior without reaching inside. Tests live at seams, never against internals.

**Test only at pre-agreed seams.** Before writing any test, write down the seams under test and confirm them with the user. No test is written at an unconfirmed seam. You can't test everything, so agreeing the seams up front is how testing effort lands on the critical paths and complex logic instead of every edge case.

Seams already count as agreed when the work has acceptance criteria (a ticket's ACs, or criteria the user stated) or the run is unattended (a background session, or no user to ask). Then use the acceptance criteria as the seams and list them in the commit body. Only when there are none and a user is present, ask: "What's the public interface, and which seams should we test?"

When the shape of that interface is itself in question (how deep the module is, where the seam belongs, what the interface should expose), call the Skill tool with "codebase-design" for the vocabulary. It is the shared source of the module, interface, depth, seam, adapter, leverage and locality terms, and it is a reference to consult, not a session to run.

## Anti-patterns

- **Implementation-coupled**: mocks internal collaborators, tests private methods, or verifies through a side channel (querying the database instead of using the interface). The tell: the test breaks when you refactor but behavior hasn't changed.
- **Tautological**: the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`, a snapshot derived by hand the same way, a constant asserted equal to itself), so it passes by construction and can never disagree with the code. Expected values must come from an independent source of truth: a known-good literal, a worked example, the spec.
- **Horizontal slicing**: writing all tests first, then all implementation. Bulk tests verify _imagined_ behavior: you test the _shape_ of things rather than user-facing behavior, the tests go insensitive to real changes, and you commit to test structure before understanding the implementation. Work in **vertical slices** instead: one test → one implementation → repeat, each test a **tracer bullet** that responds to what the last cycle taught you.

## Rules of the loop

- **Red before green.** Write the failing test first, run it on its own and see it fail for the expected reason, then write only enough code to pass it. Never write the test and the fix in the same step. For each AC test written after the code, break the behaviour once, confirm the test fails, then restore it. Don't anticipate future tests or add speculative features.
- **Mutation score, not coverage, is the quality signal.** Optionally run Stryker on the money and date modules (a new dependency: ask first).
- **Risky work (money, auth, data): write the AC tests in a subagent** that sees only the ACs and the public interface, not the implementation.
- **Bug fixes start red.** Reproduce the bug as a failing test, then fix it.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
- **Never weaken an existing test to go green.** A failing old test is evidence; see Test integrity in [conventions](../conventions/references/verify.md).
- **Refactor after green, outside the loop.** Once the slices pass, refactor in the review stage (`/simplify`), never mid-cycle.
