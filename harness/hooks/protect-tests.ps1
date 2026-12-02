# PreToolUse hook for Edit|Write|MultiEdit. Asks before an existing test file is changed. New test files pass.
# Reads the hook JSON on stdin.
$in = [Console]::In.ReadToEnd() | ConvertFrom-Json
$path = $in.tool_input.file_path
if (-not $path -or -not (Test-Path -LiteralPath $path -PathType Leaf)) { exit 0 }
$p = $path -replace '\\', '/'
if ($p -cnotmatch '(\.test\.|\.spec\.|Tests/|(^|/)tests/|(^|/)e2e/)') { exit 0 }
@{ hookSpecificOutput = @{
    hookEventName            = 'PreToolUse'
    permissionDecision       = 'ask'
    permissionDecisionReason = "Existing test file. Changing, skipping or deleting a test needs the user's OK (conventions, Test integrity)."
} } | ConvertTo-Json -Compress
