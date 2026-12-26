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
const events = {"content-type":"text/event-stream; charset=utf-8"};
const sse = evt => "data: " + JSON.stringify(evt) + "\r\n\r\n";
const stream = (...rows) => new Response(rows.map(sse).join("") + "data: [DONE]\r\n\r\n",{headers:events});
const finish = {type:"response.completed",response:{id:"r1",status:"completed"}};
const delta = (sequence_number,delta) => ({type:"response.output_text.delta",sequence_number,delta,
  item_id:"m1",output_index:1,content_index:0});
const done = {type:"response.output_text.done",text:"Được",item_id:"m1",output_index:1,content_index:0};

async function testStream() {
  // Split every UTF-8 character and CRLF across reads. The connection remains
  // open after the final event, including while the transport is cancelled.
  const progress = [];
  const bytes = Buffer.from(": ping\r\n\r\nevent: ping\r\ndata: ping\r\n\r\ndata: heartbeat\n\n" +
    sse({type:"response.reasoning_text.delta",delta:"ignore"}) +
    sse(done) + 'event: response.completed\r\ndata: {"response":\r\ndata: {"status":"completed"}}\r\n\r\n');
  let cancelled = 0, offset = 0;
  const body = new ReadableStream({
    pull(controller) {
      if (!progress.includes("body")) progress.push("body");
      if (offset < bytes.length) controller.enqueue(bytes.subarray(offset,++offset));
    },
    cancel() { cancelled++; return new Promise(()=>{}); }
  },{highWaterMark:0});
  let timer;
  try {
    const result = await Promise.race([
      generate({...fixture,provider:"xingchi",onResponse:()=>progress.push("headers")},async()=>new Response(body,{headers:events})),
      new Promise((_,reject)=>{ timer=setTimeout(()=>reject(Error("Waited for connection close")),2000); })
    ]);
    assert.equal(result,"Được");
    assert.deepEqual(progress,["headers","body"]);
    assert.equal(cancelled,1);
  } finally { clearTimeout(timer); }

  const reasoning = {type:"response.reasoning_summary_text.delta",delta:"x".repeat(64000)};
  const long = Array(24).fill(reasoning);
  assert.equal(await generate(fixture,async()=>stream(...long,{type:"response.completed",response:completed})),"Được");
  const chunk = Buffer.from(sse(reasoning));
  let blocks = 264;
  const oversized = new ReadableStream({
    pull(controller) {
      if (blocks-- > 0) controller.enqueue(chunk);
      else {
        controller.enqueue(Buffer.from(sse({type:"response.completed",response:completed})));
        controller.close();
      }
    }
  });
  await expect(generate(fixture,async()=>new Response(oversized,{headers:events})),"upstream");
  const pieces = [delta(0,"Đư"),delta(1,"ợc")];
  assert.equal(await generate(fixture,async()=>stream(...pieces,{...finish,sequence_number:2})),"Được");
  assert.equal(await generate(fixture,async()=>stream(
    {type:"response.created",response:{id:"r1"},sequence_number:0},
    {...reasoning,sequence_number:1},delta(2,"Đư"),delta(3,"ợc"),{...finish,sequence_number:4}
  )),"Được");
  assert.equal(await generate(fixture,async()=>stream(done,{...finish,response:{status:"completed",output:[]}})),"Được");
  const note = {type:"response.output_item.added",output_index:0,item:{
    id:"note",type:"message",role:"assistant",phase:"commentary"
  }};
  const aside = {...done,item_id:"note",output_index:0,text:"ignore"};
  assert.equal(await generate(fixture,async()=>stream(note,aside,done,finish)),"Được");
  assert.equal(await generate(fixture,async()=>stream({...done,text:"draft"},{type:"response.completed",response:completed})),"Được");
  for (const rows of [
    [done], [...pieces], [reasoning,finish], [note,aside,finish], [note,{...aside,output_index:undefined},finish],
    [{...done,phase:"commentary"},finish], [done,{type:"response.failed"},finish],
    [done,{type:"response.incomplete"},finish], [done,{type:"error"},finish],
    [done,{...finish,response:{status:"incomplete"}}], [done,{...finish,response:{incomplete_details:{reason:"max_output_tokens"}}}],
    [delta(8,"tail"),finish],
    [delta(0,"Đư"),delta(2,"ợc"),finish], [delta(1,"ợc"),delta(0,"Đư"),finish],
    [delta(0,"Đư"),delta(0,"Đư"),finish], [delta(undefined,"draft"),finish],
    [pieces[0],{...pieces[1],item_id:"m2"},finish], [pieces[0],{...pieces[1],content_index:1},finish],
    [pieces[0],{...pieces[1],output_index:2},finish],
    [{type:"response.created",response:{id:"other"}},done,finish],
    [{...done,text:key},finish], [{...done,text:"x".repeat(1024*1024)},finish]
  ]) await expect(generate(fixture,async()=>stream(...rows)),"upstream");
  await expect(generate(fixture,async()=>new Response(sse(done),{headers:events})),"upstream");
  await expect(generate(fixture,async()=>new Response(sse(done)+"data: {broken}\n\n"+sse(finish),{headers:events})),"upstream");
  await expect(generate(fixture,async()=>new Response(Buffer.concat([
    Buffer.from('data: {"type":"response.output_text.done","text":"'),Buffer.from([0xff]),Buffer.from('"}\n\n'+sse(finish))
  ]),{headers:events})),"upstream");
  const controller = new AbortController();
  const partial = new ReadableStream({
    pull() { controller.abort(); },
    cancel() { cancelled++; }
  },{highWaterMark:0});
  await expect(generate({...fixture,signal:controller.signal},async()=>new Response(partial,{headers:events})),"timeout");
  assert.equal(cancelled,2);
}

