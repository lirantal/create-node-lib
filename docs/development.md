# Development

## Prerequisites

- Node.js compatible with this repository's packages and tooling.
- npm for dependency installation and scripts.

## Setup

```sh
npm install
```

## Common Commands

- `npm run lint` - runs lint checks.
- `npm run test` - runs the test suite.
- `npm run format` - formats supported files.
  On Windows PowerShell, run `npm --script-shell="C:\Program Files\Git\bin\bash.exe" run format`.
  Adjust the Bash path if Git is installed elsewhere.

## Repository Notes

This repository is organized around the root package `create-node-lib`.

## Package-manager pin

Run `bash .github/scripts/setup-npm.sh` from the repository to install the exact
npm version in `package.json#packageManager`, then install dependencies using
the existing project setup instructions. CI uses the same setup script.

Upgrade the pin and matching lockfile metadata together in a maintenance PR.
Choose a release at least 30 days old and run the project checks with it.
Keep `.npmrc` and `pnpm-workspace.yaml` security policies enabled.
Periodic upgrade automation is not configured.
