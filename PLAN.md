# FlowForge — Project 3 of 10

## Product

A visual data and API automation workspace for operations staff, analysts and
developers who repeatedly collect, filter, transform and report structured data.

A real starting workflow reads DevPulse monitoring data, extracts monitored
services, filters down/degraded services, and produces an incident CSV. A
second template identifies inventory requiring restock from sample data.

## MVP

- Visual workflow canvas with draggable step cards and real connections.
- Node inspector for data input, HTTPS request, select, filter, map, condition
  and CSV export. Configurable incoming connection and conditional route.
- Manual execution, per-step output and timing, bounded HTTP retries,
  failure propagation and execution logs.
- Local workflow save/import/export, execution history, and automatic
  intervals while the browser tab stays open.
- Export CSV directly or copy result JSON to other tools.
- Public demo with realistic templates, transparent limits and tested engine.

## Architecture and cost

Static HTML/CSS/JavaScript frontend and deterministic workflow engine.
Browser storage for per-device persistence; no backend credentials.
HTTPS GET integrations run against APIs that permit CORS. No paid services,
external AI, or always-on server. Hugging Face Static Space hosts the public
workspace. GitHub Actions executes deterministic Node tests.

The browser-only MVP cannot receive incoming webhooks or guarantee background
runs after the tab closes. Those features and private shared workspaces are
scope for an optional self-hosted service. No remote code or arbitrary script
execution is supported.

## Completion

Working public dashboard, workflow creation and editing, valid graph execution,
conditional routing, failure/retry handling, persisted history and exports,
automated tests, a real live API workflow, GitHub repository and portfolio case
study.

## Local runner addition

The exported graph also runs with a Node CLI, using the same engine. A
long-running local process supports repeated execution and an authenticated,
loopback-only webhook that injects event JSON into the first root input step.
Run results and CSV artifacts are persisted to a unique run directory.
This provides genuine local background automation without paid infrastructure.

## Released

- Public GitHub: https://github.com/MurshidTaha/FlowForge
- Free live workspace: https://tahagillani-flowforge.static.hf.space/
- Eight engine and local-runner tests passed; CI succeeded.
- Real local/browser tests passed, including drag/edit, real API, CSV,
  persistence, authenticated loopback webhook and recurring local execution.
- Public deployment verified on desktop and 390px mobile viewport.
- Screenshot and case study saved. Cost: zero.
