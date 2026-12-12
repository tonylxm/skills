# Workflow

Summary: no runner and no flow skills. Each skill ends with `Next: <step>`, you stay the conductor, and parallel tickets run as background sessions. Built-ins do the rest.

## Chains
| Scenario | Chain |
|---|---|
| Solo feature (roadmap task has acceptance criteria) | `implement <task>` → `/simplify` → `/code-review` → commit to `main`. `grill-me` and `to-spec` (written to `docs/specs/`) only when the task is vague or large |
| Team feature | `grill-me` → `to-spec` → `to-tickets` → `implement #N` per ticket (one background session each, max 3 worktrees) → `/simplify` → `/ship` |
| Bug | `diagnosing-bugs` → `/ship` |
| New client site | `grill-me` → `stack-defaults` → `project-starter` → Impeccable (`init`, `document`) → build → Impeccable `polish` and `audit` → `seo` → `browser-e2e` → `/ship` |
| UI exploration | `prototype` (or Impeccable `generate`) → Impeccable `critique` → pick → `browser-e2e` → `/ship` |
| Tiny tweak | Edit, `/ship`. No skill fires |
| Small, low-risk feature (no auth, money, data, migrations) | `/ship` only. Its built-in review covers it. Risky areas use the Feature chain |
| Mechanical change across many files | `/batch` |
| Recurring check | `/loop` or `/schedule` |

`/ship` commits, pushes, opens a PR if none exists, reviews it and watches it until merged. Use it in Team repos. Solo repos commit to `main` with no PR: say "commit and push" instead.

`/ship` already reviews, so normal changes skip `/code-review` (risky ones: see Review and ship below). It asks for approval to commit, push and open the PR: wait for the card to render, then click Allow. Observed: when the card was answered too early or the laptop slept, it ran review-only and pushed nothing. Each run starts at review again, so answer any question it asked before typing `/ship` again.

A big mid-feature decision (schema, auth): `/advisor opus` from a Sonnet session.

## Roadmap
One `docs/ROADMAP.md` per project (template: [project-starter/templates/ROADMAP.md](../project-starter/templates/ROADMAP.md)). Solo: each line is a task with an ID and acceptance criteria, and it is the ticket. Team: each line is an outcome linked to an issue, and `to-spec` and `to-tickets` consume "Next" items, and `retro` proposes the tidy-up of "Done".

## Models
| Work | Model |
|---|---|
| Search, log triage, simple edits | Haiku (`scout` agent) |
| Build and review | Sonnet (subagent default) |
| Planning, design, hard debugging, final review | Opus (`reviewer` agent, or `/advisor`) |

### Review and ship
| Change | `/code-review` | `/ship` |
|---|---|---|
| Normal | Solo only, Sonnet, default effort (Team: `/ship` reviews) | Sonnet |
| Risky (auth, money, data, migrations) | Sonnet, `high`, then `reviewer` agent (Opus) | Sonnet |

`max` and `ultra` only on explicit request (costly, many subagents). `/ship` is mostly git and CI watching, so it doesn't need Opus.

## Goals and where they are covered
| Goal | Covered by |
|---|---|
| Visible parallel progress | Background sessions and the sidebar, `/tasks` |
| Done alerts | The desktop app's own notifications (hooks in [harness/](../harness/README.md) are for terminal sessions only) |
| History and changelog | Conventional Commits with the skill as scope, `git log -- <skill>`, release notes on tags |
| Concise output | `lean` output style |
| Prototyping | `prototype`, Impeccable `live` and `generate`, the browser pane |
| Self-improving | `retro` → `conventions` (Napkin on trial) |
| No overlap | One skill per job; reviews stay with the built-ins |

## Not covered
Nothing starts `ready` issues unattended (v1's runner did). Add a `/schedule` task for it only when you miss it.
