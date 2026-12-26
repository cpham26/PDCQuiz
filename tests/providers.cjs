"use strict";

// The browser cannot change the AI destination or send external image URLs.
// Use fabricated credentials, payloads and HTTP responses. No network.
const assert = require("node:assert/strict");
const {providers,generate,listModels} = require("../server/ai-providers.cjs");
const key = "dummy-fixture-key";
const image = {inlineData:{mimeType:"image/png",data:"AQID"}};
const text = {text:"Chào"};
const routes = {
  gemini:"https://generativelanguage.googleapis.com/v1beta",
  deepseek:"https://api.deepseek.com",
  openai:"https://api.openai.com/v1",
  "openai-chat":"https://api.openai.com/v1",
  xingchi:"https://api.xingchiapi.com/v1"
};
const fixture = {provider:"openai",model:"test-model",key,parts:[text],maxTokens:128};
const completed = {status:"completed",output:[
  {type:"reasoning",content:[{type:"output_text",text:"ignore"}]},
  {type:"message",role:"assistant",content:[{type:"output_text",text:"Được"}]}
]};
function common(url,options,id) {
  assert.equal(options.redirect,"error");
  assert.equal(options.cache,"no-store");
  assert(!url.includes(key));
  assert(!options.body?.includes(key));
  const headers = new Headers(options.headers);
  assert.equal(headers.get("authorization"),id === "gemini" ? null : "Bearer " + key);
  assert.equal(headers.get("x-goog-api-key"),id === "gemini" ? key : null);
}
const expect = (p,code) => assert.rejects(p,err=>err.code===code && err.message===code && !err.stack.includes(key));

async function test() {
  assert.deepEqual(providers.map(p=>p.id).sort(),Object.keys(routes).sort());
  for (const {id,base,example,vision} of providers) {
    assert.equal(base,routes[id]);
    const models = await listModels({provider:id,key},async(url,opt)=>{
      common(url,opt,id);
      assert.equal(opt.method,"GET");
      assert.equal(url,base + (id === "gemini" ? "/models?pageSize=1000" : "/models"));
      const ids = [example,example,"<script>",key,"bad\nentry","http://example.test"];
      return Response.json(id === "gemini" ? {models:[
        ...ids.map(id=>({name:"models/"+id,supportedGenerationMethods:["generateContent"]})),
        {name:"models/embedding",supportedGenerationMethods:["embedContent"]}
      ]} : {data:ids.map(id=>({id}))});
    });
    assert.deepEqual(models,[example]);
    const result = await generate({...fixture,provider:id,model:example,parts:vision?[text,image]:[text],
      base:"https://invalid.test",temperature:0.3},async(url,opt)=>{
      common(url,opt,id);
      assert.equal(opt.method,"POST");
      const body = JSON.parse(opt.body);
      if (id === "gemini") {
        assert.equal(url,base + "/models/" + example + ":generateContent");
        assert.deepEqual(body.contents,[{role:"user",parts:[text,image]}]);
        assert.equal(body.generationConfig.maxOutputTokens,128);
        return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{thought:true,text:"ignore"},{text:"Được"}]}}]});
      }
      assert.equal(body.model,example);
      if (id === "openai" || id === "xingchi") {
        assert.equal(url,base + "/responses");
        assert.equal(body.max_output_tokens,128);
        assert.equal(body.store,false);
        assert.equal(body.input[0].role,"user");
        assert.deepEqual(body.input[0].content[0],{type:"input_text",text:"Chào"});
        if (vision) assert.equal(body.input[0].content[1].image_url,"data:image/png;base64,AQID");
        return Response.json(completed);
      }
      assert.equal(url,base + "/chat/completions");
      assert.equal(body[id === "deepseek" ? "max_tokens" : "max_completion_tokens"],128);
      assert.deepEqual(body.messages[0].content,[{type:"text",text:"Chào"},{type:"image_url",image_url:{url:"data:image/png;base64,AQID"}}]);
      return Response.json({choices:[{finish_reason:"stop",message:{content:"Được",reasoning_content:"ignore"}}]});
    });
    assert.equal(result,"Được");
  }
  let calls = 0;
  const forbidden = () => { calls++; throw Error(key); };
  for (const model of ["../bad","https://other.test","q?query","bad\r\nkey"]) {
    await expect(generate({...fixture,model},forbidden),"model");
  }
  await expect(generate({...fixture,provider:"toString"},forbidden),"unsupported");
  await expect(generate({...fixture,key:key+"\n"},forbidden),"credentials");
  await expect(generate({...fixture,maxTokens:1000000},forbidden),"unsupported");
  await expect(generate({...fixture,parts:[{image_url:"https://invalid.test"}]},forbidden),"vision");
  await expect(generate({...fixture,provider:"deepseek",model:"deepseek-v4-pro",parts:[image]},forbidden),"vision");
  await expect(generate({...fixture,provider:"xingchi",parts:[image]},forbidden),"vision");
  await expect(generate({...fixture,signal:AbortSignal.abort()},forbidden),"timeout");
  assert.equal(calls,0);
  await expect(generate(fixture,forbidden),"upstream");
  for (const [status,code] of [[302,"upstream"],[401,"credentials"],[429,"quota"],[404,"model"],[504,"timeout"]]) {
    await expect(generate(fixture,async()=>new Response(key,{status})),code);
  }
  await expect(listModels(fixture,async()=>Response.json({data:[]})),"unsupported");
  await expect(generate(fixture,async()=>Response.json({output_text:key})),"upstream");
  await expect(generate(fixture,async()=>Response.json({output_text:"x".repeat(1024*1024)})),"upstream");
  await expect(generate(fixture,async()=>Response.json({...completed,status:"incomplete"})),"upstream");
  const stream = event => new Response("data: " + JSON.stringify(event) + "\n\ndata: [DONE]\n\n",
    {headers:{"content-type":"text/event-stream; charset=utf-8"}});
  assert.equal(await generate(fixture,async()=>stream({type:"response.completed",response:completed})),"Được");
  await expect(generate(fixture,async()=>stream({type:"response.output_text.delta",delta:"partial"})),"upstream");
  console.log("AI providers OK · fixed routes, credentials, models, images, limits, errors and cancellation");
}

test().catch(err=>{console.error(err);process.exitCode=1;});
