# FlowForge — Portfolio case study

## Problem

Operational dashboards and JSON APIs often require recurring manual extraction,
filtering, and reporting. An operations team may repeatedly inspect service
health, while an inventory team may repeatedly identify items to reorder.

## Solution

FlowForge is a visual deterministic automation editor. It provides two working
templates and a general node graph for JSON input, HTTP requests, object-path
selection, row filters, field mapping, conditions and CSV outputs. The editor
offers draggable cards, live connections, a step inspector, execution state and
output inspection. Workflow definitions are portable JSON.

## Engineering

- A topological execution engine checks graph validity and rejects cycles.
- Conditional output routes mark unselected branches as skipped. Failures
  propagate to downstream steps; HTTP requests have bounded retries.
- CSV generation sanitizes formula-like values and supports configured headers.
- Local browser storage retains workflow definitions and execution history.
- The same engine is shared by a Node runner for scheduled jobs and authenticated
  local webhooks. Each run persists a report and exported CSV artifacts.
- The static UI avoids server hosting charges and external AI dependencies.

## Verified outcomes

Eight automated tests cover inventory reports, branching, retries, failure
propagation, cycle detection, CSV handling, persisted outputs and a real
authenticated loopback webhook. Browser verification includes dragging steps,
editing configuration, exporting inventory CSV, executing a live DevPulse API
workflow and preserving workflows across reloads.

![FlowForge running a real API workflow](docs/workflow.png)

## Limits

The browser UI executes on device and JSON APIs must support CORS. Browser
repeat timers require an open tab. The optional Node runner supports local
unattended schedules and webhooks while its process is active. Private team
workspaces, hosted webhooks and managed secret storage are future features.

## Public verification

Live workspace: https://tahagillani-flowforge.static.hf.space/

The deployed interface ran the DevPulse API workflow and downloaded an
inventory CSV in a real browser. A 390px viewport had no horizontal page
overflow. GitHub Actions run 52051694502 passed all eight tests. A separate
real scheduler check persisted two successful runs at a ten-second interval.
