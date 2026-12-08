---
name: spartan
description: Entry point for this project's Spartan workflow commands. Use when you're not sure which command fits the task.
---

# Spartan — which command?

Reply in the user's language. Read the request, pick the command below that fits, say which one and why in one line, then run it. If the task is small (≤ 3 files, < 30 min), skip the workflow and just do it.

| Need | Command |
|---|---|
| Think a problem through before coding | `/spartan:think` |
| Write a feature spec | `/spartan:spec` |
| Turn a spec into an implementation plan | `/spartan:plan` |
| Build a feature end-to-end (spec → plan → code → review) | `/spartan:build` |
| Dual-agent review of a finished phase | `/spartan:gate-review` |
| Find and fix a bug | `/spartan:debug` |
| Review a change (backend / any) | `/spartan:review` |
| Review frontend code | `/spartan:fe-review` |
| Browser QA with Playwright | `/spartan:qa` |
| Pre-PR checks and PR creation | `/spartan:pr-ready` |
| Warn before destructive commands | `/spartan:careful` |
| Lock edits to one directory / unlock | `/spartan:freeze <dir>` / `/spartan:unfreeze` |
| Both of the above | `/spartan:guard <dir>` |
| Session too long: compact or hand off | `/spartan:context-save` |

Project conventions live in `CLAUDE.md` and the per-project `CLAUDE.md` files (`backend/`, `chatclient/`, `frontend/`); they override any generic default in these commands.
