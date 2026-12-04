# Architecture Studio: versions of a design and their comparison

Design for keeping several versions of one architecture in Architecture Studio, continuing each separately like a branch, and comparing their quality attributes. Written 2026-12-02. It is independent of the watchdog design of the same date, except for one point named under Comparison.

## What a student meets today

- **One draft.** The browser keeps one design under the key `architecture-studio-draft`. *Download JSON* and *Open JSON design* move one design in and out.
- **Keep as baseline** in Results holds the current outcomes for the page session. After the next run each outcome card shows four numbers before and now. The baseline cannot be opened or edited, and a reload drops it.
- **Compare designs** under Analysis runs two designs, the open one or an example against a captured copy or an example. It compares output milestones only. The captured copy cannot be opened, edited or named, and a reload drops it.

So a student who wants to weigh two alternatives has to download files and open them in turn. Nothing shows three alternatives side by side, and no comparison covers availability or resource use.

## Goals

1. Saving the open design as a named version takes one action. A new version starts from any version, and each one is continued separately, like a branch.
2. Switching between versions takes one action and loses nothing.
3. All versions travel together: in the browser draft, in the downloaded file and when a file is opened.
4. A comparison shows any number of versions side by side: the quality attributes the Studio measures, each difference from a reference version, and what differs in the designs.
5. A comparison is fair. All versions run with the same run settings and seed, and the comparison says so where scenarios differ or a difference is not supported by the runs.
6. A student who never creates a second version notices nothing. Files and the stored draft stay as they are today.

## Non-goals and anti-goals

- **No merging** of versions.
- **No history inside a version** beyond undo and redo for the page session.
- **No sharing or syncing** between browsers other than the file.
- **No versions in the text syntax.** The text of a view describes the open version.
- **No new browser storage key.**
- It must not lose work on a switch, a rename or a reload.
- It must not show a difference as real when the runs do not support it.
- It must not make the single-design case harder: no forced names, no extra dialogs.

## Constraints

- WCAG 2.2 AA in light, dark and print. Text at paragraph size. Presentation in CSS modules.
- The design document (version 1) does not change. The engine keeps analysing one design at a time, and gains one optional result field (see Comparison).
- The storage inventory at `/cookies/` describes the draft key. Its text changes to say that the draft includes the saved versions; the project's storage rule (`.agents/skills/cookie-storage-tracker/SKILL.md`) applies.
- The Studio's unit and browser tests are the regression net. Tests of *Keep as baseline* and *Compare designs* change, because this design replaces both tools.

## Approaches

| Approach | What it is | Trade-off |
| --- | --- | --- |
| **1. Versions inside the file (chosen)** | The file and the browser draft hold a list of named versions, each a complete design. | Versions travel with the file, so a student can hand in alternatives. The file gains a wrapper that old tools do not read; a file with one version stays a plain design. |
| 2. Versions in browser storage | Each version is its own stored item. The file stays one design. | The file format does not change. Versions do not travel with a download, storage gains entries, and the inventory pages must list them. |
| 3. Versions as recorded changes | A version is a list of changes replayed on a base design, as applied tactics are. | It shows exactly what differs and stays small. Free editing on a branch would need every edit to be replayable, and an edit of the base can break a branch. |

The user described the outcome (save versions, go back to them like branches, continue them separately, see the differences in quality attributes) and left the way to build it open. Approach 1 is the author's pick.

## Design

### 1. A project of versions

- **A version** is a name, a complete design, and optionally a note and the name of the version it was made from.
- **A project** is the list of versions and the name of the one that is open.
- **Names** are unique within the project, 1 to 40 characters: letters, digits, spaces, hyphen, underscore and period. The first version is named *main*.
- **A note** is one line of at most 200 characters that says what the version tries, for example "three workers behind a balancer".
- **A project holds at most 12 versions.** The control that creates one says so when the limit is reached.
- **Every version is independent.** It has its own components, hosts, workloads, run settings, style claims, applied tactics, architecture review and diagram positions. A new version is a copy of the version it is made from.

**File and draft.**

```json
{
  "project": 1,
  "open": "replicated",
  "versions": [
    { "name": "main", "design": { "version": 1, "title": "Checkout", "…": "…" } },
    { "name": "replicated", "from": "main", "note": "three workers behind a balancer", "design": { "version": 1, "…": "…" } }
  ]
}
```

