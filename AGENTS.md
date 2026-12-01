# AGENTS.md

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `sirmeili/meilabs-dev`, worked with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Pre-PR checks

Before opening a PR, run the `meiskills-agentic-engineering:test-integrity` and `meiskills-agentic-engineering:red-check` skills with `gate`. For each failure, fix the test, or report it to the user before the PR.
