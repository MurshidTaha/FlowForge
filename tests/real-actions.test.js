import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {runWorkflow,requiredSecrets} from '../site/engine.js';

test('real loopback POST receives transformed data and runtime authentication',async()=>{
 const received=[];const receiver=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;received.push({method:req.method,authorization:req.headers.authorization,body:JSON.parse(body)});res.writeHead(201,{'Content-Type':'application/json'});res.end(JSON.stringify({accepted:true}));});
 await new Promise(resolve=>receiver.listen(0,'127.0.0.1',resolve));
 try{const workflow={name:'Real automated action',nodes:[{id:'input',type:'input',config:{json:'{"name":"Order 42","amount":50}'}},{id:'transform',type:'object',parent:'input',config:{json:'{"message":"{{input.name}}","total":"{{input.amount}}"}'}},{id:'send',type:'http',parent:'transform',config:{url:`http://127.0.0.1:${receiver.address().port}/webhook`,method:'POST',authEnv:'WEBHOOK_TOKEN',bodyMode:'input',retries:3}},{id:'output',type:'json',parent:'send',config:{filename:'response.json'}}]};
 assert.deepEqual(requiredSecrets(workflow),['WEBHOOK_TOKEN']);const report=await runWorkflow(workflow,{secrets:{WEBHOOK_TOKEN:'synthetic-token'},allowLoopback:true});assert.equal(report.status,'success');assert.deepEqual(received,[{method:'POST',authorization:'Bearer synthetic-token',body:{message:'Order 42',total:50}}]);assert.equal(report.results.send.httpStatus,201);assert.equal(JSON.parse(report.results.output.value).accepted,true);
 }finally{await new Promise(resolve=>receiver.close(resolve));}
});
test('mutating requests are not retried and missing secrets stop execution',async()=>{const workflow={name:'Write action',nodes:[{id:'send',type:'http',config:{url:'https://example.invalid/action',method:'POST',retries:3,bodyMode:'custom',body:'{"message":"hello"}',authEnv:'TOKEN'}}]};let calls=0;const fetcher=async()=>{calls++;return {ok:false,status:503};};let report=await runWorkflow(workflow,{fetcher});assert.equal(report.status,'failed');assert.equal(calls,0);report=await runWorkflow(workflow,{fetcher,secrets:{TOKEN:'test'}});assert.equal(report.status,'failed');assert.equal(calls,1);});
