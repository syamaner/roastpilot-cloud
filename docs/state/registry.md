# roastpilot-cloud — State Registry

Pointer doc, not a narrative. Read this, then the active epic in the plan
repo, then the GitHub issue, before starting any story.

## Factory status — DECOMMISSIONED / REMOVED (operator, 15 Sep 2026 — supersedes the D-ToS-1 pause)

**The autonomous CI factory is permanently stopped and treated as removed, not
paused.** It is non-compliant (headless Anthropic consumer OAuth in CI is
ToS-prohibited) and there is no planned revival: the earlier "machinery
preserved, gated, revive with a metered key" framing below is **superseded** —
do not treat it as a live revival path. All open factory (`epic:F1` / F-story)
issues are **closed as won't-do** rather than implemented (#438, #413 closed 15
Sep; F2 activation line abandoned). Physical deletion of the now-dead gated
workflow machinery under `.github/**` (and the `FACTORY_PAUSED` /
`CLAUDE_HEADLESS_ENABLED` var plumbing) is an available cleanup follow-up, not
yet done. Work ships **only** via the compliant model below (interactive
orchestrator + Codex + human merge).

> **ARCHIVE BANNER — read this before any factory-flavoured instruction below.**
> Everything factory-related elsewhere in this document is **historical record
> only and superseded by this notice**: the F1/F2 story-status tables, the F2
> spec-chain status, every "activation obligation", "pending operator step",
> "next F2", "stays open", and `FACTORY_PAUSED` / `STORY_PLANNER_ENABLED` /
> `CLAUDE_HEADLESS_ENABLED` reference, and the (now-corrected) "Build process"
> section. **None of those are live work.** There is no cutover, no activation,
> and no revival. #413 and #438 are **closed**, not open. The executable
> workflows under `.github/**` are dead-but-not-yet-deleted (cleanup follow-up).
> If a section below reads as current/pending, this notice overrides it.
> **`AGENTS.md` was reconciled to current-model-first framing in #542** (the
> follow-up PR this notice anticipated); its factory sections are now marked
> historical, with the still-live guardrails reframed and retained. A matching
> plan-repo reconciliation (`factory.md`, D155's F2 auto-merge authorization)
> remains an open follow-up. The historical detail in this section is retained
> for the record.

The autonomous CI factory is **off**, and headless Claude in CI is **retired**.
Anthropic consumer Pro/Max OAuth tokens (`CLAUDE_CODE_OAUTH_TOKEN`) are
ToS-restricted to official interfaces; using them headlessly via
`claude-code-action` in GitHub Actions is prohibited (and now enforced —
HTTP 429). So all such jobs are gated off three ways over: the
`CLAUDE_CODE_OAUTH_TOKEN` secret is removed, `FACTORY_PAUSED=true`, and every
`claude-code-action` job carries an independent `vars.CLAUDE_HEADLESS_ENABLED
== 'true'` gate that is unset by default (jobs skip, not red). Machinery and
token inputs are **preserved** (gated, not deleted) so a future revival is a
deliberate two-step: set `CLAUDE_HEADLESS_ENABLED` **and** swap to a metered
`anthropic_api_key`. Do not re-arm on the OAuth token.

The dark `task-agent-read-confinement-probe.yml` is `workflow_dispatch`/main-only
and Environment-gated; it uses a separate `PROBE_READ_CONFINEMENT_OAUTH_TOKEN`.
It now also carries the `CLAUDE_HEADLESS_ENABLED` gate on both its jobs (`probe`
and `probe-scoped`), gated for D-ToS-1 completeness alongside the other five
workflows; under the same ToS/429 constraint its OAuth path is inoperable
regardless.

**Compliant build model (unchanged, this is how work ships now):** the
interactive orchestrator (Claude Code = an official interface) + the review
sub-agents it spawns, **Codex** (implementer + the official GitHub
code-review connector), and a **human merge**. The F2 autonomous-factory
*activation* line (story-planner / triage / implement / owner-command-intake
as headless CI Claude; #383 `STORY_PLANNER_ENABLED`, #390 `/approve`
`/respec`, #405 dark hardenings) is **parked** under D-ToS-1 — revisit only if
a metered key is funded. Product features build fine on the compliant model.
See the plan-repo ledger (D-ToS-1) for the full audit.

## Active epic

**Active epic: C7 Ops — SUBSTANTIALLY COMPLETE (KICKED 15 Sep 2026; all C7 stories delivered EXCEPT S7 #552, which is deferred and unbuilt, and every other C7 issue is CLOSED). S1–S6 and S8 are delivered; S7 (#552) is the ONLY open C7 item — automated/scheduled backup export, deferred/needs-triage, unbuilt. The #565 grant-boundary follow-up was delivered + closed (PR #567 → main `175764d`); the S1/S8/resource-monitor umbrella issues #545/#551/#421 were closed 20 Sep after their deliverables merged.**
C1–C6 cloud scope and the C-UI taster-page design port are all COMPLETE. C7 was
decomposed via the `to-issues` skill against plan §11 + §15/§16 and **8 stories
filed** (`epic:C7`, all conventional/interactive — the
factory is decommissioned): **#545** S1 deploy runbook, **#546** S2 key-pair
provisioning/rotation runbook, **#547** S3 resource-monitor verify script +
STATEMENT_TIMEOUT hardening, **#548** S4 backup/export runbook, **#549** S5 edge
denial-of-wallet (Basic BotID; WAF + Deep Analysis as documented Pro-tier),
**#550** S6 trial→on-demand cutover runbook, **#551** S8 public taster bug-report
path (`.github/**` → factory-security-reviewer), **#552** S7 (DEFERRED) scheduled
backup export (depends #548). **#545 (S1) DONE + MERGED** (production deployment
runbook, PR #560 → main `eb66ea4`). **#546 (S2) DONE + MERGED** (key-pair
provisioning/rotation runbook, PR #561 → main `1214f09`; converged only after a
long fold arc — 4 pre-open rounds + 2 post-open Codex-connector rounds, ~17 real
findings all folded, the security-docs non-convergence pattern; the executing
`codex review` and the connector caught operational defects the read-only board
lenses did not). **#547 (S3) DONE + CLOSED** (resource-monitor
live-verifier + STATEMENT_TIMEOUT hardening merged #554/#555/#556, live-validated
under ACCOUNTADMIN 17 Sep). **#549 (S5) DONE + MERGED** (edge denial-of-wallet
Basic BotID, PR #559 → main `4b6fbde`). **#551 (S8) DONE + CLOSED** (taster issue-form
template + static report link on `/r/[slug]`, PR #557 `39e4761`; #551 closed 20 Sep
after its deliverable merged — the Codex connector caught a P1 the read-only
board missed, an unlisted-roast slug being leaked into a public issue, folded by
removing the slug from the report path). **#548 (S4) DONE + MERGED** (backup/export
runbook, PR #563 → main `ac1c35d`; 5-round pre-open floor, Codex-connector 👍 CLEAN).
**#550 (S6) DONE + MERGED** (trial→on-demand cutover runbook, PR #564 → main
`2e21ac9`; 8-round pre-open + 3-round post-open, ~20 findings folded — the
security-docs non-convergence pattern, same-class identity/least-privilege
attestation residuals accept-and-documented per D-C7-S6-5 with operator-merge as
the terminal gate; S6 also produced follow-up **#565** — assert `ROASTPILOT_WEB_PROD`
holds exactly `{PUBLIC_WEB}` via `SHOW GRANTS TO USER` in the prod-deploy runbook —
**DELIVERED + CLOSED via PR #567 → main `175764d`** (Codex-MCP authored; schema-migration
folds: explicit fail-closed on blank/malformed + PUBLIC tolerated present-or-absent)).
**#552 (S7 deferred) stays `needs-triage`** (unbuilt; depends on #548 proving out). **Four C7 decisions recorded (plan-repo ledger L366):**
D-C7-1 cutover target = same region (Azure UK South), cheapest on-demand Standard,
smallest XS; D-C7-2 D-DoW-2 resolved = **stay shared** (one warehouse + one
monitor; split documented as a future runbook step, not built); D-C7-3 Hobby DoW
= Basic BotID + C5 app limiter + honeypot (Deep Analysis / custom WAF = Pro-tier,
not adopted); D-C7-4 repo is public → taster GitHub-issue intake enabled.
**Prior deferred residuals folded into C7 scope:** #420/#421 (denial-of-wallet /
resource-monitor) were covered by #547 + #549 and are **both now CLOSED** (20 Sep) —
#420 (the DoW requirements record) discharged once every DoW control it fed was
delivered across C4/C5/C7 (edge BotID #559, C5 app limiter, resource-monitor #547,
warehouse-shared D-C7-2); the still-open C7 item #552/S7 is a backup-export follow-up,
not a DoW control, so #420's discharge does not depend on it, and the durable
requirement persists in plan.md §16;
#358 (per-env app-role cross-env grant audit) remains a distinct C7-gated residual.
Other open non-blocking residuals: #512 (RoR population), #525 (aggregate-rating
live-verify). **Open `epic:C7` issues, full set (as of 20 Sep 2026):** the ONLY open
C7 issue is **#552** (S7 automated/scheduled backup export, deferred/needs-triage).
Every delivered story's issue is now CLOSED — S1 #545 (PR #560), S8 #551 (PR #557),
resource-monitor #421 (#547), and the #565 grant-boundary follow-up (PR #567 → main
`175764d`).

**C-UI (taster-page visual design port, epic #534) COMPLETE (15 Sep 2026):** the
public `/r/[slug]` page is now the warm themed design (light + dark, Tailwind v4,
`prefers-color-scheme`-only dark keeps SSG + anonymity), adapted to the shipped
schema (D-UI-3: nullable sliders, free-text brew). S1 #535 (`a8ee878`), S2 #536
(`d5b7b9b`), S3 #537 (`c416c5f`) all merged; decisions D-UI-1..6 (D-UI-6 =
accessible-amber, all controls meet WCAG AA in both themes). Every `epic` UI
issue closed; #534 tracker closed. Live on Vercel **Preview** (Preview-scope
`SNOWFLAKE_WEB_*` + seed `demoroastseedone234`); **Production** promote pending
prod-scope `SNOWFLAKE_WEB_*` (operator decision).

**C6 References = DELIVERED-IN-C2 for the cloud plane (D-C6-1):** the recompute
proc, write-path wiring, `reference_roast_summaries` table, and the agent read
grant were front-loaded into C2; the remaining C6 work (agent-side
`prepare_roast` query, D13) is **roastpilot-agent** repo work, not this repo.

**Prior active-epic pointer (C3/C4/C5, retained for history; superseded by the
active C7 Ops state above):**

**C3, C4, and C5 are all COMPLETE.** (Historical pointer: this block once named
C6 References next; C6 was since delivered-in-C2 per D-C6-1, and **C7 Ops is now
the active epic** — see the top Active-epic block.)
C3 Sync COMPLETE (10 Sep 2026); C4 public page COMPLETE (12 Sep 2026, C4-S1–S5).
**C5 (no-account taster reviews) is COMPLETE (14 Sep 2026): 7 of 7 stories plus the
#525 aggregate follow-up are MERGED** — S7 #522, S2 #517, S3 #518, S1 #516, S4 #519,
S5 #520 (`POST /api/r/[slug]/reviews`), S6 #521 (the review form UI), plus #525
(unbounded average rating). The public review write path (form to proc to row) and the
read/rate-limit path are now delivered. See the C5 progress block below.
Every `epic:C3`/`epic:C4`/`epic:C5` issue is closed.

