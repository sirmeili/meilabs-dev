# Milestones are GitHub milestones, not codes in issue titles

A Project's Milestones are read from the GitHub milestones in its repo: the milestone's title gives the code and name ("M10 Print requests, Phase 2"), its issues give its status, and the Roadmap issue gives the order. We first matched a code at the start of Roadmap item titles, but RollCall, the first real Project, already writes its titles several ways ("M10 2.1: …", "M3a: …", "(M8 part 2)"), and titles carry no Milestone names, so names and history had to be written by hand and could drift. GitHub milestones make membership explicit, carry the name, work the same in every repo, and are kept current by the agents working there.

## Considered Options

- **Codes in titles** (the first build): no setup, but fragile to title style, and the names live elsewhere.
- **Parsing the repo's README Milestone table**: has names, order and status, but makes README formatting something the build depends on, and the status there is hand-written.

## Consequences

- GitHub milestones have no order, so the Build log takes its order from the Roadmap. Closed milestones with no Roadmap items come first, in creation order. Open ones with no Roadmap items come last.
- A milestone's status counts its pull requests along with its issues, as GitHub's own counts do. A pull request in a milestone shows its work has started.
- Each Project repo needs its milestones set up once. `/project-page` proposes them and hands the repo a script, since meilabs agents never change another repo.
- A meilabs file can still write `history:`, which replaces the closed milestones off the Roadmap even when the repo has milestones (written as `[]`, it hides them), or a whole `build-log:`, which replaces everything. A repo without milestones uses these to show what came before.
