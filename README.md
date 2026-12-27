# FlowForge

Visual data and API automation, without a server or paid subscription.

## What it solves

Turn repetitive data preparation into reusable workflows. The service incident
template reads live DevPulse status data, extracts services requiring attention,
branches based on the result, and exports a report. The inventory template
filters low-stock products and exports a purchasing CSV.

## Use the workspace

- Pick a template or create an empty workflow.
- Add steps using the left palette. Drag each step to arrange the canvas.
- Configure the selected step in the right inspector; choose its input and
  condition route to connect it to upstream steps.
- Run the workflow, click a step to inspect its result, and export JSON or CSV.
- Use the execution history to review prior runs. Import/export workflows as JSON.
- Enable repeat every 1, 5 or 15 minutes while the workspace stays open.

The browser stores workflows and up to 50 runs locally. An HTTPS API must allow
CORS, and requests omit cookies. API requests retry up to three times. The
execution engine rejects cycles and invalid connections, skips unused branches
and stops downstream execution after a failure. CSV exports escape formula-like
values and retain configured headers when no rows match.

## Run locally

    python -m http.server 8080 --directory site

Open http://localhost:8080.

## Tests

    npm test

Optional real browser smoke test (Windows Edge and Playwright installed):

    python browser_smoke.py

## Deployment and limits

The static site is suitable for Hugging Face Static Spaces.
Scheduled actions only run while the tab is open; browser timers may be
throttled in the background. Incoming webhooks, private team accounts,
background hosting, credential vaults and authenticated API integrations are
outside the browser-only MVP. No AI services or payment methods are required.

See PLAN.md and CASE_STUDY.md for the project design and verification details.

## Local automation runner

Export any workflow from the browser and use the optional Node runner when
you need unattended execution on your own computer:

    node runner.js run workflow.json
    node runner.js schedule workflow.json 60

Each execution writes report.json and CSV outputs into its unique runs folder.
The schedule runs after each previous execution finishes. For incoming local
webhooks, export a workflow with a root JSON Input step, set your own
FLOWFORGE_WEBHOOK_TOKEN (at least 16 characters) and start:

    node runner.js webhook workflow.json 8787

POST a JSON payload to http://127.0.0.1:8787/run with an Authorization Bearer
header. The runner injects the payload into the root input and executes the
workflow. It binds only to loopback; remote/public webhooks would require a
separate secured deployment. No secrets are embedded in the workflow JSON.

## Live release

https://tahagillani-flowforge.static.hf.space/

![Visual workflow workspace](docs/workflow.png)

The public browser deployment passed the live DevPulse workflow, conditional
branching, real CSV download and mobile viewport checks. The local scheduler
was also verified to execute and persist two actual recurring runs.
