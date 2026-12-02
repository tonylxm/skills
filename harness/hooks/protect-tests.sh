#!/usr/bin/env bash
# PreToolUse hook for Edit|Write|MultiEdit. Asks before an existing test file is changed. New test files pass.
# Reads the hook JSON on stdin (needs `jq`; without it the hook stays silent).
set -uo pipefail
path=$(jq -r '.tool_input.file_path // empty' 2>/dev/null)
[ -n "$path" ] && [ -f "$path" ] || exit 0
case "$path" in
  *.test.*|*.spec.*|*Tests/*|tests/*|*/tests/*|e2e/*|*/e2e/*) ;;
  *) exit 0 ;;
esac
jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "Existing test file. Changing, skipping or deleting a test needs the user'\''s OK (conventions, Test integrity)."}}'
