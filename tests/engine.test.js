import test from "node:test";
import assert from "node:assert/strict";
import {runWorkflow,createTemplate,csv,validate} from "../site/engine.js";

test("inventory template creates actual CSV",async()=>{
 const run=await runWorkflow(createTemplate("inventory"));
 assert.equal(run.status,"success");
 assert.match(run.results.d.value,/USB-C cables/);
 assert.match(run.results.d.value,/Docking stations/);
 assert.doesNotMatch(run.results.d.value,/Keyboards/);
});
test("HTTP retries, condition routes and downstream outputs",async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;if(calls===1)return {ok:false,status:503};return {ok:true,text:async()=>JSON.stringify({monitors:[{name:"Service",status:"down",uptime_pct:80}]})};};
 const run=await runWorkflow(createTemplate(),{fetcher,pause:async()=>{}});
 assert.equal(calls,2);
 assert.equal(run.results.a.attempts,2);
 assert.equal(run.results.g.status,"skipped");
 assert.match(run.results.f.value,/Service/);
});
test("healthy service selects false route",async()=>{
 const run=await runWorkflow(createTemplate(),{fetcher:async()=>({ok:true,text:async()=>JSON.stringify({monitors:[{name:"Service",status:"up"}]})})});
 assert.equal(run.results.g.status,"success");
 assert.equal(run.results.e.status,"skipped");
});
test("failure prevents downstream execution",async()=>{
 const run=await runWorkflow(createTemplate(),{fetcher:async()=>{throw Error("offline");},pause:async()=>{}});
 assert.equal(run.status,"failed");
 assert.equal(run.results.a.attempts,2);
 assert.equal(run.results.b.status,"skipped");
});
test("cycles are rejected and CSV output protects formulas",()=>{
 const workflow=createTemplate("inventory");
 workflow.nodes[0].parent="d";
 assert.throws(()=>validate(workflow),/cycles/);
 assert.equal(csv([{value:"=1+1"}]),'"value"\r\n"\'=1+1"');
});

test("empty report preserves configured columns",()=>{
 assert.equal(csv([],"name,status"),'"name","status"');
});
