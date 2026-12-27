import {TYPES,runWorkflow,createTemplate,validate} from "./engine.js";
const el=id=>document.getElementById(id);
const STORE="flowforge-workspace-v1";
const read=()=>{try{return JSON.parse(localStorage.getItem(STORE));}catch{return null;}};
const saved=read();
let workflows=saved?.workflows?.length?saved.workflows:[createTemplate(),createTemplate("inventory")];
let current=workflows.find(w=>w.id===saved?.current)||workflows[0];
let selected=current.nodes[0]?.id;
let history=Array.isArray(saved?.history)?saved.history:[];
let runView=null,live={},running=false,zoom=1,repeat=null;
const element=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const save=()=>{try{localStorage.setItem(STORE,JSON.stringify({workflows,current:current.id,history}));}catch{toast("Browser storage is full. Export your workflows to preserve them.");}};
let toastTimer;
function toast(message){el("toast").textContent=message;el("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el("toast").hidden=true,4000);}
function currentNode(){return current.nodes.find(n=>n.id===selected);}
function icon(type){return element("span",TYPES[type].icon,"type-icon");}
function persist(){save();renderWorkflows();el("flow-meta").textContent=current.nodes.length+" steps · Saved locally";}
function renderWorkflows(){
  el("workflows").replaceChildren();
  for(const workflow of workflows){
    const button=element("button",undefined,"flow-link"+(workflow===current?" active":""));
    button.append(element("span",workflow.name),element("small",String(workflow.nodes.length)));
    button.onclick=()=>{if(running)return;stopRepeat();current=workflow;selected=current.nodes[0]?.id;runView=null;live={};render();fit();};
    el("workflows").append(button);
  }
}
function stopRepeat(){clearInterval(repeat);repeat=null;el("interval").value="0";}
function render(){
  el("flow-name").value=current.name;el("flow-meta").textContent=current.nodes.length+" steps · Saved locally";
  renderWorkflows();renderCanvas();renderInspector();renderHistory();renderOutput();save();
}
function sizeStage(){
  const width=Math.max(970,...current.nodes.map(n=>n.x+260));
  const height=Math.max(410,...current.nodes.map(n=>n.y+155));
  const stage=el("stage");stage.style.width=width+"px";stage.style.height=height+"px";
  stage.style.transform="scale("+zoom+")";
  el("stage-size").style.width=width*zoom+"px";el("stage-size").style.height=height*zoom+"px";
  const canvas=el("connections");canvas.width=width;canvas.height=height;
  el("zoom-value").textContent=Math.round(zoom*100)+"%";
}
function drawConnections(){
  const context=el("connections").getContext("2d");
  context.clearRect(0,0,el("connections").width,el("connections").height);
  for(const child of current.nodes){
    const parent=current.nodes.find(n=>n.id===child.parent);
    if(!parent)continue;
    const dx=child.x-parent.x,dy=child.y-parent.y;
    const vertical=Math.abs(dx)<150&&Math.abs(dy)>70;
    let x1,y1,x2,y2,control1,control2,angle;
    if(vertical){
      x1=parent.x+102;y1=parent.y+(dy>0?105:0);x2=child.x+102;y2=child.y+(dy>0?0:105);
      const curve=Math.max(30,Math.abs(y2-y1)*.45),direction=Math.sign(dy);
      control1=[x1,y1+curve*direction];control2=[x2,y2-curve*direction];angle=direction*Math.PI/2;
    }else{
      const direction=dx>=0?1:-1;x1=parent.x+(direction>0?204:0);y1=parent.y+52;x2=child.x+(direction>0?0:204);y2=child.y+52;
      const curve=Math.max(14,Math.abs(x2-x1)*.45);control1=[x1+curve*direction,y1];control2=[x2-curve*direction,y2];angle=direction>0?0:Math.PI;
    }
    context.strokeStyle=child.branch==="true"?"#76c6a8":child.branch==="false"?"#d5ae78":"#607f99";
    context.lineWidth=2.1;context.beginPath();context.moveTo(x1,y1);context.bezierCurveTo(...control1,...control2,x2,y2);context.stroke();
    context.save();context.translate(x2,y2);context.rotate(angle);context.fillStyle=context.strokeStyle;context.beginPath();context.moveTo(0,0);context.lineTo(-8,-4);context.lineTo(-8,4);context.fill();context.restore();
    if(child.branch){context.font="11px system-ui";context.fillText(child.branch,(x1+x2)/2,(y1+y2)/2-7);}
  }
}
function renderCanvas(){
  sizeStage();el("nodes").replaceChildren();
  const displayed=runView?.results||live;
  for(const n of current.nodes){
    const state=displayed[n.id]?.status||"";
    const card=element("article",undefined,"node-card "+state+(selected===n.id?" selected":""));
    card.style.left=n.x+"px";card.style.top=n.y+"px";card.dataset.id=n.id;card.tabIndex=0;
    const top=element("div",undefined,"node-top");top.append(icon(n.type),element("span",TYPES[n.type].label));
    card.append(top,element("div",n.name,"node-name"),element("span",state?state.toUpperCase():"Ready","node-status"));
    if(n.parent)card.append(element("i",undefined,"port in"));card.append(element("i",undefined,"port out"));
    card.onkeydown=e=>{if(e.key==="Enter"){selected=n.id;renderCanvas();renderInspector();renderOutput();}};
    card.onpointerdown=e=>{
      if(e.button!==0||running)return;
      e.preventDefault();selected=n.id;renderInspector();renderOutput();
      for(const other of el("nodes").children)other.classList.toggle("selected",other===card);
      const x=e.clientX,y=e.clientY,ox=n.x,oy=n.y;card.setPointerCapture(e.pointerId);
      card.onpointermove=event=>{n.x=Math.max(12,Math.round(ox+(event.clientX-x)/zoom));n.y=Math.max(12,Math.round(oy+(event.clientY-y)/zoom));card.style.left=n.x+"px";card.style.top=n.y+"px";drawConnections();};
      card.onpointerup=()=>{card.onpointermove=null;card.onpointerup=null;sizeStage();drawConnections();save();};
    };
    el("nodes").append(card);
  }drawConnections();
}
function setZoom(value){zoom=Math.max(.35,Math.min(1.4,value));sizeStage();drawConnections();}
function fit(){const w=Math.max(970,...current.nodes.map(n=>n.x+260));const h=Math.max(410,...current.nodes.map(n=>n.y+155));setZoom(Math.min(1,(el("viewport").clientWidth-20)/w,(el("viewport").clientHeight-20)/h));el("viewport").scrollTo(0,0);}
function field(form,label,value,change,options={}){
  const wrapper=element("div",undefined,"field"), key=element("label",label);
  const input=options.choices?element("select"):element(options.multiline?"textarea":"input");
  if(options.choices)for(const [v,t] of options.choices){const option=element("option",t);option.value=v;input.append(option);}
  input.value=value??"";input.disabled=running;input.setAttribute("aria-label",label);
  input.onchange=()=>{change(input.value);save();renderCanvas();};
  wrapper.append(key,input);if(options.note)wrapper.append(element("small",options.note));form.append(wrapper);
}
const operators=[["eq","Equals"],["ne","Not equal"],["gt","Greater than"],["lt","Less than"],["contains","Contains"]];
function renderInspector(){
  const target=el("inspector"), n=currentNode();target.replaceChildren();
  el("step-kind").textContent=n?TYPES[n.type].label:"No step";
  if(!n){target.append(element("p","Select or add a step on the canvas.","inspector-note"));return;}
  const form=element("form");form.onsubmit=e=>e.preventDefault();
  field(form,"Step name",n.name,v=>{n.name=v.trim()||TYPES[n.type].label;});
  const choices=[["","No input"],...current.nodes.filter(x=>x.id!==n.id).map(x=>[x.id,x.name])];
  field(form,"Input comes from",n.parent||"",v=>{n.parent=v||null;n.branch=undefined;renderInspector();},{choices});
  const parent=current.nodes.find(x=>x.id===n.parent);
  if(parent?.type==="condition")field(form,"Condition route",n.branch||"",v=>n.branch=v,{choices:[["","Choose route"],["true","True"],["false","False"]]});
  const c=n.config, cfg=(label,key,options={})=>field(form,label,c[key],v=>c[key]=v,options);
  if(n.type==="input")cfg("JSON data","json",{multiline:true,note:"Use an array or object. Paste a real JSON payload."});
  if(n.type==="http"){cfg("HTTPS URL","url",{note:"The endpoint must permit browser CORS access."});cfg("Retries (0–3)","retries",{choices:[["0","No retry"],["1","1 retry"],["2","2 retries"],["3","3 retries"]]});}
  if(n.type==="select")cfg("Object path","path",{note:"Example: data.items. Leave blank to keep the entire payload."});
  if(n.type==="filter"||n.type==="condition"){cfg("Field or path","field",{note:n.type==="condition"?"Use $count for the number of rows.":"Enter a field name or dotted path."});cfg("Operator","operator",{choices:operators});cfg("Compare against","value");}
  if(n.type==="map")cfg("Fields to keep","fields",{note:"Comma-separated field names."});
  if(n.type==="csv"){cfg("Download filename","filename");cfg("CSV columns","columns",{note:"Optional comma-separated headers; keeps an empty report useful."});}
  const remove=element("button","Delete step","danger");remove.type="button";remove.disabled=running;remove.onclick=()=>{current.nodes=current.nodes.filter(x=>x.id!==n.id);for(const x of current.nodes)if(x.parent===n.id){x.parent=null;x.branch=undefined;}selected=current.nodes[0]?.id;runView=null;live={};render();};form.append(remove);
  target.append(form);
}
function addStep(type){
  if(running)return;
  if(current.nodes.length>=40){toast("Maximum 40 steps per workflow.");return;}
  const parent=currentNode();const n={id:crypto.randomUUID(),type,name:TYPES[type].label,parent:parent?.id||null,config:{...TYPES[type].defaults},x:parent?parent.x+250:50,y:parent?parent.y:90};
  if(parent?.type==="condition")n.branch="true";
  current.nodes.push(n);selected=n.id;runView=null;live={};render();fit();
}
for(const [type,info] of Object.entries(TYPES)){const button=element("button");button.append(icon(type),element("span",info.label));button.onclick=()=>addStep(type);el("palette").append(button);}
function renderHistory(){
  const area=el("run-history");area.replaceChildren();
  for(const entry of history.filter(x=>x.workflowId===current.id).slice(0,20)){
    const button=element("button",undefined,runView?.id===entry.id?"active":"");
    button.append(element("strong",entry.status==="success"?"✓ Completed":"! Failed"),element("small",new Date(entry.at).toLocaleTimeString()+" · "+entry.duration+" ms"));
    button.onclick=()=>{if(running)return;runView=entry;renderCanvas();renderHistory();renderOutput();};area.append(button);
  }
  if(!area.children.length)area.append(element("p","No runs yet.","placeholder"));
}
function download(name,text,type="application/json"){
  const url=URL.createObjectURL(new Blob([text],{type}));const a=element("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderOutput(){
  const area=el("output");area.replaceChildren();const n=currentNode(), result=n&&(runView?.results||live)[n.id];
  if(!result){area.append(element("p",running?"Waiting for this step...":"Select a step after a run to inspect its data.","placeholder"));return;}
  const head=element("div",undefined,"output-head"), actions=element("div",undefined,"output-actions");
  head.append(element("strong",n.name),actions);area.append(head);
  area.append(element("span",result.status+(result.ms!==undefined?" · "+result.ms+" ms":"")+(result.attempts?" · "+result.attempts+" attempt(s)":"")+(result.branch!==undefined?" · "+result.branch+" route":""),"result-state "+result.status));
  if(result.error){area.append(element("pre",result.error));return;}
  if(result.value===undefined)return;
  const value=typeof result.value==="string"?result.value:JSON.stringify(result.value,null,2);
  const copy=element("button","Copy");copy.onclick=async()=>{try{await navigator.clipboard.writeText(value);toast("Output copied.");}catch{toast("Clipboard unavailable. Use Download instead.");}};actions.append(copy);
  const exportButton=element("button",result.filename?"Download CSV":"Download JSON");exportButton.onclick=()=>download(result.filename||"output.json",value,result.filename?"text/csv":"application/json");actions.append(exportButton);
  area.append(element("pre",value||"(Empty output: no matching rows)"));
}
async function execute(){
  if(running)return;
  try{validate(current);}catch(error){toast(error.message);return;}
  running=true;runView=null;live={};el("run").disabled=true;el("run-summary").textContent="Running workflow...";renderInspector();renderCanvas();renderOutput();
  const snapshot=structuredClone(current), workflowId=current.id;
  try{
    const report=await runWorkflow(snapshot,{onStep:(id,state)=>{live[id]=state;renderCanvas();renderOutput();}});
    report.workflowId=workflowId;history.unshift(report);history=history.slice(0,50);runView=report;live={};
    const outputStep=snapshot.nodes.find(n=>n.type==="csv"&&report.results[n.id]?.status==="success");
    if(outputStep)selected=outputStep.id;
    el("run-summary").textContent=(report.status==="success"?"Completed":"Failed")+" in "+report.duration+" ms";toast(report.status==="success"?"Workflow completed.":"Workflow finished with a failed step.");
  }catch(error){el("run-summary").textContent="Run failed";toast(error.message);}
  finally{running=false;el("run").disabled=false;render();save();}
}
el("run").onclick=execute;
el("flow-name").onchange=()=>{current.name=el("flow-name").value.trim()||"Untitled workflow";persist();};
el("new-flow").onclick=()=>{if(running)return;stopRepeat();current={id:crypto.randomUUID(),name:"Untitled workflow",nodes:[]};workflows.push(current);selected=undefined;runView=null;live={};render();};
el("export-flow").onclick=()=>download("flowforge-workflow.json",JSON.stringify(current,null,2));
el("import-flow").onclick=()=>{if(!running)el("file").click();};
el("file").onchange=async()=>{try{const f=el("file").files[0];if(!f||f.size>1_000_000)throw Error("Choose a workflow JSON file under 1 MB.");const imported=JSON.parse(await f.text());validate(imported);if(!imported.nodes.every(n=>typeof n.name==="string"&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&n.x>=0&&n.y>=0&&n.x<10000&&n.y<10000))throw Error("Invalid node layout.");current={...imported,id:crypto.randomUUID(),name:String(imported.name||"Imported workflow").slice(0,75)};workflows.push(current);selected=current.nodes[0]?.id;runView=null;live={};render();fit();toast("Workflow imported.");}catch(error){toast(error.message);}finally{el("file").value="";}};
el("interval").onchange=()=>{clearInterval(repeat);const minutes=Number(el("interval").value);if(minutes){repeat=setInterval(execute,minutes*60000);toast("Scheduled while this workspace stays open.");}};
el("fit").onclick=fit;el("zoom-in").onclick=()=>setZoom(zoom+.1);el("zoom-out").onclick=()=>setZoom(zoom-.1);
render();requestAnimationFrame(fit);
