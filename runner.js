import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,basename} from "node:path";
import {createServer} from "node:http";
import {timingSafeEqual} from "node:crypto";
import {pathToFileURL} from "node:url";
import {runWorkflow,validate} from "./site/engine.js";

function injectInput(workflow,payload){
  const copy=structuredClone(workflow);
  const input=copy.nodes.find(node=>node.type==="input"&&!node.parent);
  if(!input)throw Error("Webhook workflows require a root JSON input step.");
  input.config.json=JSON.stringify(payload);
  return copy;
}

async function persistRun(workflow,outputDir,payload){
  const report=await runWorkflow(payload===undefined?workflow:injectInput(workflow,payload),{secrets:process.env,allowLoopback:true});
  const folder=resolve(outputDir,report.id);
  await mkdir(folder,{recursive:true});
  await writeFile(resolve(folder,"report.json"),JSON.stringify(report,null,2),"utf8");
  for(const [id,result] of Object.entries(report.results)){
    if(result.status==="success"&&result.filename&&typeof result.value==="string"){
      const filename=basename(result.filename.replaceAll("\\","/")).replace(/[^a-zA-Z0-9._-]/g,"_");
      await writeFile(resolve(folder,id+"-"+(filename||"report.csv")),result.value,"utf8");
    }
  }
  console.log(report.status,report.workflow,report.id,report.duration+"ms");
  return report;
}

function authorized(header,token){
  const a=Buffer.from(header||""),b=Buffer.from("Bearer "+token);
  return a.length===b.length&&timingSafeEqual(a,b);
}

function createWebhookServer(workflow,outputDir,token){
  if(!token||token.length<16)throw Error("Set FLOWFORGE_WEBHOOK_TOKEN to a token of at least 16 characters.");
  if(!workflow.nodes.some(node=>node.type==="input"&&!node.parent))throw Error("Webhook workflows require a root JSON input step.");
  let running=false;
  const send=(response,status,body)=>{response.writeHead(status,{"Content-Type":"application/json"});response.end(JSON.stringify(body));};
  return createServer(async(request,response)=>{
    if(request.method!=="POST"||request.url!=="/run")return send(response,404,{error:"POST /run"});
    if(!authorized(request.headers.authorization,token))return send(response,401,{error:"Unauthorized"});
    if(running)return send(response,409,{error:"Workflow busy; retry later"});
    let bytes=0,body="";
    request.setEncoding("utf8");
    for await(const chunk of request){
      bytes+=Buffer.byteLength(chunk);
      if(bytes>1_000_000){send(response,413,{error:"Maximum payload is 1 MB"});return;}
      body+=chunk;
    }
    let payload;
    try{payload=JSON.parse(body);}catch{return send(response,400,{error:"Invalid JSON"});}
    if(running)return send(response,409,{error:"Workflow busy; retry later"});
    running=true;
    try{const report=await persistRun(workflow,outputDir,payload);send(response,report.status==="success"?200:422,{id:report.id,status:report.status,results:report.results});}
    catch(error){send(response,500,{error:error.message});}
    finally{running=false;}
  });
}

async function main(){
  const [command,file,...args]=process.argv.slice(2);
  if(!["run","schedule","webhook"].includes(command)||!file)throw Error("Usage: node runner.js run|schedule|webhook workflow.json [seconds or port] [output directory]");
  const workflow=JSON.parse(await readFile(resolve(file),"utf8"));
  validate(workflow);
  if(command==="run"){
    const report=await persistRun(workflow,args[0]||"runs");
    if(report.status==="failed")process.exitCode=1;
  }else if(command==="schedule"){
    const seconds=Number(args[0]||60);
    if(!Number.isFinite(seconds)||seconds<10||seconds>86400)throw Error("Schedule interval must be 10–86400 seconds.");
    const loop=async()=>{try{await persistRun(workflow,args[1]||"runs");}catch(error){console.error(error.message);}setTimeout(loop,seconds*1000);};
    await loop();
  }else{
    const port=Number(args[0]||8787);
    if(!Number.isInteger(port)||port<1024||port>65535)throw Error("Invalid port.");
    const server=createWebhookServer(workflow,args[1]||"runs",process.env.FLOWFORGE_WEBHOOK_TOKEN);
    server.listen(port,"127.0.0.1",()=>console.log("Webhook listening locally on http://127.0.0.1:"+port+"/run"));
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(error=>{console.error(error.message);process.exitCode=1;});
export {injectInput,persistRun,createWebhookServer};
