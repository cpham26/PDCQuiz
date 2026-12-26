"use strict";

// Exercise the provider through the server adapter. There is no client-side API key flow.
const assert = require("node:assert/strict");
const {generate,listModels} = require("../server/ai-providers.cjs");
const {system,prepare,answer} = require("../server/chat.cjs");
const parts=prepare({question:"Đáp án câu 1?",files:[{text:"Câu 1. Hai cộng hai? A. 4 B. 5"}]},true,assert.ok);
const reply=JSON.stringify({topic:"exam",answer:"Câu 1 chọn A."});
const key="DEEPSEEK_TEST_KEY", model="deepseek-flash";
const options={provider:"deepseek",model,key,parts,system,maxTokens:2048,temperature:0.2};
async function run() {
  const calls=[];
  const mock=async(url,request)=>{
    calls.push(url);
    assert(!url.includes(key));
    assert.equal(request.headers.Authorization,"Bearer "+key);
    if(request.method==="GET") return Response.json({data:[{id:model},{id:model},{id:"bad/path"}]});
    assert.equal(url,"https://api.deepseek.com/chat/completions");
    assert.equal(request.method,"POST");
    const body=JSON.parse(request.body);
    assert.equal(body.model,model);
    assert.equal(body.temperature,0.2);
    assert.equal(body.max_tokens,2048);
    assert.equal(body.thinking.type,"disabled");
    assert.deepEqual(body.messages,[{role:"system",content:system},{role:"user",content:[{type:"text",text:parts[0].text}]}]);
    return Response.json({choices:[{finish_reason:"stop",message:{reasoning_content:"hidden",content:reply}}]});
  };
  assert.deepEqual(await listModels(options,mock),[model]);
  assert.equal(answer(await generate(options,mock)),"Câu 1 chọn A.");
  assert.equal(calls.length,2);
  for(const data of [{choices:[]},{choices:[{finish_reason:"length",message:{content:reply}}]},
    {choices:[{message:{reasoning_content:"hidden",content:""}}]}]) {
    await assert.rejects(generate(options,async()=>Response.json(data)),{code:"upstream"});
  }
  for(const [status,code] of [[401,"unauthorized"],[403,"accessDenied"],[429,"quota"],[504,"timeout"]]) {
    await assert.rejects(generate(options,async()=>new Response(null,{status})),{code});
  }
  console.log("DeepSeek mock OK · model discovery, system messages, errors and blocked responses");
}
run().catch(error=>{ console.error(error); process.exitCode=1; });
