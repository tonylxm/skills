# Launch runbook: site on Cloudflare Workers

_Takes a starter-based site (astro-site-starter, Next.js starters) from "builds locally" to live on the client's domain. Order matters: each step unblocks the next. Written 2026-12 from the cobalstudio.com launch._

Accounts and who owns what: [clients.md](clients.md#accounts). SEO checks: the seo skill. Deploy pipeline: [tech-stack.md](tech-stack.md) → Deploy.

## Before the first deploy

| # | Step | How | Done when |
|---|---|---|---|
| 1 | Domain on Cloudflare DNS | Register with Cloudflare Registrar, or point the registrar's nameservers at the Cloudflare zone | `dig +short NS <domain>` shows `*.ns.cloudflare.com` |
| 2 | Project names | `site` in `astro.config.mjs` (or the Next.js equivalent), `name` in `wrangler.jsonc`, `name` in `package.json` | No `example.com` or starter name left |
| 3 | Custom domain in config | `"routes": [{ "pattern": "<domain>", "custom_domain": true }]` in `wrangler.jsonc`. Deploy creates the DNS record and certificate, and fails if the apex already has an A, AAAA or CNAME record | Committed |
| 4 | Content | Real copy in every page, `src/business.ts` facts only from the client. Unknowns go in `docs/client-questions.md` and stay off the site | `node scripts/check-placeholders.mjs` passes after a build |
| 5 | Share image | Edit `og` in `scripts/render-og.mjs`, run `pnpm og` | `public/og.png` shows the client's name and domain |
| 6 | Email domain | Resend → Domains → add the domain, copy its records into Cloudflare DNS (DNS only, grey cloud), Verify. Create an API key with sending access to that domain | Resend shows Verified |
| 7 | Local env | `.env`: `RESEND_API_KEY`, `CONTACT_TO_EMAIL` (the client's inbox), `CONTACT_FROM_EMAIL` on the verified domain (`Name <hello@domain>`, needs no mailbox) | A local form submission arrives in the inbox (check Spam) |
| 8 | Worker secrets | `pnpm exec wrangler login`, then `wrangler secret put` for each value in step 7. The first one offers to create the Worker | `pnpm exec wrangler secret list` shows all of them |

## Deploy

| # | Step | How | Done when |
|---|---|---|---|
| 9 | First deploy | `pnpm run deploy`. The placeholder check stops it if step 4 isn't done; `pnpm run deploy:draft` (sets `ALLOW_PLACEHOLDERS=1`) only when the client accepts placeholders on purpose. CI never sets it | Output lists `<domain> (custom domain)` |
| 10 | Zone baseline | `CLOUDFLARE_ZONE_TOKEN=... scripts/cf-zone-baseline.sh <domain>` (this skill's `scripts/`): Always Use HTTPS, proxied `www` record, www → apex 301, DMARC `p=none`. Run with `--dry-run` first | `curl -sI https://www.<domain>/` gives 301 to the apex, `curl -sI http://<domain>/` gives 301 to https |
| 11 | CI deploys | GitHub → Settings → Secrets and variables → Actions: secrets `CLOUDFLARE_API_TOKEN` ("Edit Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID`, variable `PRODUCTION_URL=https://<domain>` | The next push to `main` runs the `deploy` job and its curl check passes |

The zone token for step 10 is a custom token with Zone Settings Edit, DNS Edit, Single Redirect Edit and Zone Read, scoped to the client zones. Keep it out of the repo and out of CI.

## After the deploy

| # | Step | How | Done when |
|---|---|---|---|
| 12 | Live checks | seo skill → Pre-launch check, on the live domain (status codes, robots, sitemap, head tags, Lighthouse, Rich Results) | All pass, or failures are listed in the handover |
| 13 | Live form | Submit the production contact form once | The email arrives from the domain address, and Reply goes to the visitor |
| 14 | Google | seo skill → Handover: Search Console (DNS TXT verify, submit the sitemap), Business Profile for local clients | Sitemap submitted |
| 15 | Analytics | Cloudflare → Web Analytics → add the site (GA4 only if the client asks) | Visits show within a day |
| 16 | Handover | seo skill's `templates/handover.md`, and the account transfers in [clients.md](clients.md) | Sent to the client |

## Gotchas

- **"Site can't be reached" right after the first deploy:** resolvers cache the earlier "no record" answer for up to 30 minutes (the zone's SOA minimum). `dig @1.1.1.1 <domain>` shows whether Cloudflare already serves it. Test with `curl --resolve <domain>:443:<ip>` or from a phone on mobile data.
- **www is never automatic:** a Workers custom domain covers one hostname. Step 10 adds www.
- **Cloudflare rule templates:** for a static Workers site only the www → apex redirect and Always Use HTTPS matter (both in step 10). Skip the cache rule templates: Workers static assets set their own caching, and `/_astro/*` already gets immutable headers. Redirects for old URLs (rebuilds) go in the framework's `redirects` config, not dashboard rules, so they're versioned.
- **DMARC:** start at `p=none`. Move to `p=quarantine` only once reports show every sender the client uses (Google Workspace, Resend, invoicing tools) passes, or their own mail gets junked.
