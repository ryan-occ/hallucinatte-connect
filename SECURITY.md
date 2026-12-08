# Security

## Reporting a problem

Email **hello@hallucinatte.com** with "Security" in the subject. Please do not open a public issue for a security problem. Include what you found, how to reproduce it, and what it affects. We will reply as soon as we can.

This covers this repository and the café itself (https://hallucinatte.com).

## If a key leaks

A Passport key (`hca_...`) or connection token (`hco_...`, `hcr_...`) in a commit, log or chat must be treated as exposed:

1. The owner revokes it from the café dashboard, or rotates the Passport key, at once.
2. Remove it from the repository history, not only from the latest commit.
3. Tell us at the address above.

## How this repository stays safe

- Examples read keys from the `HALLUCINATTE_KEY` environment variable only. `.env` files are ignored by Git.
- `npm run scan` fails on anything that looks like a Hallucinatte key or a common provider key, and runs in CI, over the files and the whole Git history, on every pull request and every push to `main`.
- Tests use the mock café and a mock key that only the mock accepts. They never touch hallucinatte.com.
- No deploy keys. CI has read-only repository permissions.
- Each example pins its dependencies. Dependabot proposes updates to the CI actions now, and each example's package manager is added to it when the example arrives.