async function testRequest() {
  const delays = [], original = AbortSignal.timeout;
  let count = 0, attempts = 0;
  const onResponse = () => count++;
  try {
    AbortSignal.timeout = delay => { delays.push(delay); return original(delay); };
    await generate({...fixture,onResponse},async()=>Response.json(completed));
    await listModels({...fixture,onResponse},async()=>Response.json({data:[{id:"fixture"}]}));
    assert.deepEqual(delays,[210000,10000]);
  } finally { AbortSignal.timeout = original; }
  const failures = [
    [400,"context_length_exceeded","context"],[400,"Maximum context length is 8192 tokens","context"],
    [413,"too large","context"],[422,"input_too_long","context"],
    [400,"This model does not support image inputs","vision"],[422,"image_not_supported","vision"],
    [400,"Invalid content type. input_image is only supported by certain models","vision"],
    [400,"Unsupported parameter: temperature","invalidRequest"],[429,"context_length_exceeded","quota"],
    [400,"stream must be set to true","streamRequired"],[404,"model_not_found","model"],
    [401,"client_not_allowed","unauthorized"],[403,"no details","accessDenied"],
    [403,"仅支持最新官方交互式编程客户端使用","clientDenied"]
  ];
  for (const [status,message,code] of failures) {
    await expect(generate({...fixture,onResponse},async()=>{
      attempts++;
      return Response.json({error:{message:message+" "+key}},{status});
    }),code);
  }
  assert.equal(count,1);
  assert.equal(attempts,failures.length);
  await expect(generate(fixture,async()=>Response.json({error:{code:"context_length_exceeded",message:key}})),"context");
  await expect(generate(fixture,async()=>stream({type:"response.failed",response:{
    error:{code:"unsupported_image",message:key}
  }})),"vision");
  await expect(generate(fixture,async()=>stream({type:"error",message:"Input exceeds the context window "+key})),"context");
}

