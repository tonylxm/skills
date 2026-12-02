#!/usr/bin/env bash
# CI guard: fails when a PR deletes or weakens existing tests, unless approved.
# Usage: test-diff-guard.sh [base-ref]   (default origin/main; checkout needs fetch-depth: 0)
# Approval: PR_LABELS or PR_BODY contains "test-change-approved".
set -uo pipefail

base=${1:-origin/main}
git rev-parse --verify -q "$base" >/dev/null || { echo "base ref not found: $base"; exit 2; }

is_test() { case "$1" in *.test.*|*.spec.*|*Tests/*|tests/*|*/tests/*|e2e/*|*/e2e/*) return 0 ;; esac; return 1; }
case_re='^[[:space:]]*(it|test|describe)(\.[a-z]+)?\(|^[[:space:]]*func test|@Test'
skip_re='\.(skip|only|fixme|todo)[^a-zA-Z]|(^|[^a-zA-Z.])(xit|xtest|xdescribe|fit|fdescribe)\(|@Disabled|XCTSkip'
assert_re='expect\(|assert|XCTAssert|\.to(Be|Equal|StrictEqual|Match|Contain|Have)'

found=""
while IFS=$'\t' read -r status path; do
  is_test "$path" || continue
  if [ "$status" = "D" ]; then found="${found}deleted test file: $path"$'\n'; continue; fi
  [ "$status" = "M" ] || continue
  diff=$(git diff -U0 "$base"...HEAD -- "$path" | grep -E '^[-+]' | grep -vE '^(---|\+\+\+)')
  removed=$(printf '%s\n' "$diff" | grep -E '^-' | sed 's/^.//')
  added=$(printf '%s\n' "$diff" | grep -E '^\+' | sed 's/^.//')
  rc=$(printf '%s\n' "$removed" | grep -cE "$case_re"); ac=$(printf '%s\n' "$added" | grep -cE "$case_re")
  [ "$rc" -gt "$ac" ] && found="${found}removed test cases in $path ($rc removed, $ac added)"$'\n'
  printf '%s\n' "$added" | grep -qE "$skip_re" && found="${found}added skip/only in $path"$'\n'
  printf '%s\n' "$removed" | grep -qE "$assert_re" && found="${found}changed or removed assertion in $path"$'\n'
done < <(git diff --name-status --no-renames "$base"...HEAD)

[ -z "$found" ] && { echo "test-diff guard: no test weakening found"; exit 0; }
printf '%s' "$found"
if printf '%s\n%s' "${PR_LABELS:-}" "${PR_BODY:-}" | grep -q 'test-change-approved'; then
  echo "test-diff guard: approved (test-change-approved)"; exit 0
fi
echo "test-diff guard: failed. Add the test-change-approved label (or marker in the PR body) once the user has approved."
exit 1
