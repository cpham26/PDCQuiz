"use strict";

// Exercise the provider through the server adapter. There is no client-side API key flow.
const assert = require("node:assert/strict");
const {generate,listModels} = require("../server/ai-providers.cjs");
const {system,prepare,answer} = require("../server/chat.cjs");
const parts=prepare({question:"Đáp án câu 1?",files:[{text:"Câu 1. Hai cộng hai? A. 4 B. 5"}]},true,assert.ok);
const reply=JSON.stringify({topic:"exam",answer:"Câu 1 chọn A."});
const key="GEMINI_TEST_KEY", model="gemini-sample";
const options={provider:"gemini",model,key,parts,system,maxTokens:2048,temperature:0.2};
async function run() {
  const calls=[];
  const mock=async(url,request)=>{
    calls.push(url);
    assert(!url.includes(key));
    assert.equal(request.headers["x-goog-api-key"],key);
    if(request.method==="GET") return Response.json({models:[
      {name:"models/"+model,supportedGenerationMethods:["generateContent"]},
      {name:"models/other",supportedGenerationMethods:["embedContent"]}
    ]});
    assert.equal(url,"https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent");
    assert.equal(request.method,"POST");
    const body=JSON.parse(request.body);
    assert.deepEqual(body.systemInstruction,{parts:[{text:system}]});
    assert.deepEqual(body.contents,[{role:"user",parts}]);
    assert.deepEqual(body.generationConfig,{temperature:0.2,maxOutputTokens:2048});
    return Response.json({candidates:[{content:{parts:[
      {thought:true,text:"internal reasoning that should be hidden"},{text:reply}
    ]},finishReason:"STOP"}]});
  };
  assert.deepEqual(await listModels(options,mock),[model]);
  assert.equal(answer(await generate(options,mock)),"Câu 1 chọn A.");
  assert.equal(calls.length,2);
  for(const data of [{candidates:[]},{candidates:[{finishReason:"SAFETY",content:{parts:[{text:reply}]}}]},
    {candidates:[{content:{parts:[{thought:true,text:"hidden"}]}}]}]) {
    await assert.rejects(generate(options,async()=>Response.json(data)),{code:"upstream"});
  }
  await assert.rejects(generate(options,async()=>new Response(null,{status:429})),{code:"quota"});
  console.log("Gemini mock OK · model discovery, system instruction, sampling, safety and hidden thoughts");
}
run().catch(error=>{ console.error(error); process.exitCode=1; });
