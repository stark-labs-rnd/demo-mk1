---
name: demo-qa
description: Demo MK I phase 11. Run the QA gate on the demo (typecheck, lint, aces sync --check, build, aces doctor, Playwright smoke/preview/optimization on desktop and mobile), have the qa agent judge screenshots against the brand research, fix failures, and repeat until it passes.
---

# Phase 11: QA gate

`$HARNESS` = `<this skill dir>/../..`.

## Steps

1. Run the gate (it starts the site itself):
   ```bash
   node $HARNESS/bin/gate.mjs --target $DEMO
   ```
2. If it fails, check `$HARNESS/rules/known-issues.md` for the error first, then fix the cause in the demo (never in the framework; framework causes go in `FINDINGS.md`) and run
   it again. Use `--only <check>` while iterating, then run the whole gate once at the end.
3. When it passes, run the `qa` agent (`$HARNESS/agents/qa.md`) on `$DEMO`. It reviews the screenshots in
   `qa/test-results/` against `research/screens/` and `brand.json`, and writes the **Brand review** section of
   `qa/report.md` as pass/fail per checklist item in `$HARNESS/rules/brand.md`.
4. Fix any brand review failures it marks **must fix**, then run the gate again.

## Exit check

`qa/report.md` says **PASSED**, and its Brand review has no open **must fix** items.
