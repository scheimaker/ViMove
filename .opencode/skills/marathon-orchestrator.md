# Marathon Orchestrator Skill

> Long-running complex task workflow based on [Anthropic's research on effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents). Designed for tasks that span multiple context windows and require coordinated multi-agent work.

## Phase -1: Auto-Detection (EVERY SESSION START)

**This phase runs BEFORE anything else. It is triggered by `AGENTS.md` at project root.**

### Detection Logic

```
Step 1: Check if MARATHON-FEATURES.json exists in project root
  → YES: This is an active marathon. Go to Step 2.
  → NO:  Normal session. Skip marathon protocol entirely.

Step 2: Run `bash marathon-status.sh` (or parse MARATHON-FEATURES.json directly)
  → State: COMPLETE (all features pass or blocked)
    → Report final status to user: "Marathon complete: {N}/{N} features done."
    → Ask if there's anything else.
  → State: IN_PROGRESS
    → Go to Phase 1: Session Bootstrap (auto-resume)

Step 3: Report to user IMMEDIATELY:
  → "Marathon active: {done}/{total} features complete. Resuming with: {next feature title}."
  → Then proceed with bootstrap. Do NOT wait for user confirmation.
```

### Why Auto-Detection Matters

Without this, every new session starts blank. The agent has to guess whether there's ongoing work.
With this, the agent reads its own "external memory" (JSON artifacts + git history) and picks up exactly where it left off — like an engineer reading their own notes from yesterday.

---

## Continuous Execution: /ralph-loop Integration

For truly autonomous long-running work, marathon mode integrates with `/ralph-loop` (or `/ulw-loop`):

### How It Works

```
User: "用 marathon mode 搭建 XXX，跑到完成"

Sisyphus:
  1. Phase 0: Initialize marathon (Metis → Prometheus → Momus → artifacts)
  2. Start /ralph-loop
  3. Loop body:
     a. Phase -1: Auto-detect (reads MARATHON-FEATURES.json)
     b. Phase 1: Bootstrap (read progress, health check)
     c. Phase 2: Implement ONE feature
     d. Phase 3: Teardown (commit, update progress, handoff notes)
     e. If all features pass → exit loop
     f. If context getting long → clean teardown, loop restarts fresh
  4. Marathon complete → final report
```

### Loop Restart Recovery

When `/ralph-loop` starts a new context window:

1. The new context has NO memory of the previous one
2. But `AGENTS.md` triggers auto-detection (Phase -1)
3. `MARATHON-PROGRESS.json` tells the agent what was done
4. `MARATHON-FEATURES.json` tells the agent what's left
5. `git log` shows exactly what code changed
6. `marathon-init.sh` restores the dev environment

**Result: Zero-memory-loss recovery in ~30 seconds of bootstrap.**

### Graceful Degradation

If loop mechanisms are unavailable, marathon still works manually:

```
Session 1: User says "用 marathon mode 搭建 XXX" → init + first features
Session 2: User says "继续" → auto-detect, bootstrap, continue
Session 3: User says "继续" → auto-detect, bootstrap, continue
...
Session N: All features pass → marathon complete
```

---

## When to Activate Marathon Mode

Activate when ANY of these signals are present:
- Task requires 10+ features or distinct implementation units
- Estimated work exceeds what can be completed in a single context window
- User explicitly says "build X from scratch" or provides a comprehensive specification
- Task involves full-stack application development, large-scale refactoring, or multi-module system design
- Task has complex dependencies between features that require careful ordering

**DO NOT use marathon mode for:**
- Single feature additions
- Bug fixes
- Small refactors (< 5 files)
- Questions or research-only tasks

---

## Phase 0: Marathon Initialization (First Session Only)

The initialization phase sets up ALL the scaffolding that subsequent sessions need. This runs ONCE at the start of a marathon project.

### Step 0.1: Requirement Analysis (Metis)

Fire Metis agent to analyze the user's request BEFORE any planning:

```
task(
  subagent_type="metis",
  run_in_background=false,
  load_skills=[],
  description="Marathon init: analyze requirements",
  prompt="""
  TASK: Analyze the following requirement for a marathon (long-running) implementation project.
  
  REQUIREMENT: {user's original request}
  
  Identify:
  1. EXPLICIT requirements (what the user directly stated)
  2. IMPLICIT requirements (what a production-quality implementation MUST have but user didn't mention)
  3. AMBIGUITIES (where the requirement is unclear and could go multiple ways)
  4. AI FAILURE POINTS (where an agent is likely to cut corners or miss subtleties)
  5. DEPENDENCY ORDER (which features must be built before others)
  6. RISK AREAS (where bugs are most likely to occur)
  
  Format output as structured sections. Be exhaustive.
  """
)
```

### Step 0.2: Feature Decomposition (Prometheus)

Using Metis output, create a comprehensive feature list. This is THE critical artifact — it prevents the "declare victory too early" failure mode.

**Rules for feature decomposition:**
- Each feature must be INDEPENDENTLY testable
- Each feature must be completable in ONE agent session
- Features must be ordered by dependency (foundations first)
- Use JSON format (models are less likely to inappropriately edit JSON vs Markdown)
- ALL features start as `"passes": false`
- Include category tags: `foundation`, `core`, `enhancement`, `polish`

Create `MARATHON-FEATURES.json` using the template (see Templates section).

### Step 0.3: Plan Review (Momus)

Fire Momus to review the feature list BEFORE any implementation:

```
task(
  subagent_type="momus",
  run_in_background=false,
  load_skills=[],
  description="Marathon init: review feature plan",
  prompt="""
  TASK: Review this marathon feature plan for completeness and quality.
  
  FEATURE LIST: {contents of MARATHON-FEATURES.json}
  ORIGINAL REQUIREMENT: {user's original request}
  METIS ANALYSIS: {metis output}
  
  Evaluate:
  1. Are ALL user requirements covered by at least one feature?
  2. Are features properly scoped (each completable in one session)?
  3. Is the dependency ordering correct?
  4. Are there missing features that a production app would need?
  5. Are success criteria clear and verifiable for each feature?
  6. Are there features that should be split or merged?
  
  Be harsh. Missing a feature here means it NEVER gets built.
  """
)
```

### Step 0.4: Environment Setup

After feature list is finalized:

1. **Initialize git** (if not already initialized):
   ```bash
   git init
   git add -A
   git commit -m "marathon: initial project setup"
   ```

2. **Create MARATHON-PROGRESS.json** using the template (see Templates section)

3. **Create marathon-init.sh** — environment startup script:
   - Install dependencies
   - Start dev server
   - Run basic health check
   - This script gets run at the START of every session

4. **Initial commit with all marathon artifacts**:
   ```bash
   git add MARATHON-FEATURES.json MARATHON-PROGRESS.json marathon-init.sh
   git commit -m "marathon: add orchestration artifacts (features, progress, init script)"
   ```

---

## Phase 1: Session Bootstrap (Every Work Session)

**CRITICAL**: Every new session or context window MUST start with this bootstrap sequence. This is how the agent "gets up to speed" without having memory of previous sessions.

### Step 1.1: Orient

```
1. Run `pwd` to confirm working directory
2. Read MARATHON-PROGRESS.json — understand what was done recently
3. Read MARATHON-FEATURES.json — understand overall progress and what's next
4. Run `git log --oneline -20` — see recent commit history
5. Run `marathon-init.sh` — start dev server, install deps if needed
```

### Step 1.2: Health Check

Before implementing ANYTHING new, verify the current state is healthy:

```
1. Run the project's test suite (if exists)
2. Run lsp_diagnostics on recently changed files
3. If the project has a UI — use Playwright to verify basic functionality still works
4. If health check FAILS — fix existing bugs FIRST before any new work
```

**WHY**: If you start a new feature on broken code, you'll make it worse. Always stabilize first.

### Step 1.3: Feature Selection

```
1. Read MARATHON-FEATURES.json
2. Find features where "passes": false
3. Among those, find the HIGHEST priority feature whose dependencies are ALL satisfied
4. Select exactly ONE feature to work on
5. Update MARATHON-PROGRESS.json to note which feature you're working on
```

**RULE: ONE FEATURE PER SESSION. Never start a second feature until the current one is verified and committed.**

---

## Phase 2: Feature Implementation

### Step 2.1: Plan the Feature

Before writing ANY code:

1. **Explore** existing codebase for relevant patterns:
   ```
   task(subagent_type="explore", run_in_background=true, load_skills=[], 
     description="Find patterns for feature X",
     prompt="[CONTEXT]: Working on marathon feature: {feature description}. [GOAL]: Find existing code patterns I should follow. [REQUEST]: Search for {relevant patterns}...")
   ```

2. **Librarian** for external references if unfamiliar libraries involved:
   ```
   task(subagent_type="librarian", run_in_background=true, load_skills=[],
     description="Find docs for library Y",
     prompt="[CONTEXT]: Implementing {feature}. [GOAL]: Understand correct API usage. [REQUEST]: Find {specific docs}...")
   ```

3. Create a mini-plan (can be mental for small features, written for complex ones)

### Step 2.2: Implement

Delegate to appropriate category based on feature type:

| Feature Type | Category | Skills |
|---|---|---|
| UI/Frontend | `visual-engineering` | `frontend-ui-ux`, `playwright` |
| API/Backend logic | `deep` or `unspecified-high` | relevant domain skills |
| Complex algorithm | `ultrabrain` | - |
| Simple config/wiring | `quick` | - |
| Database/infrastructure | `unspecified-high` | - |

**Delegation prompt MUST include:**
```
1. TASK: Implement {specific feature from MARATHON-FEATURES.json}
2. EXPECTED OUTCOME: {concrete deliverables + success criteria from feature}
3. REQUIRED TOOLS: {explicit tool whitelist}
4. MUST DO:
   - Follow existing codebase patterns (describe them)
   - Handle error cases
   - Add appropriate tests
   - DO NOT modify MARATHON-FEATURES.json or MARATHON-PROGRESS.json
5. MUST NOT DO:
   - Do NOT work on any other feature
   - Do NOT refactor unrelated code
   - Do NOT suppress type errors
   - Do NOT delete existing tests
6. CONTEXT: {relevant file paths, existing patterns, constraints}
```

### Step 2.3: Verify

**CRITICAL: A feature is NOT done until verified end-to-end.**

Verification checklist:
- [ ] `lsp_diagnostics` clean on ALL changed files
- [ ] Unit tests pass (if applicable)
- [ ] Integration tests pass (if applicable)
- [ ] E2E verification (for UI features — use Playwright)
- [ ] The feature meets ALL acceptance criteria in MARATHON-FEATURES.json
- [ ] No regressions in existing features (run full test suite)

**Only after ALL checks pass:**
```json
// Update the feature in MARATHON-FEATURES.json
{ "passes": true }
```

### Step 2.4: Checkpoint

After feature verification:

1. **Git commit** with descriptive message:
   ```bash
   git add -A
   git commit -m "feat: {concise description of what was implemented}

   Marathon Feature: {feature ID/name}
   - {what was added}
   - {what was changed}
   - Verified: {how it was tested}"
   ```

2. **Update MARATHON-PROGRESS.json**:
   - Add session entry with timestamp
   - Record feature completed
   - Note any issues discovered
   - Record current health status

3. **Run health check again** — ensure the commit didn't break anything

---

## Phase 3: Session Teardown

Before ending a session or when context is getting long:

### Step 3.1: Clean State Audit

```
1. Are there any uncommitted changes? → Commit them
2. Are there any half-implemented features? → Either finish or revert
3. Is the dev server in a working state? → Verify
4. Are MARATHON-FEATURES.json and MARATHON-PROGRESS.json up to date? → Update
```

**RULE: NEVER leave code in a broken state. If you can't finish a feature, `git stash` or revert.**

### Step 3.2: Handoff Notes

Update MARATHON-PROGRESS.json with a detailed session summary:

```json
{
  "session_end": {
    "timestamp": "ISO-8601",
    "features_completed": ["feature-id-1"],
    "features_in_progress": [],
    "known_issues": ["description of any known problems"],
    "next_recommended_feature": "feature-id-next",
    "notes": "Any context the next session should know"
  }
}
```

### Step 3.3: Final Commit

```bash
git add MARATHON-FEATURES.json MARATHON-PROGRESS.json
git commit -m "marathon: session checkpoint - {N} features complete, {M} remaining"
```

---

## Agent Coordination Patterns

### Parallel Exploration (Default for New Features)

When starting a new feature, ALWAYS fire parallel exploration agents:

```
# Fire ALL of these in parallel (run_in_background=true)
explore_task = task(subagent_type="explore", ...)    # Codebase patterns
librarian_task = task(subagent_type="librarian", ...) # External docs (if needed)

# Continue planning while they work
# Collect results with background_output(task_id=...) when ready to implement
```

### Escalation Protocol

| Situation | Action |
|---|---|
| Feature seems simple | Implement directly or delegate to `quick` |
| Feature needs architecture decision | Consult Oracle FIRST |
| Feature fails after 2 implementation attempts | Consult Oracle with full failure context |
| Feature has unclear requirements | Re-read Metis analysis. If still unclear, ASK USER |
| Feature depends on unbuilt feature | Skip, select next available feature |

### Session Continuity

When a subagent's work needs follow-up:
```
# ALWAYS use session_id for continuations
task(session_id="{previous_session_id}",
     load_skills=[...],
     description="Fix: {specific issue}",
     prompt="The previous implementation had {issue}. Fix: {specific instructions}")
```

**NEVER start a fresh agent for follow-up work. Session continuity saves 70%+ tokens.**

---

## Failure Recovery

### Feature Implementation Failure (3 consecutive fails)

1. **STOP** — do not attempt a 4th time
2. **Revert** to last clean commit: `git checkout -- .`
3. **Document** the failure in MARATHON-PROGRESS.json
4. **Consult Oracle** with full context of what was tried
5. If Oracle can't resolve → **skip the feature**, mark as `"blocked": true` in MARATHON-FEATURES.json
6. Move to next feature

### Broken State Recovery

If bootstrap health check fails:

1. Check `git log` for last known good commit
2. `git diff HEAD` to see what changed
3. If changes are small — fix directly
4. If changes are large — `git reset --hard {last-good-commit}`
5. Document in MARATHON-PROGRESS.json what was reverted and why

### Context Window Exhaustion

If context is getting long (compaction happening frequently):

1. Complete current checkpoint (commit, update progress)
2. End session cleanly (Phase 3 teardown)
3. The next session will bootstrap fresh with full context from artifacts

---

## Marathon Completion

The marathon is complete when:
- [ ] ALL features in MARATHON-FEATURES.json have `"passes": true` (or `"blocked": true` with documented reason)
- [ ] Full test suite passes
- [ ] Health check passes
- [ ] No uncommitted changes
- [ ] MARATHON-PROGRESS.json has final summary

Final actions:
1. Run complete E2E verification
2. Update MARATHON-PROGRESS.json with final status
3. Final git commit: `marathon: complete - all {N} features implemented`
4. Report to user with summary of what was built

---

## Quick Reference: Session Lifecycle

```
SESSION START (auto-triggered by AGENTS.md detecting MARATHON-FEATURES.json)
  │
  ├── Phase -1: AUTO-DETECT
  │   └── marathon-status.sh → "Marathon active: 8/25 features. Resuming F009."
  │
  ├── Phase 1: BOOTSTRAP
  │   ├── 1. Orient (pwd, read progress, read features, git log)
  │   ├── 2. Health Check (tests, diagnostics, UI smoke test)
  │   ├── 3. Fix Any Issues (stabilize before new work)
  │   └── 4. Select Feature (highest priority, dependencies met)
  │
  ├── Phase 2: IMPLEMENT (for the ONE selected feature)
  │   ├── 5. Explore (parallel agents for patterns + docs)
  │   ├── 6. Implement (delegate to appropriate agent)
  │   ├── 7. Verify (4-level: diagnostics → tests → integration → acceptance)
  │   ├── 8. If FAIL → fix or escalate (max 3 attempts, then block + skip)
  │   └── 9. Checkpoint (git commit, update FEATURES + PROGRESS)
  │
  ├── Phase 3: TEARDOWN
  │   ├── 10. Clean State Audit (no uncommitted changes, no broken code)
  │   ├── 11. Handoff Notes (update MARATHON-PROGRESS.json for next session)
  │   └── 12. Final Commit
  │
  └── LOOP DECISION
      ├── Context OK + more features → go to Phase 2 (next feature)
      ├── Context exhausted → clean exit, /ralph-loop restarts fresh
      └── All features pass → marathon complete, exit loop
```

---

## User Commands Reference

The user can say any of these at any point:

| User Says | What Happens |
|---|---|
| "用 marathon mode 搭建 X" | Full init (Phase 0) → implementation loop |
| "继续" / "continue" | Auto-detect → bootstrap → resume |
| "marathon 进度" / "status" | Run marathon-status.sh, report progress |
| "跳过这个 feature" | Mark current as blocked, move to next |
| "F012 需求改一下: ..." | Update MARATHON-FEATURES.json, recalculate dependencies |
| "回滚到上一个 checkpoint" | git reset to last marathon checkpoint commit |
| "marathon 完成了吗" | Check all features, give final report |
| "停下" / "stop" | Clean teardown at current checkpoint |
