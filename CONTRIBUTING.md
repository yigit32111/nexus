# Contributing to NEXUS

Thank you for your interest in improving NEXUS, a multi-model AI workspace.

## Getting started

Read the [installation guide](README.md#installation-and-setup) before making changes. Use Node.js 22 and `npm ci`. Work against a separate development database and your own provider configuration; never use production credentials or real user data.

NEXUS currently tracks release candidates. Original NEXUS code is licensed under the [MIT License](LICENSE). Submit only contributions that you have the right to license; respect [third-party notices](THIRD_PARTY_NOTICES.md).

## Issues and pull requests

- Check existing issues before opening a new one.
- Include reproducible steps, expected and actual behavior, environment details, and sanitized logs for bug reports.
- Keep changes focused. Explain the motivation, affected behavior, and testing in your pull request.
- Update documentation and add regression tests when changing behavior.
- Do not submit credentials, account identifiers, private chats, personal data, or proprietary third-party content.
- Report suspected vulnerabilities through the private process described in [SECURITY.md](SECURITY.md), not in public issues.

## Local checks

```sh
npm ci
npm run lint
npm test
npm run build
```

The build requires the documented public Supabase environment variables. Database and provider integration checks require an isolated, authorized environment. Do not claim a live integration or security check passed if it was only simulated or not executed.

## Review priorities

Preserve account isolation, authorization, data retention controls, budget enforcement, rate limits, and safe defaults. New dependencies, database migrations, external provider calls and paid feature changes need explicit review. Keep unrelated changes out of the same pull request.

Be respectful and constructive. Maintainers may request revisions or decline changes based on project scope, safety, or maintainability.