- A project with one version is stored and downloaded as that plain design, exactly as today. With two or more versions the browser draft and *Download JSON* hold the project.
- *Open JSON design* accepts both forms. A plain design opens as a project with the one version *main*.
- *Download this version* downloads the open version as a plain design, for use with other tools and the engine's API.
- A project file is checked on opening: the wrapper's shape, unique names, an `open` name that exists, and every design by the existing design validation. A file that fails opens nothing and reports the first problem with the version's name.
- The draft is saved after every change, as today, and after every version operation. The existing rule for a draft changed in another tab stays.

### 2. Working with versions

A **Version** control sits in the workspace header's title row, after the design name. It shows the open version's name and opens a panel. It appears only when the project has two or more versions: the header had no room left for it, and a project with one version must look as it does today. The first branch is made with *New version from this one* in the Project menu.

```
Project ▾    Version: replicated ▾    Undo   Redo
             ┌────────────────────────────────────────────────┐
             │ ( ) main                                       │
             │ (•) replicated     from main                   │
             │       three workers behind a balancer          │
             │ ( ) watched        from replicated             │
             │                                                │
             │ [New version from this one]  [Rename]  [Delete]│
             │ [New version from an example ▾]                │
             │ [Compare versions]                             │
             └────────────────────────────────────────────────┘
```

- **Switch.** Choosing another version opens it. Pending property edits are applied first, as before any other change of design. A status message names the opened version.
- **New version from this one** asks for a name, suggests one that is free, copies the open version, records where it came from, and opens the copy. The note can be entered in the same step.
- **New version from an example** adds an example design as a version, so that an example can be compared with the student's own design, as *Compare designs* allowed.
- **Rename** changes the name and updates the `from` of versions made from it. **Edit note** changes the note.
- **Delete** asks for confirmation, names the version, says that it cannot be undone, and points to *Download this version* for a copy. The site's shared confirmation dialog is used unchanged. The last version cannot be deleted. Versions made from the deleted one lose their `from`.
- **Undo and redo** keep one history per version for the page session. Switching does not clear a version's history. Version operations are not undo steps.
- **Results** are kept per version for the page session. A version whose design has not changed since its last run shows that run again when it is opened.
- **New design**, **Load example** and **Open JSON design** replace the whole project, as they replace the design today. With more than one version they ask for confirmation first and name how many versions will be replaced.
- With one version there is no Version control and nothing in the workspace changes. When a delete leaves one version, the control goes away again.

### 3. Comparison

One view, **Compare versions**, replaces *Compare designs*. It opens from the Version panel and from Analysis.

**Choosing.** The view lists the versions with a checkbox each, all checked at first, and one of them marked as the reference. The reference is the version the open one was made from, or else the first version.

**Running.** *Run and compare* simulates every chosen version that has no kept comparison run for its current design under the reference's run settings.

- Every version runs with the reference version's run settings: horizon, number of runs, seed and observation window. The comparison states these settings above the table. The versions' own documents are not changed.
- A version therefore keeps up to two kinds of result for the page session: its own latest run, shown in its Results, and comparison runs. A comparison run is reused only for the same design and the same run settings; a run under other settings never enters a comparison.
- The engine draws each source's random numbers from a stream of its own, so a component, host or workload that two versions share gets the same draws in both. Differences then come from the designs.
- Workloads are lined up by name. A workload that a version does not have reads "not in this version". A workload whose definition differs from the reference's is marked, and the mark says what differs, for example the arrival rate or the deadline.

**The table.** One column per version, the reference first. Rows are grouped by quality attribute.

| Group | Rows |
| --- | --- |
| Performance, per workload | Verdict, on-time share, mean latency, time within which 95% finish, completed per second, requests lost |
| Availability | Per workload: simulated readiness. Per design: arrivals rejected because a host or component was down, added up over the components from the counts the engine already reports; and the lowest component uptime and the longest mean time to repair, when the run measured them |
| Resource use | Hosts, processing lanes, component occurrences with replicas counted, mean energy, monitoring messages per second when there are any, utilization of the busiest host |

```
                          main (reference)    replicated                watched
Performance · checkout
  Verdict                 Deadline missed     Deadline met              Deadline met
  On-time share           71%                 99%   28 points more ✓    99%   28 points more ✓
  Mean latency            412 ms              96 ms   316 ms less ✓     101 ms   311 ms less ✓
Resource use
  Component occurrences   4                   6   2 more ✗              7   3 more ✗
  Mean energy             1,840 J             2,610 J   770 J more ✗    2,655 J   815 J more ✗

replicated: better on 5 measures, worse on 3, no clear difference on 2.
```

