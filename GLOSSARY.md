# meilabs.dev

The vocabulary of meilabs.dev, the owner's public record of what they build and learn. Each Track's topic terms live in that Track's own teach workspace, not here.

## Site

**Owner**:
The one person whose work and learning meilabs.dev records.
_Avoid_: Author, admin, user

**Visitor**:
Anyone reading meilabs.dev. A Visitor can file Suggestions.
_Avoid_: User, reader

**meilabs.dev**:
The umbrella site, made up of four Sections.
_Avoid_: agenticJourney, the journal

**Section**:
One of the site's top-level parts: Projects, Prototypes, Learning or Skills.

**Project**:
Something the owner builds to be used, usually in its own repo, with a detail page on meilabs.dev.

**Prototype**:
A quick build that tests an idea, possibly in its own repo. It stays a Prototype even if the idea grows into a Project; the two are separate items that link to each other.
_Avoid_: Experiment, spike

**meilabs file**:
The small file a Project or Prototype repo carries to describe itself to meilabs.dev: the facts about it, kept current by whoever works in that repo.
_Avoid_: Manifest, project file

**Stub**:
The file in meilabs.dev that puts a Project or Prototype on the site by naming its repo. Anything it says wins over the meilabs file, and it holds the Project page's written content.
_Avoid_: Entry file

## Project pages

**Project page**:
The detail page of one Project. Each of its sections shows what is written for it, else what can be worked out from the repo, else nothing.

**Wordmark**:
A Project's name drawn as the Project's own branding, with its logo, lettering and colours rather than meilabs.dev's. It is optional and appears only at the top of the Project page. Everywhere else, the name is plain text.
_Avoid_: Logo, title, brand

**Surface**:
One way people use a Project, such as a web app, a phone app, a command-line tool or a piece of hardware.
_Avoid_: Platform, client, component

**Sketch**:
The hand-drawn outline of a Project's Surfaces that opens its Project page and wipes away to the real screenshots.
_Avoid_: Wireframe, mockup

**Cut-out**:
A screenshot with no background of its own, such as a line drawing or a render on transparency, shown without a box around it so the page shows through.
_Avoid_: Unframed, transparent, bare

**Model view**:
A live 3D model a Visitor can turn, shown in place of a screenshot on a Surface or in a Custom section. The screenshot shows until the model comes into view. It's 3D Mockup Viewer's compact embed, loaded with `embedViewer()` from the vendored `embed.mjs` (ADR 0002).
_Avoid_: Embed, 3D view, viewer

**Custom section**:
A section of a Project page whose heading and content are written in the Stub for that one Project, rather than one of the sections every Project page has. A Project page has zero or more.
_Avoid_: Extra section, freeform section, written section

**Roadmap**:
The one issue in a Project's repo that lists its planned work, in order.

**Milestone**:
A named stage of a Project's work, such as "M10 Print requests", kept as a GitHub milestone in the Project's repo. The issues that belong to it are assigned to that milestone, whether or not they are on the Roadmap.

**Build log**:
A Project's Milestones, on the Roadmap or not, and its other Roadmap items, each with how far along it is.

**Decision record**:
A hard-to-reverse choice made in a Project's repo, written down with its reason.
_Avoid_: ADR (in what Visitors read)

**Bench notes**:
The part of a Project page about how the agents built it: its Decision records, its working rules and a few stats.

**Handoff**:
The changes a Project's repo needs for its Project page, written by meilabs.dev for the Owner to apply there, since meilabs.dev never changes another repo.
_Avoid_: Patch, PR

**Entry**:
A dated post about anything on the site, in the owner's own words. It may start as an AI draft, but once the owner approves it, it is never rewritten.
_Avoid_: Post, blog post, journal entry

**Source**:
Something an Entry is based on, such as a commit, issue, Learning record, Course, Skill or link. Shown on the Entry as "Based on".
_Avoid_: Citation, reference

**Thread**:
A group of related Sources that tell one story, such as a feature built, an approach dropped or a tool adopted. /journal proposes Entries one Thread at a time, and a Thread may become one Entry, several, or none. Threads aren't shown on the site; Visitors see only the Entries.
_Avoid_: Story, topic

**Batch**:
A `journal/<date>` branch that collects /journal runs, one commit each, pushed after every run, until `/journal pr` opens one PR for all of them. A batch with a PR takes no more runs.
_Avoid_: Run branch, journal branch

**Course**:
An outside learning resource the owner works through and tracks, such as a course, book or video series. It may link to one or more Tracks.
_Avoid_: Resource, class

## Skills

**Skills**:
The Section that holds the Skills, a core part of how the owner works rather than just something they built.

**Skill**:
A packaged workflow an agent can follow, grounded in work the owner actually did. Every Skill has a home: the repo it lives in.
_Avoid_: Plugin, command, prompt

**Installable**:
A Skill whose home is meiskills, the owner's shared catalog. Its page shows how to install it.
_Avoid_: Shared skill, published skill

**Repo skill**:
A Skill whose home is the one repo it serves. It's shown as an example of how it was used there, not offered for install.
_Avoid_: Project skill, local skill

## Learning

**Learning**:
The Section that holds the Tracks.
_Avoid_: Lessons (as a section name)

**Track**:
One topic the owner is learning, run as its own teach workspace (for example agentic engineering).
_Avoid_: Course, subject

**Mission**:
Why the owner is learning a Track, and what success looks like.
_Avoid_: Goal, objective

**Area**:
A sub-topic within one Track. Every Lesson and Learning record belongs to at most one Area.
_Avoid_: Topic, category

**Lesson**:
A self-contained HTML tutorial that teach writes for a Track, labelled as written by the AI tutor.
_Avoid_: Tutorial

**Learning record**:
A short note of something the owner learned or established in a Track, shown as "What I've learned".
_Avoid_: Lesson, takeaway, insight

## Suggestions

**Suggestion**:
A GitHub issue proposing something to learn or try (an Area, a Course, a skill or a plugin) or a Prototype to build, filed by a Visitor or by the Advisor. It appears on the site only after the owner triages it.
_Avoid_: Request, idea

**Untriaged**:
A Suggestion the owner hasn't decided on yet. It isn't shown on the site.

**Next up**:
A Suggestion the owner has accepted and plans to act on.

**Done**:
A Suggestion that became something on the site, such as an Entry, Area or Prototype, and links to it.

**Declined**:
A Suggestion the owner turned down, shown with their reason. It can be reopened later.
_Avoid_: Rejected

**Spam**:
An issue filed as a Suggestion that isn't one. It is never shown.

**Advisor**:
The agent that compares the owner's Areas and Learning records against the Landscape and files Suggestions.

**Landscape**:
The owner's curated map of a field, which the Advisor compares against. Each Track has at most one.

**Region**:
One part of the field in a Landscape, with its sources and what beginner and working practice look like. A Region becomes an Area, under the same name, once the owner starts learning it.
_Avoid_: Area (for a Landscape entry), topic
