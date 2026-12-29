import zipfile
from pathlib import Path
p=Path(__file__).resolve().parent.parent
readme='''FlowForge local automation runner (Muhammad Taha)\n\nRequires free Node.js 22 or newer. Export your workflow from FlowForge and save it next to runner.js.\n\nRun once: node runner.js run flowforge-workflow.json\nSchedule every 300 seconds: node runner.js schedule flowforge-workflow.json 300\nWebhook: set FLOWFORGE_WEBHOOK_TOKEN, then node runner.js webhook flowforge-workflow.json 8787\n\nThe local webhook accepts an authenticated POST to http://127.0.0.1:8787/run. Set environment variables for named secrets before starting. All run reports and exported files are written to runs/. Keep the computer running for scheduled or webhook workflows. Browser requests require CORS; local runner can call HTTPS and loopback services. HTTP write actions do not retry automatically.\n'''
with zipfile.ZipFile(p/'site/flowforge-runner.zip','w',zipfile.ZIP_DEFLATED) as z:
    for f in ('runner.js','site/engine.js','package.json'): z.write(p/f,f)
    z.writestr('README.txt',readme)
    z.writestr('examples/example-workflow.json','{"name":"Reusable inventory report","nodes":[{"id":"input","type":"input","name":"Load inventory","config":{"json":"[{\\"name\\":\\"Sample\\",\\"quantity\\":2}]"},"x":20,"y":20},{"id":"export","type":"csv","name":"Export CSV","parent":"input","config":{"filename":"inventory.csv","columns":"name,quantity"},"x":270,"y":20}]}')
