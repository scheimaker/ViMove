# Marathon Orchestrator Skills

Long-running complex task workflow for multi-agent AI systems. Based on [Anthropic's research on effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents).

## Problem This Solves

When AI agents work on complex tasks spanning multiple context windows:
1. **Memory loss** — each new session starts with zero context
2. **Scope explosion** — agents try to one-shot the entire project
3. **Premature completion** — agents declare victory with half the work done
4. **Broken handoffs** — next session inherits undocumented, broken code

Marathon mode solves all four through structured artifacts (JSON feature lists, progress logs) and disciplined protocols (one feature per session, verify before marking done, clean git checkpoints).

## File Structure

```
AGENTS.md                    # Project-level hook — auto-detects marathon on every session start

.opencode/skills/
  marathon-orchestrator.md   # Core skill — full orchestration protocol
  marathon-worker.md         # Worker skill — injected into subagents doing implementation
  marathon-bootstrap.md      # Bootstrap skill — lightweight auto-resume protocol

marathon-templates/
  FEATURES.template.json     # Feature list template (JSON, not Markdown — by design)
  PROGRESS.template.json     # Session progress tracking template
  marathon-init.sh           # Environment bootstrap script template
  marathon-status.sh         # Quick status reporter (read-only, safe to run anytime)
```

## How to Use in Any Project

### 1. Copy into your project

```bash
mkdir -p /your/project/.opencode/skills
cp .opencode/skills/marathon-*.md /your/project/.opencode/skills/
cp -r marathon-templates/ /your/project/marathon-templates/
```

Then add the auto-detection hook to your project's `AGENTS.md` (copy the "Marathon Auto-Detection" section from this project's `AGENTS.md`).

### 2. Activate marathon mode

Tell the agent:
> "Use marathon mode to build [your complex task description]"

### 3. Resume in any new session

Just say "continue" or open a new session — `AGENTS.md` auto-detects `MARATHON-FEATURES.json` and resumes automatically.

For fully autonomous execution: start `/ralph-loop` after initialization. The loop handles context window boundaries automatically.

### 4. What happens automatically

**Session 0 (Initialization):**
- Metis analyzes requirements for hidden complexity
- Feature list created in `MARATHON-FEATURES.json` (all features start as `"passes": false`)
- Progress tracker created in `MARATHON-PROGRESS.json`
- Init script created at `marathon-init.sh`
- Momus reviews the plan before any code is written

**Sessions 1-N (Implementation):**
- Bootstrap: read progress + git log + health check
- Select ONE feature (highest priority, dependencies met)
- Implement with appropriate agent delegation
- Verify end-to-end before marking complete
- Git checkpoint + progress update
- Clean teardown with handoff notes

## Key Design Decisions

| Decision | Rationale |
|---|---|
| JSON for features (not Markdown) | Models are less likely to inappropriately modify JSON structure |
| One feature per session | Prevents the "try to do everything at once" failure mode |
| Health check before new work | Never build on broken foundations |
| Verify before marking done | Prevents premature completion — the #1 agent failure mode |
| Git commits as checkpoints | Enables rollback when things go wrong |
| Append-only progress log | Never lose session history, even across context window boundaries |

## Agent Role Map

```
User Request
    │
    ▼
Metis ──────► Analyze requirements, find ambiguities
    │
    ▼
Prometheus ──► Create feature decomposition (MARATHON-FEATURES.json)
    │
    ▼
Momus ──────► Review plan for completeness
    │
    ▼
┌─────────── Session Loop ───────────┐
│                                     │
│  Bootstrap → Select Feature         │
│       │                             │
│       ▼                             │
│  ┌─ Explore (codebase patterns)     │
│  ├─ Librarian (external docs)       │
│  └─ Oracle (architecture decisions) │
│       │                             │
│       ▼                             │
│  Worker Agent (implementation)      │
│       │                             │
│       ▼                             │
│  Playwright (E2E verification)      │
│       │                             │
│       ▼                             │
│  Checkpoint (git + progress)        │
│                                     │
└─────────── Repeat ─────────────────┘
```
