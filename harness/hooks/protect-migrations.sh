#!/usr/bin/env bash
# PreToolUse hook for Edit|Write|MultiEdit. Denies edits to a migration file that is already committed. New (untracked) migrations pass.
# Reads the hook JSON on stdin (needs `jq` and `git`; without jq the hook stays silent).
set -uo pipefail
path=$(jq -r '.tool_input.file_path // empty' 2>/dev/null)
[ -n "$path" ] && [ -f "$path" ] || exit 0
case "$path" in
  */migrations/*|*/drizzle/*|*/db/migrate/*) ;;
  *) exit 0 ;;
esac
git -C "$(dirname "$path")" ls-files --error-unmatch -- "$path" >/dev/null 2>&1 || exit 0
jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "Committed migration. Never edit an applied migration, write a new one instead (data-modeling). If it was never applied anywhere, ask the user to edit it."}}'