- **Each cell** of a version other than the reference gives the value, the difference from the reference in words, and a mark with a word for better, worse or the same. The direction of better is fixed per row: more on-time share is better, less latency is better, and so on. Rows without a direction, such as the verdict, show the value only.
- **Differences the runs do not support.** When either result is stochastic, a difference counts as clear only if the two run-to-run intervals do not overlap. Otherwise the cell reads "no clear difference in N runs". Deterministic results are compared exactly. Some measures of a stochastic result have no run-to-run interval today: the time within which 95% finish, counts such as requests lost, and an on-time share from too few runs. Their cells give the value and the difference and read "not judged", without a mark, and the sentence per version counts them as not judged. Mean latency has no interval today either. Because it is the headline measure, the engine gains one optional result field, the mean latency of each run as an estimate over the runs, and the comparison judges mean latency with it. This is the only engine change. The rule is conservative on purpose. A paired interval over the runs would detect smaller differences; it needs per-run values that results do not carry today and is not part of this design.
- **A sentence per version** under the table counts the measures on which it is better, worse, not clearly different and not judged, and names the ones that got worse. This is where a tradeoff shows.
- **Unmeasured values** read *Unavailable*, as elsewhere in Results.
- The rows for component uptime and mean time to repair use the measurements of the watchdog design. Until those exist the rows are left out.

**What differs in the design.** Under the table, for each version other than the reference, a list of the differences between the two documents: components, connectors, hosts and workloads added, removed or changed, with the property that changed and both values; tactics applied; style claims. Diagram positions are not differences. Each list has *Open this version*.

**In Results.** *Keep as baseline* and *Clear baseline* are replaced by **Compare with**, a choice of version that starts at the version the open one was made from. With a choice made, each outcome card shows the same four numbers as today, before and now, with the other version named. The other version's numbers come from a comparison run under the open version's run settings, so the two are compared fairly here as well. If no such run is kept, the card offers to make it. This is the quick comparison while working; the view above is the full one.

**The design path.** Its last step now advises: save a version, change one thing, and compare the versions.

### 4. Accessibility and layout

- The Version panel uses the existing popover pattern. The version list is a radio group. Every action is a native button, and a switch or a version operation is announced as a status message.
- The comparison is a real table with column and row headers and a caption. At narrow widths it scrolls inside its own container, as the other wide tables do.
- Better and worse are words and marks, never color alone.
- The comparison and the lists of differences print, in the light palette, so a student can hand them in.

## Order of work

1. A pure module for the project: opening and writing both file forms, validation, and the version operations. Unit tests only.
2. The editor's wiring: draft, download, open, switch, per-version history and results, and the Version panel.
3. A pure module for the comparison: rows, differences from the reference, the rule for clear differences, the sentence per version, and the differences between two designs. Unit tests on small hand-checked results.
4. The Compare versions view, *Compare with* in Results, removal of *Compare designs* and *Keep as baseline*, the design path's advice, the storage inventory text and the documentation.

## Verification

- A plain design file from before this change opens, runs and downloads byte for byte as before when no second version is created.
- A project round-trips: download, open, same versions, same open version.
- Switching, renaming and deleting never change another version's design; a reload restores every version.
- With a deterministic design, two identical versions compare as "the same" on every row.
- With a stochastic design, two versions that differ only in a host nobody uses compare without a clear difference, and the shared sources draw the same numbers.
- A workload missing in one version, a workload whose rate differs, and a version with no arrivals each produce their stated text and no `NaN`.
- Browser tests for the panel and the comparison with the accessibility checkpoints, the complete WCAG audit on the Studio pages, and the print audit.
- By eye: the panel and the comparison in light and dark, at 320 px, and in print.

## Left to the builder

- Module boundaries and names, following the split between pure helpers and rendering used elsewhere in the Studio.
- The exact wording of status messages and confirmations.
- How results are kept per version in memory, and when they count as out of date.
- The order of rows inside a group, and how many columns fit before the table scrolls.

## Sources

- R. Kazman, M. Klein, P. Clements, *ATAM: Method for Architecture Evaluation* (CMU/SEI-2000-TR-004): comparing architectural approaches by their effect on quality attribute scenarios, and tradeoff points.
- A. M. Law, *Simulation Modeling and Analysis*, comparing alternative system configurations: common random numbers and intervals for differences.
