# NEXUS-002 — Security, isolation and performance baseline review

Date: 2027-01-01
Baseline: `main` at `da28fe8dffa489dd8d46340589dceefeadcee93b`
Status: Initial static review, not a penetration test or a production benchmark.

## Verified evidence

- `package.json` reports NEXUS 8.2.0, Next.js 16.4.6, React 19.3.1 and Node 22-based CI.
- `.github/workflows/alpha-ci.yml` includes lint, unit tests, TypeScript, production build and smoke/browser tests.
- `.github/workflows/security-audit.yml` includes CodeQL, dependency audit, Gitleaks and Semgrep.
- Main-branch Release CI run [53117080706](https://github.com/yigit32111/nexus/actions/runs/53117080706) completed successfully on 2027-01-01, including `verify` and `provider-correlation-schema`.
- Main-branch Security Audit run [53117080715](https://github.com/yigit32111/nexus/actions/runs/53117080715) completed successfully on 2027-01-01, including its five jobs.
- `proxy.ts` matches non-static requests to `updateSession`. The session helper in `utils/supabase/middleware.ts` has early exceptions and cookie-free anonymous GET/HEAD shortcuts; otherwise it can call `supabase.auth.getUser()`. This is a **measurement candidate**, not an established regression.
- `lib/core/browser-write.ts` implements request-origin and Fetch Metadata checks for browser API writes with documented exceptions. These checks do **not** substitute for authentication/authorization in individual API routes.

## Risks requiring validation (not confirmed vulnerabilities)

1. **P0 / tenant authorization:** Verify every account-scoped API and database action enforces server-side ownership and least privilege; exercise negative cross-account and unauthenticated tests. Do not infer coverage from middleware: API routes are intentionally excluded from its redirect rule.
2. **P1 / auth latency:** Benchmark session lookup frequency on authenticated requests (including polling and account APIs); use `Server-Timing` or local tracing to measure `auth.getUser()` overhead before changing matcher/shortcuts.
3. **P1 / privileged endpoint boundaries:** Validate the special `/api/mcp`, `/api/developer-mcp`, `/api/billing/webhook`, and `/api/python-sandbox` paths each enforce their own documented auth, signatures, origin, quotas and isolation.
4. **P1 / CI quality:** Confirm full-suite, type-check, smoke and security jobs are required by branch protection, and check whether remote service smoke tests introduce unrelated deployment failures into PR gates.
5. **P2 / documentation:** Preserve a dated, commit-pinned test and benchmark baseline and link to GitHub Actions evidence.

## Verification state

| Check | State | Evidence |
| --- | --- | --- |
| Source file review | Partial / completed for listed files | GitHub API, main at baseline |
| Release CI | Passed (existing run) | Run 53117080706 |
| Security CI | Passed (existing run) | Run 53117080715 |
| Local install, lint, tests, build, performance | **Not executed for this branch** | Environment clone/network limitation |
| New production or live staging checks | **Not executed** | No production change approved |
| Confirmed critical vulnerability | **None established by this review** | Further route-level work required |

## Proposed next steps and acceptance criteria

- Catalogue sensitive API endpoints and route-level access controls, especially the privileged exceptions listed above.
- Create isolated account A/account B fixtures and prove that resources from A cannot be read or altered by B. Test missing, invalid and expired tokens.
- Capture before/after latency and Supabase auth-call counts under identical load before submitting performance optimizations.
- Keep separate branches for each verified fix. Each PR must include a reproduction, regression tests, metrics, rollback notes and security impact.
- Obtain an independent technical review before merge or deployment.

No application code or live resources are changed by this baseline report.