**C5 server write/read path live-verified (14 Sep 2026, operator/session attestation):**
via `vc curl` on the #532 Vercel Preview (commit `8054288`, Preview-scope
`SNOWFLAKE_WEB_*`/`KV_REST_API_*`/`REVIEW_IP_HASH_PEPPER`) against real
`ROASTPILOT_DEV.APP` and seed roast `demoroastseedone234` — a `POST` returned
`{"ok":true}` (route + `SUBMIT_REVIEW` proc write), the Upstash limiter admitted 5
then returned **429** on the 6th (S4/#519, not fail-open, KV wiring correct), the
secure view then rendered the 5 rows, and the OG aggregate updated to `4.2 / 5`
(#525). **Scope:** `vc curl` posts directly to the HTTP route, so it exercises the
route → limiter → proc → row → secure-view read path, **not** the S6 browser
`ReviewForm` (client-side payload build + optimistic UI), which is covered by the
component + Playwright tests, not this live run. Evidence tier: **in-session `vc curl`
attestation, not a reproducible CI verifier job** (same tier as the C4-S3 #509
read-verify). Left 5 taster reviews in `DEV.APP` (append-only; purge at operator
discretion). Full note on #519 / #525.
Every `epic:C3` issue is closed and the cloud-plane sync scope is delivered.
Verification tiers (precise — do not conflate them):
- **Live behaviour run on `ROASTPILOT_DEV`:** the `upsert_roast` and
  `load_roast_telemetry` write path (verifiers ran, rows verified), the
  presigned-URL SNOWFLAKE_SSE download check (#418, bytes verified), the grant
  boundaries (#446 — live grant audit + the agent-DML deny-probe), and — as of
  C4-S3 (#509) — the **two secure views read live as `PUBLIC_WEB`**. Evidence tier
  note: this was verified **in-session via `vercel curl`** against the #509 Vercel
  preview (which reads `ROASTPILOT_DEV` through the `SNOWFLAKE_WEB_*` creds), an
  operator/session attestation — **not** a reproducible CI verifier job, and #509's
  own merge gate was the mocked render tests. In that run the deployed
  `/r/demoroastseedone234` rendered `roast_by_slug` + `reviews_by_roast` through the
  real SQL API (headline stats, null-curve temps as "—", empty-reviews state), and an
  unknown well-formed slug returned a **live 0-row `roast_by_slug` read → 404**. (A
  malformed slug 404s via the **pre-query `isValidSlug` local reject** — indistinguishable
  from the missing case, but a local reject, not itself a live secure-view query.)
- **Deploy-validated on DEV only** (proc deployed + grant audit clean, but no live
  behaviour CALL/assertion): `delete_roast`'s row cascade (#342, run 32649254129,
  `scripts_applied=1`).
- **Delivered, NOT yet live-verified** (documented residual, does not block C4):
  `delete_roast`'s stage-file `REMOVE` — proc +
  offline proof merged; AC-5 LIVE verification **deferred by choice (D-495-C/D)**.
  Feasibility note (corrected per the Codex connector on #498): the data-plane
  roles cannot call it (`ROASTPILOT_AGENT` has procedure USAGE only on
  `load_roast_telemetry`/`upsert_roast`; the seed role none), but the **owner/
  deploy role** (`SNOWFLAKE_DEV_ROLE`, human-gated) owns the `execute as owner`
  `delete_roast` in the non-managed-access `APP` schema and **can call it without
  a grant** — so live AC-5 is *feasible now*, not infeasible. It is deferred
  because `delete_roast` has **no production caller yet** and verifying the
  owner-rights behaviour before the real caller / authorisation path exists is
  low-value. Tracked on #341; a deploy-role verifier remains an available future
  work item.

**The secure-view read behaviour HAS now run live as of C4-S3 (#509)** — see the
"Live behaviour run" tier above and its evidence note. **Do not read this block as
proof the row-cascade delete or the stage-file deletion has run live** — those two
remain not-yet-live (deploy-validated / deferred, respectively). The last C3 item, that
`delete_roast` stage-file `REMOVE` ([#341](https://github.com/syamaner/roastpilot-cloud/issues/341),
C2-S6b), merged its **proc half** via
[#494](https://github.com/syamaner/roastpilot-cloud/pull/494) (`27ae7af`, files-first
REMOVE, D-341-A..J); #341 stays open tracking its **AC-5 live verifier**, now
**deferred by choice (D-495-C/D)** pending a real `delete_roast` caller.
[#495](https://github.com/syamaner/roastpilot-cloud/issues/495) is **CLOSED**: its
codex-P3 doc reconciliations landed via [#497](https://github.com/syamaner/roastpilot-cloud/pull/497)
(`70bc75e`, comment-only — the stale "exact lowercase-UUID grammar" comments reworded
to the D-341-E containment grammar), and its live-verifier / `only_mutate`-parity scope
was folded into the #341 AC-5 deferral (the pre-open board found the **agent-run**
verifier infeasible — `ROASTPILOT_AGENT` lacks USAGE on the owner-only `delete_roast`;
the owner/deploy role can call it, so the deferral is by choice per the feasibility note
above, not infeasibility; the reference design + folds are recorded on #495).
**Carried residuals (do not block C4):** the deferred `delete_roast` AC-5 live verifier
(tracked on #341) and [#358](https://github.com/syamaner/roastpilot-cloud/issues/358)
(per-env app-role cross-env grant audit, C7-gated).

### C5 progress (taster reviews) — COMPLETE, 7-of-7 + #525 MERGED

C5 was decomposed via `to-issues` into seven stories (all `epic:C5`,
conventional/interactive — the factory is disabled, D-ToS-1). Decisions
**D-C5-1..16** are recorded on the issues + plan-repo ledger (L340–L354). Dependency
order: S1/S2/S7 independent; S3→S2; S4 needs Upstash; S5→S2/S3/S4; S6→S5. All seven
stories plus the #525 aggregate follow-up are MERGED (14 Sep 2026); the server
**route-to-database path is live-verified** on `ROASTPILOT_DEV.APP` (the browser form
flow is test-covered, not part of the live run — see the Active-epic block above and
the #519 / #525 attestation).

- **S7 [#522] MERGED** ([#523](https://github.com/syamaner/roastpilot-cloud/pull/523),
  `8b79092`): reviews read bound to `LIMIT 50` with a deterministic tie-break over all
  projected columns. Connector's aggregate-bound P2 deferred to **#525** (since MERGED, `4d49628`).
- **S2 [#517] MERGED** ([#524](https://github.com/syamaner/roastpilot-cloud/pull/524),
  `c26ef0e`): `lib/review-schema.ts` — Zod `strictObject` (score 1–5 required, sliders 0–100
  nullable+optional no-default, no coercion, honeypot literal `""`, bounded brewMethod).
  **D-C5-2**: route-Zod + proc-guards, no agent-Pydantic parity (reviews are web-only).
- **S3 [#518] MERGED** ([#527](https://github.com/syamaner/roastpilot-cloud/pull/527),
  `88adde4`): `lib/review-submit.ts` — SQL API `SUBMIT_REVIEW` write path + server-side
  **HMAC-SHA-256(ip, `REVIEW_IP_HASH_PEPPER`)** IP hashing, fail-closed if the pepper is unset
  (**D-C5-6**). Wired by S5; the live CALL round-trip is now verified (14 Sep, see below).
- **S1 [#516] MERGED** ([#526](https://github.com/syamaner/roastpilot-cloud/pull/526),
  `fc02369`): `SUBMIT_REVIEW` proc defense-in-depth range guards (codes `-20017`/`-20018`,
  is-null disjunct, backslash-free, before `begin transaction`). Merged under operator grant
  **D-C5-8**: at merge, the sandbox live-verification was accepted as sufficient to land the
  migration **text**, with the authentic `ROASTPILOT_DEV.APP` deploy (via `ROASTPILOT_DEV_CI_ROLE`
  / the #11 Environment) held as a separate later operator step. **That deploy has since been done
  (D-C5-12, 13 Sep, run 34778048168 green) — the guards are now live on `DEV.APP`**, so the
  once-inert text is deployed. **accept-rounding** is the coercion answer (the stored-data
  invariant holds under every coercion mode). pr-triage MERGEABLE; connector CLEAN on `6329ccd`.

**The rest of C5 — now all MERGED (14 Sep 2026):**
- **S4 [#519] MERGED** ([#530](https://github.com/syamaner/roastpilot-cloud/pull/530),
  `06d6b07`): per-IP Upstash sliding-window rate limit (5/10 min) + honeypot, fail-closed;
  Upstash provisioned (D-C5-1, `upstash-kv-cobalt-clock`; the integration injects
  `KV_REST_API_*`, D-C5-13).
- **S5 [#520] MERGED** ([#531](https://github.com/syamaner/roastpilot-cloud/pull/531),
  `d5cde4e`): the `POST /api/r/[slug]/reviews` route handler (content-type gate, honeypot,
  Zod, rate-limit, submit, revalidate) + spoof-resistant `lib/client-ip.ts`.
- **S6 [#521] MERGED** ([#532](https://github.com/syamaner/roastpilot-cloud/pull/532),
  `a050bae`): the review form UI (StarRating / FlavorSliders / ReviewForm + optimistic
  ReviewSection); adds a scoped DOM test env (D-C5-16).
- **[#525] MERGED** ([#529](https://github.com/syamaner/roastpilot-cloud/pull/529),
  `4d49628`): aggregate rating over ALL reviews (SQL AVG), independent of the bounded list.
- The real **S1 `DEV.APP` deploy** is DONE (D-C5-12, run 34778048168 — guards live); the
  `REVIEW_IP_HASH_PEPPER` is set in Vercel Preview+Prod (L344).

### C4 progress (public page) — COMPLETE, S1–S5 MERGED

C4 was decomposed via `to-issues` into five stories:
[#499](https://github.com/syamaner/roastpilot-cloud/issues/499) (S1, SQL API client),
[#500](https://github.com/syamaner/roastpilot-cloud/issues/500) (S2, typed read layer),
[#501](https://github.com/syamaner/roastpilot-cloud/issues/501) (S3, `/r/[slug]` page),
[#502](https://github.com/syamaner/roastpilot-cloud/issues/502) (S4, RoastCurve),
[#503](https://github.com/syamaner/roastpilot-cloud/issues/503) (S5, OG image).

- **S1 [#499] MERGED** ([#504](https://github.com/syamaner/roastpilot-cloud/pull/504),
  `334f43f`): `lib/sqlapi.ts` — Snowflake SQL API client + key-pair JWT auth. `ROASTPILOT_WEB`
  service principal provisioned (operator; `DEFAULT_SECONDARY_ROLES=[]`, `PUBLIC_WEB` only).
- **S2 [#500] MERGED** ([#506](https://github.com/syamaner/roastpilot-cloud/pull/506),
  `dae6b36`): `lib/roast.ts` — typed reads over the two secure views. **D-C4-2/-4/-5/-6** settled
  the roast-timing derivation against the authoritative `R__proc_recompute_summary.sql`
  (added `dropTempC`, nearest-row-incl-null semantics). `zod` promoted to a direct prod dep.
  Follow-ups filed: [#505](https://github.com/syamaner/roastpilot-cloud/issues/505) (reviews
  pagination UX, C5), [#507](https://github.com/syamaner/roastpilot-cloud/issues/507) (C5 route
  Zod + proc guards).
- **S3 [#501] MERGED** ([#509](https://github.com/syamaner/roastpilot-cloud/pull/509),
  `6084b2b`): `app/r/[slug]/page.tsx` — the public roast page. Genuine ISR
  (`generateStaticParams` + `unstable_cache`, build-proven `● SSG`), `notFound()` as the only
  404 (private≡unknown, indistinguishable), fail-closed error propagation, Celsius-only headline,
  reviewer first-token/Anonymous reviews + warm empty state (no hashed IP / `visibility` /
  owner rendered; the reviewer's **first-name token IS displayed** as the deliberate public
  reviewer identity per D-C4-7), typed `CurveSlot`
  slot deferred to S4. **Decisions D-C4-7** (reviewer name = first whitespace token),
  **D-C4-9** (ISR/slug/preview-e2e corrections from the executing `codex review`), **D-C4-10**
  (accepted bounded public→private ISR-staleness residual; on-demand revalidation is C5).
  **Live-verified** end-to-end on the Vercel preview as `PUBLIC_WEB` (see the verification tier
  above). Fast-follow noted on #501: env-configurable `E2E_ROAST_SLUG` (the preview e2e's
  happy-path slug is a manual seed, not generator output; non-gating).
- **S4 [#502] MERGED** ([#511](https://github.com/syamaner/roastpilot-cloud/pull/511),
  `4030a52`): `components/RoastCurve.tsx` — server-rendered inline-SVG five-series chart
  replacing the S3 `CurveSlot` placeholder. Bean/env temp + RoR as linear Celsius series,
  heat/fan as **step-after** lines on a fixed 0–100 percent scale, a legend with colour
  swatches, Celsius + elapsed-seconds axes; null/empty/no-finite-elapsed curves render a
  "Curve not shared" placeholder. Every SVG coordinate flows through finite-filtered
  `scaleX`/`scaleY` + `roundSvg`; the **temperature/rate (Y) domains derive from drawable
  (≥2-point) segments only** (an isolated point no longer stretches those axes; the X/elapsed
  axis still spans every finite-elapsed row, which is intended);
  empty scales suppress their numeric labels; scrollable min-width plot + `currentColor` axes
  for phone/dark-mode legibility. Pure server component, **route stays `● SSG`** (build-proven,
  not `ƒ Dynamic`). Reviewed by a 5-lens pre-open board (privacy-auditor, qa, boundary-pass,
  CI-integrity, contract-conformance) + the executing local `codex review`; post-open Codex
  connector **CLEAN on the final head `7f16ab0`** (bot 👍 + "no major issues" comment), both
  inline threads (heat light-mode contrast → `#c2410c`; domain-from-drawn-points) folded and
  resolved; `pr-triage` MERGEABLE. **Decisions D-C4-11** (operator autonomous-to-merge grant
  for #502) and **D-C4-12** (RoR data-population deferred — `ror_c_per_min` is null across real
  telemetry today (`R__proc_load_roast_telemetry.sql`, `scripts/seed/generate.ts`), so the RoR
  series draws nothing on real pages; the in-scope misleading-empty-axis suppression was folded,
  the upstream population deferred to **[#512](https://github.com/syamaner/roastpilot-cloud/issues/512)**,
  data-pipeline). NB: #502's decisions are **D-C4-11/-12** — D-C4-9/-10 were already taken by
  #501 above; earlier #502/#511 comments that said "D-C4-9/-10" are the same two, renumbered.
  Not live-verified (no `contributed_to_learning=true` telemetry seed exists yet — operator
  action; the null-curve placeholder and every edge path are covered offline).
- **S5 [#503] MERGED** ([#514](https://github.com/syamaner/roastpilot-cloud/pull/514),
  `07425ac`): `app/r/[slug]/opengraph-image.tsx` + `generateMetadata` in `page.tsx` — OG/Twitter
  metadata and a `next/og` generated preview image (bean name, roast date, aggregate rating,
  minimal mini-curve) over the same typed read layer, with **private/unknown-slug parity to the
  404** (byte-identical minimal metadata; a brand-only non-revealing placeholder image; no
  warehouse hit on a malformed slug; read errors propagate to 500). Shared `lib/roast-format.ts`
  (`beanLabel`/`roastDateLabel`/`aggregateRating`/grapheme-safe `truncateLabel`) + `lib/roast-cache.ts`;
  RoastHeadline refactored onto the shared grammar (class sweep); the OG mini-curve segments at
  null gaps like `RoastCurve`; **route stays `● SSG`** (build-proven). **Decisions D-C4-13**
  (operator auto-drive-to-merge grant, incl. this registry sync), **D-C4-14** (built-in `next/og`,
  no `@vercel/og` dep → dependency-review does not fire), **D-C4-15** (aggregate rating = mean of
  `score`, `.toFixed(1)`, "No ratings yet" for empty — display-only, no authoritative proc),
  **D-C4-16** (bundle the SIL-OFL Geist font + constrain labels to its cmap to CLOSE the `next/og`
  remote-fallback-font egress that would otherwise send bean-label text to Google Fonts/jsDelivr;
  + overflow-safe SVG scaling + grapheme-safe truncation), **D-C4-17** (parse Snowflake's SQL-API
  epoch timestamp serialization in `roastDateLabel` — a **live-verification** fix that also corrected
  the pre-existing S3 headline epoch-date). Reviewed by a 5-lens pre-open board + privacy/boundary
  re-passes + **nine executing `codex review` passes** (the executing lens caught the SSG/Satori/
  egress/null-gap defects the read-only board missed, and **live verification caught the epoch-date
  bug no lens caught**); Codex connector **CLEAN on the final head `88cd88b`** (bot 👍 + "Didn't find
  any major issues", head-matched), both font-loader inline threads folded (lazy `fileURLToPath`
  loader, no eager module-scope font read — memoized on first request) and resolved; `pr-triage`
  MERGEABLE. **Live-verified** on the
  Vercel preview as `PUBLIC_WEB`: `og:description` = "2026-06-07 · No ratings yet", OG image
  `200 image/png`, unknown-slug minimal metadata. Accepted documented residual: a pathological
  wide-unbroken-glyph title may clip without a visible ellipsis (zero-instance; the image still
  renders a valid PNG).

**Operator prereqs for the C4 live path are DONE:** the 4 Vercel Preview `SNOWFLAKE_WEB_*` vars
are set, and one unlisted DEV roast (`demoroastseedone234`, `contributed_to_learning=false` → curve
NULL) is seeded. **C4 and C5 are COMPLETE** (historical progress note; see the top Active-epic
block for the current epic — now C7 Ops). A `contributed_to_learning=true` telemetry seed would unlock
a live **four-series** curve check (bean/env temp + heat/fan step lines); the **fifth series (RoR)
also needs #512 first** — `ror_c_per_min` is inserted NULL across the current pipeline
(`R__proc_load_roast_telemetry.sql`, `scripts/seed/generate.ts`) **regardless** of the contributed
flag, so a contributing seed alone cannot render RoR (operator action, not a blocker).
**C4 follow-ups — dispositions:**
[#505](https://github.com/syamaner/roastpilot-cloud/issues/505) (reviews pagination UX) and
[#507](https://github.com/syamaner/roastpilot-cloud/issues/507) (route Zod + proc guards) are
both **CLOSED-as-superseded**, folded into the C5 batch (#505 → S7 #522; #507 → S2 #517 +
S1 #516). Still open / non-issue:
[#512](https://github.com/syamaner/roastpilot-cloud/issues/512) (populate RoR upstream — OPEN),
the #501 `E2E_ROAST_SLUG` e2e fast-follow, and the C4-S5 wide-unbroken-glyph OG-title clipping
residual (accepted, zero-instance).

**C3 story history (retained for reference): C3-S1 [#416], C3-S2 [#417], C3-S3 [#418], C3-S4 [#419],
and OPEN-6 [#433] are all CLOSED.** The repeatable live-verify vehicle now exists on `main`:
`dev-snowflake-agent-verify.yml` (#440 + the Azure-stage egress fix #441),
human-gated on the `dev-snowflake-agent` Environment (`main`-only deployment-branch
policy + required reviewer). **#417 AC-4 is discharged** — the gated job ran the
`upsert_roast_verify_live.py` verifier green live against `ROASTPILOT_DEV` as
`ROASTPILOT_AGENT_CI`
([run 33848392855](https://github.com/syamaner/roastpilot-cloud/actions/runs/33848392855),
evidence on #417). That run also required deploying the C3-S2 migrations to DEV
(`app.upsert_roast` had never been deployed — the live-only gap the first dispatches
found); the deploy is done. **#418 (C3-S3) is CLOSED** — the presigned-URL
owner-download verifier merged via [#443](https://github.com/syamaner/roastpilot-cloud/pull/443)
(squash `295efb1`) and its AC-1/AC-2/AC-3 discharged live: the same gated job ran
`presigned_url_verify_live.py` green against `ROASTPILOT_DEV`
([run 33867033451](https://github.com/syamaner/roastpilot-cloud/actions/runs/33867033451),
evidence `verified 78680 presigned URL bytes` == the fixture size), so the SSE stage
serves presigned GETs as plaintext under the primary `ROASTPILOT_AGENT` read grant —
no new or PUBLIC grant, no migration change. **#419 (C3-S4) is CLOSED** — the
`load_roast_telemetry` `contributed_to_learning` consent guard (Guard 3,
defence-in-depth) merged via [#445](https://github.com/syamaner/roastpilot-cloud/pull/445)
(squash `8c25437`), a live-only verifier `PARSE_JSON`-in-`VALUES` fix followed in
[#447](https://github.com/syamaner/roastpilot-cloud/pull/447) (squash `3a9050e`), and
its live L-a/L-b/L-c discharged green against `ROASTPILOT_DEV`
([run 33894946891](https://github.com/syamaner/roastpilot-cloud/actions/runs/33894946891),
evidence `verified 273 telemetry rows`). Per **D-419-B** the guard is
defence-in-depth, not the enforcement boundary (when **D-419-B** was decided the agent
still held direct telemetry-table DML; that direct DML was **since revoked by #446 Option
B Slice A**, recorded below, so the owner-rights consent-guarded procs are now the write
boundary). **#446 Option A is DONE** — the read-side `contributed_to_learning = true` gate on
`roast_by_slug`'s curve (**D-446-A**) merged via
[#449](https://github.com/syamaner/roastpilot-cloud/pull/449) (squash `470f2d4`) and is
deployed live to `ROASTPILOT_DEV`
([run 33903317008](https://github.com/syamaner/roastpilot-cloud/actions/runs/33903317008));
**D-446-B** settled that an opted-out roast's `summary` timing fields stay public
(curve-only). **#446 Option B Slice A is DONE + live-verified** — the four-table revoke
of the agent's direct INSERT/UPDATE/DELETE on `cloud_roasts`, `roast_telemetry`,
`tasting_reviews`, `reference_roast_summaries` (agent writes now flow only through the
owner-rights consent-guarded procs; SELECT retained) shipped as
[#463](https://github.com/syamaner/roastpilot-cloud/pull/463) (owner-rights
`load_roast_telemetry` + consent-conditioned INSERT),
[#464](https://github.com/syamaner/roastpilot-cloud/pull/464) (seed-verifier guards),
[#465](https://github.com/syamaner/roastpilot-cloud/pull/465) (verifier re-plumb onto
`ROASTPILOT_VERIFY_SEED` + Gate-A probes),
[#466](https://github.com/syamaner/roastpilot-cloud/pull/466) (the revoke keystone), and
[#467](https://github.com/syamaner/roastpilot-cloud/pull/467) (seed-role SELECT
fix-forward), under **D-446-C/F/G/H/I/J/K/L/M**. The revoke deployed live to
`ROASTPILOT_DEV`
([run 34165495523](https://github.com/syamaner/roastpilot-cloud/actions/runs/34165495523),
operator-approved gate: the post-deploy strict audit confirms `ROASTPILOT_AGENT` grants
exactly match the narrowed SELECT-only manifest), and the write boundary is behaviourally
proven — `dev-snowflake-agent-verify.yml`
([run 34189410886](https://github.com/syamaner/roastpilot-cloud/actions/runs/34189410886))
discharged the agent-DML deny-probe (direct IUD denied on all four tables) alongside the
re-plumbed upsert/presigned/load verifiers. **D-446-J** (Gate B) accepts the
read-committed consent-race residual as the read-side gate stays the public boundary;
**D-446-K** replaced the pre-deploy transition allowance with a one-time manual revoke;
**D-446-M** added the seed role's SELECT (Snowflake needs SELECT to evaluate a
DELETE/UPDATE `WHERE`). **#446 is CLOSED — requirement (b) is fully resolved.** The **#430
interlock is RESOLVED** (the run/roast binding is code-complete and live-verified, see
#430 below), so requirement (b) was unblocked and **split** (**D-446-N**): **Half 1**
(revoke the agent's direct `roast_artifacts` **table** DML, keep SELECT) is **MERGED +
live-verified** ([#480](https://github.com/syamaner/roastpilot-cloud/pull/480), squash
`085fdfd`; the **D-446-K** manual revoke was run by the operator via the Snowflake web UI,
then the #11 deploy + agent-verify ran green and the artifact-table deny-probe discharged);
**Half 2** (revoke stage `WRITE`) was **decided as Option A — accept-and-document**
(**D-446-P**): the stage `WRITE` is retained (availability-loss with no security gain — no
owner-rights PUT path exists; the residual staged export is inert non-PII with no public
read path, its lifecycle owned by deletion / #341), and **#482 is CLOSED**.
**#431 is CLOSED** — the write-side free-text value guard in `upsert_roast` that rejects
raw IP / Fahrenheit values in seven guarded free-text fields (six projected to
`roast_by_slug` plus `operator_notes`, guarded storage-only per **D-431-C** since the
view does not select it) (**D-431-B..G**) merged via
[#450](https://github.com/syamaner/roastpilot-cloud/pull/450) (squash `d09ca8a`) with a
live verifier [#451](https://github.com/syamaner/roastpilot-cloud/pull/451) (squash
`77faf39`), and its live discharge ran green
([run 33930595786](https://github.com/syamaner/roastpilot-cloud/actions/runs/33930595786),
evidence `verified upsert_roast rejects raw IP (v4/v6) and Fahrenheit (°F/℉) in guarded
free text (#431)`); the connector Pydantic mirror is deferred cross-repo, consumer-first
(**D-431-C**). **#435** (telemetry-verifier cleanup-evidence gap — `add_note` failures
hidden from `str(exc)`) is **CLOSED** — merged via
[#453](https://github.com/syamaner/roastpilot-cloud/pull/453) (squash `5025290`): the
D-417-E cleanup-reporting shape ported to both live verifiers (sanitised static step
messages, a single `_print_failure` channel on both the body-failed and body-succeeded
paths, sanitised `connection.close()`), with the presigned verifier folded as Unit 2
(**D-435-A**). **#458** (two mutation-scope completeness follow-ups carried over from
#455 PR-2) is **CLOSED** (PR #461, squash `0a0ab58`). **#430 is DONE + live-verified** —
both its Decisions (recompute ordering + the run/roast binding) shipped and discharged
live (see #430 below). **#483** (post-Slice-A telemetry-DML threat-model comment sweep) is
**MERGED** ([#484](https://github.com/syamaner/roastpilot-cloud/pull/484), squash `276a0dc`):
comment + test-assertion text only, correcting three proc-header claims that still asserted the
agent held direct telemetry-table DML after Slice A revoked it (agent is SELECT-only; the
owner-rights `load_roast_telemetry` proc + Guard 3 + the consent-conditioned INSERT are the
write boundary). **#479** (live-verify the duplicate-idempotency_key + zero-match `-20014`
binding sub-cases) is **CLOSED** as accept-residual — #477's live-green probe exercises Guard 4's
mismatch arm (check (b)) and check (a) at count==1, so the count>1 (duplicate) and count==0
(zero-match) arms of check (a) are **not** discharged live; they stay proven by the offline proc
tests + 0-survivor mutation, and the pre-transaction guard is structurally shared, so the
confidentiality/integrity boundary is closed while a dedicated live probe for those two arms is
the accepted low-value residual (the board-reviewed reference impl `860413b` is on record if it
is ever wanted covered literally). **#486** (proc-header D-446-N→D-446-P reconciliation, the
Codex-connector Finding-2 surfaced on #485) is **MERGED**
([#487](https://github.com/syamaner/roastpilot-cloud/pull/487), squash `aa37394`): a comment-only
reword of the two stage-file-half proc headers (`R__proc_upsert_roast.sql`,
`R__proc_load_roast_telemetry.sql`) from "remains open (deferred per D-446-N)" to "accepted
residual per D-446-P" (stage WRITE retained by design; opted-out staged telemetry inert non-PII
with no public read path; purge owned by deletion / #341) — no grant/guard/SQL-logic change.
Remaining C3: **#341** (gated by **D-341-B**), the only open C3 item.
**#469** (live-verifier abort-on-orphan fragility) is **code-merged** — both live verifiers
(`upsert_roast_verify_live.py` [PR #471](https://github.com/syamaner/roastpilot-cloud/pull/471),
squash `c0c69e1`; `load_telemetry_verify_live.py`
[PR #473](https://github.com/syamaner/roastpilot-cloud/pull/473), squash `9ce25dc`) now
**self-heal their fixed synthetic namespace on preflight** instead of aborting, via a two-phase
detect-all-first design (**D-469-B**): Phase 1 detects and classifies every collision read-only and
aborts fail-closed before any write if a collision is unhealable (a reserved-id row outside the owned
set, or a nested/unrecognised stage object); Phase 2 heals only the admitted synthetic state
children-before-parent (table DELETEs on the `ROASTPILOT_VERIFY_SEED` seed cursor, stage `REMOVE` on
the agent cursor) with fail-closed re-checks. Its offline self-heal acceptance is met; three
shape-proof residuals (count-only ownership admitting a reserved-id row of an unexpected shape) are
accepted as reserved-id-unreachable per **D-469-C** (the verifier creates no `tasting_reviews` rows and
no non-`TEST_RUN_ID` artifact paths). **#469 is CLOSED, live-verified** — its
`dev-snowflake-agent-verify.yml` discharge ran green (completed via #475/#476, main `a468a68`).
Where a clause in the
detailed narrative below conflicts with this block, **this block wins**; that narrative
predates these closures but still carries genuinely-current constraints, so
it is not wholesale archived. **#437 is now CLOSED** — the writable-DEV-key ref
boundary was found already configured (the `dev-snowflake-ci` Environment enforces
a protected-branches-only deployment-branch policy plus a required reviewer, and
`main` is the sole protected branch) and is now codified + regression-pinned via
[#489](https://github.com/syamaner/roastpilot-cloud/pull/489) (D-437-A keep-protected-only,
D-437-B operator merge). The issues and the plan-repo ledger (through L329) are the
source of truth.

**C3 Sync, COMPLETE (10 Sep 2026 — historical progress note; see the top Active-epic block for the current epic, now C7 Ops).** Kicked off 1 Sep 2026. Milestone
[C3 Sync](https://github.com/syamaner/roastpilot-cloud/milestone/4) (#4),
decomposed at kickoff via `to-issues` (never bulk-up-front) into
[#416](https://github.com/syamaner/roastpilot-cloud/issues/416),
[#417](https://github.com/syamaner/roastpilot-cloud/issues/417),
[#418](https://github.com/syamaner/roastpilot-cloud/issues/418), and
[#419](https://github.com/syamaner/roastpilot-cloud/issues/419), with
[#341](https://github.com/syamaner/roastpilot-cloud/issues/341) pulled in.
**C3-S1 ([#416](https://github.com/syamaner/roastpilot-cloud/issues/416),
telemetry ingest: JSON file format + `load_roast_telemetry` proc) built and
merged via [#423](https://github.com/syamaner/roastpilot-cloud/pull/423), squash
`8787484`.** #416 is **CLOSED** (2 Sep 2026): AC-1/AC-2/AC-4 from the merged
migration and its offline suite, AC-3 from a live verifier run recorded on the
issue. **The vehicle that discharged it no longer exists.** AC-3 was closed by
granting `ROASTPILOT_AGENT` to the operator's own `ROASTPILOT_CLI` user for one
run and revoking it after; that merged a human interactive identity with an
application service role, so it is explicitly not repeatable. Every later C3 live
criterion was blocked on [#433](https://github.com/syamaner/roastpilot-cloud/issues/433)
until 4 Sep, when its gated job discharged **#417 AC-4** and unblocked the rest. It first ran
only `upsert_roast_verify_live.py`; #443 then added `presigned_url_verify_live.py` to the same
job, live-verifying **#418 (C3-S3, now CLOSED)**, so only #419's live half remains unblocked and
not yet built (see the C3 status block above); the principal was provisioned 3 Sep —
do not re-run that provisioning, as `CREATE USER` is not idempotent.

**Live grant-audit correction [#422](https://github.com/syamaner/roastpilot-cloud/issues/422)
landed.** Split out of #416's review board by operator decision, then built and
merged via [#424](https://github.com/syamaner/roastpilot-cloud/pull/424), squash
`491c748`; #422 is **CLOSED**. `assert_dev_ci_grants.py`'s
`_DATABASE_SCOPED_OBJECT_TYPES` spelled two types with a space where the live
`granted_on` column uses an underscore (`FILE_FORMAT`, `MATERIALIZED_VIEW`).
The fix applies an explicit offline-to-live object-type map at the single
crossing point, `_live_manifest_object`, so the offline manifest retains the
correct SQL-DDL spelling. `FILE_FORMAT` is confirmed by a live operator
capture; `MATERIALIZED_VIEW` remains **inferred** because creating one requires
Enterprise edition.

**C3 queue.** [#417](https://github.com/syamaner/roastpilot-cloud/issues/417)
(C3-S2) landed **Unit 1** (the `upsert_roast` proc + artifact `stage_path` pin)
via [#432](https://github.com/syamaner/roastpilot-cloud/pull/432), squash
`d15471d`, with a header-accuracy fast-follow in
[#434](https://github.com/syamaner/roastpilot-cloud/pull/434), squash `6f9064a`.
**#417 is CLOSED (4 Sep): AC-4 was discharged** by the live Unit 2 verifier run,
executed as `ROASTPILOT_AGENT` via #433's gated job (see the C3 status block above).
**Unit 2 is `snowflake/upsert_roast_verify_live.py`, AC-4's instrument.** It could not
run in `dev-snowflake-contract.yml` because every Snowflake connection that workflow
opens authenticates as the deploy role, while the verifier asserts `CURRENT_ROLE()` is
`ROASTPILOT_AGENT` before any write. #433 resolved that by giving the verifier its own
workflow — `dev-snowflake-agent-verify.yml`, authenticating as `ROASTPILOT_AGENT_CI`
(which carries `ROASTPILOT_AGENT`) — so as of 4 Sep it **is** a human-gated CI step
there, and AC-4 was discharged by that job (not by `dev-snowflake-contract.yml`, whose
connections remain deploy-role-bound). Its merge state
lives on the issue and its PR, not here. What belongs here is what it cost: five
pre-open fold rounds against blind review boards, the third of which hit the S7
iteration stop. **D-417-E** settled how to converge the cleanup contract; the stop
itself was cleared by a separate operator grant, **D-417-F**, which also carries
conditional merge authority — the full bar or it parks — and explicitly does **not**
extend to provisioning any credential. **The operator ratified D-417-F on 3 Sep**,
and that ratification is recorded on the issue.

The route it took there is the part worth keeping. The grant was given in-session
and never written down; the registry cited it; `pr-triage` returned FIX-FIRST and
the Codex connector independently raised the same point as a P1, both on the
grounds that an agent's after-the-fact transcription is not the grant. Six other
decisions this session were recorded correctly before anything cited them. The one
missed was the grant authorising work past a hard stop and authorising merge —
which is precisely the case where an unrecorded grant is indistinguishable from an
invented one. **D-417-G** then set the stop rule for the remaining review passes:
fold a finding when the instrument fails to verify its own criterion, record it as
an accepted residual when it hardens against a hypothetically broken procedure.

**D-417-E** is the cleanup-convergence decision, and its lesson is separate from
both of the above: two successive redesigns of the verifier's `finally` block each
introduced a fresh defect — one gated the parent delete and broke the
nothing-created branch, the next removed the gating and broke the general case, and
both orphaned rows on different paths — so the third replaced the cleanup contract
outright rather than patching it again. The durable lesson is in
that decision: two successive redesigns of the verifier's cleanup block each
introduced a fresh defect, so the third replaced the contract outright rather than
patching it again. The unit is far larger than its contract estimate (~190 logic
lines estimated, roughly four times that shipped), with every line traceable to an
accepted review finding — a lesson worth carrying into future live-instrument estimates, because
a live instrument costs far more than a sibling to mirror once each of its own
guards must be provably falsifiable (borne out by #418, whose verifier + tests shipped larger
than the ~80-line contract estimate for exactly this reason).
[#418](https://github.com/syamaner/roastpilot-cloud/issues/418) (C3-S3,
presigned-URL / SNOWFLAKE_SSE owner-download check) is **CLOSED** — built and merged via
[#443](https://github.com/syamaner/roastpilot-cloud/pull/443) (squash `295efb1`) and
live-verified against `ROASTPILOT_DEV`.
[#419](https://github.com/syamaner/roastpilot-cloud/issues/419) (C3-S4,
privacy-mapping exclusion contract): its #417 Unit 2 dependency is **met** (#417 merged
+ closed 4 Sep); remaining scope per the amended **D-419-A**.

**[#433](https://github.com/syamaner/roastpilot-cloud/issues/433) (OPEN-6) is
CLOSED (4 Sep).** It delivered the live-contract vehicle every agent-role verifier
needs — the gated job `dev-snowflake-agent-verify.yml` (#440 + egress fix #441) —
which discharged #417 AC-4 and unblocked #418. All
five of its design questions were settled 3 Sep 2026 as **D-433-A..E** (recorded
on the issue): a dedicated `ROASTPILOT_AGENT_CI` user; both blast-radius axes
recorded, with the principal axis a genuine escalation over the deploy role; a
**new** `dev-snowflake-agent` Environment rather than reusing `dev-snowflake-ci`,
so the two credentials are not co-resident; a **fail-closed default-branch
boundary** — and it must be **base-controlled or platform-level**, not an
in-workflow `github.ref` condition. D-433-C originally specified the latter and
that was wrong: when `workflow_dispatch` selects a feature ref, that ref also
supplies the workflow definition, so a branch can delete or relax an in-workflow
check before the Environment ever releases the credential. The guard would be
mutable by precisely the thing it constrains. The Environment's deployment-branch
policy is the right mechanism, being configured in repository settings rather than
in the branch, which is also what Rigour Calibration means by preferring a
base-controlled platform constraint. The deploy workflow's checkout is also
unpinned, so were a feature ref able to reach the Environment it would install
dependencies from the branch's `requirements.txt` and run the branch's
own `assert_dev_ci_grants.py` and `with_connection_env.py` while holding the
writable `SNOWFLAKE_DEV_PRIVATE_KEY`, executing mutable repository code against a
live credential exactly as the agent job would; the required-reviewer **approval**
would not catch that, because approving a dispatch is not reading the diff of the
ref it will run — which is why an in-workflow `github.ref` check is the wrong
instrument and the deployment-branch policy is the right one. **#437's investigation
(10 Sep) found that base-controlled guard already in place** — so this exposure is
closed for any non-`main` ref (detail below), correcting this entry's earlier draft
which assumed no such guard existed. That path was owned by
[#437](https://github.com/syamaner/roastpilot-cloud/issues/437), now **CLOSED via
[#489](https://github.com/syamaner/roastpilot-cloud/pull/489)** (10 Sep, D-437-A + D-437-B).
The branch-dispatch trade-off was settled with real evidence rather than by guess: a
live check found the platform-level guard the amended criteria asked for **already
configured** — the `dev-snowflake-ci` Environment enforces a **protected-branches-only**
deployment-branch policy plus a required reviewer, and `main` is the sole protected
branch, so a non-`main` feature-ref dispatch is denied the Environment's secrets before
any branch-controlled code runs. Operator decision **D-437-A** kept protected-branches-only
as the deliberate control (not a main-pin allowlist, not a release allowlist; pre-merge
non-`main` dispatch is not a capability retained) and codified it: #489 documents the
boundary + two accepted residuals in the workflow header and adds `tests/factory`
fail-closed regression pins (the writable-key job keeps declaring
`environment: dev-snowflake-ci`, the trigger stays `workflow_dispatch`-only, no in-workflow
`github.ref`/`github.head_ref` logic). The settings-side policy is operator-owned and is
**not** asserted from the offline base — accepted residual, alongside the residual that a
future branch gaining branch protection would inherit writable-key access automatically.
The general **cross-environment** role-assignment audit
stays with [#358](https://github.com/syamaner/roastpilot-cloud/issues/358), but
**D-433-D is amended**: #358 is C7-gated and not yet realisable, so assigning the
audit there alone would leave the new principal's scope unverified for as long as
it exists. #433's own job must therefore assert the **exact** granted-role set for
`ROASTPILOT_AGENT_CI` — an exact `CURRENT_USER()` assertion **before any write**, binding the audit to the
identity actually connected rather than to a hardcoded name — without it, an
Environment misconfigured to a different principal that can activate
`ROASTPILOT_AGENT` passes the `CURRENT_ROLE()` check while the grant audit reports
the *intended* user's grants as clean, so writes proceed under another identity with
the dedicated-principal boundary silently bypassed; and, for that connected
identity, `SHOW GRANTS TO USER` returning **exactly one intended-role row, which
must be PRESENT**, and **no role other than** that one and `PUBLIC`.

Three properties, all required, none sufficient alone. **Presence**, because an
exclusion-only test passes vacuously on an empty or truncated result: the audit
could not distinguish "holds exactly the intended role" from "did not observe this
principal's assignments" while `CURRENT_ROLE()` still read correctly.
**Exclusion**, rejecting every other role. And **fail-closed on a malformed or
blank row** — this is modelled on `find_unexpected_user_role_grants` in
`assert_dev_ci_grants.py` but is deliberately **not identical to it**, because that
helper coerces an absent or blank `role` field to an empty string and continues, so
reusing it verbatim would let an unknown identity-assignment row pass the credential
gate in silence. Matching the fail-closed posture the live PUBLIC audit already
takes on unparseable rows.

Why `PUBLIC` is tolerated rather than required: the live provisioning of
`ROASTPILOT_AGENT_CI` on 3 Sep returned only `ROASTPILOT_AGENT` with no `PUBLIC`
row, so requiring it would fail on this account, while requiring *exactly* the
intended role would fail on any account that does return it. Tolerating it in the
exclusion holds either way.

Also required: an empty `DEFAULT_SECONDARY_ROLES`, because `assert_dev_ci_grants.py` documents that an
extra granted role can be activated in another session and would escape the
intended five-table-and-stage boundary. And **D-433-E: a
failed cleanup fails the job**, fail-closed, because a silent partial cleanup is
how DEV accumulates unattributable residue that a later run misreads — the
operator clears it by hand from the run id, resolved roast id and per-statement
addressing keys the verifier prints, so the job's evidence artifact must capture
stderr as well as stdout. **The principal is now provisioned** (3 Sep): `ROASTPILOT_AGENT_CI` exists as a
`TYPE = SERVICE` user with `DEFAULT_SECONDARY_ROLES = ()` and `ROASTPILOT_AGENT`
granted and nothing else, and the `dev-snowflake-agent` Environment carries a
required reviewer, a deployment-branch policy naming `main` only, and both key
secrets. The public-key fingerprint was cross-checked between GitHub and Snowflake
before either was trusted. **The job now exists (4 Sep) and #433 is CLOSED:** the gated workflow
`dev-snowflake-agent-verify.yml` shipped via #440 — with the `story-planner` contract,
the mandatory `factory-security-reviewer` pass (CONFIRMED-SOUND), and the temp-file
handling that reconciles the verifier reading `SNOWFLAKE_PRIVATE_KEY_FILE` as a path
against inline key material — plus the Azure-stage egress fix #441. It discharged #417
AC-4 live (run 33848392855).

**Two C3 defects split out of #417's review boards, plus one original story whose
open question was addressed. All three decisions were taken 3 Sep and all three
then had defects found by review — the decisions and their current status live on
the issues; this row is a pointer, deliberately not a restatement.**

- [#430](https://github.com/syamaner/roastpilot-cloud/issues/430) (recompute runs
  before telemetry exists) is **DONE + live-verified**. **D-430-B** re-scoped #430 to own
  both the recompute ordering AND the run/roast binding, and restored Option A now that
  #446 Slice A made `load_roast_telemetry` `EXECUTE AS OWNER` (so it reaches the ungranted
  `recompute_reference_summary`; `upsert_roast`'s two-group recompute still covers the
  group-change case). **Decision 2** (recompute after the telemetry load) merged via #470;
  **Decision 3** (the run/roast binding guard, fail-closed `-20014` on global run-key
  uniqueness plus the roast match) merged via #472, where the executing `codex review`
  caught a fail-open the read-only lenses passed (`idempotency_key` uniqueness is not
  enforced); the offline-invisible live checks merged via #477. **D-430-C** pinned the
  connector contract (`p_run_id` = the roast's `idempotency_key`, plan §5). Live discharge
  ran green (`#11` deploy + `dev-snowflake-agent-verify`
  [run 34278116888](https://github.com/syamaner/roastpilot-cloud/actions/runs/34278116888)):
  recompute isolation and the `-20014` binding probe both verified on ROASTPILOT_DEV. This
  unblocks **#446 requirement (b)**.
- [#431](https://github.com/syamaner/roastpilot-cloud/issues/431) (unvalidated
  `summary` reaching the public view). **D-431-A is amended in scope**: a closed key
  grammar does not stop free text inside an admitted key, and `roaster_driver` /
  `first_crack_model.repo_id` are exactly that shape — the latter is where #311's
  privacy pass found the only PII this corpus has ever held. The decision must state
  what happens to values inside admitted keys. It also inherits the whole-summary
  residual orphaned when it was routed to #315, a field-mapping test that closed
  without adding enforcement. Unbuilt.
- [#419](https://github.com/syamaner/roastpilot-cloud/issues/419) is **not** a
  review-discovered defect — it is one of the four stories decomposed at C3 kickoff.
  **D-419-A stands on aggregation exclusion** (already enforced at read,
  `R__proc_recompute_summary.sql:49`, so no second mechanism is built) but was too
  narrow: `R__proc_upsert_roast.sql:65-87` assigns two enforcement halves here and
  both remain open, so it is not a test-only story. Its change to
  `load_roast_telemetry` interacts with #430's. `wait-to-implement`.


[#435](https://github.com/syamaner/roastpilot-cloud/issues/435) filed 3 Sep:
`load_telemetry_verify_live.py` loses cleanup failures attached with `add_note`,
which renders only in traceback formatting while its `main()` prints `str(exc)`.
The scope is narrower than "every cleanup failure": when the body SUCCEEDS the
first cleanup error is raised directly and is printed. What is invisible is every
cleanup failure accompanying a body failure, and every failure after the first
when the body succeeded. **CLOSED 5 Sep** — merged via
[#453](https://github.com/syamaner/roastpilot-cloud/pull/453) (squash `5025290`):
ported the D-417-E shape (a `cleanup_failures` list, static step-named messages, a
single `_print_failure` channel through `main()` on both paths, an outer body wrap, and
sanitised `connection.close()` handling), with the presigned verifier folded as Unit 2
(**D-435-A**, class sweep; its raw-chain `traceback` printer removed). **D-435-B**
records the two pre-existing `pyright` `reportReturnType` errors at the untouched
`_connect` as accept-and-document (unchanged by the diff; CI does not run pyright). Two
pre-open fold rounds — the executing `codex review` caught a `connection.close()`
evidence-drop P1 the five-lens read-only board missed, because the flaw sat in the
contract's own `main()` pseudocode — and zero post-open rounds. Two pre-existing
residuals are documented on the issue as recommended follow-ups: `_connect` called
outside `main()`'s try (a connect-failure raw-traceback leak the reference verifier
already handles), and the verifier modules being absent from `only_mutate` / the CI
`--cov` list.

[#455](https://github.com/syamaner/roastpilot-cloud/issues/455) filed 5 Sep took
both #435 residuals above. **CLOSED 6 Sep** across three slices under operator
decision **D-VH-1** (PR-1 unconditional, PR-2 as specced, PR-3 measure-then-decide):

- **PR-1 (Slice 1)** merged via
  [#456](https://github.com/syamaner/roastpilot-cloud/pull/456) (squash `39bd325`):
  connect/auth-failure sanitisation across the four leaking live scripts.
  `load_telemetry` and `presigned` wrap `_connect` inside `main()`; the two seed
  scripts use a neutral sanitised message so a post-connect body failure is not
  misattributed as a connect failure. `upsert` was already clean.
- **PR-2 (Slice 2a)** merged via
  [#457](https://github.com/syamaner/roastpilot-cloud/pull/457) (squash `8a07607`):
  the presigned and load_telemetry verifiers added to CI `--cov` and mutmut
  `only_mutate` with the seed pragma pattern and anchored diagnostic raises; the
  baseline ratcheted to killed 3320 / total 3523, zero survivors on both new
  modules. Two mutation-scope completeness residuals were deferred to
  [#458](https://github.com/syamaner/roastpilot-cloud/issues/458).
- **PR-3 (Slice 2b)** merged via
  [#459](https://github.com/syamaner/roastpilot-cloud/pull/459) (squash `46fff83`):
  the upsert verifier added to CI `--cov` via 170 lines of anchored tests (the
  module reached 100 per cent coverage as observed at merge time; the enforced CI
  control is `--cov-fail-under=90` on aggregate coverage, not a per-file 100 per cent
  gate). Mutation was measured then declined per D-VH-1. The first CI mutmut pass
  generated 1462 upsert mutants with 301 survived and zero no_tests, a benign
  diagnostic-string / SQL-literal tail on a non-production test instrument whose
  guard behaviours are pinned by behavioural tests, so upsert stays out of
  `only_mutate` (the mutation run reproduces 3320 / 3523, baseline unchanged) while
  the aggregate coverage gate carries it. `factory-security-reviewer`
  CONFIRMED-SOUND twice, `qa` PASS, local `codex review` clean twice, connector
  clean, `pr-triage` MERGEABLE.

Both #435 residuals are now closed;
[#458](https://github.com/syamaner/roastpilot-cloud/issues/458) (the two PR-2
mutation-scope completeness follow-ups) is **CLOSED 6 Sep** via
[#461](https://github.com/syamaner/roastpilot-cloud/pull/461) (squash `0a0ab58`): the
telemetry expectation oracle was moved from the test file into a new source module
(`map_source_row` byte-identical; `fixture_expected_rows` refactored to isolate the
behaviourally-equivalent `read_text(encoding=...)` on its own pragma'd line, keeping
`json.loads`/`splitlines` mutable), the dynamic-exec `_load_test_helper`
removed, and the module added to `only_mutate` and the CI `--cov` list (baseline ratcheted
to killed 3343 / total 3546, survived unchanged 203, zero oracle survivors). Finding A
(splitting the six sibling `_first_value` label pragmas) was **reverted** per **D-458-A**
after the draft-first CI mutmut run proved those sites carry no killable call mutant — only
the equivalent `label→None` (unlike the #457 split of `_load_test_helper`'s
`spec_from_file_location(..., helper_path)`, which exposed real path-string literals; that
helper is itself removed in #461) — so the split gave no mutation-coverage benefit. `factory-security-reviewer` CONFIRMED-SOUND twice, the local
`codex review` caught a `-P` collection-order defect the read-only lenses missed, connector
clean, `pr-triage` MERGEABLE, zero post-open rounds.

**Durable #416 lesson:** three of its five fold rounds traced to one contract
omission: it specified the field mapping exhaustively but never the external
system's stage-read semantics; a stage path is a prefix, not a filename,
`METADATA$FILENAME` filters only after each file under the prefix is opened and
parsed, sibling artifacts share the run directory, and #417's contract must
state those semantics up front because #417 sits on the same surface.

**Live dispatch unblocked; [#425](https://github.com/syamaner/roastpilot-cloud/issues/425)
landed** via [#427](https://github.com/syamaner/roastpilot-cloud/pull/427), squash
`011d1b2`. The first dispatch after #416/#422 landed (run
[`33601164514`](https://github.com/syamaner/roastpilot-cloud/actions/runs/33601164514),
`main` `491c748`, 2 Sep 2026) failed at the **pre-deploy** grants assertion, with
deploy and post-deploy correctly skipped. The workflow invoked
`assert_dev_ci_grants.py` identically before and after deploy, but the script also
checks the `missing manifest grant:` class, which is structurally unsatisfiable
before deployment whenever a migration adds a grant. #425 defers only that class
to the post-deploy audit; the five over-privilege classes stay armed pre-deploy.
That was never a #422 regression — the run reported two missing entries and zero
extra, one per new manifest row, which is the bootstrap signature, and it named
`FILE_FORMAT` in the live vocabulary, showing the offline-to-live map was already
applied.

**The durable lesson from that episode is about ownership, not the class split:**
grants in a migration must respect the deploy role's OWNERSHIP. Only object-level
grants on CI-created objects belong in a migration; account- and schema-level
`USAGE` is operator ACCOUNTADMIN DDL. The minimal CI role cannot grant what it
does not own, and that gap is invisible to every offline lens — only the live #11
gate catches it.

**C2 Schema story line delivered; epic remains open.** Two residuals remain:
[#341](https://github.com/syamaner/roastpilot-cloud/issues/341) (`delete_roast`
stage-file `REMOVE`). Its C3 `stage_path` dependency is **met** — #417 Unit 1 landed
that contract in `d15471d` — but **#341 is gated again by D-341-B** (3 Sep):
`ROASTPILOT_AGENT` holds `UPDATE` on `app.cloud_roasts`, so the `idempotency_key`
the destructive prefix is derived from is agent-writable, and the lowercase-UUID
grammar buys containment but **not provenance**. An agent can point roast A's key at
roast B's run UUID and have `delete_roast(A)` silently remove **B's** staged files
while reporting success. D-341-A's mechanism stands, but #341 stays
`wait-to-implement` until it has an immutable or independently proven roast-to-run
association, or a privilege boundary stopping the agent rewriting that field.
Accepting the residual was declined because the destructive path does not exist yet,
so closing it costs one design round rather than a change to working code. **D-341-A** (2 Sep 2026, operator-delegated,
recorded on #341 and in the plan repo before any PR cited it) settles the
mechanism: `delete_roast` issues one directory-scoped `REMOVE` of a prefix it
constructs itself from the roast's validated `idempotency_key`, failing closed
unless that run id matches the exact lowercase-UUID grammar, and never
interpolating a stored `stage_path`. The deciding argument was that all three
candidate mechanisms construct the same prefix, so containment was never the
differentiator -- what differs is the input each trusts, and `ROASTPILOT_AGENT`
holds direct DML on `app.roast_artifacts`, making a stored `stage_path`
agent-writable free text whose validation is the bottomless sanitiser shape
D-312-M ruled against. Accepted residual, deliberate: a row whose `stage_path`
points outside the run directory is not removed, because chasing it means firing
a destructive `REMOVE` at an attacker-chosen path. The other is
[#358](https://github.com/syamaner/roastpilot-cloud/issues/358)
(per-environment app-role grant audit), the ROASTPILOT_AGENT cross-environment
residual from #345, C7-gated and not yet realisable. C2 Schema kicked off 18
Aug 2026 (factory-first, per the Build process below); the DAG-root story C2-S1
(#307, base DDL) is the first delivered C2
feature, C2-S3 (#311, secure views) is the second — the first C2 story
built **hands-off** by the factory (raised issue → agents build/review on
Actions → human merge) — and C2-S4 (#310, RECOMPUTE_REFERENCE_SUMMARY proc,
merged via #334) is the third, and C2-S5 (#313, SUBMIT_REVIEW proc, merged
via #339) is the fourth — the first C2 proc built against the now-live #11
gate and the first with **zero post-merge fold rounds**. C2-S6 (#314,
DELETE_ROAST proc, merged via #342) is the fifth — its row-cascade shipped and
live-validated, with the stage-file `REMOVE` split to #341 (D-314-I) after the
cross-family floor found it depends on an undefined C3 `stage_path` contract.
C2-S7 (#317, the roles/grants keystone, merged via #344 → #346 → #347) is the
sixth — the PUBLIC_WEB boundary + an offline fail-closed manifest gate,
converged through **3 live AC-10 dispatches** that each peeled back a layer of
the intentionally-minimal deploy role's grant limits (the account/schema-level
grants are operator-run D106-class DDL; the migration keeps only the 9
object-level grants the deploy role owns).
The pattern the hands-off proofs establish: the **build-half runs hands-off**, and for
Snowflake procs the **fold-half** converges *pre-merge* when the pre-open
review carries the banked deploy-semantics learnings (#313's four folds all
landed before merge, and the live deploy confirmed the proc **compiles and
deploys** clean — runtime behaviour is covered by the offline suite +
reviewers, not a live behavioural run; see D-313-D on #313); before that
discipline #310's fold-half took three post-merge connector rounds. The live
#11 gate is **available since 22 Aug 2026** (run 32600848432) and live proc
validation is **post-merge in practice**. Correcting a claim this row previously
made: that is a **convention, not a mechanism**. `dev-snowflake-contract.yml` has
no `github.ref` test, and the checkout is unpinned — so were a non-`main` feature
ref able to reach the Environment it would install dependencies from the branch
and run the branch's own gate scripts with the writable key. The required-reviewer
gate makes such a run supervised, not reviewed (approval does not read the ref's
diff); the **deployment-branch policy**, however, *does* reject a non-`main`
feature-branch dispatch by denying it the Environment's secrets — the
base-controlled guard #437 found already in place. What was learned on #313 is
that we *run* it post-merge. Making that a mechanism, or recording it
as a justified residual, was
[#437](https://github.com/syamaner/roastpilot-cloud/issues/437), now **CLOSED via
[#489](https://github.com/syamaner/roastpilot-cloud/pull/489)** — the mechanism turned out
to already exist (the `dev-snowflake-ci` Environment's protected-branches-only
deployment-branch policy + required reviewer *does* deny a non-`main` feature-ref dispatch
the writable key; `main` is the sole protected branch), and D-437-A kept it and codified it
(see the #437 block above). Two **F1** tails remain in
progress (they do not block C2 delivery):
F1-S6 9h operator-driven activation ([#9](https://github.com/syamaner/roastpilot-cloud/issues/9))
and F1-S11 live-provider eval ([#14](https://github.com/syamaner/roastpilot-cloud/issues/14),
harness-validated in recorded mode). C1 Scaffold complete.

**F1 CI infra — path-aware CI gate landed (31 Aug 2026, merged 23:19Z).**
[#413](https://github.com/syamaner/roastpilot-cloud/issues/413) Phase 1 +
D-413-4 merged via [#414](https://github.com/syamaner/roastpilot-cloud/pull/414)
(main `f9a9caa`): a fail-closed change-classifier (`snowflake/ci_change_classifier.py`,
ported from agent #863) emits `mode` (`docs-only`|`full`), and an always-emitting
`Checks` aggregate (`snowflake/ci_gate_result.py`, #871) lets a `docs/**.md`-only PR
(including `docs/state/registry.md`-only) skip the heavy jobs — Playwright,
Snowflake-offline, Mutation — while `gates`/CodeQL/dependency-review stay
always-on and a logic change never skips a scanner. Both gate scripts run from a
base-controlled **trusted revision** (the #205/#209 `resolve-trusted-revision`
pattern) and are in `PROTECTED_EXACT_PATHS` + CODEOWNERS, so a PR cannot edit them
to disable the gate; the heavy-job guards are `!cancelled() && … != 'docs-only'`
so a failed/skipped `classify` runs them fail-closed. Cross-family review (the
Codex connector) caught two fail-opens the pre-open board missed (the
un-pinned/unprotected scripts → D-413-4; the implicit-`needs`-success guard
semantics). **Pending operator step: the D-413-3 branch-protection cutover** —
add the `Checks` context to the required-status list and remove the individual
heavy contexts (add before remove, so no required context is orphaned
mid-migration); until then the gate is fail-closed but not yet the enforced
single gate. Phase 2 (coarse per-area `snowflake-only`/`web-only` test selection)
is a deferred future issue. #413 stays open for the cutover.

Plan: `roastpilot-plan/roastpilot-cloud/plan.md` §11 (epic table) and §5 (sync
contract) for C3, and §4 (data model) for the schema/mapping; factory
pipeline/security model/label taxonomy: `factory.md`.

## F2 Spec chain status (factory improvement, parallel to C2)

Milestone **F2 Spec chain** (#10); design in the plan repo
(`factory-F2-spec-chain.md`, decisions D-F2-1..4 / A1..A7). Wires
`to-issues → story-planner → triage` so the spec chain runs without an
interactive session. Every F2 unit touches the factory pipeline → **conventional /
protected-path**, `factory-security-reviewer` mandatory, per-PR operator merge grant.

**D135 sync, 27 Aug 2026:** **F2-A PR-1 (#371) MERGED** (squash `1cf88e8`,
Refs #370) — the **dark** `story-planner.yml` workflow (gated by
`STORY_PLANNER_ENABLED`, inert; Option B / D-F2-A5: model holds no write
credential, a `publish` job validates + posts) + the deterministic publisher.
Ships with control-token neutralization, a fail-closed SDK-result completion
gate, and full publisher guard tests; `factory-security-reviewer` CONFIRMED-SOUND,
Codex connector clean, qa PASS. The `Read(./**)` confinement was settled by the
#372 probe (D-F2-A7). **F2-A COMPLETE — PR-2 (#377, squash `45fd38a`) MERGED, #370 CLOSED:**
the publisher idempotency dedup (terminal-anchored, bot-author-verified issue-keyed
marker; skip-not-update; reserved-prefix guard), tests-region HTML-comment exclusion,
and broadened workflow-contract tests (`factory-security-reviewer` CONFIRMED-SOUND ×2
— folded a marker-laundering suppression vector; `qa` PASS; Codex connector clean first
pass; `pr-triage` MERGEABLE). Registry sync #375 merged. **Activation obligations**
(MUST precede `STORY_PLANNER_ENABLED=true`): #373 (revision-binding + per-issue
concurrency — also owns PR-2's overlapping-run TOCTOU), #374 (prompt/agent-def reconcile
+ comment-length bound), plus FACTORY_PAUSED gate + halt-runbook entry + ESCALATE
handling. **#376 RESOLVED** ([D154](https://github.com/syamaner/roastpilot-plan/blob/main/roastpilot-cloud/factory.md), 27 Aug): the 18 Aug C2-unpause ran outside D140's exact-`FACTORY_PAUSED=true` condition (operator oversight); a fresh `factory-security-reviewer` re-evaluation of all nine PR-triggered jobs under `FACTORY_PAUSED=false` returned **CONFIRMED-SOUND, no blocker**, and the residual acceptance was **re-based from the literal `FACTORY_PAUSED=true` value to supervised operation** (re-accepted, not re-paused) — see the F1-S7 row below. **Next F2:**
B (two-mode triage — label via PAT/App, not the built-in `GITHUB_TOKEN`, or the
downstream `issues:labeled` run is suppressed), C (owner `/approve`+`/respec`), then
the C3 to-issues dogfood. **HISTORICAL (superseded):** `FACTORY_PAUSED` and every activation reference in this F2 section are dead — the factory is **decommissioned**, there is no activation act, and this whole section is archived. The [Factory status decommission notice](#factory-status--decommissioned--removed-operator-15-sep-2026--supersedes-the-d-tos-1-pause) block at the top of this file is authoritative for current factory state.

## C1 story status — complete

| Story | Issue | Status |
|---|---|---|
| C1-S1 Next.js scaffold + CI gates | [#1](https://github.com/syamaner/roastpilot-cloud/issues/1) | Done — merged via #15 |
| C1-S2 Snowflake account, `ROASTPILOT_DEV`, schemachange bootstrap, resource monitor | [#2](https://github.com/syamaner/roastpilot-cloud/issues/2) | Done — merged via #17 |
| C1-S3 Vercel project + preview deploys | [#3](https://github.com/syamaner/roastpilot-cloud/issues/3) | Done — operator-configured (Vercel dashboard, GitHub integration; no code, no PR) |
| C1-S4 AGENTS.md, state docs, sub-agents, branch protection | [#4](https://github.com/syamaner/roastpilot-cloud/issues/4) | Done — merged via #16 |

## F1 story status

Order (operator): S5 → S10 → S8 → S9 → S7 (operator actions remain) → **S6 (in progress)** → **S11 (in progress)** → C2 draft.

**D135 sync, 20 Aug 2026 (Refs #237):** the dark task-agent
read-confinement probe harness is built. Issue #237 stays **OPEN** pending an
operator run with the real OAuth secret; this build does not run or activate it.

| Story | Issue | Status |
|---|---|---|
| F1-S1 Labels, issue templates, milestones, story issues for C1/F1 | — (no issue; done at prep, 16 Jul 2026) | Done |
| F1-S2 `triage-issues.yml` + triage skill (seed/triage/apply, JSON contract, concurrency) | [#5](https://github.com/syamaner/roastpilot-cloud/issues/5) | Done — merged via #19 (5 review rounds + a `workflow_dispatch` probe, #20, that empirically settled the verdict-write permission rule — `Edit(path)`, not `Write(path)`, no pre-touch needed). A live dry-run against a real issue is the operator's next step. |
| F1-S3 `implement-ready-issues.yml` (read-only agent + privileged publisher, dispatch-first) | [#6](https://github.com/syamaner/roastpilot-cloud/issues/6) | Done — merged via #24. Since extended by F1-S4 (publisher-identity switch), F1-S9/#40 fix-forwards, and F1-S10 (#50/#53/#55). |
| F1-S4 Review workflow port + repo `AGENTS.md` review rubric section | [#7](https://github.com/syamaner/roastpilot-cloud/issues/7) | Done — merged via #35–#40, #46/#49 fix-forward |
| F1-S5 `to-issues` skill + dry-run decomposition of C2 (PM-reviewed) | [#8](https://github.com/syamaner/roastpilot-cloud/issues/8) | **Done.** #8 is closed and its project item is Done; C2 delivery remains a separate kickoff activity.<br>Merged: [#48](https://github.com/syamaner/roastpilot-cloud/pull/48). |
| F1-S6 End-to-end dry run + runbook + metrics baseline | [#9](https://github.com/syamaner/roastpilot-cloud/issues/9) | **In progress.** Operator confirmation given 27 Jul 2026; the eight-slice D136 plan is the active backlog item. **9a–9g done (dark/non-activating); only 9h (operator-driven activation) remains.** **9a** ([#58](https://github.com/syamaner/roastpilot-cloud/issues/58), merged via [#150](https://github.com/syamaner/roastpilot-cloud/pull/150)): the `umask`/`mktemp` ordering fix and a closed unquoted-identifier guard on the two values `assert_dev_ci_grants.py` interpolates into `SHOW` statements. **9b** (metrics capture + four-rung promotion ratchet + audit-owed logic + runbook skeleton, Unit 1 merged via [#216](https://github.com/syamaner/roastpilot-cloud/pull/216); the 27 Jul baseline sample as conventional records, Unit 2, merged via [#218](https://github.com/syamaner/roastpilot-cloud/pull/218); `K=35` Wilson break-even ratified in-slice). **9c** (the pure, non-credentialed Codex-verdict reducer — `scripts/factory/codex-signal-schema.mts` + `codex-verdict-logic.mts`, encoding the AGENTS.md merge-wait rule as fail-closed predicates, merged via [#220](https://github.com/syamaner/roastpilot-cloud/pull/220)). The four "decisions required before implementation" (#9) were resolved with the operator on 5 Aug 2026 (**D147**): the `@claude question` / `@claude task` grammar + named-allowlist eligibility; the authenticated Codex event channels + poll path; the four-rung confidence/ratchet/audit scheme with adopted defaults (ratified in-slice at 9b); and the Claude-review-lens-required ruling that put #47 before 9h (landed via #214, below). The three 9c fail-closed tightenings (same-subjectId reaction pairing, line-anchored clean-comment title, strict `>` postdating) and the reaction-channel review-object-scoping caller-contract were operator-ratified in-slice (7 Aug 2026); 9c also documents four availability-only 9d-consumer residuals (connector clean-comment format, chronology skew, trigger-phrase variants, reaction scoping) in its PR body. **9d COMPLETE:** Unit 1 merged via [#223](https://github.com/syamaner/roastpilot-cloud/pull/223), Unit 2 PR1 via [#224](https://github.com/syamaner/roastpilot-cloud/pull/224), and Unit 2 PR2 via [#225](https://github.com/syamaner/roastpilot-cloud/pull/225). The dark advisory-status workflow, dependency-free entrypoint, contract and entrypoint tests, integrity pins, and operator runbook are built; `vars.CODEX_ADVISORY_STATUS_ENABLED` was deliberately not created. D148 keeps reaction-only clean evidence advisory-pending and excludes a second head-freshness mechanism. **9e** builds the dark owner-command intake path. **9e Unit 1** ([#228](https://github.com/syamaner/roastpilot-cloud/pull/228)) delivered the D149 visible-lead command grammar, eligibility, and single-source owner-allowlist lift. **9e Unit 2** comprises PR2a pure response/validation logic ([#229](https://github.com/syamaner/roastpilot-cloud/pull/229)), PR2b the dark workflow, two entrypoints, dependency-free fence leaf, and contract/integrity tests ([#230](https://github.com/syamaner/roastpilot-cloud/pull/230)), plus docs/registry PR2c ([#231](https://github.com/syamaner/roastpilot-cloud/pull/231)). `vars.OWNER_COMMAND_INTAKE_ENABLED` was deliberately not created. The answer-agent's `CLAUDE_CODE_OAUTH_TOKEN` is a new external-identity credential job class; its own 9h D140 platform disposition was **operator-ratified (11 Aug 2026)** on the evidence that the model carries no read/shell/network tool and can only edit the answer file (so the token cannot be read or leaked), not inherited by analogy. Question-answering itself remains dark pending the separate `OWNER_COMMAND_INTAKE_ENABLED` enable-variable write. **9f (build-complete on Unit 1 alone)** delivered pure owner-task patch-admission logic plus the `getAuthoritativePatchAnalysis` substrate modification, merged via [#233](https://github.com/syamaner/roastpilot-cloud/pull/233). Unit 2, the apply entrypoint, was re-scoped into 9g: an entrypoint that runs Git is an execution surface, so it was designed together with 9g's credentialed workflow under boundary (b), keeping `FORBIDDEN_MODULES` intact. **9g** built the owner-task apply path dark. PR1a extracted the dependency-free `patch-analysis-format.mts` leaf, merged via [#234](https://github.com/syamaner/roastpilot-cloud/pull/234); PR1b delivered the zero-subprocess `apply-owner-task.mts` plan entrypoint (`prepare`/`decide`/`finalize`) plus the intake task branch, merged via [#235](https://github.com/syamaner/roastpilot-cloud/pull/235); PR2a delivered the dark credentialed workflow (`task-agent` + `task-apply`, boundary (b), any-depth config restore, scratch-index analysis, and lease-qualified push), merged via [#240](https://github.com/syamaner/roastpilot-cloud/pull/240); this docs/registry PR2b is the slice-closer. Both enable variables — `OWNER_COMMAND_INTAKE_ENABLED` and `OWNER_TASK_APPLY_ENABLED` — were deliberately not created. The task-agent's `CLAUDE_CODE_OAUTH_TOKEN` is a new external-identity credential job class held dark pending an operator-ratified 9h D140 disposition and the [#237](https://github.com/syamaner/roastpilot-cloud/issues/237) credential-isolation precondition; it cannot inherit D140 by analogy. [#232](https://github.com/syamaner/roastpilot-cloud/issues/232) (emergency-halt + resume runbook completeness for the dark credentialed workflows) is **RESOLVED** via [#242](https://github.com/syamaner/roastpilot-cloud/pull/242) (dark/non-activating: all five §2/§3 scope items — repo-wide fail-closed run enumeration with async-cancel terminal verification and pagination-stable fixed-point sweep, complete disable/resume inventory, halt-bound re-enable, deterministic created-body event backfills, and the `dev-snowflake-contract.yml` exclusion — plus a halt-inventory guard test), with [#243](https://github.com/syamaner/roastpilot-cloud/issues/243) (three non-blocking fast-follow items) **resolved 12 Aug 2026** — the >1,000-run pagination-cap note via [#257](https://github.com/syamaner/roastpilot-cloud/pull/257), the Step-1 placeholder alignment (+ byte-pin re-anchor) via [#258](https://github.com/syamaner/roastpilot-cloud/pull/258), and the guard job-level-`if` parse (coarse substring → fail-closed classifier) via [#260](https://github.com/syamaner/roastpilot-cloud/pull/260); [#259](https://github.com/syamaner/roastpilot-cloud/issues/259) filed as a further fast-follow to byte-pin the two allowlisted `pause-notice` jobs (deferred notice-inertness residuals — workflow-level `env` inheritance, `format()`/`fromJSON()` secret access, unvalidated `runs-on` — no secret-bearing/exploit instance today: the residual *forms* do exist in-tree, e.g. triage's sole root `env` is the non-secret `TARGET_ISSUE_NUMBER` and both notice `runs-on` are `ubuntu-latest`, but none carries a credential/malicious payload; reaching one needs a protected-file edit that draws fsr). [#236](https://github.com/syamaner/roastpilot-cloud/issues/236) (the task-apply idempotency crash-window durable-authenticated-outcome-record gap) is **RESOLVED (dark)**: root 1 (content-based replay recognition closing the finalize-gap duplicate) landed via [#247](https://github.com/syamaner/roastpilot-cloud/pull/247), and roots 2 + 3 via [#250](https://github.com/syamaner/roastpilot-cloud/pull/250) — byte-distinct success/notice marker sentinels (with `neutralizeTaskMarkers` closing the untrusted-content success-record forgery axis), an admissibility-gated honest late success record (reusing `decideOwnerTaskPatch`'s forbidden-path/envelope gates so recognition is exactly as strong as apply-admission, and honouring the #238 base-retarget honest-signal guard), and F7 head-freshness re-validation at the content-recognition terminal only — an authenticated `github-actions[bot]` marker being durable head-independent proof (operator decision, 11 Aug 2026), so the marker-replay and finalize reachability terminals converge/skip on drift rather than re-validate. Four availability-only residuals are tracked in [#249](https://github.com/syamaner/roastpilot-cloud/issues/249). One item remains a hard precondition before activation: [#237](https://github.com/syamaner/roastpilot-cloud/issues/237) (task-agent credential isolation, a hard 9h/D140 precondition; reclassified 11 Aug 2026 as a 9h design item, its structural close folding into the 9h `CLAUDE_CODE_OAUTH_TOKEN` D140 ratification rather than a separate dark PR). [#245](https://github.com/syamaner/roastpilot-cloud/issues/245) (verify the default branch is protected with the required checks) is **RESOLVED (verified-with-exception, 11 Aug 2026)**: the default branch carries all nine required status checks (the original six plus the three per-language CodeQL `Analyze (javascript-typescript)` / `Analyze (actions)` / `Analyze (python)` contexts, added 11 Aug 2026 so each language leg gates merge rather than relying on the `CodeQL` umbrella) under `enforce_admins`, with force-push and deletion disabled and conversation-resolution required; the required-approving-review count is intentionally unset as a documented solo-admin exception (a self-approval from the sole identity is no independent gate, and the no-auto-merge-on-green invariant is enforced by the merge choreography). Of the three D140 platform dispositions the runbook requires, the answer-agent `CLAUDE_CODE_OAUTH_TOKEN` (question-answering path) and the task-apply built-in `GITHUB_TOKEN` (`contents: write` + `pull-requests: write` push scope) are **operator-ratified (11 Aug 2026)**, while the task-agent `CLAUDE_CODE_OAUTH_TOKEN` disposition remains open and coupled to #237 — task mutation is deferred dark (fail-closed) pending either structural credential isolation or a verified read-confinement probe. At that time, activation additionally required creating the enable variables and unpausing `FACTORY_PAUSED`, all separate operator acts per the runbook; D-ToS-1 now supersedes that procedure with the revival requirements in the Factory status block above. [#238](https://github.com/syamaner/roastpilot-cloud/issues/238) (applied-head review-roster re-validation) is **RESOLVED (dark)** by the honest finalize signal plus the documented manual re-validation procedure: branch protection mechanically gates the applied head's required checks (CI, CodeQL, dependency review, mutation testing), while codecov/patch is operator-verified and the advisory Claude/Codex review lenses are operator-run per that procedure. [#239](https://github.com/syamaner/roastpilot-cloud/issues/239) (the task→question notice gap) is a separate availability follow-up, not an activation blocker. The activation boundary still holds: no slice that unpauses the factory or executes a credentialed factory job proceeds without separate operator confirmation, and each credential-reachable job needs an operator-ratified platform disposition. `FACTORY_PAUSED` remained `true` throughout this F1-S6 work (the 15 Aug dry run re-paused it after running); it was **subsequently unpaused to `false` on 18 Aug 2026** for C2 delivery and set back to `true` under D-ToS-1 on 31 Aug 2026 (see the Factory status block above) — this sentence records the F1-S6 era, not the present activation state. **15 Aug 2026 — supervised dry run SUCCEEDED (Surface A, `implement-ready-issues.yml`):** the factory took a sacrificial story end-to-end — triage → implement agent → local gates → the publisher opened the first factory-authored PR ([#282](https://github.com/syamaner/roastpilot-cloud/pull/282), App identity `app/roastpilot-factory`) → the full review roster fired post-open — then re-paused (`FACTORY_PAUSED=true`). The metrics baseline is posted on [#9](https://github.com/syamaner/roastpilot-cloud/issues/9) (`issuecomment-5303539219`), unblocking S11 ([#14](https://github.com/syamaner/roastpilot-cloud/issues/14)). Sacrificial artifacts #281/#282 closed. Two dry-run findings filed: [#283](https://github.com/syamaner/roastpilot-cloud/issues/283) (pause-era-triage runbook note, low, deferred) and [#284](https://github.com/syamaner/roastpilot-cloud/issues/284) (flaky implement-gate full-suite timeout), the latter **fixed** via [PR #285](https://github.com/syamaner/roastpilot-cloud/pull/285) (`1c808a9`). The remaining 9h paths (owner question/task, advisory status) are still owed; F1-S6 stays in progress. **The first DEV Snowflake `workflow_dispatch` is DONE (22 Aug 2026): the supervised live contract dispatch (run 32600848432, operator-approved gate) passed the Environment review + real connection + grant audit + real deploy after the property-based grant-audit fix ([#336](https://github.com/syamaner/roastpilot-cloud/pull/336), D-11-B..E), live-validating #310/#311; #11 CLOSED — see the F1-S8 row below. Do NOT repeat this secret-bearing dispatch as owed work.** **The diff-verifiable-AC law the dry run established is now mechanically enforced at intake:** [#319](https://github.com/syamaner/roastpilot-cloud/issues/319) adds a deterministic triage-`apply` guard that downgrades a story whose acceptance criteria delegate verification to an un-diffed external document (`§N` / `plan.md` / compare-to-file) to `ready-to-spec`, so the criterion must enumerate the observable property inline — closing the exact gap that let #307's compare-to-§4 AC pass triage + spec-grounded review and only fail at the domain reviewer (via [PR #327](https://github.com/syamaner/roastpilot-cloud/pull/327); `factory-security-reviewer` CONFIRMED-SOUND + `qa` PASS; accepted precision residuals #326 and a post-triage body-edit-at-dispatch follow-up #325; operator disposition D-319-1).<br>Merged: [#150](https://github.com/syamaner/roastpilot-cloud/pull/150), [#216](https://github.com/syamaner/roastpilot-cloud/pull/216), [#218](https://github.com/syamaner/roastpilot-cloud/pull/218), [#220](https://github.com/syamaner/roastpilot-cloud/pull/220), [#223](https://github.com/syamaner/roastpilot-cloud/pull/223), [#224](https://github.com/syamaner/roastpilot-cloud/pull/224), [#225](https://github.com/syamaner/roastpilot-cloud/pull/225), [#228](https://github.com/syamaner/roastpilot-cloud/pull/228), [#229](https://github.com/syamaner/roastpilot-cloud/pull/229), [#230](https://github.com/syamaner/roastpilot-cloud/pull/230), [#231](https://github.com/syamaner/roastpilot-cloud/pull/231), [#233](https://github.com/syamaner/roastpilot-cloud/pull/233), [#234](https://github.com/syamaner/roastpilot-cloud/pull/234), [#235](https://github.com/syamaner/roastpilot-cloud/pull/235), [#240](https://github.com/syamaner/roastpilot-cloud/pull/240), [#242](https://github.com/syamaner/roastpilot-cloud/pull/242), [#246](https://github.com/syamaner/roastpilot-cloud/pull/246), [#247](https://github.com/syamaner/roastpilot-cloud/pull/247), [#250](https://github.com/syamaner/roastpilot-cloud/pull/250), [#285](https://github.com/syamaner/roastpilot-cloud/pull/285). Decisions: [D136, D140, D147, D148, D149](https://github.com/syamaner/roastpilot-plan/blob/main/roastpilot-cloud/factory.md). |
| F1-S7 Pipeline supply-chain + self-modification hardening | [#10](https://github.com/syamaner/roastpilot-cloud/issues/10) | **In progress.** [#120](https://github.com/syamaner/roastpilot-cloud/issues/120) is closed/Done: analyzers freeze at 120d-1b2a as evidence-only drift detection; reusable-workflow jobs and job container/service forms reject; 120d-1b3 stays cut; and 120d-2 is held from implementation or further design. The accepted residual's condition is **re-based by [D154](https://github.com/syamaner/roastpilot-plan/blob/main/roastpilot-cloud/factory.md) (27 Aug 2026)** from the literal `FACTORY_PAUSED=true` value to **supervised operation** — every factory dispatch per-task operator-authorized and every PR human-merged, the applier-authoritative protected-path guard (`publish-implement-patch.mts`) and the `claude-review` tool-catalog closure (#204/#211) intact, every workflow-touching diff routed to `factory-security-reviewer`, with `triage-issues.yml`'s read-only issue-labelling (no push/PR, cannot chain to implement) the one known bounded autonomous exception. The 18 Aug 2026 C2 unpause (`FACTORY_PAUSED` true→false) had run outside D140's original exact-`FACTORY_PAUSED=true` condition (operator oversight, [#376](https://github.com/syamaner/roastpilot-cloud/issues/376)); a fresh `factory-security-reviewer` re-evaluation of all nine PR-triggered jobs under `FACTORY_PAUSED=false` returned **CONFIRMED-SOUND, no blocker** (the pause never gated the residual surface; factory-authored PRs are structurally barred from D140's exploit precondition; operation stayed supervised, not the unsupervised dispatch D140 named as its reopening trigger), and the operator re-accepted rather than re-pausing. Reopening triggers (a move to unsupervised autonomous dispatch, or any new unattended privileged mutable-execution path — a dark enable-var going live, a new event-triggered autonomous factory job, a permissions/secret/token-minting change, or an analyzer-unknown form) are unchanged in spirit from D140. Operator work remains to disable Actions PR approvals before enabling required CODEOWNERS review and to restore `codecov/patch` as required. [#151](https://github.com/syamaner/roastpilot-cloud/issues/151) is open: the `dev-snowflake-contract` summary step splices repository variables into a `run:` body, found by the pre-open adversarial review of #150 and deliberately not folded into that slice.<br>**[#47](https://github.com/syamaner/roastpilot-cloud/issues/47) CLOSED 5 Aug 2026 via [PR #214](https://github.com/syamaner/roastpilot-cloud/pull/214) (squash `f8e3d30`) — resolved as Option A** (allowlist the factory bot + the exfil path already closed). The 1 Aug 2026 Option-B decision (keep the bot un-allowlisted until the exfil path closed) was superseded once the #192 arc delivered exactly that closure: with the SDK reader/Bash catalog denied (#204/#211), base-owned config restored before the action runs (Unit 1b), and no write-capable minted token co-resident (#157), #47's non-waivable exfil prerequisite was satisfied, so the widening became a pure triggering-actor admission. `roastpilot-factory[bot]` is now allowlisted (both suffix forms) on **both** the `claude-review` and `spec-grounded-review` invocations, so both Claude review lenses now fire on App-minted factory PRs; a fail-closed publish-summary conditional and the AGENTS.md roster text were corrected atomically. The fresh `factory-security-reviewer` D140 residual re-evaluation was **CLEAN** — the #194-tracked title/body-injection + forgeable-tracking-comment residual is the worst case for a factory author and unchanged, and step B still rejects `roastpilot-factory[bot]` as completion evidence (T-3/T-7). This admits the identity to the review lenses but does **NOT** unpause the factory (`FACTORY_PAUSED` stays `true`); it unblocks F1-S6's 9h supervised session, which will now receive the full roster. That decision's own options-analysis surfaced **[#192](https://github.com/syamaner/roastpilot-cloud/issues/192)** (**closed 5 Aug 2026** — its last unit landed via PR #211, below; was `ready-for-conventional-implementation`): `claude-review`'s live tool grant exceeds its own documented residual (tag-mode `Set`-union of tools, missing `ENV_SCRUB`). Its Unit-0 probe folded all three CI/review items and merged via [PR #193](https://github.com/syamaner/roastpilot-cloud/pull/193). The probe then ran in throwaway [PR #198](https://github.com/syamaner/roastpilot-cloud/pull/198) (now closed) and empirically confirmed the `gh pr comment --body-file` exfil primitive is live: step 7 published a file. Fast-track [PR #199](https://github.com/syamaner/roastpilot-cloud/pull/199) (squash `2d7829e`) merged, closing the public-commenter-injection + `gh pr comment` exfil channel by making `--allowedTools` exactly the inline-comment MCP tool, adding a blanket `Bash` deny, and pinning that no-Bash property in T24/T25. This was defense in depth, not full closure: #194 and #192 then stayed open because tag mode's arbitrary-absolute-path bare `Read` plus the inline-comment and `update_claude_comment` tracking-comment write channels left an independent `Read(env) -> comment` exfil path (#192's tool-grant work has since landed via #211, below). Cleanup [PR #200](https://github.com/syamaner/roastpilot-cloud/pull/200) (squash `a38ac94`) merged, removing the throwaway probe and restoring the integrity pins to the seven-workflow/four-invocation corpus. Documentation sync of the #199/#200 state landed via [PR #202](https://github.com/syamaner/roastpilot-cloud/pull/202) (squash `027ef23`), closing [#201](https://github.com/syamaner/roastpilot-cloud/issues/201). That reviewer's #193 pass also surfaced a P0, **[#194](https://github.com/syamaner/roastpilot-cloud/issues/194)** (open by design): `claude-review`'s comment-injection TOCTOU filter is a no-op for `pull_request` events, still live on every PR. Fast-tracked and merged same day as [PR #195](https://github.com/syamaner/roastpilot-cloud/pull/195) (squash `96b64df6`) — a partial, deliberately non-closing fix (`include_comments_by_actor`); real closure needed #192's tool-grant work (since landed via #211, below, closing #192); #194 stays open for the residual title/body-injection and forgeable-tracking-comment channels (verified via GitHub's `closingIssuesReferences` API, not just PR wording). <br>**[PR #204](https://github.com/syamaner/roastpilot-cloud/pull/204) (squash `0542a77`) merged 4 Aug 2026 — #192 Units 1+1b**, the structural closure of `claude-review`'s tool-grant axis. **Unit 1:** `--disallowedTools` names 37 tools (every reader, egress, execution, and harness tool except `ToolSearch` — the single deliberate §1.3 residual, which surfaces no denied tool), making `claude-review` a metadata-only lens: `--allowedTools` is only `mcp__github_inline_comment__create_inline_comment`, with the tag-mode `update_claude_comment` channel the sole other write sink. **Unit 1b:** restores base-owned configuration before the action runs. For `claude-review` the restore selects a retarget-hardened trusted revision (event-pinned `base.sha` only when `base.ref` byte-equals the default branch, else the default-branch tip; `--no-renames`); the rm-before-checkout ordering fix is applied to both the `claude-review` and `spec-grounded-review` restore steps. That closes the startup-execution vector; the `spec-grounded-review` restore itself still selects the raw `base.sha`, whose retarget-hardening is tracked as #205. `Refs #192, #194` — both **were then open** (verified via `closingIssuesReferences`; #192 has since closed via #211, below): the PR title/body injection and forgeable model-authored tracking comment residual remain under #194. Two follow-ups were then open, both since landed (see below): **Unit 2 (#192)** — a runtime fail-closed catalog assertion, and teaching the #146 completion-assertion the metadata-only review shape (the metadata-only lens reds that assertion non-deterministically today, non-blocking per #163; intersects [#184](https://github.com/syamaner/roastpilot-cloud/issues/184)); and **[#205](https://github.com/syamaner/roastpilot-cloud/issues/205)** — the raw-`base.sha` retarget weakness in the `spec-grounded-review` restore and the write-token publish job, its own adversarial round given the write token. This row and `AGENTS.md`'s `claude-review` roster entry were synced as **Unit 3 (#192)**.<br>**[PR #209](https://github.com/syamaner/roastpilot-cloud/pull/209) (squash `36cdf58`) merged 5 Aug 2026 — #205 closed**: one credential-free `resolve-trusted-revision` job (`permissions: {}`, anonymous `git ls-remote`, exactly-one byte-equal ref match defeats a decoy) emits a validated `trusted-sha` that all three `claude-code-review.yml` `base.sha` sites consume via `needs`, closing the raw-`base.sha` retarget weakness across the `spec-grounded-review` restore and the write-token publish job so the class cannot drift. Accepted residual **[#210](https://github.com/syamaner/roastpilot-cloud/issues/210)** (open): `needs:` delays the consumer's queuing so `cancel-in-progress` can fire late and a stale run briefly post an advisory finding — no cheap structural fix, revisit if real harm surfaces.<br>**[PR #211](https://github.com/syamaner/roastpilot-cloud/pull/211) (squash `0918e141`) merged 5 Aug 2026 — #192 Unit 2, closing #192.** Step C adds a fail-closed runtime SDK tool-catalog closure (`metadata_only=true` only when the init catalog is exactly the permitted residual `[ToolSearch]`, read from an **immutable workflow `env:` literal** rather than the mutable fixture — T37 pins literal==fixture); step B gains a metadata-only completion gate keyed on the **trusted SDK envelope** (`metadata_only && result_clean`, above the byte-frozen tool-bearing branch), teaching the #146 assertion the deliberately-metadata-only shape so it stops reding non-deterministically (claude-review's own run went green as the self-demo). `result_clean` requires one clean result plus zero denials across both the result summary (has()-gated) and per-invocation `tool_result` records — the denial-detection class. The `mcpServersObservable` cross-check was removed (operator decision; not a security boundary, step A still emits the server names as drift evidence). `Closes #192`; `Refs #194, #184` — both **stay open** (verified via `closingIssuesReferences`): the PR title/body prompt-injection channel and the forgeable model-authored tracking comment are unchanged, and #184's tool-bearing checklist fail-open is intersected not closed. Deferred follow-up **[#212](https://github.com/syamaner/roastpilot-cloud/issues/212)** (open): cross-check assistant `tool_use` invocations vs the permitted residual, contingent on evidence deny-by-name can be bypassed via dynamic ToolSearch discovery (relies on model-authored content; zero-instance). This row and `AGENTS.md`'s `claude-review` roster entry were re-synced by this doc-sync.<br>**[#217](https://github.com/syamaner/roastpilot-cloud/issues/217) — the metadata-only completion gate's silent-no-op fail-open closed (dark); #217 stays open for the operator-facing D143 disposition.** #211's step-B short-circuit accepted any run-bound tracking comment under `metadata_only && result_clean` alone, so a zero-turn run whose comment stayed the action's harness placeholder (`"I'll analyze this and get back to you."`) passed green — a live instance of the #146 fail-open D143 part-2 marks *no operator exception*. Step B now additionally requires the #183 terminal completion sentinel as positive model-authored evidence and falls through to the existing checklist/sentinel branches on any failed conjunct (fail-closed); the metadata-only posture is unchanged (no reader/credential/tool-grant change; #194/#204/#211 exfil closure intact). T36 was strengthened to lock the sentinel conjunct (a regression to the two-conjunct fail-open reds the workflow-contract test). [#184](https://github.com/syamaner/roastpilot-cloud/issues/184) (checklist-quote truncation fail-open) and [#212](https://github.com/syamaner/roastpilot-cloud/issues/212) (invocation cross-check) remain tracked residuals. Per **D150**, D143's "working Claude review lens" 9h prerequisite is re-scoped: it is satisfied by this metadata-only lens — the silent no-op now fails closed — together with the substantive pre-open floor (`factory-security-reviewer`/`qa` + local `codex review`) and the Codex connector; Defect B (a metadata-only lens cannot read the diff) is a deliberate #194/#204/#211 exfil-closure property, re-scoped not rebuilt (re-granting a reader is declined under D139's direction test). Non-activating (`FACTORY_PAUSED` stays `true`).<br>Merged: [#100](https://github.com/syamaner/roastpilot-cloud/pull/100), [#101](https://github.com/syamaner/roastpilot-cloud/pull/101), [#113](https://github.com/syamaner/roastpilot-cloud/pull/113), [#117](https://github.com/syamaner/roastpilot-cloud/pull/117), [#118](https://github.com/syamaner/roastpilot-cloud/pull/118), [#119](https://github.com/syamaner/roastpilot-cloud/pull/119), [#122](https://github.com/syamaner/roastpilot-cloud/pull/122), [#130](https://github.com/syamaner/roastpilot-cloud/pull/130), [#131](https://github.com/syamaner/roastpilot-cloud/pull/131), [#133](https://github.com/syamaner/roastpilot-cloud/pull/133), [#134](https://github.com/syamaner/roastpilot-cloud/pull/134), [#135](https://github.com/syamaner/roastpilot-cloud/pull/135), [#136](https://github.com/syamaner/roastpilot-cloud/pull/136), [#137](https://github.com/syamaner/roastpilot-cloud/pull/137), [#138](https://github.com/syamaner/roastpilot-cloud/pull/138), [#140](https://github.com/syamaner/roastpilot-cloud/pull/140), [#141](https://github.com/syamaner/roastpilot-cloud/pull/141), [#143](https://github.com/syamaner/roastpilot-cloud/pull/143), [#144](https://github.com/syamaner/roastpilot-cloud/pull/144), [#145](https://github.com/syamaner/roastpilot-cloud/pull/145), [#195](https://github.com/syamaner/roastpilot-cloud/pull/195), [#199](https://github.com/syamaner/roastpilot-cloud/pull/199), [#200](https://github.com/syamaner/roastpilot-cloud/pull/200), [#202](https://github.com/syamaner/roastpilot-cloud/pull/202), [#204](https://github.com/syamaner/roastpilot-cloud/pull/204), [#207](https://github.com/syamaner/roastpilot-cloud/pull/207), [#209](https://github.com/syamaner/roastpilot-cloud/pull/209), [#211](https://github.com/syamaner/roastpilot-cloud/pull/211), [#214](https://github.com/syamaner/roastpilot-cloud/pull/214), [#248](https://github.com/syamaner/roastpilot-cloud/pull/248). Decisions: [D100, D108-D140, D147, D150-D154](https://github.com/syamaner/roastpilot-plan/blob/main/roastpilot-cloud/factory.md). |
| F1-S8 DEV-Snowflake-secret CI isolation (human-gated Environment) | [#11](https://github.com/syamaner/roastpilot-cloud/issues/11) | **Done — closed 22 Aug 2026.** Supervised live `workflow_dispatch` (run 32600848432, on `main`) proved all acceptance: Environment review gate + real key-pair connection + grant audit + real deploy. The first dispatch's pre-deploy grant audit correctly failed closed on ~40 Snowflake **account-default** PUBLIC grants; the audit's PUBLIC check was redesigned to a property-based ownership model (D-11-A superseded → **D-11-B..E**, PR [#336](https://github.com/syamaner/roastpilot-cloud/pull/336)) — flag a PUBLIC grant iff it targets an object we own (DEV container/warehouse, non-default role/account-privilege, or a DEV reach via an allowlisted default role). Re-run passed live (219 pre / 300 post grants in-boundary) and deployed #310/#311 for real.<br>Merged: [#57](https://github.com/syamaner/roastpilot-cloud/pull/57), [#336](https://github.com/syamaner/roastpilot-cloud/pull/336). Decisions: [D136](https://github.com/syamaner/roastpilot-plan/blob/main/roastpilot-cloud/factory.md), D-11-B..E (on #11). AGENTS.md invariant-wording reconciliation **done** — [#337](https://github.com/syamaner/roastpilot-cloud/issues/337) (PR [#366](https://github.com/syamaner/roastpilot-cloud/pull/366), D-337-A/B) reconciled the literal wording to the two-layer D-11-B..E model across AGENTS.md (3 locations), the review-lens prompt + its contract test, and plan.md. |
| F1-S9 Anti-gaming quality gates (mutation testing + test-edit rule) | [#12](https://github.com/syamaner/roastpilot-cloud/issues/12) | Done — mutation testing (#68), the anti-gaming diff classifier (#64), and the spec-grounded review pipeline (read-only agent #74/#82/#83/#86/#87, privileged publish wiring #91) all merged. Reconciliation/revalidation completeness (#88/#89/#90) is complete, including complete reviewed-closing provenance, all-paths reference checks, generation-safe delete ownership, current-applicable reporting, and resolution-aware fallback exclusion. Publish is wired but NOT yet enabled for factory PRs; #47 remains the enable/security story and is no longer blocked on this completeness axis. |
| F1-S10 Factory operational safety (kill-switch, idempotency guards, provenance trailer) | [#13](https://github.com/syamaner/roastpilot-cloud/issues/13) | Done — 3 slices: kill-switch + runbook merged via #50; 429/Retry-After idempotency backoff merged via #53, with D114/#54 completing the bounded primary-reset and headerless-429 response contract; full provenance trailer (model ID, prompt/skill version, `Co-Authored-By`/`Signed-off-by`) merged via [#55](https://github.com/syamaner/roastpilot-cloud/pull/55). D116/#51 completes deterministic pause/disabled-window triage backfill with exact-generation authorization across its seven thin slices. Aggregate cost caps (factory.md §13 point 7) are **N/A by billing model, not a pending operator task** (D102, 18 Jul 2026 — no metered Anthropic/Actions spend to cap; see `docs/factory-runbook.md`). |
| F1-S11 Factory regression-eval harness | [#14](https://github.com/syamaner/roastpilot-cloud/issues/14) | **In progress.** The F1-S6 dry-run baseline now exists (#9), unblocking S11. **14a authorization/product contract is complete** — operator-ratified 15 Aug 2026 ([#14](https://github.com/syamaner/roastpilot-cloud/issues/14) `issuecomment-5304260445` / `-5304442943`): **recorded-mode first** behind a `RecordedProvider` seam, so #14 reaches a *harness-validated / model-regression-pending* state and does **not** fully close — live pinned-provider execution is a separate later transition owning its own D140 platform disposition, a fresh `factory-security-reviewer` re-evaluation, and a [#237](https://github.com/syamaner/roastpilot-cloud/issues/237)-style read-confinement analysis; and a **separate fail-closed `FACTORY_EVAL_ENABLED`** eval pause (independent of `FACTORY_PAUSED`, created dark, not during the build) gates any future eval-job activation, with 14g manual/inactive through the 14h proof. The remaining D136 slices (14b held-out corpus → 14c schema/loader + deterministic scorers → 14d/14e write-credential-free replay producers → 14f fresh-checkout outcome runner → 14g orchestration/drift gate → 14h supervised proof) are delivered serially from `main`, conventional/interactive, each with factory-security + QA review (corpus, contract, and baseline slices also product-PM). Under D140, no eval job activates without its operator-ratified platform disposition plus that fail-closed eval pause; `FACTORY_PAUSED` stayed `true` during this 14x eval build (it was **unpaused to `false` on 18 Aug 2026** for C2 delivery, then set back to `true` under D-ToS-1 on 31 Aug 2026; see the Factory status block above for current state; this row records the 14x era) and the eval enable variable was not created during the build.<br>Decisions: [D136, D140](https://github.com/syamaner/roastpilot-plan/blob/main/roastpilot-cloud/factory.md). |

## C2 story status

C2 Schema kicked off 18 Aug 2026 (factory-first). Stories
[#307](https://github.com/syamaner/roastpilot-cloud/issues/307)–[#317](https://github.com/syamaner/roastpilot-cloud/issues/317)
filed under `epic:C2` (see GitHub for per-issue detail). Build the DAG in order:
the base DDL (C2-S1, #307) lands before its dependents.

| Story | Issue | Status |
|---|---|---|
| C2-S1 Base DDL migration (five tables + artifact stage) | [#307](https://github.com/syamaner/roastpilot-cloud/issues/307) | **Done — merged via [#323](https://github.com/syamaner/roastpilot-cloud/pull/323).** Enumerated-column AC rebuild of the closed #318 (bounced on 5 schema divergences from a compare-to-§4 AC); `schema-migration-reviewer` + `privacy-auditor` clean pre-open. Routed conventional: 506 combined lines exceeded the factory envelope (coverage kept, not trimmed). Deferred residual [#321](https://github.com/syamaner/roastpilot-cloud/issues/321) is unrelated (a #320 factory-pipeline note). |
| C2-S3 Secure views (`roast_by_slug` + `reviews_by_roast`) | [#311](https://github.com/syamaner/roastpilot-cloud/issues/311) | **Done — merged via [#332](https://github.com/syamaner/roastpilot-cloud/pull/332).** First **hands-off** factory C2 build: raised issue → enumerated-AC `story-planner` contract → triage bot `ready-to-implement` → factory implement agent → publisher opened the PR (single commit, 199 combined lines, envelope-passed) with no orchestrator code involvement. The Codex connector then found two genuine fixes the factory cannot self-fold (owner-task-apply / dial-1 dark pending [#237](https://github.com/syamaner/roastpilot-cloud/issues/237)) — `OBJECT_CONSTRUCT_KEEP_NULL` (six-key curve contract holds for nullable telemetry) and `COPY GRANTS` (grants survive the repeatable re-apply once #317 lands) — folded conventionally. `schema-migration-reviewer` + `privacy-auditor` CONFIRMED-SOUND. Documented residuals: correlated-subquery FP (live #11 verify only); duplicate-id write-path-owned (#313/#317); whole-`summary` PII constraint **now owned by [#431](https://github.com/syamaner/roastpilot-cloud/issues/431)**, not C4/#315 — that routing was mistaken and left the residual orphaned, because #315 was a field-mapping *assertion test* that could not add an enforcement boundary and closed 24 Aug without doing so. Proof: the factory's build-half runs hands-off end-to-end; the fold-half is the concrete #237/dial-1 gap. |
| C2-S4 RECOMPUTE_REFERENCE_SUMMARY proc + derivation rules | [#310](https://github.com/syamaner/roastpilot-cloud/issues/310) | **Done — merged via [#334](https://github.com/syamaner/roastpilot-cloud/pull/334).** Second **hands-off** factory C2 build: enumerated-AC `story-planner` contract (the two-anchor derivation resolved from fixture arithmetic — `started_at_utc` for the telemetry temperature join, `beans_added_at_utc` for the charge-relative FC-time metric) → triage bot `ready-to-implement` → factory implement agent → publisher opened the PR (single commit, envelope-passed) with no orchestrator code. The build-half ran hands-off; the fold-half then took **three** conventional rounds of real Snowflake deploy/semantics fixes offline gates + Claude reviewers structurally can't catch, each surfaced by the cross-family Codex connector: `copy grants` clause position + `$$` body delimiters (fold-1, D-334-A); an un-flattenable correlated `min_by` scalar subquery rewritten to deterministic `ROW_NUMBER()` ranked CTEs + a tie-determinism fix (fold-2, D-334-B); and a VARIANT JSON-null NEG-E gap closed by cast-before-null-check (fold-3, D-334-C). `schema-migration-reviewer` CONFIRMED-SOUND (×4) + `privacy-auditor` PASS; connector clean on both channels; `pr-triage` MERGEABLE. Accepted non-fail-open residuals: `started_at_utc`-null degenerate ranking + true VARIANT-null runtime semantics (both live-#11-DEV-gated). Grants on the proc are #317. **Repeated evidence: hands-off BUILD is solid; the FOLD-half for Snowflake procs needs live #11 / dial-1 (#237) to converge. #310 unblocks #313/#314.** |
| C2-S5 SUBMIT_REVIEW proc (hashed IP + 30-day purge) | [#313](https://github.com/syamaner/roastpilot-cloud/issues/313) | **Done — merged via [#339](https://github.com/syamaner/roastpilot-cloud/pull/339); live-deploy-validated on ROASTPILOT_DEV (run 32636880462, `scripts_applied=1`, grant audit clean).** First C2 proc built against the live #11 gate and the first with **zero post-merge fold rounds** — pre-open review carrying the L134-banked Snowflake specifics got the deploy semantics right, and the live deploy confirmed it. Conventional/interactive: `story-planner` contract → 3 operator-ratified decisions (**D-313-A** proc takes the public slug not `roast_id`, since PUBLIC_WEB can't hold an internal id; **D-313-B** raw IP never enters Snowflake — the proc validates a pre-computed 64-hex SHA-256 and RAISEs otherwise, pinning C5 to emit the digest; **D-313-C** AC-LIVE) → Codex-MCP → **four pre-open `codex review` folds** (write-trio atomicity → one all-or-nothing `begin transaction`; visibility TOCTOU → visibility-qualified `INSERT…SELECT` + `sqlrowcount<>1→raise` inside the txn; purge boundary `<`→`<=`; IF colon-bind → bare) → `schema-migration-reviewer` CONFIRMED-SOUND ×2 + `privacy-auditor` PASS. Connector purge-dormancy P1 **reject-in-thread** (`pr-triage`/D23: plan.md §8 mandates "no cron, no serverless task"; table-wide purge + salted-hash-never-projected = fail-safe). **D-313-D** closed AC-LIVE on the passed deploy-validation + offline evidence (16 contract tests, full mutation battery, 3 domain reviewers): the behavioural half was blocked by legitimate role isolation (`ROASTPILOT_ADMIN` siloed from CI-role-owned DEV objects) and is covered by compile+create. Grant on the proc is #317. |
| C2-S6 DELETE_ROAST proc (row cascade; stage REMOVE → #341) | [#314](https://github.com/syamaner/roastpilot-cloud/issues/314) | **Done — merged via [#342](https://github.com/syamaner/roastpilot-cloud/pull/342); live-deploy-validated on ROASTPILOT_DEV (run 32649254129, `scripts_applied=1`, grant audit clean).** Owner/agent revocation path: internal `id`, **no visibility filter** (D-314-A — must delete private roasts); UUID guard, ambiguous-id fail-closed (pre-check + authoritative in-txn `sqlrowcount<>1`, D-314-H), idempotent no-op (D-314-D); transactional row-cascade (tasting_reviews/roast_telemetry/roast_artifacts rows + cloud_roasts row) + `app.`-qualified recompute. **The stage-file `REMOVE` was SPLIT to [#341](https://github.com/syamaner/roastpilot-cloud/issues/341) (D-314-I)** — the cross-family floor found its `stage_path` format/`@`-prefix/concurrency are an undefined C3 connector contract, so guessing a destructive `REMOVE` was unsafe; #341 was gated to land before C3 writes artifacts (in C2 no real staged artifacts existed). **That boundary has since been crossed** — #417 Unit 1 landed the `stage_path` contract in `d15471d` — and #341 is now gated by a different and stronger constraint, **D-341-B**: the `idempotency_key` its destructive prefix derives from is agent-writable, so the UUID grammar gives containment but not provenance and `delete_roast(A)` could silently remove roast B's staged files. It stays `wait-to-implement` until an immutable or proven roast-to-run association, or a privilege boundary, exists. `privacy-auditor` PASS + `schema-migration-reviewer` CONFIRMED-SOUND + `qa` PASS; connector CLEAN on the final head. Two P1s `pr-triage`-adjudicated (D23): stage-REMOVE deferral sound (Rigour Calibration reject-what-is-not-used); concurrency-orphan accept-and-document (structurally invisible via the `reviews_by_roast` inner join + recompute-reads-through-roast + age-based IP purge). plan.md reconciled — `stage_path` is `<run_id>/…` (D-314-F). Grant on the proc is #317. **Two conventional halts on genuine judgment calls (the run_id must-block, the C3-contract dependency) — the conservative-merge interpretation held; nothing was force-merged.** |
| C2-S7 Roles/grants migration — the PUBLIC_WEB boundary keystone | [#317](https://github.com/syamaner/roastpilot-cloud/issues/317) | **Done — merged via [#344](https://github.com/syamaner/roastpilot-cloud/pull/344) → [#346](https://github.com/syamaner/roastpilot-cloud/pull/346) → [#347](https://github.com/syamaner/roastpilot-cloud/pull/347); AC-10 live-validated on ROASTPILOT_DEV (run 32664173130, `scripts_applied=1`, grant audit clean).** The grant model + an offline fail-closed exact-manifest gate (`check_grant_manifest.py`, wired into CI + mutation). **Converged through the live gate across 3 PRs / 3 dispatches — each AC-10 deploy revealed a layer of what the intentionally-minimal deploy role can't grant (invisible offline):** #344 (15 grants) failed on account-level `DATABASE/WAREHOUSE` USAGE (42501, D-317-D); #346 (11 grants) failed on `SCHEMA` USAGE (D-317-E); #347 (9 objects-only grants) PASSED. **Final model:** the migration grants the 9 object-level grants the deploy role owns (PUBLIC_WEB → SELECT on the two secure views + `USAGE ON PROCEDURE submit_review`; ROASTPILOT_AGENT → table DML ×5 + stage READ/WRITE); the account/schema-level prerequisites (`USAGE ON DATABASE/SCHEMA/WAREHOUSE`) are **operator-run ACCOUNTADMIN DDL** (D106-class). Decisions: D-317-A (defer agent proc-USAGE → C3/C6), D-317-C (defer application-role live audit → [#345](https://github.com/syamaner/roastpilot-cloud/issues/345)), D-317-D/E (grant-ownership split). Every lens across the 3 PRs: `schema-migration-reviewer` CONFIRMED-SOUND, `privacy-auditor` PASS, `factory-security-reviewer` CONFIRMED-SOUND (ci.yml + factory-guard edit), `qa` PASS, `codex review` clean, connector 👍/adjudicated (P1 live-audit gap → #345; P2 provision-roles → rejected D106), `pr-triage` MERGEABLE; all merges operator-authorized. **Residuals:** [#345](https://github.com/syamaner/roastpilot-cloud/issues/345) **now DONE** (live app-role audit delivered via [#357](https://github.com/syamaner/roastpilot-cloud/pull/357); see the dedicated C2-S7-residual row below); #308 (operator role + account/schema-grant provisioning runbook) is **now CLOSED**. **KEY: the live #11 gate is the only control that catches deploy-role-privilege mismatches — 3 dispatches converged the keystone that all 6 offline lenses passed as correct.** |
| C2-S11 Preview/CI synthetic-telemetry seed pipeline (D101) | [#312](https://github.com/syamaner/roastpilot-cloud/issues/312) | **Done — 3 conventional slices merged:** [#349](https://github.com/syamaner/roastpilot-cloud/pull/349) (seed validator + fail-closed allowlist prod-guard + seeded-RNG synthesisers); [#350](https://github.com/syamaner/roastpilot-cloud/pull/350) (fail-closed M1 export parser + a de-identified **real** 2-session fixture at `snowflake/fixtures/m1-export/` — also **satisfies C2-S9 [#309]**, closed); [#351](https://github.com/syamaner/roastpilot-cloud/pull/351) (fan-out generator: 24 synthetic roasts × 12 `(bean_origin, roast_level)` groups with bounded per-roast perturbation + provenance-synthesised timestamps [intervals preserved], prod-guarded loader with an injected `execute` seam, offline CLI module, + a **partial** offline `validateSeedOutput` `data_quality_violations` stand-in). **The live Snowflake seed-load adapter (D-312-J) landed as [#356](https://github.com/syamaner/roastpilot-cloud/issues/356)** — an operator-run Python loader + read-only validator; it live-seeded DEV on 26 Aug (1230 rows), so C2-S8 [#316]'s live validation against seeded rows is now satisfied. The offline `validateSeedOutput` reconciles the three summary aggregates but does **not** validate the four FC/drop temperature statistics (`first_crack_temp_avg_c`/`stddev_c`, `drop_temp_avg_c`/`stddev_c`); those are **cross-table telemetry-derived aggregates computed by the recompute proc (C2-S4 [#310])** — NOT the C2-S8 [#316] `data_quality_violations` view, whose scope is the four single-column would-be constraints (score/rating 1–5, sliders 0–100, visibility enum, duplicate idempotency_key) per **D-316-C** (corrected from an earlier over-broad wording that mis-assigned these aggregates to #316). Their **behavioral validation against seeded outputs is now discharged (via #356)** — `test_recompute_summary.py` is structural (token/region shape only), and the #356 live validator confirmed all 12 `(bean_origin, roast_level)` temp-aggregate groups match the offline recompute re-derivation within 1e-6 on live-seeded DEV (the same dependency as #316's D-316-A, both cleared by #356). **The parser grammar was PARKED then rebuilt against the REAL export shape** (operator decisions D-312-D/E/F: the real `roast.jsonl`/`summary.json` field names, not the plan.md destination-column names; `bean_origin`/`roast_level` synthesised since absent from M1) — plan.md §4/§9 reconciled. PR-2 converged ~32 findings over 19 pre-open `codex review` floor rounds + 4 connector cycles + `schema-migration-reviewer` CONFIRMED-SOUND ×2 + `privacy-auditor` PASS ×2 + `qa`; the terminal free-text IP/Fahrenheit sanitizer edges are **documented zero-instance residuals** (D-312-M/N, operator-accepted) — the must-blocks are enforced BY CONSTRUCTION (the generator emits only null/synthetic-constant free-text + closed Celsius-numeric variants), `pr-triage` independently verified unreachability. Decisions D-312-A…N. **Unblocks C2-S8 [#316] (`data_quality_violations` view) + C2-S10 [#315] (summary-mapping test).** |
| C2-S9 Real MCP export fixture (data-only) | [#309](https://github.com/syamaner/roastpilot-cloud/issues/309) | **Done — closed via [#350](https://github.com/syamaner/roastpilot-cloud/pull/350).** A de-identified **real** 2-session `roastpilot-agent` export at `snowflake/fixtures/m1-export/session-{1,2}/` (shape verbatim; only `session_id` synthesised; PII scan clean), the shared contract fixture the seed pipeline (C2-S11) and the mapping test (C2-S10 [#315]) map against. A hand-authored synthetic fixture is banned here (D-312-F) — it masked the shape mismatch that parked Slice 2. |
| C2-S10 Summary-variant field-mapping contract test | [#315](https://github.com/syamaner/roastpilot-cloud/issues/315) | **Done — merged via [#353](https://github.com/syamaner/roastpilot-cloud/pull/353); CLOSED.** A Vitest contract test pinning the six `summary` VARIANT fields the recompute proc reads against the real M1-export fixture, + absence assertions (no FC/drop temp in summary → sourced from telemetry; no synthesised `bean_origin`/`roast_level`; the `metrics` decoy not the source), each with a deep-clone mutation check. Grounded on the real fixture + `R__proc_recompute_summary.sql`, not plan.md. **Zero post-open review rounds** (the tighter-first-cut-spec antidote to #312): schema-migration-reviewer CONFIRMED-SOUND, qa NEEDS-WORK→both mutation-proven gaps folded pre-open (dead malformed-ISO check; untested/too-weak `^` anchor → un-anchored), codex-review P2 (bind-to-proc consumer-drift) accept-and-documented as out-of-scope (**D-315-A**, pr-triage-concurred — the proc is #310's, the AC covers source-shape drift), connector clean verdict. |
| C2-S8 `data_quality_violations` view | [#316](https://github.com/syamaner/roastpilot-cloud/issues/316) | **View delivered + AC-10 live-deploy-validated — merged via [#354](https://github.com/syamaner/roastpilot-cloud/pull/354); AC-10 PASSED on ROASTPILOT_DEV (run 32751084213, `Applying R__data_quality_view.sql … scripts_applied=1`, pre/post grant audit clean, boundary held).** A repeatable view (`R__data_quality_view.sql`) = nine UNION-ALL branches surfacing the **four** declarative would-be constraints (score/operator_rating 1–5, five sliders 0–100, visibility enum, duplicate idempotency_key), mirroring `rules.ts` so it stays empty on the seed; projects only non-PII metadata (`table_name, row_identity, field, rule`), granted to nobody (no `copy grants` → re-apply resets owner-only, fail-closed). Offline oracle+SQL-parity contract test. **Full gauntlet:** schema-migration-reviewer CONFIRMED-SOUND ×2, privacy-auditor PASS, qa (parity-tautology fold), codex-review CLEAN, connector clean. **D-316-C** fenced four scope-expansions (temp-aggregate/IP-retention/orphan-FK/dup-slug) as out-of-scope (the #312 balloon trap; pr-triage D23-concurred). **D-316-B** slider/operator_rating flagged only when non-null (mirrors rules.ts + the nullable seed). **D-316-A discharged (via [#356](https://github.com/syamaner/roastpilot-cloud/issues/356)):** the live \"zero rows on **seeded** DEV\" assertion passed 26 Aug — `data_quality_violations = 0` non-vacuous on live-seeded ROASTPILOT_DEV (1230 rows, via #356/#367). |
| C2-S7 residual (D-317-C) — live app-role grant audit (PUBLIC_WEB + ROASTPILOT_AGENT) | [#345](https://github.com/syamaner/roastpilot-cloud/issues/345) | **Done — merged via [#357](https://github.com/syamaner/roastpilot-cloud/pull/357) (squash `87af0f6`); AC-10 live-validated on ROASTPILOT_DEV (run 32840781328, operator-approved gate): both pre- and post-deploy assert "PUBLIC_WEB/ROASTPILOT_AGENT exactly match their manifests with zero future grants visible" against the cleaned grant state (DEV_CI_WH revoked, ROASTPILOT_WH restored, schema USAGE granted per D-345-E/F/G).** Extends the live grant audit from the PUBLIC boundary (#11) to the two application roles: DEV.APP object exact-match + a shared-warehouse allowlist (`{ROASTPILOT_WH}`, the D106 account-level shared warehouse) + a PUBLIC_WEB cross-env guard (owned-DB family `{ROASTPILOT_DEV, ROASTPILOT_PREVIEW, ROASTPILOT}` + name-exact + priv-exact + grant_option fail-closed). **The cross-family `codex review` floor was load-bearing** — it caught ~7 real fail-opens the mandatory Claude lens passed each round, including the D106 misframing that started the arc from an orchestrator error (calling the shared `ROASTPILOT_WH` grant "drift"); corrected against factory.md D106 (D-345-D/E). The arc converged where the connector never posts a clean 👍 (it re-derives the `MANAGE GRANTS`-forbidden completeness limit + the #358 agent cross-env gap as permanent residuals every round): `pr-triage` (D23) reframed the never-clean-connector as mechanical thread-resolution + an operator merge-call (Codex is advisory-not-required), and the operator approved the merge over the three dispositioned residuals. Decisions D-345-A…G. **Residual: [#358](https://github.com/syamaner/roastpilot-cloud/issues/358)** (per-env app-role cross-env audit — the DEV gate is blind to prod/preview object escalation; C7-gated). **KEY: the grants-ownership-boundary lesson extends to provisioning *decisions* — check factory.md D106 before advising revoke/keep on any grant; the cross-family codex lens is the load-bearing control on grant boundaries.** |
| C2-S2 Account-role provisioning runbook | [#308](https://github.com/syamaner/roastpilot-cloud/issues/308) | **Closed.** The D106-class account-role provisioning it covered is no longer tracked as an open C2 residual. Open C2 residuals: **#341** (DELETE_ROAST stage-file REMOVE — its C3 `stage_path` dependency is **met**, #417 Unit 1 landed it in `d15471d`, and D-341-A settles the mechanism, but the story is **GATED AGAIN by D-341-B**: the `idempotency_key` the destructive prefix derives from is agent-writable, so the UUID grammar gives containment but not provenance and `delete_roast(A)` could silently remove roast B's staged files. Stays `wait-to-implement` until an immutable or proven roast-to-run association, or a privilege boundary, exists — see the C2 section above), **#358** (per-env app-role cross-env grant audit, D-345 residual, C7-gated). Done since last sync: **[#356](https://github.com/syamaner/roastpilot-cloud/issues/356)** (D-312-J live-seed-load adapter — done 26 Aug: operator-unblocked live seed of `ROASTPILOT_DEV` (1230 rows) + read-only validation passed, `data_quality_violations = 0` non-vacuous + 12 temp-aggregate groups matched → discharges the #316 D-316-A live-seeded-empty assertion **and** the #310 temp-aggregate behavioural residual; U1/U2/U3/emit [#360](https://github.com/syamaner/roastpilot-cloud/pull/360)/[#361](https://github.com/syamaner/roastpilot-cloud/pull/361)/[#362](https://github.com/syamaner/roastpilot-cloud/pull/362)/[#363](https://github.com/syamaner/roastpilot-cloud/pull/363) + the D-356-H live-bug fix [#367](https://github.com/syamaner/roastpilot-cloud/pull/367)), **[#337](https://github.com/syamaner/roastpilot-cloud/issues/337)** (AGENTS.md PUBLIC-grant wording reconciliation → two-layer D-11-B..E, PR #366, D-337-A/B). #11 live DEV-CI gate available; that it is *run* post-merge is **operator convention, not a mechanism** (nothing forces the run to be post-merge — see the C2 section above). Distinct axis: *which* refs may obtain the writable key is now a mechanism — the `dev-snowflake-ci` protected-branches-only Environment policy — codified under [#437](https://github.com/syamaner/roastpilot-cloud/issues/437) (**CLOSED via #489**). |

This registry is authoritative for current delivery status. Verify GitHub
issue, project, label, and PR fields against it before and after each
transition, and reconcile any discrepancy under D135.

## C9 Cloud sync server (D220): delivery-unit state (planning only)

This block records the D220 software delivery plan inside the existing C9
Cloud sync server epic. C9-C0 through C9-C4 are delivery units, not the original
Cloud epics C1 Scaffold through C4 Public page. The C9 epic dependency remains
C2 Schema. The build route is interactive (D98 superseded).

The authoritative ordered plan and activation gates are pinned in
[Plan §11](https://github.com/syamaner/roastpilot-plan/blob/3e33bb140fe600740ea00b85046f2e4aef4ccc9c/cloud-sync-plan.md#11-ordered-per-repository-pr-plan-b7),
[Plan §12](https://github.com/syamaner/roastpilot-plan/blob/3e33bb140fe600740ea00b85046f2e4aef4ccc9c/cloud-sync-plan.md#12-activation-gates-b8),
and the [Cloud decisions](https://github.com/syamaner/roastpilot-plan/blob/3e33bb140fe600740ea00b85046f2e4aef4ccc9c/roastpilot-cloud/plan.md#1-decisions-this-drill-down).
P0 merged in Plan PR #82 at that Plan pin. Agent A0 was delivered in Agent
PR #1065, merged at `5e9bb83a7c31d5287844c29ec4efc29c11e25bb6`.

| Unit | Scope | Depends on | Predicted reviewers | Status |
|---|---|---|---|---|
| C9-C0 | C9 epic or state docs | P0 | Sufficient independent docs review; product audit only for suspected drift | This PR; documentation/state only |
| C9-C1 | Curated projections and schema: private operator-note field, consent, tombstones, version | C9-C0 | Security, schema-migration, privacy | Not started |
| C9-C2 | Write ordering, acknowledgement and idempotency; cover or disable every accepted path | C9-C1 | Security; schema-migration and privacy if fields change | Not started |
| C9-C3 | Reviews HTTP GET/ETag/pagination within the two-view boundary | C9-C1 | Security | Not started |
| C9-C4 | Offline verifier and qualification procedure, delivery only | C9-C2 | Security, qa | Not started |

These predicted reviewers are lenses, not a fixed role roster. Re-derive routing
from each actual diff under the AGENTS.md Code Review Rubric; add applicable
reviewers and never silently remove a predicted lens. Each later unit needs its
own PR, a fresh main and Plan binding, a full current issue snapshot, and a
ratified planner contract before implementation delegation.

Cloud contracts precede any activated client. Agent E15-E1 waits for the C9-C1
contract, E15-E3 for the C9-C2 contract, and E15-E7 for C9-C3. Cloud #576 and
Agent #955 remain OPEN until all approved software scope is delivered and
independently audited. This C0 entry delivers documentation/state only.

| Gate | Meaning | State |
|---|---|---|
| G1 | Authorised synthetic DEV concurrency, role and procedure qualification. | operator-only; not performed |
| G2 | Deployed-caller and data compatibility checks. | operator-only; not performed |
| G3 | Target packaging and resource evidence. | operator-only; not performed |
| G4 | Credential provisioning. | operator-only; not performed |
| G5 | Deployment. | operator-only; not performed |
| G6 | Feature activation. | operator-only; not performed |

Documents, mocks and software delivery cannot satisfy them.
The feature stays off until G1-G6 are met.
Unqualified server consistency fails closed, with no client-only fallback.
This software delivery does not establish runtime or live-cloud qualification,
upload, deployment, credential, hardware or feature-activation completion.

Delivery follows the current interactive model, with human merge. The factory
remains decommissioned. This planning record grants no pipeline powers and
changes no activation authority.

### C9 delivery-state correction (Cloud c2ad512, after #604)

The historical C9-C0 through C9-C4 rows at base c2ad512 are the C0-time record and stay unchanged. "This PR" in row C9-C0 means #577.

| Unit | Merged PRs (first-parent) | Software | Operator evidence | Activation |
|---|---|---|---|---|
| C0 | #577 | software merged | operator evidence pending | activation withheld |
| C1 | #578 | software merged | operator evidence pending | activation withheld |
| C2 | #582 | software merged | operator evidence pending | activation withheld |
| C3 | #583, #584 | software merged | operator evidence pending | activation withheld |
| C4 | #585, #587, #588, #592, #593, #594, #595, #596, #597, #598, #601, #602, #603 | software merged in part | operator evidence pending | activation withheld |
| curated v2 summary follow-up | #604 | software merged | operator evidence pending | activation withheld |

The PR adding `docs/runbooks/c9-coordinated-write-qualification.md` delivers the checklist, pending independent audit, separately from the merged C4 software.
The bound [Plan ff1eba10](https://github.com/syamaner/roastpilot-plan/blob/ff1eba10bd2ccc6693db446de1b4009da2c55b34/cloud-sync-plan.md) records D221 coordination, D222 GLOBAL, D223 deletion and stage residual, D226 credential and paging key, D228 uncached rendering and D229 legacy-cache completion.
G1–G6 states are unchanged in the gate table above.
Cloud #576 and Agent #955 remain OPEN pending independent audit.
The factory remains decommissioned. This correction grants no pipeline powers.

### C9 software-audit reconciliation (Cloud d70d7d45, after #605)

This additive entry follows the #604-era correction above, which stays unchanged. Its "software merged in part" C4 row and its "pending independent audit" statements are historical records of the state before #605 and the audit below. The following entry gives the current status.

#605 preserved the C0-time bytes and added that correction. Its reviewed head `44fd7e11` and squash share tree `02fc4a6d3b282f77252bbb6876cf30e77378e974`, with sole squash parent `c2ad512e`.

The independent static and supplemental software audit recorded on Cloud #576 (comment 8150414981) covered Cloud `d70d7d455ad3c676f4589b13b47cc10e74ddc129` against Plan `ff1eba10bd2ccc6693db446de1b4009da2c55b34` and found no current software defect against the ratified C0–C4 requirements.

C4 offline software is delivered by #585, #587, #588, #592–#598, #601–#603 and #605. It covers offline instruments and qualification procedures only. The coordinated-write trial is a checklist with no live result.

Remaining duties before rollout, carried from the audit

- A separate v2 inventory, including legacy collisions, precedes rollout. The seed audit cannot substitute for it.
- Agent exports stay closed and versioned and prove clock alignment before any v2 upload.
- Agent E1/E2/E3 create with `operator_notes` as JSON null and send private note intent as a separate versioned field patch. Initial null never acknowledges local text. Rejected notes stay local and visibly unsynced without blocking sharing or newer consent. Explicit clear stays distinct from omission, and acknowledgement binds to the current per-field intent, including on retry after a lost create response.
- G1 must verify owner-context support, transaction continuity, visibility and recomputation for account-level GLOBAL inspection under owner contract SHA-256 `a307d9c90e6f262f5d2216051a30652ac753d4fd2dee47c3a549e76d2e3fc2f6`. G5 retains that prerequisite. No fallback or privilege expansion is authorised.
- Exact numeric disagreement stops qualification. No tolerance exists.
- Actual Agent caching and refresh remain outstanding. Feedback is read only through authenticated HTTP.
- Existing appliance SELECT access to private notes and reviewer IP hashes, and stage READ/WRITE, are rollout risks. A least-privilege review precedes G1/G2, covering stage removal and overwrite, legacy callers, alternate paths and operational roles.

Cloud #576 and Agent #955 remain OPEN. A separate approval governs merge of this entry and any #576 disposition.
G1–G6 remain operator-only and unperformed in the gate table above, and cloud sync stays off.
This entry claims no deployment, qualification, credential provisioning, grant change, feature activation, hardware, production or end-to-end readiness.
The factory remains decommissioned. This entry grants no pipeline powers.

## Epic order

C1 Scaffold → F1 Factory → C2 Schema → C3 Sync → C4 Public page → C5 Reviews
→ C6 References → C7 Ops → C8 Analysis (optional).

C2–C8 story issues are not pre-created; decomposition (`to-issues`, F1-S5) is
itself factory work, PM-reviewed per-epic at kickoff.

## Build process

**All work ships via the compliant model** (superseding the retired factory-first
plan): the interactive orchestrator (Claude Code, an official interface) + the
review sub-agents it spawns, **Codex** (implementer + the official GitHub
code-review connector), and a **human merge**. This applies to every epic,
including any current or future epic work (C7 Ops, C8) — the "C2 onward is factory-first" rule below is
**retired** along with the factory (see the decommission notice at the top).

- **C1 and F1** were conventional — an interactive agent or human, one PR per
  planned review unit. (F1 built the now-decommissioned factory; historical.)
- ~~**C2 onward**: factory-first~~ — **RETIRED.** The issue-driven headless-agent
  pipeline is decommissioned (non-compliant). **Any future epic ships via the
  compliant model above.** (History, unchanged below: a few early C2 stories —
  e.g. C2-S3 / C2-S4 — did ship through the factory before its decommission;
  from the D-ToS-1 pause onward everything, C3–C6 and C-UI included, shipped via
  the compliant model.)

`factory.md` in the plan repo describes the decommissioned pipeline and is
historical reference only.

## Working rules

1. Read `roastpilot-plan/roastpilot-cloud/plan.md` (the relevant epic
   section) before starting.
2. Read this registry for current story status.
3. Read the GitHub issue and any comments; confirm acceptance criteria.
4. Branch: `feature/{issue-number}-{slug}`.
5. One PR per planned review unit. The PR that completes a story updates this
   table in the same PR — file state and GitHub state must never drift.
6. Full rules, stack conventions, PR hygiene, and the review rubric:
   [`AGENTS.md`](../../AGENTS.md).

## Protected branches (never delete)

These carry commits that exist nowhere else. Both were swept from the remote
by mistake on 27 Jul 2026 and restored from a local clone the same day,
verified sha-for-sha. The reason they were protected had only ever been
recorded in session context, which is why the sweep looked routine. It is
recorded here instead.

| Branch | Head | Why protected |
|---|---|---|
| `feature/12-spec-grounded-publish-90-1-base-sha` | `4b089ed` | [PR #92](https://github.com/syamaner/roastpilot-cloud/pull/92) was **closed, not merged**; carries 1 commit not in `main`. |
| `feature/12-spec-grounded-publish-90-5-kind-aware-revalidation` | `a7d278d` | Never had a PR at all; carries 1 commit not in `main`. |

Neither may be deleted until someone confirms its content is genuinely
superseded and records that confirmation here.

**Before deleting any remote branch**, treat it as a manual, careful operator
action. There is deliberately no script and no copy-pasteable recipe here, and
that is the conclusion of PR #156 rather than an omission.

Two attempts were made to make this safe and repeatable. The first was an
executable check; it took twelve rounds of adversarial review, found real
defects at a steady rate, never converged, and failed the one live case it was
used on — asked about a squash-merged branch it reported 30 unique commits and
refused, because squash-merging breaks ancestry. The second was a documented
shell procedure replacing it; adversarial review found three issues, then
seven, then nine, several of them re-treads of hazards the script had already
fixed. Removing the script had not removed the hazards, because they live in
git rather than in the tool, and a copy-pasteable recipe is executed as
literally as a script while being reviewed less.

The hazards are real and worth knowing before you delete anything:

- **A squash-merged branch's commits are not reachable from `main`**, so a
  reachability count calls them unique. GitHub's merge state is the signal —
  but a merged branch can be reused, and the historical PR still reports
  `MERGED` while the new commits exist nowhere else.
- **The evidence you gather describes the FETCH repository; the delete acts on
  the PUSH one.** Divergent or multiple push URLs, `receivepack`/`uploadpack`
  overrides, `core.sshCommand`, `GIT_SSH_COMMAND`, and `ext::` helpers can each
  make those two different repositories.
- **Several repository states silently falsify the count**: graft files,
  `refs/replace/*` entries, shallow boundaries, and symbolic refs on either the
  remote or the local side. An alias to `main` reports zero unique commits, and
  deleting it takes main's target with it.
- **Nothing binds your check to your delete** unless you lease it, and a branch
  name or commit subject is untrusted input to whatever terminal you read the
  evidence in.

Each of those has a worked reproduction in **PR #156's review history**. Read
it before deleting anything you are not certain about, and prefer asking to
guessing — the two branches above were deleted by mistake exactly once, by a
sweep that looked routine.
