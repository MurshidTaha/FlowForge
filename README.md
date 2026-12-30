# FlowForge

A practical workflow editor and local automation runner by Muhammad Taha. Build your own automated processes, execute real HTTP requests and turn API or file data into reusable outputs.

## Create a workflow

1. Start with a new workflow and choose JSON input (or import a CSV/JSON file) or an HTTP request.
2. Add steps and select their inputs. Filter records, select paths, map fields, construct JSON payloads or select a conditional branch.
3. Configure HTTP methods including POST, PUT, PATCH and DELETE for real API/webhook actions. Use previous step output or a custom JSON body. GET and HEAD can retry; write actions execute once per run.
4. Run and inspect step output, download CSV or JSON, and review execution history.
5. Export the workflow JSON to reuse it elsewhere. Start from either optional template or a completely empty workflow.

Use `{{input.field}}` to refer to previous step data in a JSON template, `{{input}}` to preserve the full payload, and `{{env:KEY}}` in headers for runtime credentials. A bearer token environment-variable name can also be configured. Enter runtime credentials in the password fields at execution time; they are held in memory and excluded from workflow JSON. The browser stores the workflow definitions and run outputs locally, so use a trusted device for sensitive data. Browser HTTP requests require an endpoint that supports CORS. HTTPS is supported, as are explicit local loopback endpoints for local testing.

## Execute real automations outside the browser

Download `flowforge-runner.zip` from the workspace and extract it. Install free Node.js 22 or newer and save your exported workflow in the runner folder. No paid account is required.

```sh
node runner.js run flowforge-workflow.json
node runner.js schedule flowforge-workflow.json 300
```

The schedule runs every five minutes after the last execution finishes. Run reports, CSV and JSON output files are saved in a unique local `runs/` folder. Keep the PC or a self-hosted runner running for unattended execution. Configure named environment secrets before executing a private API workflow.

For an incoming local webhook, export a workflow with a root JSON input, set `FLOWFORGE_WEBHOOK_TOKEN` to an independently chosen token of at least 16 characters, then run:

```sh
node runner.js webhook flowforge-workflow.json 8787
```

POST a JSON payload to `http://127.0.0.1:8787/run` with the bearer token. The authenticated local receiver injects the input and executes the workflow. Public remote webhooks need a separately secured host. Browser scheduling runs while the page remains open.

## Tests and release

`npm test` exercises real transformations, CSV output, branch handling, retries, an authenticated loopback webhook, and a real HTTP POST with transformed payload and runtime authentication. Ten tests passed. Chrome browser testing verified CSV import, custom workflow construction, actual HTTP POST, download, persistence, setup instructions and mobile layout. `python scripts/build_runner.py` regenerates the downloadable runner bundle; the bundle was extracted and used to execute its example workflow successfully.

Run the editor locally with `python -m http.server 8080 --directory site` and open `http://localhost:8080`.

https://tahagillani-flowforge.static.hf.space/

![Workflow editor and actual HTTP action result](docs/workflow.png)

## Engineering case study

[Muhammad Taha’s project case study](https://tahagillani.me/projects/flowforge) presents the architecture, verified results and scope of this project.
