# Security policy

## Supported versions

The current NEXUS application version is listed in `package.json`. Report issues against the current default branch and identify the affected commit or version.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting feature on the repository's Security tab if it is available:

https://github.com/yigit32111/nexus/security

If private reporting is unavailable, request a private reporting channel from the maintainer without disclosing vulnerability details. Do not publish exploit details, credentials, or affected user data in an issue or pull request.

Provide a concise description, affected version, impact, and safe reproduction steps using synthetic data. Redact secrets and personal information. Avoid testing against live users or production services without explicit authorization. There is no promised bounty or response-time commitment.

## Deployment safeguards

- Keep provider credentials and privileged database keys server-side. Never commit real environment files.
- Use isolated development and staging environments.
- Preserve authorization and row-level security, and verify account isolation.
- Review migrations, dependency changes, and external-service costs before deployment.
- Treat unverified test results and incomplete security scans as limitations, not guarantees.

If a secret has been exposed, revoke or rotate it at the provider immediately, review its usage, and remove it from tracked files and history where appropriate. Removing a secret from the current branch alone does not invalidate it.

## Personal provider credentials

Never submit a working credential in an issue or diagnostic. Revoke it at the provider immediately if exposure is suspected. Disable the affected integration and preserve only sanitized event IDs. The server keyring must stay outside source control, browser bundles and the database. [Credential handling and rotation](docs/phase-2/credential-security.md).

## Doğrulanmış cevaplar

[Ortak havuz sınırı](docs/phase-3/privacy-isolation.md) ve [acil durdurma](docs/phase-3/rollout-plan.md). Hizmet rolünü ve oy sırrını tarayıcıdan uzak tutun. Gizlilik bildirimlerinde ham sohbet, anahtar veya kişisel belge istemeyin. Etkilenen kayıt ve sürümü karantinaya alın.
