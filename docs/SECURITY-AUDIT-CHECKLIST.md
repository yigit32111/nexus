# Public repository security checklist

Before treating this repository as ready for public distribution:

- Review GitHub secret-scanning alerts and enable push protection where available.
- Scan all reachable Git refs using a dedicated secret scanner, with secret values redacted. Review findings privately; never publish raw credentials in issues, logs or artifacts.
- Revoke and rotate any exposed provider keys, even if they were subsequently removed from Git.
- Verify that environment files, private data, service-role credentials and production exports are not tracked.
- Review dependencies, authorization boundaries, and third-party asset licenses.
- Verify build and test results in an isolated environment without production credentials.

Initial metadata review: no history entries were returned for the exact paths .env and .env.local on the default branch, and the current .env.example did not match the checked common credential patterns. This is a limited check, not a complete secret scan, vulnerability assessment or security certification.

## Automated security checks

The `NEXUS Security Audit` workflow runs on main pushes, main pull requests, and manual dispatch. Each job has independent status and a bounded runtime. It does not deploy, use production credentials, install application dependencies or run application lifecycle scripts.

- CodeQL: JavaScript/TypeScript static analysis; results are available in GitHub Security if upload is enabled.
- npm audit: separate locked full and runtime-only scans with validated package names, severity, public advisory IDs and suggested patch version where reported. No arbitrary URLs, advisory text or raw reports are published. Moderate and higher or incomplete reports fail the job.
- Gitleaks: current checkout and all locally available Git refs; scanner output and report stay in runner temporary storage, with no artifact upload. A nonzero exit is a failure, not a clean result.
- Semgrep: pinned scanner with the public default rule pack, metrics disabled. The rule pack is fetched at runtime and may change. Logs report counts only; findings and scan errors fail the job.

Use the Security tab and a trusted local checkout for detailed review. Do not expose secret values or exploit details in public workflow logs. Rotate confirmed leaked credentials immediately. Initial scans can fail due to existing findings, unavailable tooling or rule coverage; inspect job status before drawing conclusions. These checks supplement authorization, tenant isolation, and hosted acceptance tests; they do not establish that an application is vulnerability-free. Git history coverage is limited to refs present in the runner, not deleted refs or external copies.
