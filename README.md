# TLT - Timeline + Tasks

A **timeline-first** workbench for **task management, schedule and project milestones**: calendar, tasks, team workload, quick notes.

[中文](README.zh.md) | **English**

Everything is plain Markdown inside your vault. Uninstall the plugin and your data is still there.

## What you might be searching for

People find this plugin by many names — **tasks, timeline, schedule, task manager, planner, gantt, kanban, project milestones**. Here is an honest mapping of each:

| You're looking for | What TLT gives you |
| --- | --- |
| Task management / Tasks / To-do / Task manager | One `- [ ]` line inside a project note; tick to finish. Grouped as **overdue / to do / done / unscheduled**, with a range switch **today / this week / this month / this quarter / all**, filterable by tag |
| Timeline | Opens on *today*: what happened at what hour, what's still due. Entries pile up per day into a monthly file |
| Schedule / Calendar / Planner | A day laid out as time blocks and planned blocks; click empty space to slot a task into that day |
| Project / Milestone | One project = one markdown file, each `##` section is a milestone; milestone view splits *active* vs *done*. **A milestone is marked done by hand** (the `✓` on its card) — checking off all its tasks only shows a hint, because a milestone is a delivery point, not a task list |
| Gantt | **No gantt bars.** Milestone view shows the schedule and the star chart spreads tasks by due date — enough to answer "which weeks are packed" |
| Kanban / Board | **No drag-and-drop board.** Tasks are grouped by state (the state *is* the column); drag-to-reorder isn't there yet |
| Workload / Capacity / Effort | Tasks carry person-day estimates; the team view computes each person's load (open person-days ÷ capacity) |
| Checklist / Sub-task | A task can carry indented sub-tasks (content + done state only). **A small ring at the end of the task row shows the done ratio** — click it to expand in place and tick / rename / delete / add |
| Progress / Timeline | Every task keeps its own created & done dates (`[created::]` / `[done::]`, hidden by default); project, milestone and task lifecycle events are appended to the stream in `TLT/events/` — the raw material for a timeline graph |
| Overview / Dashboard | In **Calendar · Month** (switch to Overview at the top right): project count, overdue, due this month, unassigned, unscheduled, completion, people load — click a number to jump to that place in the workbench; follows the currently selected project |
| Pin / Favourite projects | Project card `⋯` → “Pin project”: pinned projects float to the top of the sidebar and take the first sector in the star map (stored as `pin: true` in the project file) |
| Project description | **Click a project card** to open “Project info”: a quick summary (milestones / tasks / done %), rename the project (file, heading and log references follow) and write a description — kept as `desc` in the project file's frontmatter, shown as a line on the card and above the milestone view |
| Sort / Order by date | Projects, milestones and tasks all sort by **name / created / due** — pick the same one again to flip direction (↑ / ↓); the choice is remembered per vault |
| Daily note / Log / Weekly review | Entries are filed under `## date` into `TLT/logs/YYYY-MM.md` — copy from it when writing your weekly report |
| **AI / Agent / MCP** / let AI read my tasks / Claude Code / Cursor | A built-in **read-only MCP server**: outside agents can query tasks by project, milestone, date and person (a switch in Settings; desktop only) — see “AI and automation” |

> **It coexists** with `obsidian-tasks`, `dataview`, `kanban`, `calendar` and friends: TLT reads plain `- [ ]` lines and never requires or writes a `#task` tag.


## Screenshots

| View | What you see |
| --- | --- |
| ![Tasks](docs/screenshots/02-tasks.png) | **Tasks**: overdue / to do / done / unscheduled, filterable by tag |
| ![Milestones](docs/screenshots/03-milestones.png) | **Milestones**: one card per `##` section, expand to tick tasks |
| ![Quick notes](docs/screenshots/04-notes.png) | **Quick notes**: one line per idea, tag filter and tag library |
| ![Team](docs/screenshots/05-team.png) | **Team**: profiles plus load (unfinished share ÷ capacity) |
| ![Goals](docs/screenshots/06-goals.png) | **Goals**: keep 2–3 directions as reminders — a keyword plus one line; nothing is attached to tasks |
| ![Overview](docs/screenshots/12-panel.png) | **Overview** (Calendar · Month, top-right toggle): project / overdue / due this month / unassigned / unscheduled numbers, completion, urgent / at-capacity / idle — click a number to jump there |
| ![Settings](docs/screenshots/10-settings-dark.png) | **Settings**: general options on top, then folders / calendar / period / MCP server / maintenance |

## Install

