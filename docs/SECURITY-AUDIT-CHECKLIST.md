# Public repository security checklist

Before treating this repository as ready for public distribution:

- Review GitHub secret-scanning alerts and enable push protection where available.
- Scan all reachable Git refs using a dedicated secret scanner, with secret values redacted. Review findings privately; never publish raw credentials in issues, logs or artifacts.
- Revoke and rotate any exposed provider keys, even if they were subsequently removed from Git.
- Verify that environment files, private data, service-role credentials and production exports are not tracked.
- Review dependencies, authorization boundaries, and third-party asset licenses.
- Verify build and test results in an isolated environment without production credentials.

Initial metadata review: no history entries were returned for the exact paths .env and .env.local on the default branch, and the current .env.example did not match the checked common credential patterns. This is a limited check, not a complete secret scan, vulnerability assessment or security certification.
