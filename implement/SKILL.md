---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. A roadmap task ID (e.g. `21.3`) is a ticket in a Solo repo: read its line and acceptance criteria from `docs/ROADMAP.md` (or `ROADMAP.md`). If the reference is ambiguous, ask.

Call the Skill tool with "tdd" at pre-agreed seams. Skip it for test-only or docs tickets.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Once done, run `/simplify` (built in) and fix what it reports. Solo repo: also run `/code-review`. Team repo: skip it, `/ship` reviews. Follow [conventions](../conventions/SKILL.md) for commits.

Follow the repo's Workflow line. Team repo, or Solo work the repo says needs a branch (long unattended or parallel): work on a branch named per [conventions](../conventions/SKILL.md). If you are on the default branch or a `worktree-*` branch, create `feat|fix|chore/<issue-or-task>-<slug>` first, commit to it and end with `Next: /ship` (Team repo) or `Next: push and open a PR` (Solo branch). Solo repo otherwise: commit to `main`, tick the roadmap task and end with `Next: all done`.
