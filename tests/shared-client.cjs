"use strict";

// Shared AI must never consult a personal key or forward a batch after a profile change.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const script = new vm.Script(["locale","core","sync-schema","parser","ai"].map(name=>
  fs.readFileSync(path.join(__dirname,"../src",name+".js"),"utf8")).join("\n"));
const config = {provider:"openai",revision:"one",label:"OpenAI",model:"test-model",vision:true,perUser:4};
const longQuiz = Array.from({length:18},(_,i)=>`Câu ${i+1}: Ví dụ?\n*A. Một\nB. Hai`).join("\n\n");

function boot() {
  const fields = {};
  for (const id of ["ai-gen-provider-hint","ai-provider-hint","ai-ocr-hint"]) {
    fields[id] = {style:{},value:""};
  }
  const requests = [], prompts = [], storage = new Map([["pdcquiz_gemini_api_key","unused"]]);
  const cloud = {shared:null,async ask(...args){ requests.push(args); return "Đã nhận"; }};
  const ctx = vm.createContext({
    document:{getElementById:id=>fields[id]||null},
    localStorage:{
      getItem(id){assert.doesNotMatch(id,/gemini|deepseek|ai_provider/);return storage.get(id)??null;},
      setItem(){assert.fail("client wrote AI preferences");}
    },
    fetch(){assert.fail("direct network request");},
    QuizCloud:cloud, confirm:s=>{prompts.push(s); return true;},
    setTimeout:f=>f(), longQuiz
  });
  script.runInContext(ctx);
  const run = code=>vm.runInContext(code,ctx);
  const refresh = ()=>run("refreshAiProviderUi()");
  refresh();
  return {ctx,run,cloud,prompts,requests,storage,fields,refresh};
}

async function test() {
  const {ctx,cloud,prompts,requests,refresh,fields,storage} = boot();
  assert.match(fields["ai-gen-provider-hint"].textContent,/Đăng nhập/);
  await assert.rejects(ctx.enhanceQuizText("guest"),/Đăng nhập/);
  cloud.signedIn = true;
  refresh();
  assert.match(fields["ai-provider-hint"].textContent,/chưa bật/);
  await assert.rejects(ctx.enhanceQuizText("disabled"),/chưa bật/);
  cloud.shared = config;
  refresh();
  assert.match(fields["ai-gen-provider-hint"].textContent,/OpenAI · test-model · 4/);
  assert.equal(storage.get("pdcquiz_gemini_api_key"),"unused");
  for (const name of ["core","ai","app","generator","review"]) {
    const source = fs.readFileSync(path.join(__dirname,"../src",name+".js"),"utf8");
    assert.doesNotMatch(source,/api_key|api\.deepseek\.com|generativelanguage\.googleapis\.com|testAiApiKey/);
  }
  const html = fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
  assert.doesNotMatch(html,/ai-gen-key-input|input-gemini-api-key|btn-ocr-config-key|ai-gen-provider-select|select-ai-provider/);
  const ask = (kind,parts,signal)=>ctx.askSharedAi(ctx.aiRoute(kind),parts,signal);
  const signal = new AbortController().signal;
  await ask("quiz",[{text:"topic"}],signal);
  await ask("tutor",[{text:"wrong"}],signal);
  const images = [{text:"OCR"},{inlineData:{mimeType:"image/png",data:"AQID"}}];
  await ask("ocr",images,signal);
  await ctx.enhanceQuizText(longQuiz,"audit-correct",signal);
  assert.deepEqual(requests.map(a=>a[0]),["quiz","tutor","ocr","audit","audit"]);
  assert.equal(requests[2][1],images);
  assert(requests.every(a=>a.length===4 && a[2]===signal && a[3]==="one"));
  assert(!JSON.stringify(requests).includes("unused"));
  assert.equal(prompts.length,4);
  assert.match(prompts[3],/2 lượt/);
  await assert.rejects(ask("ocr",[...images,...Array(4).fill(images[1])]),/tối đa 4 ảnh/);
  await assert.rejects(ask("quiz",[{text:"x".repeat(48001)}]),/quá dài/);

  cloud.shared = {...config,vision:false,perUser:1};
  await assert.rejects(ask("ocr",images),/chỉ nhận văn bản/);
  await assert.rejects(ctx.enhanceQuizText(longQuiz),/vượt giới hạn/);
  ctx.confirm = ()=>false;
  await assert.rejects(ask("quiz",[{text:"test"}]),e=>e.cancelled);
  assert.equal(requests.length,5);
  ctx.confirm = ()=>true;
  cloud.shared = config;
  cloud.ask = async()=>{cloud.shared={...config,revision:"two"};return "stale";};
  await assert.rejects(ctx.enhanceQuizText(longQuiz),/đã thay đổi/);
  cloud.shared = null;
  await assert.rejects(ask("quiz",[{text:"test"}]),/chưa bật/);
  console.log("Shared AI client OK · consent, quota, late login, provider changes and 4 AI actions");
}
test().catch(err=>{console.error(err);process.exitCode=1;});
