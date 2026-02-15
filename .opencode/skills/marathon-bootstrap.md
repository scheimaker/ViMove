# Marathon Bootstrap Skill (Lightweight Auto-Resume)

> Minimal skill for session recovery. Loaded automatically when AGENTS.md detects an active marathon.
> For full orchestration protocol, see `marathon-orchestrator.md`.

## On Session Start

Execute this sequence. Do NOT skip steps. Do NOT ask the user what to do.

### Step 1: Status Check (10 seconds)

```bash
bash marathon-status.sh
```

Parse the output. You now know:
- How many features are done / remaining / blocked
- Project health status
- What was worked on last
- What feature to work on next

### Step 2: Context Recovery (20 seconds)

Read these files IN PARALLEL:
- `MARATHON-PROGRESS.json` → last session's handoff notes, known issues, architecture decisions
- `MARATHON-FEATURES.json` → full feature list with acceptance criteria
- `git log --oneline -15` → recent commit history

From these three sources, you can reconstruct:
- WHAT was built (git log)
- HOW it was built (PROGRESS → architecture decisions)
- WHAT'S LEFT (FEATURES → passes: false)
- WHAT WENT WRONG (PROGRESS → known issues, blocked features)

### Step 3: Health Check (30 seconds)

```bash
bash marathon-init.sh
```

Then verify:
1. Dev server starts without errors
2. `lsp_diagnostics` on files changed in last 3 commits
3. Run test suite (if exists)

**If health check fails:**
- DO NOT start new features
- Fix the issue first
- Document the fix in MARATHON-PROGRESS.json
- Then proceed to Step 4

### Step 4: Report and Resume

Tell the user:

> "Marathon active: {done}/{total} features complete ({blocked} blocked).
> Health: {healthy/degraded/broken}.
> Resuming with: **{feature title}** ({feature ID}, priority {P0/P1/P2/P3})."

Then immediately begin implementing the selected feature.
Do NOT wait for user confirmation unless health is broken.

---

## State Machine

```
Session Start
    │
    ▼
[MARATHON-FEATURES.json exists?]
    │           │
   YES          NO → Normal session, exit this skill
    │
    ▼
[marathon-status.sh]
    │
    ├── State: COMPLETE → Report completion, exit
    ├── State: IN_PROGRESS → Continue below
    │
    ▼
[Read PROGRESS + FEATURES + git log]
    │
    ▼
[marathon-init.sh + health check]
    │
    ├── Health: OK → Select next feature, begin work
    ├── Health: DEGRADED → Fix issues first, then select feature
    └── Health: BROKEN → Report to user, ask for guidance
```

---

## What NOT to Do on Bootstrap

- Do NOT re-run Phase 0 initialization (features are already decomposed)
- Do NOT re-analyze requirements with Metis (already done in Session 0)
- Do NOT ask the user "what should I work on?" (the feature list tells you)
- Do NOT modify feature descriptions or acceptance criteria (only the user can do this)
- Do NOT start implementing before health check passes