- **BRAT** (beta): install [BRAT](https://github.com/TfTHacker/obsidian42-brat) → *Add beta plugin* → `sxinyuhoo/TLT-timeline-things`
- **Manual**: copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/tlt-timeline-things/`, then enable it in Settings → Community plugins

Folders are created on demand. To see it populated first: **Settings → TLT → Maintenance → generate sample data** — it writes a fictional sample (names and projects are made up) and never overwrites existing files.

## What makes it different

1. **Timeline first, project tree second.** You open onto today: what happened hour by hour, what is still due, what got inserted. Projects and milestones organise things behind the scenes.
2. **No side database.** Tasks are written back into the original note line (`🛫 📅 [wl::] [owner::] [tags::] [st::] [en::]`) — and scheduling a task onto a day writes a plain line into `TLT/logs/` instead of touching the task line, people live in frontmatter, a feed is just a list. Remove the plugin and the files still read, search and link.
3. **Your data is readable by AI.** A built-in **read-only MCP server** (off by default, loopback, token-guarded) lets Claude Code / Codex / Hermes query tasks by project, milestone, date and person — every change still goes through you, in the UI.

## Seven tabs

| Tab | What it does |
| --- | --- |
| **日历 / Calendar** | Day timeline (records + planned blocks), what is due that day, rhythm chart (radius = time, sector = project, wheel to zoom); the **Month view switches between Schedule and Overview** at the top right (readings / completion / urgent & people); the Year view has the heat map plus a **year in review** |
| **任务 / Tasks** | Four groups (overdue / to do / done / unscheduled) plus tag filter; click a row to change due date, share, priority, owners |
| **目标 / Goals** | One card per direction (big keyword + one line of content). **Goals are reminders only** — glance here when you are not sure where to put your effort; nothing is attached to tasks, no progress is computed |
| **里程碑 / Milestones** | One card per milestone, expandable into task rows you can tick |
| **人员 / Team** | Profiles (role / capacity / working days / skills), load and next-four-week bars |
| **随手记 / Notes** | One line per idea, `#tags`, editable tag library, multi-select filter |
| **随手画 / Sketch** | Reserved tab (drafts, whiteboard, screenshot annotations) |

## Where data lives

| Path | Content |
| --- | --- |
| `TLT/tasks/<project>.md` | Tasks: one file per project, `##` = milestone, one line per task |
| `TLT/crew/<name>.md` | People: frontmatter with `role / capacity / days / skills` |
| `TLT/logs/<YYYY-MM>.md` | Records: `## date` sections with time blocks and bodies |
| `TLT/ideas.md` | Quick notes: one line each |
| `TLT/goals.md` | Goals: one line per direction — `- infra harden the foundations` (first word = keyword, the rest is content) |
| `TLT/tags.md` | Tag library: one per line |

Field-level syntax: [docs/data-format.md](docs/data-format.md).

All six paths live under `TLT/` by default and **the root folder is configurable** — changing it updates all six without overwriting ones you customised.

## Commands

Search `TLT` in the command palette (⌘P); bind your own hotkeys.

**Quick commands** (native since 0.5 — no QuickAdd or other plugin needed)

| Command | Effect |
| --- | --- |
| 快捷命令… (Quick commands…) | One launcher listing everything below |
| 登记任务 (Log a task) | Jot a task down and pick project / milestone / dates / priority / owner |
| 随手记 (Quick note) | One thought into the idea pool (`TLT/ideas.md`), `#tags` welcome |
| 新建项目 (New project) | Create a project file (`##` sections are milestones) |
| 新建里程碑 (New milestone) | Add a `##` section to an existing project |
| 归档项目 (Archive a project) | Move the whole project file into `TLT/archive/`, off the workbench |
| 删除任务 (Delete a task) | Pick project → pick task → confirm (filter as you type, or search across projects) |

Every list filters as you type, ↑↓ to move, Enter to confirm, Esc to cancel.

**Other commands**

| Command | Effect |
| --- | --- |
| 打开工作台 | Open the workbench |
| 切换明暗 | Toggle dark / light |

## Tasks inside your daily notes (`tlt-daily` block)

Drop a code block into a note and today's tasks render right there; ticking writes back to TLT:

````markdown
```tlt-daily
date: auto      # auto = date from the file name (so back-dated notes still work)
                # 2026-10-29 (or 20261029) = one day
                # 202611 (or 2026-11) = the whole month — no need for `days` (ignored)
overdue: true   # list overdue tasks in their own group
wip: false      # add an "In progress" group (started, not yet due)
tree: true      # expand sub-steps
who: true       # show owners
scope: all      # all | work | personal
days: 3         # this day + the next 2 (day mode only; month mode doesn't need it)
```
````

Four groups: **Overdue / Due today / Planned for today / Done today**, each line carrying project · milestone · effort · owner.
Add `wip: true` for a fifth group, **In progress** — started but not yet due, i.e. everything currently on your plate.
No Tasks or Dataview plugin needed — it reads TLT's own data.

**By the month**: put a month in `date` (`202611` or `2026-11`) and the block switches to a whole-month window — a header naming the month, and the groups become **Overdue / Due this month / Planned this month (started, no due date) / Done this month / Schedule records**. “Done this month” also shows the day each task was actually completed, and schedule records are ordered by day with an `MM-DD` prefix. For a monthly note (e.g. `202611-monthly-review.md`) just write `date: 202611`.

“Done today” uses **the real completion date** (`[done:: date]`) and nothing else — no “file it by due date” guessing: a task due that day but ticked later shows up in the diary of the day it was actually ticked.

- **Click the box** = tick it and write back to the project file (it will not flip the block into source view)
- **The 📝 after the task name** = open the task's details (project / dates / owners / effort…), same as clicking a task in the workbench

Helper: `tools/migrate-diary-queries.py` (batch-replace old ```tasks queries with `tlt-daily`).

## Overview (Calendar · Month → Overview)

Switch the calendar to Month, then flip the top-right toggle to "Overview" (the default is Schedule, the month grid). The old Obsidian right-sidebar view is gone — everything lives here now. Pick a project in the sidebar and the overview follows it:

- Project count + four number cards: **overdue / due this month / unassigned / unscheduled** (click any card to jump to that tab)
- **Completion**: a bar plus “x of y done”
- **Urgent / at capacity / with room**: urgent = open tasks at highest priority; at capacity = people at ≥ 100% load; with room = below 60% (same thresholds as the people tab)
- **Follows the project selected in the workbench** — the chip in the top-left goes back to “all work”
- `⟳` refreshes; task edits refresh it automatically

## Sub-items and the progress ring

An indented checklist under a task is a sub-item — content and done state, nothing else:

````markdown
- [ ] Collect data for the three task types 📅 2026-10-30
  - [x] Export October list
  - [ ] Check definitions
````

- A task with sub-items shows a **small ring** at the end of its row (done ÷ total)
- **Click the ring to expand in place**: tick on the left (hollow = open, filled + struck through = done), click the text to edit, `×` to delete, Enter to add another
- All sub-items ticked but the task itself not → the ring turns into a reminder colour
- Ticking the parent with open sub-items only warns, it never blocks you

## Task times: created / done, and the event stream

- A new task gets `[created:: 2026-10-29]`; ticking it adds `[done:: 2026-10-29]`; unticking removes it
- Both stay **invisible in the UI** (rows stay clean). Finished rows carry a small “done 10-29”, and the task's timeline section shows created / done / sub-item progress
- Project, milestone and task lifecycle events are appended to `TLT/events/YYYY-MM.md` (one line each, append-only) — that's the raw material for a future timeline graph:

````markdown
- 2026-10-29 18:46 task.done project=mvlab_ops task=organise the task list
- 2026-10-29 18:47 ms.done project=mvlab_omniwise milestone=knowledge-base-vectorisation
````

Older tasks have no such fields (recording started in 0.9.0). The plugin **never guesses** — the UI says “not recorded”, and the daily block files them by due date with a visible marker.

## Projects: pin, description, sorting

| What you want | How |
| --- | --- |
| **Pin** | Project card `⋯` → “Pin project”: pinned projects float to the top of the sidebar and take the first sector in the star map (`pin: true` in the project file) |
| **See / edit name, description, short label** | Click the `✎` next to the project name: rename it (file, heading and log references follow), write a description (`desc` in frontmatter) and a **short label** (`aka` — the keyword shown on the sidebar avatar; leave empty to derive it) |
| **How the sidebar reads at a glance** | One row per project: **colored avatar + keyword** (group-chat style — you recognize the avatar first; 2–6 characters fit, longer ones truncate with the full text in the tooltip), the name, the percentage, and a red dot only when something is overdue (the thin ring around the avatar mirrors the progress). **Click a project** and the row expands: the full name (bigger, bolder) plus the description — no more guessing |
| **Filter** | Click the card itself: inside the **Tasks / Milestones tabs it filters in place**; from any other tab (calendar, team, notes, goals…) it jumps to the Milestones tab with the filter on. The breadcrumb clears it |
| **Sort** | Right side of the toolbar (the sidebar uses `⇅`): name / created / due — pick the same one again to reverse |

## Archiving from the workbench

- **Right-click a project card** (or the `⋯` on hover): new milestone / archive project / open file
- **"已归档 · N" in the sidebar** (collapsed by default): archived projects; click to open the file, right-click for "restore to active"
- **Right-click a task row**: open / delete (tasks are not archived — see below)

Archive and restore both ask first and spell out the move.

## How archiving works

- Archiving is **project-level only**: the whole `TLT/tasks/<project>.md` moves to `TLT/archive/`, off the workbench; content and links are untouched.
- **Restorable**: right-click an archived project → "restore to active"; the file moves back to `TLT/tasks/` (number suffix if a name clash, never overwrite).
- Tasks are not archived. A task's lifecycle is done / deleted — moving single lines to another file would break the "one project, one file" rule and split progress stats.
- Nothing is deleted; to really remove something use "Delete a task" or delete the file yourself.

## Interface language

Settings → “Interface language”: Auto (follow Obsidian) / 中文 / English.

- Applies **immediately**: the settings tab, workbench, every modal and the command-palette names all switch together — no reload.
- Your data stays as-is: task titles, project names and `工作/个人` tags are written back unchanged; only UI text follows the language.

## AI and automation

Hooks for the AI around you: no copy-paste, let an agent read the tasks in this vault directly. **Read-only** — the agent can look, never touch; every change still goes through you, in the UI. Desktop only.

### MCP server (read-only)

Want Claude Code / Codex / Hermes to query your tasks directly — filtered by **project, milestone, date, person**? Turn on the built-in **MCP server** (Model Context Protocol, Streamable HTTP) in Settings.

Settings → MCP server:

- **Switch** (off by default, **desktop only**): flips the server on and off.
- **Port** (default 27888) and **bind scope**: loopback only by default; pick “LAN” if agents on other machines should connect (replace 127.0.0.1 with this computer's LAN IP). Press “Apply” after changing.
- **Access token**: the Bearer token to connect with — copyable, resettable.
- **Copy connection snippet**: grab either form below.

```bash
# Claude Code / Codex
claude mcp add --transport http tlt http://127.0.0.1:27888/mcp --header "Authorization: Bearer <token>"
```

```json
// Generic JSON (Claude Desktop / Cursor, etc.)
{ "mcpServers": { "tlt": { "type": "streamable-http", "url": "http://127.0.0.1:27888/mcp",
  "headers": { "Authorization": "Bearer <token>" } } } }
```

Seven tools for your agent:

| Tool | What it does |
| --- | --- |
| `tlt_overview` | Counts: projects / milestones / tasks / people; due-today, overdue, plus tomorrow's due / starting / scheduled |
| `tlt_projects` | Project list (description, milestone count, open / overdue) |
| `tlt_milestones` | Milestones (filter by project; state, task counts, earliest / latest due) |
| `tlt_tasks` | **The main query**: `project` / `milestone` / `owner` / `scope` / `status` / `dueFrom` / `dueTo` (by **due date** 📅) / `scheduledFrom` / `scheduledTo` (by **scheduled date** `[plan::]`) / `onDate` (**what's on your plate that day**: scheduled or due then, overdue, or in progress) / `text` — open tasks only by default |
| `tlt_task` | One task in full: **the note text** (per-day entries included), sub-items, its scheduled events (**descriptions included**) |
| `tlt_schedule` | **Schedule entries** (the lines in `TLT/logs`): `dateFrom` / `dateTo` / `onDate` / `project` / `owner` / `text` / `linked`; returns times, title, **the entry's description**, outputs, and which task it hangs off — **entries with no task are included too** |
| `tlt_people` | People and their load (tasks / person-days / overdue) |

It only runs while Obsidian is open with the plugin enabled; loopback-bound, token- and origin-checked, **no write operations**; nothing leaves your vault — the agent sees what you see.

## Privacy and network

- Fully offline: the plugin makes no outbound requests — no telemetry, no analytics, no uploads.
- The MCP server is off by default; when on it binds loopback (or the LAN, if you choose) and every connection needs the token.

## Known limits

- No drag-to-reschedule on the day timeline yet (click a block to edit its time).
- Recurring tasks (`🔁`) are not parsed.
- “Read” state lasts for the session only.
- Publishing replaces a whole source; there is no incremental diff.

## Development

```bash
npm install
npm run build      # produces main.js
npm test           # data layer + render smoke
npm run test:all   # also source lifecycle, RSS, Python service, hub end-to-end
npm run preview    # export each view as static HTML for styling work
```

TypeScript + esbuild (CJS); tests run real rendering through jsdom with an Obsidian stub. `npm run play` builds a clickable browser harness, `npm run serve` serves it.

## Roadmap

See [ROADMAP.md](ROADMAP.md). Next up: **calendar interoperability** (import from macOS Calendar / `.ics`, two-way sync).

## Keywords

tasks · todo · to-do · task manager · task list · checklist · timeline · schedule · scheduler · calendar · planner · project · project management · milestone · gantt · kanban · board · workload · capacity · effort · team · notes · plain markdown · local-first · offline · MCP · AI · agent · Claude Code · Cursor

任务管理 · 待办 · 时间线 · 日程 · 日历 · 项目管理 · 里程碑 · 甘特 · 看板 · 工作量 · 人员排期 · 随手记 · 周报

## License

MIT
