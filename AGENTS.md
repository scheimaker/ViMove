# Project Intelligence

## Marathon Auto-Detection (SESSION START HOOK)

**EVERY new session MUST execute this check BEFORE any other work:**

```
IF file exists: MARATHON-FEATURES.json
  → This is an active marathon project
  → Run marathon-status.sh (or read MARATHON-PROGRESS.json manually)
  → Enter marathon bootstrap flow automatically (see below)
  → DO NOT ask user "what should I work on?" — the feature list tells you

IF file exists: MARATHON-FEATURES.json AND all features pass
  → Marathon is complete
  → Report final status to user
  → Ask if there's anything else

IF no MARATHON-FEATURES.json
  → Normal session, no marathon active
```

### Marathon Auto-Bootstrap Sequence

When `MARATHON-FEATURES.json` is detected, execute IN ORDER:

1. `bash marathon-status.sh` — get instant overview (features done/total, health, last session)
2. `read MARATHON-PROGRESS.json` — understand recent context (last session's handoff notes)
3. `git log --oneline -15` — see what code changed recently
4. `bash marathon-init.sh` — start dev server, verify dependencies
5. Health check — run tests, check diagnostics on recently changed files
6. If health check fails → fix FIRST, do not start new features
7. Select next feature from `MARATHON-FEATURES.json` (highest priority, `passes: false`, dependencies met)
8. Begin implementation

**Report to user on bootstrap:**
> "Marathon active: {done}/{total} features complete. Resuming with: {feature title}."

---

## Project Conventions

<!-- Populate these as the project develops -->

### Tech Stack
- (TBD — filled during marathon initialization)

### File Structure Patterns
- `MARATHON-FEATURES.json` — feature tracking (JSON, append-only status changes)
- `MARATHON-PROGRESS.json` — session history (JSON, append-only)
- `marathon-init.sh` — environment bootstrap (run every session start)
- `marathon-status.sh` — quick status report (read-only, safe to run anytime)

### Testing Patterns
- (TBD — filled during marathon initialization)

### Key Architectural Decisions
- (TBD — recorded in MARATHON-PROGRESS.json → architecture_decisions)
