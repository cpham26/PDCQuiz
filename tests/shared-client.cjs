"use strict";

// A delayed sign-in used to overwrite the provider UI. A new request in a
// long audit also re-read the provider, potentially forwarding the previous key.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const script = new vm.Script(["core","parser","ai"].map(name=>
  fs.readFileSync(path.join(__dirname,"../src",name+".js"),"utf8")).join("\n"));
const config = {provider:"xingchi",revision:"one",label:"Xingchi",model:"test-model",vision:true,perUser:4};
const longQuiz = Array.from({length:18},(_,i)=>`Câu ${i+1}: Ví dụ?\n*A. Một\nB. Hai`).join("\n\n");

function boot() {
  const fields = {};
  for (const id of ["input-gemini-api-key","ai-gen-key-input","ai-gen-key-container","ai-gen-provider-hint","ai-provider-hint"]) {
    fields[id] = {style:{},value:""};
  }
  const requests = [], prompts = [], storage = new Map();
  const cloud = {shared:null,async ask(...args){ requests.push(args); return "Đã nhận"; }};
  const ctx = vm.createContext({
    document:{getElementById:id=>fields[id]||null},
    localStorage:{getItem:id=>storage.get(id)??null,setItem:(id,v)=>storage.set(id,v)},
    QuizCloud:cloud, confirm:s=>{prompts.push(s); return true;},
    setTimeout:f=>f(), longQuiz
  });
  script.runInContext(ctx);
  const run = code=>vm.runInContext(code,ctx);
  const refresh = ()=>run("refreshAiProviderUi(getActiveAiProvider())");
  refresh();
  return {ctx,run,cloud,prompts,requests,storage,fields,refresh};
}

async function test() {
  const typed = boot();
  const input = typed.fields["ai-gen-key-input"];
  input.value = "personal-typed";
  typed.ctx.markPersonalAiKey(input);
  typed.cloud.shared = config;
  typed.refresh();
  assert.equal(typed.ctx.getActiveAiProvider(),"gemini");
  assert.equal(input.value,"personal-typed");

  const {ctx,cloud,prompts,requests,refresh,fields,storage} = boot();
  cloud.shared = config;
  refresh();
  assert.equal(ctx.getActiveAiProvider(),"shared");
  assert.match(fields["ai-gen-provider-hint"].textContent,/Xingchi · test-model · 4/);
  assert.equal(fields["ai-gen-key-input"].disabled,true);
  assert.equal(fields["ai-gen-key-input"].value,"");
  assert.equal(fields["ai-gen-key-container"].style.display,"none");
  ctx.setSavedAiKey("personal-fixture");
  assert(![...storage.values()].includes("personal-fixture"));
  const signal = new AbortController().signal;
  await ctx.executeSingleGeminiRequest("topic","personal-fixture",null,signal);
  await ctx.callGeminiAiEnhancer("wrong","personal-fixture","tutor-custom",signal);
  const images = [{text:"OCR"},{inlineData:{mimeType:"image/png",data:"AQID"}}];
  await ctx.executeGeminiMultimodalRequest(images,"personal-fixture",null,signal);
  await ctx.callGeminiAiEnhancer(longQuiz,"personal-fixture","audit-correct",signal);
  assert.deepEqual(requests.map(a=>a[0]),["quiz","tutor","ocr","audit","audit"]);
  assert.equal(requests[2][1],images);
  assert(requests.every(a=>a.length===4 && a[2]===signal && a[3]==="one"));
  assert(!JSON.stringify(requests).includes("personal-fixture"));
  assert.equal(prompts.length,4);
  assert.match(prompts[3],/2 lượt/);
  await assert.rejects(ctx.executeGeminiMultimodalRequest([...images,...Array(4).fill(images[1])],""),/tối đa 4 ảnh/);
  await assert.rejects(ctx.executeSingleGeminiRequest("x".repeat(48001),""),/quá dài/);

  cloud.shared = {...config,vision:false,perUser:1};
  await assert.rejects(ctx.executeGeminiMultimodalRequest(images,""),/chỉ nhận văn bản/);
  await assert.rejects(ctx.callGeminiAiEnhancer(longQuiz,""),/vượt giới hạn/);
  ctx.confirm = ()=>false;
  await assert.rejects(ctx.executeSingleGeminiRequest("test",""),e=>e.cancelled);
  assert.equal(requests.length,5);
  ctx.confirm = ()=>true;
  cloud.shared = config;
  cloud.ask = async()=>{cloud.shared={...config,revision:"two"};return "stale";};
  await assert.rejects(ctx.callGeminiAiEnhancer(longQuiz,""),/đã thay đổi/);
  cloud.shared = null;
  await assert.rejects(ctx.executeSingleGeminiRequest("test",""),/đã thay đổi/);

  const local = boot(), keys = [];
  local.ctx.setActiveAiProvider("deepseek");
  local.ctx.executeDeepSeekChat = async (parts,key)=>{
    keys.push(key);
    local.ctx.setActiveAiProvider("gemini");
    return "OK";
  };
  local.ctx.executeGeminiGenerateRequest = ()=>assert.fail("personal key crossed providers");
  await local.ctx.callGeminiAiEnhancer(longQuiz,"personal-fixture");
  assert.deepEqual(keys,["personal-fixture","personal-fixture"]);
  console.log("Shared AI client OK · consent, quota, late login, provider changes and 4 AI actions");
}
test().catch(err=>{console.error(err);process.exitCode=1;});
