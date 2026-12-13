# Publishing All Chats to the Hermes Plugin Catalog

The catalog is a human-reviewed directory: a maintainer merges one YAML file
into `NousResearch/hermes-agent` pinning your repo at an exact commit. There is
no self-serve registry.

## 0. What is already done

- `plugin.yaml` (manifest v2) and `desktop/plugin.js` (the reviewed plugin).
- `README.md` (English, with the privacy disclosure) and `README.ru.md`.
- `LICENSE` (MIT).
- `hermes plugins validate . --install-deps` passes locally.

## 1. Replace the werguit placeholder

The package ships with `werguit` in `plugin.yaml`, `LICENSE` and the catalog
entry. Replace it with your GitHub handle:

```bash
grep -rl werguit . | xargs sed -i 's/werguit/<your-github-handle>/g'
```

## 2. Create the public repository and push

The repo must be public and the pinned commit must stay reachable.

```bash
cd hermes-all-chats
git init -b main
git config user.name  "<your name>"
git config user.email "<your email>"
git add -A
git commit -m "all-chats 1.0.0"
git remote add origin https://github.com/<owner>/hermes-all-chats.git
git push -u origin main
```

## 3. Pin the commit

```bash
git rev-parse HEAD        # full 40-character sha, required by the catalog
```

## 4. Validate exactly what CI will validate

```bash
hermes plugins validate /path/to/hermes-all-chats --install-deps
```

Fix every failure and read the warnings (the reviewer will).

## 5. Open the catalog PR

Fork `NousResearch/hermes-agent`, add **one** file
`plugin-catalog/all-chats.yaml`:

```yaml
name: all-chats
title: All Chats
repo: https://github.com/<owner>/hermes-all-chats
sha: <40-character commit sha>
description: >-
  Flat, cross-agent chat list for the Hermes Desktop redesign: every chat from
  every profile in one list ordered by last activity, with search, day dividers
  and one-click open on the owning agent.
maintainer: <owner>
tier: community
category: desktop
requires_hermes: ">=1.0.0"
version: "1.0.0"
docs_url: https://github.com/<owner>/hermes-all-chats#readme
readme: true
platforms: []
known_issues:
  - The SDK page is ordered by creation date; an agent with more than 500 chats can hide an old-but-recently-active chat (the page warns).
capabilities:
  provides_tools: []
  provides_hooks: []
  provides_middleware: []
  requires_env: []
```

PR description must say what the plugin does, which Hermes surfaces it uses
(Desktop SDK: `ROUTES_AREA`, `SIDEBAR_NAV_AREA`, `PALETTE_AREA`,
`host.listPersistedSessions`, `host.profileRoutes`, `host.profiles.list`,
`host.openSession`, `host.prepareUserOpen`) and the rule-13 disclosure:

> Reads persisted session summaries (titles, previews, timestamps, message
> counts, ids) from every profile on this machine through the public Desktop
> SDK. Read-only: no message bodies, no database writes, no network calls, no
> credentials, no telemetry. Opening a chat goes through Hermes.

Add a screenshot of the page (the PR asks for one for UI plugins).

## 6. Wait for CI and review

Catalog CI clones the repo at the pinned sha and runs
`hermes plugins validate`. A maintainer then reviews the pinned tree and
merges, asks for changes, or declines. Updates are new PRs that bump the sha.
