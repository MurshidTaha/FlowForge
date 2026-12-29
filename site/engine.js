const TYPES = {
  input: { label:"JSON input",icon:"{ }",defaults:{json:'[{"name":"Widget","quantity":4},{"name":"Cable","quantity":12}]'} },
  http: { label:"HTTP request",icon:"↗",defaults:{url:"",method:"GET",retries:1,headers:"{}",bodyMode:"none",body:"{}",authEnv:""} },
  select: { label:"Select data",icon:"⌘",defaults:{path:"monitors"} },
  filter: { label:"Filter rows",icon:"≡",defaults:{field:"status",operator:"ne",value:"up"} },
  map: { label:"Map fields",icon:"⇄",defaults:{fields:"name,status,uptime_pct"} },
  condition: { label:"Condition",icon:"◇",defaults:{field:"$count",operator:"gt",value:"0"} },
  object: { label:"Build JSON",icon:"{+}",defaults:{json:'{"data":"{{input}}"}'} },
  json: { label:"JSON output",icon:"↓",defaults:{filename:"output.json"} },
  csv: { label:"CSV output",icon:"▤",defaults:{filename:"report.csv",columns:""} },
};

function pathValue(value,path){
  if(!path)return value;
  if(path==="$count")return Array.isArray(value)?value.length:0;
  return path.split(".").reduce((current,key)=>current!=null&&Object.hasOwn(current,key)?current[key]:undefined,value);
}
function compare(actual,operator,expected){
  if(operator==="eq")return String(actual)===String(expected);
  if(operator==="ne")return String(actual)!==String(expected);
  if(operator==="contains")return String(actual??"").toLowerCase().includes(String(expected).toLowerCase());
  const a=Number(actual),b=Number(expected);
  if(actual===undefined||actual===null||String(expected).trim()===""||!Number.isFinite(a)||!Number.isFinite(b))return false;
  if(operator==="gt")return a>b;
  if(operator==="lt")return a<b;
  return false;
}
function rows(value){
  if(!Array.isArray(value)||value.some(row=>!row||typeof row!=="object"||Array.isArray(row)))throw Error("This step requires an array of objects.");
  return value;
}
function csv(value,columns=""){
  const records=rows(value),chosen=String(columns).split(",").map(field=>field.trim()).filter(Boolean);
  const fields=chosen.length?[...new Set(chosen)]:[...new Set(records.flatMap(Object.keys))];
  const quote=value=>{
    const text=value==null?"":typeof value==="object"?JSON.stringify(value):String(value);
    const safe=/^[=+@-]/.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  if(!fields.length)return "";
  return [fields.map(quote).join(","),...records.map(record=>fields.map(field=>quote(record[field])).join(","))].join("\r\n");
}
function validate(workflow){
  if(!Array.isArray(workflow.nodes)||workflow.nodes.length===0||workflow.nodes.length>40)throw Error("Add between 1 and 40 steps.");
  const ids=new Set(workflow.nodes.map(node=>node.id));
  if(ids.size!==workflow.nodes.length||workflow.nodes.some(node=>typeof node.id!=="string"||! /^[a-zA-Z0-9-]{1,80}$/.test(node.id)))throw Error("Step IDs must be unique valid identifiers.");
  const byId=new Map(workflow.nodes.map(node=>[node.id,node]));
  for(const node of workflow.nodes){
    if(!Object.hasOwn(TYPES,node.type)||!node.config||typeof node.config!=="object")throw Error("Invalid step configuration.");
    if(node.parent&&!ids.has(node.parent))throw Error("A step has an invalid input connection.");
    if(!node.parent&&!["input","http"].includes(node.type))throw Error(node.name+" requires an input connection.");
    if(node.parent&&byId.get(node.parent).type==="condition"&&!["true","false"].includes(node.branch))throw Error("Select the true or false route for "+node.name+".");
    const seen=new Set([node.id]);let cursor=node.parent;
    while(cursor){if(seen.has(cursor))throw Error("Workflow connections cannot contain cycles.");seen.add(cursor);cursor=byId.get(cursor)?.parent;}
  }
}
function resolveTemplate(value,input){
  if(typeof value==="string"){
    const match=/^\{\{input(?:\.([\w.$-]+))?\}\}$/.exec(value);
    if(match){const result=pathValue(input,match[1]);if(result===undefined)throw Error("Input path not found: "+(match[1]||"input"));return result;}
    return value.replace(/\{\{input\.([\w.$-]+)\}\}/g,(_,path)=>String(pathValue(input,path)??""));
  }
  if(Array.isArray(value))return value.map(item=>resolveTemplate(item,input));
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,resolveTemplate(item,input)]));
  return value;
}
function requiredSecrets(workflow){
  const names=new Set();
  for(const n of workflow.nodes||[]){if(n.type!=="http")continue;if(n.config.authEnv)names.add(n.config.authEnv.trim());for(const match of String(n.config.headers||"").matchAll(/\{\{env:([A-Z_a-z][A-Z_a-z0-9]*)\}\}/g))names.add(match[1]);}
  return [...names].filter(Boolean);
}
function secret(name,secrets){if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)||!Object.hasOwn(secrets,name)||!secrets[name])throw Error("Missing runtime secret: "+name);return String(secrets[name]);}
async function httpRequest(config,input,fetcher,pause,secrets,allowLoopback){
  let url;
  try{url=new URL(resolveTemplate(config.url,input));}catch{throw Error("Enter a valid HTTPS URL.");}
  const local=allowLoopback&&url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname);
  if((url.protocol!=="https:"&&!local)||url.username||url.password)throw Error("Use HTTPS URLs or a permitted loopback URL without embedded credentials.");
  const method=String(config.method||"GET").toUpperCase();
  if(!["GET","HEAD","POST","PUT","PATCH","DELETE"].includes(method))throw Error("Unsupported HTTP method.");
  const headers=JSON.parse(config.headers||"{}");if(!headers||Array.isArray(headers)||typeof headers!=="object")throw Error("Headers must be a JSON object.");
  for(const [key,value] of Object.entries(headers)){
    if(typeof value!=="string")throw Error("Header values must be strings.");
    if(/^(authorization|proxy-authorization|x-api-key|cookie)$/i.test(key)&&!/\{\{env:[A-Za-z_][A-Za-z0-9_]*\}\}/.test(value))throw Error("Use a runtime secret placeholder for credential headers.");
    headers[key]=value.replace(/\{\{env:([A-Za-z_][A-Za-z0-9_]*)\}\}/g,(_,name)=>secret(name,secrets));
  }
  if(config.authEnv)headers.Authorization="Bearer "+secret(config.authEnv.trim(),secrets);
  const safeMethod=method==="GET"||method==="HEAD";
  let body;
  if(!safeMethod&&config.bodyMode&&config.bodyMode!=="none"){
    body=JSON.stringify(config.bodyMode==="input"?input:resolveTemplate(JSON.parse(config.body||"{}"),input));
    if(!Object.keys(headers).some(key=>key.toLowerCase()==="content-type"))headers["Content-Type"]="application/json";
  }
  const retries=safeMethod?Math.min(3,Math.max(0,Math.trunc(Number(config.retries)||0))):0;
  for(let attempt=0;attempt<=retries;attempt++){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetcher(url.toString(),{method,headers,...(body===undefined?{}:{body}),signal:controller.signal,credentials:"omit",cache:"no-store",redirect:"error"});
      if(!response.ok)throw Error("HTTP "+response.status);
      const raw=await response.text();if(raw.length>2_000_000)throw Error("Response exceeds 2 MB.");
      let value;try{value=raw?JSON.parse(raw):null;}catch{value=raw;}return {value,attempts:attempt+1,httpStatus:response.status};
    }catch(error){
      if(attempt===retries){const failure=Error(error.message||"Request failed. Check CORS and endpoint availability.");failure.attempts=attempt+1;throw failure;}
    }finally{clearTimeout(timer);}
    await pause(300*(attempt+1));
  }
}
async function executeStep(node,input,fetcher,pause,secrets,allowLoopback){
  const c=node.config;
  switch(node.type){
    case "input":return {value:JSON.parse(c.json)};
    case "http":return httpRequest(c,input,fetcher,pause,secrets,allowLoopback);
    case "object":return {value:resolveTemplate(JSON.parse(c.json),input)};
    case "json":return {value:JSON.stringify(input,null,2),filename:c.filename||"output.json"};
    case "select":{const value=pathValue(input,c.path);if(value===undefined)throw Error("Data path not found: "+c.path);return {value};}
    case "filter":return {value:rows(input).filter(row=>compare(pathValue(row,c.field),c.operator,c.value))};
    case "map":{const fields=String(c.fields).split(",").map(x=>x.trim()).filter(Boolean);if(!fields.length)throw Error("Enter at least one field.");return {value:rows(input).map(row=>Object.fromEntries(fields.map(field=>[field,pathValue(row,field)??null])))};}
    case "condition":return {value:input,branch:String(compare(pathValue(input,c.field),c.operator,c.value))};
    case "csv":return {value:csv(input,c.columns),filename:c.filename||"report.csv"};
  }
}
async function runWorkflow(workflow,options={}){
  validate(workflow);
  const fetcher=options.fetcher||globalThis.fetch,pause=options.pause||(ms=>new Promise(resolve=>setTimeout(resolve,ms))),onStep=options.onStep||(()=>{});
  const results=Object.create(null),pending=[...workflow.nodes],started=Date.now();
  while(pending.length){
    const index=pending.findIndex(node=>!node.parent||Object.hasOwn(results,node.parent)),node=pending.splice(index,1)[0],upstream=results[node.parent];
    if(upstream&&(upstream.status!=="success"||(upstream.branch!==undefined&&upstream.branch!==node.branch))){
      results[node.id]={status:"skipped",ms:0,error:"Upstream step failed or branch was not selected."};onStep(node.id,results[node.id]);continue;
    }
    onStep(node.id,{status:"running"});const t=Date.now();
    try{const result=await executeStep(node,upstream?.value,fetcher,pause,options.secrets||{},Boolean(options.allowLoopback));results[node.id]={...result,status:"success",ms:Date.now()-t,attempts:result.attempts||1};}
    catch(error){results[node.id]={status:"failed",error:error.message,ms:Date.now()-t,attempts:error.attempts||1};}
    onStep(node.id,results[node.id]);
  }
  return {id:crypto.randomUUID(),at:new Date().toISOString(),workflow:workflow.name,status:Object.values(results).some(r=>r.status==="failed")?"failed":"success",duration:Date.now()-started,results};
}
function createTemplate(kind="incident"){
  const node=(id,type,name,parent,config,x,y,branch)=>({id,type,name,parent,config,x,y,branch});
  const incident=[
    node("a","http","Fetch live service health",null,{...TYPES.http.defaults,url:"https://raw.githubusercontent.com/MurshidTaha/DevPulse/main/site/status.json"},35,45),
    node("b","select","Read monitored services","a",{path:"monitors"},260,45),
    node("c","filter","Find services needing attention","b",{field:"status",operator:"ne",value:"up"},485,45),
    node("d","condition","Any service failures?","c",{field:"$count",operator:"gt",value:"0"},485,190),
    node("e","map","Prepare incident report","d",{fields:"name,status,uptime_pct"},710,190,"true"),
    node("f","csv","Export incident report","e",{filename:"incidents.csv",columns:"name,status,uptime_pct"},710,335),
    node("g","csv","No incidents report","d",{filename:"no-incidents.csv",columns:"name,status,uptime_pct"},260,190,"false"),
  ];
  const inventory=[
    node("a","input","Stock inventory",null,{json:JSON.stringify([{sku:"AX-11",name:"USB-C cables",quantity:4},{sku:"BX-03",name:"Keyboards",quantity:21},{sku:"CX-08",name:"Docking stations",quantity:2}],null,2)},35,45),
    node("b","filter","Below reorder threshold","a",{field:"quantity",operator:"lt",value:"10"},260,45),
    node("c","map","Keep purchasing fields","b",{fields:"sku,name,quantity"},485,45),
    node("d","csv","Export reorder list","c",{filename:"reorder.csv"},710,45),
  ];
  return {id:crypto.randomUUID(),name:kind==="incident"?"Service incident report":"Inventory reorder list",nodes:kind==="incident"?incident:inventory};
}
export {TYPES,pathValue,compare,csv,validate,runWorkflow,createTemplate,requiredSecrets};