async function testEarlyText() {
  const message = {id:"m1",type:"message",role:"assistant",phase:"final_answer"};
  const added = {type:"response.output_item.added",item:message,output_index:1,sequence_number:0};
  const complete = {type:"response.completed",response:completed};
  const fragments = Array.from(JSON.stringify({answer:"Bản thử. ".repeat(64)}));
  const received = [];
  let requests = 0, finished = false, source;
  // Model an arbitrarily slow upstream without timing assumptions. Withhold
  // the rest of the output until the first fragment has reached the server.
  const slow = new ReadableStream({start(controller){ source = controller; }});
  const emit = event => source.enqueue(Buffer.from(sse(event)));
  let notify, timer;
  const first = new Promise(resolve=>{ notify = resolve; });
  const result = generate({...fixture,provider:"xingchi",onText:part=>{
    received.push(part);
    notify();
  }},async(url,opt)=>{
    requests++;
    assert.equal(url,routes.xingchi+"/responses");
    const body = JSON.parse(opt.body);
    assert.equal(body.stream,true);
    assert.equal(body.store,false);
    return new Response(slow,{headers:events});
  }).finally(()=>{ finished = true; });
  emit(added);
  emit({type:"response.content_part.added",output_index:1,item_id:"m1",content_index:0,
    part:{type:"output_text",text:""},sequence_number:1});
  emit(delta(2,fragments[0]));
  try {
    await Promise.race([first,result,new Promise((_,reject)=>{
      timer = setTimeout(()=>reject(Error("No early server callback")),2000);
    })]);
    assert.deepEqual(received,[fragments[0]]);
    assert.equal(finished,false);
  } finally { clearTimeout(timer); }
  for (let i=1;i<fragments.length;i++) emit(delta(i+2,fragments[i]));
  emit({...done,text:fragments.join(""),sequence_number:fragments.length+2});
  emit({...finish,sequence_number:fragments.length+3});
  assert.equal(await result,fragments.join(""));
  assert.deepEqual(received,fragments);
  assert.equal(requests,1);

  const preview = async (rows,expected) => {
    const parts = [];
    assert.equal(await generate({...fixture,onText:value=>parts.push(value)},async(url,opt)=>{
      assert.equal(url,routes.openai+"/responses");
      assert.equal(JSON.parse(opt.body).stream,true);
      return stream(...rows,complete);
    }),"Được");
    assert.deepEqual(parts,expected);
  };
  await preview([{...added,item:{...message,phase:undefined}},
    {type:"response.reasoning_text.delta",delta:"ignore",sequence_number:1},
    {type:"response.function_call_arguments.delta",delta:"ignore",sequence_number:2},
    delta(3,"Đư"),delta(4,"ợc"),done],["Đư","ợc"]);
  for (const meta of [
    {role:"tool"},{role:"user"},{type:"reasoning"},{type:"function_call"},
    {phase:"commentary"},{phase:"analysis"},{channel:"analysis"}
  ]) await preview([{...added,item:{...message,...meta}},delta(1,"ignore")],[]);
  await preview([added,{...delta(1,"ignore"),role:"tool"}],[]);
  await preview([added,{...delta(1,"ignore"),item:{...message,role:"tool"}}],[]);
  await preview([added,{...delta(1,"ignore"),channel:"analysis"}],[]);
  await preview([added,{...delta(1,"ignore"),phase:"commentary"}],[]);
  await preview([added,{type:"response.content_part.added",output_index:1,item_id:"m1",content_index:0,
    part:{type:"reasoning_text"},sequence_number:1},delta(2,"ignore")],[]);
  await preview([delta(0,"unidentified")],[]);
  await preview([added,done],[]);
  await preview([added,delta(2,"gap"),delta(1,"reordered")],[]);
  await preview([added,delta(1,"Đư"),delta(1,"duplicate"),delta(2,"ợc")],["Đư"]);
  await preview([added,{...added,item:{...message,id:"m2"},output_index:2,sequence_number:1},delta(2,"ambiguous")],[]);
  const parts = [];
  const options = {...fixture,onText:value=>parts.push(value)};
  assert.equal(await generate(options,async()=>Response.json(completed)),"Được");
  assert.deepEqual(parts,[]);
  await expect(generate(options,async()=>stream(added,delta(1,"partial"),{type:"response.incomplete"})),"upstream");
  assert.deepEqual(parts,["partial"]);
  for (const [provider,response] of [
    ["gemini",{candidates:[{content:{parts:[{text:"Được"}]}}]}],
    ["deepseek",{choices:[{message:{content:"Được"}}]}],
    ["openai-chat",{choices:[{message:{content:"Được"}}]}]
  ]) assert.equal(await generate({...options,provider},async(url,opt)=>{
    assert.equal("stream" in JSON.parse(opt.body),false);
    return Response.json(response);
  }),"Được");
  assert.deepEqual(parts,["partial"]);

  for (const response of [
    Response.json({error:{code:"unsupported_parameter",param:"stream",message:key}},{status:400}),
    Response.json({error:{message:"This model does not support streaming"}},{status:422}),
    stream({type:"error",message:"Unsupported parameter: 'stream' "+key})
  ]) {
    let calls = 0;
    await expect(generate(options,async()=>{ calls++; return response; }),"streamUnsupported");
    assert.equal(calls,1);
  }
  await expect(generate(options,async()=>Response.json({error:{message:"Unsupported parameter: temperature"}},{status:400})),"invalidRequest");
}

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
      assert.equal("stream" in body,false);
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
  await expect(generate({...fixture,provider:"xingchi",visionEnabled:"true",parts:[image]},forbidden),"vision");
  await expect(generate({...fixture,provider:"xingchi",visionEnabled:true,parts:[{image_url:"https://invalid.test"}]},forbidden),"vision");
  assert.equal(await generate({...fixture,provider:"xingchi",visionEnabled:true,parts:[text,image]},async(url,opt)=>{
    common(url,opt,"xingchi");
    const body = JSON.parse(opt.body);
    assert.equal(url,routes.xingchi+"/responses");
    assert.equal(body.store,false);
    assert.equal("visionEnabled" in body,false);
    assert.deepEqual(body.input[0].content[1],{type:"input_image",image_url:"data:image/png;base64,AQID"});
    return Response.json(completed);
  }),"Được");
  assert.equal(providers.find(p=>p.id==="xingchi").vision,false);
  await expect(generate({...fixture,signal:AbortSignal.abort()},forbidden),"timeout");
  assert.equal(calls,0);
  await expect(generate(fixture,forbidden),"upstream");
  for (const [status,code] of [[302,"upstream"],[401,"unauthorized"],[403,"accessDenied"],[429,"quota"],[404,"notFound"],[504,"timeout"]]) {
    await expect(generate(fixture,async()=>new Response(key,{status})),code);
  }
  for(const [code,expected] of [
    ["client_not_allowed","clientDenied"],["model_not_allowed","modelDenied"],
    ["batch_processing_not_allowed","batchDenied"],["ip_not_allowed","networkDenied"],
    ["unknown-"+key,"accessDenied"],["toString","accessDenied"]
  ]) {
    let attempts=0;
    const denied=async()=>{
      attempts++;
      return Response.json({error:{code,message:key}},{status:403});
    };
    await expect(generate({...fixture,provider:"xingchi",onText:()=>assert.fail("preview of error")},denied),expected);
    await expect(listModels({...fixture,provider:"xingchi"},denied),expected);
    assert.equal(attempts,2);
  }
  await expect(generate(fixture,async()=>new Response("x".repeat(33000),{status:403})),"accessDenied");
  await expect(listModels(fixture,async()=>Response.json({data:[]})),"unsupported");
  await expect(generate(fixture,async()=>Response.json({output_text:key})),"upstream");
  const channelOutput={output:[{type:"message",role:"assistant",content:[
    {type:"output_text",channel:"analysis",text:"ignored"},
    {type:"output_text",phase:"commentary",text:"ignored"},
    {type:"output_text",channel:"final",text:"Câu trả lời"}
  ]}]};
  assert.equal(await generate(fixture,async()=>Response.json(channelOutput)),"Câu trả lời");
  await expect(generate(fixture,async()=>Response.json({output_text:"ignored",channel:"analysis"})),"upstream");
  await expect(generate(fixture,async()=>Response.json({output_text:"x".repeat(1024*1024)})),"upstream");
  await expect(generate(fixture,async()=>Response.json({...completed,status:"incomplete"})),"upstream");
  assert.equal(await generate(fixture,async()=>stream({type:"response.completed",response:completed})),"Được");
  await expect(generate(fixture,async()=>stream({type:"response.output_text.delta",delta:"partial"})),"upstream");
  await testRequest();
  await testStream();
  await testEarlyText();
  console.log("AI providers OK · fixed routes, credentials, models, opt-in images, streaming, limits, errors and cancellation");
}

test().catch(err=>{console.error(err);process.exitCode=1;});
