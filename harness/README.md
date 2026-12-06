# Harness

Summary: Claude Code config that belongs with the skills: model-routed subagents, done alerts, a lean output style. Versioned here, wired into `~/.claude` at cutover (nothing is wired yet).

| File | Purpose |
|---|---|
| [agents/scout.md](agents/scout.md) | Haiku, read-only search and log triage |
| [agents/reviewer.md](agents/reviewer.md) | Opus, fresh-context review of a diff |
| [output-styles/lean.md](output-styles/lean.md) | Answer first, no filler, ends with `Next:` |
| [hooks/notify.sh](hooks/notify.sh) | macOS alert on Stop and Notification (needs `jq`). Not wired: the desktop app already notifies, and `osascript` alerts are labelled Script Editor. Use it for terminal sessions only |
| [hooks/protect-tests.sh](hooks/protect-tests.sh), [.ps1](hooks/protect-tests.ps1) | `PreToolUse` on `Edit\|Write\|MultiEdit`: returns `ask` when the target already exists and matches a test path (`*.test.*`, `*.spec.*`, `*Tests/**`, `tests/**`, `e2e/**`). New test files pass. Needs `jq` (bash) or `pwsh`. Edits made through the shell (`sed -i`, `>`, `rm`) bypass it, so the CI guard is the backstop. Wire it in every session, unlike `notify.sh`. On Windows use `pwsh -NoProfile -File <path>/protect-tests.ps1` as the command |
| [hooks/protect-migrations.sh](hooks/protect-migrations.sh) | `PreToolUse` on `Edit\|Write\|MultiEdit`: returns `deny` when the target is a git-tracked file under `migrations/`, `drizzle/` or `db/migrate/`. Untracked (new) migrations pass. Needs `jq` and `git`. Bash only (no `.ps1` yet). Edits via the shell bypass it. Wire it in every session |
| [ci/test-diff-guard.sh](ci/test-diff-guard.sh) | CI backstop for the hook, see Test-diff guard below |
| [map/build.mjs](map/build.mjs) | `node harness/map/build.mjs` writes `~/.claude/aios-map.html`: a local map of your instructions, skills (with who calls whom), rules, agents and hooks, connectors, plugins and memory, rebuilt from disk each run. Flags: `--offline` (skip `claude mcp list` and icon fetching), `--no-open`, `--out <file>`. It refuses to write inside this repo because the page holds personal data and the repo is public. Edges count only relative links and backticked skill names |
| [hooks/settings-snippet.json](hooks/settings-snippet.json) | Hooks and `outputStyle` to merge into `~/.claude/settings.json` |

## Model routing
| Work | Model | How |
|---|---|---|
| Search, log triage | Haiku | `scout` agent |
| Build, review | Sonnet | Subagent default (`CLAUDE_CODE_SUBAGENT_MODEL=sonnet`, already the setup). Built-in Explore and Plan ignore it |
| Final review, plans | Opus | `reviewer` agent |
| Big decisions | Opus | `/advisor opus` (advisor must rank at or above the main model, so it cannot be Haiku) |

## Wire in (needs approval, changes every session)
1. Link the agents and style: `ln -s` each file from `~/.claude/agents/` and `~/.claude/output-styles/`. Link files, not the directories: symlinked directories are undocumented.
2. Merge `outputStyle` from `settings-snippet.json` into `~/.claude/settings.json`, and the `hooks` block only for terminal sessions. Restart so the output style loads.
3. Update `~/.claude/CLAUDE.md`: point comment rules at `conventions`, fix the dead `code-floor.md` link, drop the UI line that names `frontend-design`.
4. Merge `v2` into local `main`, then run the dry run before pushing `main`. Rollback is the `v1` tag.
5. Impeccable is installed as a user-level plugin, disabled globally and enabled per UI project (commands in the README). Remove the "lives on branch `v2`" line from `AGENTS.md`.
6. Check how subagents are set to Sonnet today (`jq '.env' ~/.claude/settings.json`) before relying on `CLAUDE_CODE_SUBAGENT_MODEL`.
7. Alerts: a Stop alert, an `idle_prompt` alert and the desktop app's own give 2 or 3 per turn. Drop `idle_prompt` or Stop after the dry run.

## Test-diff guard
`ci/test-diff-guard.sh [base-ref]` compares the PR with its base (default `origin/main`) and flags deleted test files, removed test cases, added skip/only, and changed or removed assertions in existing tests. New test files pass. It fails unless the PR has the `test-change-approved` label or that marker in its body. Heuristic and regex-based: a renamed test file or a reworded assertion also trips it, which is the point.

```yaml
- uses: actions/checkout@v7
  with: { fetch-depth: 0 }
- run: bash path/to/test-diff-guard.sh origin/${{ github.base_ref }}
  env:
    PR_LABELS: ${{ join(github.event.pull_request.labels.*.name, ',') }}
    PR_BODY: ${{ github.event.pull_request.body }}
```

Re-run the job after adding the label (the `labeled` PR event also works as a trigger).

## Parallel runs
`claude --bg "<prompt>" --name <ticket>` (or `/bg`, `/fork`) starts a background session. `claude agents` shows them all, `claude logs <name>` tails one, `--worktree` gives each its own branch. The hooks alert you when each one finishes.

Source for the schemas above: code.claude.com docs (sub-agents, hooks, output-styles, advisor, agent-view), checked 2026-11-28. Phone push (ntfy) is not set up; it needs a new service.
