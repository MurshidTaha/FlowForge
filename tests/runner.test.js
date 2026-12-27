import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createTemplate} from "../site/engine.js";
import {createWebhookServer,injectInput,persistRun} from "../runner.js";

test("local runner produces persisted CSV and execution report",async()=>{
  const output=await mkdtemp(join(tmpdir(),"flowforge-"));
  try{
    const workflow=createTemplate("inventory");
    const payload=[{sku:"X",name:"Cables",quantity:3}];
    const injected=injectInput(workflow,payload);
    assert.notEqual(injected.nodes[0].config.json,workflow.nodes[0].config.json);
    const result=await persistRun(workflow,output,payload);
    const csv=await readFile(join(output,result.id,"d-reorder.csv"),"utf8");
    assert.match(csv,/Cables/);
    assert.equal(JSON.parse(await readFile(join(output,result.id,"report.json"),"utf8")).status,"success");
  }finally{await rm(output,{recursive:true,force:true});}
});
test("real loopback webhook requires token and runs posted data",async()=>{
  const output=await mkdtemp(join(tmpdir(),"flowforge-webhook-"));
  const token="test-token-only-1234",server=createWebhookServer(createTemplate("inventory"),output,token);
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const url="http://127.0.0.1:"+server.address().port+"/run";
  try{
    assert.equal((await fetch(url,{method:"POST",body:"[]"})).status,401);
    const result=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token},body:JSON.stringify([{sku:"X",name:"Stock",quantity:2}])});
    assert.equal(result.status,200);assert.match((await result.json()).results.d.value,/Stock/);
  }finally{await new Promise(resolve=>server.close(resolve));await rm(output,{recursive:true,force:true});}
});
