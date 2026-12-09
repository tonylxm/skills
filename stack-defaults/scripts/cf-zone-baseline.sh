#!/usr/bin/env bash
# Cloudflare zone baseline for a site on a Workers custom domain: Always Use HTTPS, www -> apex 301, DMARC.
# Idempotent: each step checks first and only creates what is missing. Never deletes or replaces anything.
#
# Usage: CLOUDFLARE_ZONE_TOKEN=... cf-zone-baseline.sh example.com [--dry-run]
# Token (My Profile > API Tokens > Custom token), scoped to the zones it should touch:
#   Zone > Zone Settings > Edit, Zone > DNS > Edit, Zone > Single Redirect > Edit, Zone > Zone > Read
# Kept separate from the CI deploy token, which only needs Workers access.
set -euo pipefail

domain="${1:?usage: cf-zone-baseline.sh <apex-domain> [--dry-run]}"
dry_run=false
[[ "${2:-}" == "--dry-run" ]] && dry_run=true
token="${CLOUDFLARE_ZONE_TOKEN:?set CLOUDFLARE_ZONE_TOKEN (see header for permissions)}"
api="https://api.cloudflare.com/client/v4"
phase="http_request_dynamic_redirect"
rule_ref="www_to_apex"

command -v jq >/dev/null || { echo "jq is required (brew install jq)" >&2; exit 1; }

cf() { # method path [json-body]; prints the response, exits on API errors
  local method="$1" path="$2" body="${3:-}" res
  res=$(curl -sS -X "$method" "$api$path" -H "Authorization: Bearer $token" -H "Content-Type: application/json" ${body:+--data "$body"})
  if [[ "$(jq -r '.success' <<<"$res")" != "true" ]]; then
    echo "API error on $method $path: $(jq -c '.errors' <<<"$res")" >&2
    return 1
  fi
  echo "$res"
}
do_or_say() { # description, then the command to run unless --dry-run
  local what="$1"; shift
  if $dry_run; then echo "  would: $what"; else "$@" >/dev/null && echo "  done: $what"; fi
}

zone_id=$(cf GET "/zones?name=$domain" | jq -r '.result[0].id // empty')
[[ -n "$zone_id" ]] || { echo "Zone $domain not found for this token" >&2; exit 1; }
echo "$domain (zone $zone_id)$($dry_run && echo ', dry run')"

# 1. Always Use HTTPS. Without it, http:// serves the page unencrypted (seen on Workers custom domains).
if [[ "$(cf GET "/zones/$zone_id/settings/always_use_https" | jq -r '.result.value')" == "on" ]]; then
  echo "  ok: Always Use HTTPS is on"
else
  do_or_say "turn on Always Use HTTPS" cf PATCH "/zones/$zone_id/settings/always_use_https" '{"value":"on"}'
fi

# 2. www record. Its content is never reached: it only exists so Cloudflare's proxy receives www requests for the redirect.
if [[ "$(cf GET "/zones/$zone_id/dns_records?name=www.$domain" | jq '.result | length')" -gt 0 ]]; then
  echo "  ok: www.$domain has a DNS record (not changed; it must be proxied for the redirect to work)"
else
  do_or_say "add proxied AAAA www -> 100::" cf POST "/zones/$zone_id/dns_records" \
    "$(jq -nc --arg n "www.$domain" '{type:"AAAA",name:$n,content:"100::",proxied:true,ttl:1,comment:"Placeholder for the www to apex redirect"}')"
fi

# 3. www -> apex redirect, as a Single Redirect rule. Adds one rule; other redirect rules in the zone are kept.
rule=$(jq -nc --arg host "www.$domain" --arg target "https://$domain" --arg ref "$rule_ref" '{
  ref: $ref, description: "Redirect www to apex", action: "redirect", enabled: true,
  expression: "(http.host eq \"\($host)\")",
  action_parameters: { from_value: { status_code: 301, preserve_query_string: true,
    target_url: { expression: "concat(\"\($target)\", http.request.uri.path)" } } } }')
entry=$(curl -sS "$api/zones/$zone_id/rulesets/phases/$phase/entrypoint" -H "Authorization: Bearer $token")
if [[ "$(jq -r '.success' <<<"$entry")" == "true" ]]; then
  ruleset_id=$(jq -r '.result.id' <<<"$entry")
  if jq -e --arg ref "$rule_ref" --arg host "www.$domain" \
    '.result.rules // [] | any(.ref == $ref or (.expression | contains($host)))' <<<"$entry" >/dev/null; then
    echo "  ok: a www redirect rule exists"
  else
    do_or_say "add www -> apex 301 rule" cf POST "/zones/$zone_id/rulesets/$ruleset_id/rules" "$rule"
  fi
else
  do_or_say "create redirect ruleset with www -> apex 301 rule" cf POST "/zones/$zone_id/rulesets" \
    "$(jq -nc --arg phase "$phase" --argjson rule "$rule" '{name:"default",kind:"zone",phase:$phase,rules:[$rule]}')"
fi

# 4. DMARC. p=none only reports; it is the safe start and still counts for Gmail and Yahoo sender rules.
if [[ "$(cf GET "/zones/$zone_id/dns_records?type=TXT&name=_dmarc.$domain" | jq '.result | length')" -gt 0 ]]; then
  echo "  ok: DMARC record exists"
else
  do_or_say "add DMARC TXT v=DMARC1; p=none;" cf POST "/zones/$zone_id/dns_records" \
    "$(jq -nc --arg n "_dmarc.$domain" '{type:"TXT",name:$n,content:"\"v=DMARC1; p=none;\"",ttl:1}')"
fi

echo "Check: curl -sI https://www.$domain/ (expect 301 to https://$domain/) and curl -sI http://$domain/ (expect 301 to https)"
