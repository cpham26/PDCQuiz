"use strict";
// Real HTTP handler, isolated browser. All login, storage and AI data is synthetic.
const assert=require("node:assert/strict");
const http=require("node:http");
const {randomBytes,randomUUID,createHash}=require("node:crypto");
const {site}=require("../tools/site.cjs");
const {serve}=require("../tools/serve.cjs");
const {createHandler,privateStore}=require("../server/sync.cjs");
const guide=require("../src/guide.js");
const {preview,answer,refusal}=require("../server/chat.cjs");
const {chromium}=require("playwright-core");
async function check() {
  const {generateKeyPair,SignJWT}=await import("jose");
  const {publicKey,privateKey}=await generateKeyPair("RS256");
  const records=new Map();
  let collisions=0;
  class Conflict extends Error {}
  // Exercise the same conditional-write error translation as the deployed handler.
  const writes=privateStore({
    BlobPreconditionFailedError:Conflict,
    put:async (path,bytes,options)=>{
      if(collisions && path.startsWith("management/usage/")){
        collisions--;
        // A second member commits a reservation between the read and the conditional write.
        const other=JSON.parse(records.get(path).bytes);
        other.used++;
        other.accounts.other=(other.accounts.other||0)+1;
        other.kinds.quiz=(other.kinds.quiz||0)+1;
        records.set(path,{etag:randomUUID(),bytes:Buffer.from(JSON.stringify(other)),ttl:2});
      }
      const old=records.get(path);
      if((options.ifMatch && old?.etag!==options.ifMatch)||(!options.allowOverwrite && old))throw new Conflict();
      records.set(path,{etag:randomUUID(),bytes,ttl:options.ttlDays});
    }
  });
  const blob={
    list:async()=>({blobs:[],hasMore:false}),
    read:async path=>records.get(path),
    write:writes.write,
    remove:async paths=>paths.forEach(path=>records.delete(path))
  };
  const key="test-"+randomUUID();
  function fragments(...chunks) {
    let shown="";
    const append=preview(key,value=>shown+=value);
    chunks.forEach(append);
    return shown;
  }
  const head='{"topic":"exam","answer":"';
  assert.equal(fragments(head+"Hãy chọn phư\\u01","a1ng án \\\"A\\\". C"),'Hãy chọn phương án "A". ');
  assert.equal(fragments(head+"Chọn đáp án đầu tiên. "+key.slice(0,6),key.slice(6)+" xong "+".".repeat(38)),"Chọn đáp án đầu tiên. ");
  assert.equal(fragments(head.replace("exam","none")+"Thông tin ngoài phạm vi. "),"");
  assert.equal(fragments(head+"<b>Đoạn mã thử</b> "),"");
  assert.equal(fragments(head+"password=example123 "),"");
  assert.equal(answer(head+"\\u0074"+key.slice(1)+'"}',key),refusal);
  const privateMessage="chuỗi nhạy cảm giả";
  const denials=[
    {question:"sample-client-denied",status:403,code:"client_not_allowed",failure:"clientDenied",expected:"không cho phép PDC Quiz"},
    {question:"sample-unauthorized",status:401,failure:"unauthorized",expected:"401"},
    {question:"sample-forbidden",status:403,failure:"accessDenied",expected:"403"}
  ];
  let finishStream;
  const events=[];
  const provider=async(url,opts)=>{
    assert.equal(opts.headers.Authorization,"Bearer "+key);
    assert.equal(opts.redirect,"error");
    if(url==="https://api.openai.com/v1/models")return Response.json({data:[{id:"demo-1"}]});
    assert.equal(url,"https://api.openai.com/v1/responses");
    const payload=JSON.parse(opts.body);
    events.push(payload);
    assert(!opts.body.includes(key));
    if(payload.model==="gpt-6.1-sol") return Response.json({output_text:privateMessage});
    assert.equal(payload.model,"demo-1");
    const current=payload.instructions && JSON.parse(payload.input[0].content[0].text).question;
    if(current==="sample-plan") return Response.json({output_text:'{"name":"style","theme":"dark"}'});
    if(current==="sample-protected") return Response.json({output_text:'{"name":"adminSave"}'});
    const denial=denials.find(row=>row.question===current);
    if(denial) return Response.json({error:{code:denial.code,message:privateMessage}},{status:denial.status});
    if(current==="sample-slow" && payload.stream) {
      const first="Đáp án là B. ",output_text=head+first+'Đọc lại câu 3."}';
      return new Response(new ReadableStream({start(c) {
        let sequence_number=0;
        const event=data=>c.enqueue(Buffer.from("data: "+JSON.stringify({sequence_number:sequence_number++,...data})+"\n\n"));
        event({type:"response.output_item.added",output_index:0,item:{type:"message",role:"assistant",id:"m1"}});
        event({type:"response.output_text.delta",output_index:0,item_id:"m1",content_index:0,delta:head+first});
        finishStream=()=>{
          event({type:"response.completed",response:{status:"completed",output_text}});
          c.close();
        };
      }}),{headers:{"content-type":"text/event-stream"}});
    }
    if(current==="sample-reject" && payload.stream)
      return Response.json({error:{param:"stream",message:"stream not supported"}},{status:400});
    if(opts.body.includes("sample-lost-response")) {
      const incomplete='data: {"type":"response.output_text.delta","delta":"private-test-fragment"}\n\n';
      return new Response(incomplete,{headers:{"content-type":"text/event-stream"}});
    }
    if(opts.body.includes("sample-image-error"))
      return Response.json({error:{message:"images not supported"}},{status:400});
    if(process.env.PDC_SLOW_TEST && events.length===1) {
      await new Promise(resolve=>setTimeout(resolve,61000));
      assert(!opts.signal.aborted);
      const output_text=JSON.stringify({topic:"answers",answer:"Câu 1 có đáp án A. Đã đọc đề mẫu."});
      const body="data: "+JSON.stringify({type:"response.completed",response:{status:"completed",output_text}})+"\n\n";
      return new Response(body,{headers:{"content-type":"text/event-stream"}});
    }
    return Response.json({output_text:opts.body.includes("untrusted")?"<b>untrusted</b>":payload.instructions?JSON.stringify({topic:"answers",answer:"Câu 1 có đáp án A. Trong PDC Quiz, đặt dấu * trước phương án đúng rồi xem lại trước khi lưu."}):opts.body.includes("Phân loại câu hỏi")?"share":"Ví dụ mẫu"});
  };
  let handler;
  const staticHost=await serve(site(true));
  const server=http.createServer(async(req,res)=>{
    if(req.url==="/api/sync")return handler(req,res);
    const r=await fetch(staticHost.url+req.url.slice(1));
    const headers=Object.fromEntries(require("../vercel.json").headers[0].headers.map(x=>[x.key,x.value]));
    res.writeHead(r.status,{...headers,"Content-Type":r.headers.get("content-type")||"text/plain"});
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+server.address().port;
  const digest=x=>createHash("sha256").update(x).digest("hex");
  const owner="fake-"+randomUUID()+"@gmail.com";
  const env={APP_ORIGIN:origin,SESSION_SECRET:randomBytes(32).toString("hex"),GOOGLE_CLIENT_ID:"fake",
    BLOB_READ_WRITE_TOKEN:"fake",PDC_ADMIN_EMAIL_SHA256:digest(owner)};
  const install=options=>createHandler(options,blob,publicKey,provider);
  handler=install(env);
  const post=async(body,cookie="",from=origin)=>{
    const r=await fetch(origin+"/api/sync",{method:"POST",headers:{"X-PDC-Sync":"1","Content-Type":"application/json",cookie,origin:from},body:JSON.stringify(body)});
    assert.match(r.headers.get("Cache-Control"),/no-store/);
    const raw=await r.text();
    assert(!raw.includes(key));
    return {status:r.status,data:JSON.parse(raw),cookie:r.headers.getSetCookie().at(-1)?.split(";")[0]};
  };
  async function login(email,verified=true,sub=randomUUID()){
    const first=await post({action:"challenge"});
    const credential=await new SignJWT({sub,nonce:first.data.nonce,email,email_verified:verified})
      .setProtectedHeader({alg:"RS256"}).setIssuedAt().setIssuer("https://accounts.google.com").setAudience("fake")
      .setExpirationTime("5m").sign(privateKey);
    const {cookie}=await post({action:"login",credential},first.cookie);
    const {data}=await post({action:"status"},cookie);
    assert(data.binding);
    return {cookie,data,call:(action,input={})=>post({action,binding:data.binding,...input},cookie)};
  }
  let browser;
  try {
    const admin=await login(owner),member=await login("learner@example.invalid"),other=await login(owner,false);
    assert(admin.data.admin && !member.data.admin && !other.data.admin);
    for(const action of ["adminRead","adminSave","adminModels"]){
      assert.equal((await post({action})).status,401);
      assert.equal((await member.call(action,{admin:true,email:owner})).status,403);
      assert.equal((await other.call(action)).status,403);
      assert.equal((await admin.call(action,{binding:member.data.binding})).status,401);
      assert.equal((await post({action,binding:admin.data.binding},admin.cookie,"https://other.invalid")).status,403);
    }
    handler=install({...env,PDC_ADMIN_EMAIL_SHA256:""});
    assert.equal((await admin.call("adminRead")).status,403);
    handler=install(env);
    const start=await admin.call("adminRead");
    assert.equal(start.data.enabled,false);
    assert.equal((await admin.call("adminSave",{revision:"",change:"profile",provider:"https://other.invalid",key,model:"m"})).status,400);
    assert.equal((await admin.call("adminSave",{revision:"",change:"profile",provider:"openai",key,model:key})).status,400);
    assert.equal((await member.call("aiRun",{kind:"help",question:"Đăng đề?",revision:""})).status,403);
    browser=await chromium.launch({channel:process.env.PDC_BROWSER||"chrome",headless:true,args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
    async function open(as,width,height,hash=""){
      const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
      if(as) {
        const [name,value]=as.cookie.split("=");
        await ctx.addCookies([{domain:"127.0.0.1",path:"/",name,value,secure:true,httpOnly:true,sameSite:"Strict"}]);
      }
      const page=await ctx.newPage();
      page.setDefaultTimeout(7000);
      await page.route("**/*",r=>r.request().url().startsWith(origin+"/")?r.continue():r.abort());
      page.on("dialog",d=>d.accept());
      await page.goto(origin+"/"+hash);
      await page.evaluate(()=>libraryReady);
      return page;
    }
    const page=await open(admin,1330,900,"#quan-tri");
    await page.waitForSelector("#office[open] #office-home");
    await page.click("#office-start");
    await page.selectOption("#office-route","openai");
    assert.equal(await page.textContent("#office-key-state"),"Chưa lưu khóa");
    await page.fill("#office-key",key);
    await page.click("#office-list");
    await page.waitForSelector('#office-models option[value="demo-1"]',{state:"attached"});
    const suggestions=page.locator('#office-models option:is([value="gpt-6.1-sol"],[value="gpt-6.3-astra"])');
    assert.equal(await suggestions.count(),0);
    await page.selectOption("#office-models","");
    await page.fill("#office-model","manual-sample");
    await page.selectOption("#office-models","demo-1");
    assert(await page.isHidden("#office-model"));
    assert.equal(await page.inputValue("#office-model"),"demo-1");
    assert.equal(events.length,0);
    await page.click("#office-provider [type=submit]");
    await page.waitForFunction(()=>!document.querySelector("#office-key").value);
    assert.match(await page.textContent("#office-key-state"),/Đã lưu khóa/);
    assert.match(await page.textContent("#office-status"),/Đã lưu khóa OpenAI/);
    const record=records.get("management/settings-v1");
    assert(record && !record.bytes.toString().includes(key));
    assert.equal((await admin.call("adminSave",{change:"remove",provider:"openai",revision:""})).status,409);
    await page.click('[data-office=settings]');
    await page.check("#office-enabled");
    for(const field of ["personal","total"]){
      const id="#office-"+field;
      await page.check(id+"-free");
      assert(await page.isDisabled(id));
      await page.uncheck(id+"-free");
      assert(await page.isEnabled(id));
    }
    await page.fill("#office-total","4");
    await page.fill("#office-personal","3");
    await page.fill("#office-announcement","Hôm nay ôn tập.");
    await page.click("#office-settings [type=submit]");
    await page.waitForFunction(()=>!!QuizCloud.shared);
    assert(!(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,document.body.innerHTML]))).includes(key));
    await page.click('[data-office=home]');
    await page.evaluate(()=>{
      document.getElementById("office-close").click();
      document.getElementById("office-open").click();
    });
    await page.waitForFunction(()=>document.querySelector("#office[open]") &&
      !document.querySelector("#office-content").hidden && location.hash==="#quan-tri");
    if(process.env.PDC_CAPTURE_OFFICE) await page.screenshot({path:"docs/images/quiz-admin.png"});
    await page.keyboard.press("Escape");
    await page.waitForSelector("#office",{state:"hidden"});
    await page.setViewportSize({width:320,height:690});
    await page.evaluate(()=>document.documentElement.dataset.theme="dark");
    await page.click("#btn-palette-toggle");
    await page.click("#sync-avatar");
    await page.click("#office-account");
    await page.waitForSelector("#office-home");
    await page.click("[data-office=provider]");
    assert.equal(await page.inputValue("#office-key"),"");
    assert.match(await page.textContent("#office-key-state"),/Đã lưu khóa/);
    assert.match(await page.textContent("#office-key-info"),/Để trống/);
    await page.selectOption("#office-route","gemini");
    assert.equal(await suggestions.count(),0);
    assert.equal(await page.textContent("#office-key-state"),"Chưa lưu khóa");
    await page.selectOption("#office-route","openai");
    await page.click("#office-provider [type=submit]");
    await page.waitForFunction(()=>document.querySelector("#office-status").textContent.includes("giữ nguyên khóa"));
    assert.equal(await page.inputValue("#office-key"),"");
    assert.equal(await page.inputValue("#office-model"),"demo-1");
    assert(await page.evaluate(()=>document.querySelector("#office").scrollWidth<=document.querySelector("#office").clientWidth+1));
    await page.click("#office-close");
    const guest=await open(null,390,844);
    await guest.click('[aria-controls="library-menu"]');
    await guest.click("#help-menu");
    await guest.waitForSelector("#sync-panel");
    assert(await guest.isHidden("#help-chat"));
    await guest.click("#sync-close");
    await guest.click("#btn-palette-toggle");
    await guest.click("#guide-open");
    await guest.fill("#guide-search","tải đề");
    assert((await guest.textContent("#guide-topics")).includes("tệp Word"));
    assert.equal(events.length,0);
    await guest.close();
    const mobile=await open(member,360,780,"#quan-tri");
    await mobile.waitForFunction(()=>!!QuizCloud.shared);
    assert(await mobile.isHidden("#office-open"));
    assert(await mobile.isHidden("#office"));
    assert.equal(await mobile.textContent("#office-notice"),"Hôm nay ôn tập.");
    await mobile.click("#btn-palette-toggle");
    await mobile.click("#help-open");
    assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.querySelector("#help-chat").scrollWidth<=innerWidth));
    await mobile.setInputFiles("#help-input",{name:"on-tap.txt",mimeType:"text/plain",buffer:Buffer.from("Câu 1. Hai cộng hai? A. 4 B. 5")});
    await mobile.waitForSelector("#help-files summary");
    assert.equal(events.length,0);
    await mobile.fill("#help-question","Đánh dấu đáp án trong tệp này thế nào?");
    await mobile.click("#help-send");
    if(process.env.PDC_SLOW_TEST) {
      await mobile.waitForFunction(()=>document.querySelector("#help-status").textContent.includes("chờ AI"));
      await mobile.waitForFunction(()=>document.querySelector("#help-elapsed").textContent.startsWith("0:56"),null,{timeout:68000});
      assert(await mobile.isVisible("#help-stop"));
      assert.equal(events.length,1);
    }
    await mobile.waitForFunction(()=>document.querySelector("#help-messages").innerText.includes("Câu 1 có đáp án A"));
    assert.equal(events.length,1);
    assert(events[0].instructions.includes("PDC Quiz"));
    assert(!JSON.stringify(events).includes("on-tap.txt"));
    assert.equal(JSON.parse(events[0].input[0].content[0].text).documents[0].text,"Câu 1. Hai cộng hai? A. 4 B. 5");
    if(process.env.PDC_CAPTURE_OFFICE) await mobile.screenshot({path:"docs/images/quiz-assistant.png"});
    await mobile.click("#help-files button");
    await mobile.fill("#help-question","untrusted");
    await mobile.click("#help-send");
    await mobile.waitForFunction(()=>document.querySelector("#help-messages").innerText.includes("Mình chưa thể trả lời"));
    assert.equal(await mobile.locator("#help-messages b").count(),0);
    const followup=JSON.parse(events[1].input[0].content[0].text);
    assert.equal(followup.previous.length,1);
    assert(followup.previous[0].answer.includes("đáp án A"));
    assert.deepEqual(followup.documents,[]);
    await mobile.keyboard.press("Escape");
    await mobile.waitForSelector("#help-chat",{state:"hidden"});
    assert.equal(await mobile.textContent("#help-messages"),"");
    await mobile.click("#btn-hero-ai");
    assert.equal(await mobile.locator("#ai-gen-provider-select, #ai-gen-key-input, #gemini-key-modal").count(),0);
    const {data:info}=await member.call("status");
    const {revision}=info.shared;
    assert.equal(info.shared.vision,true);
    assert(!info.providers && !info.stats && !info.admin);
    const request={kind:"quiz",parts:[{text:"Mẫu"}],revision};
    assert.equal((await member.call("aiRun",{...request,provider:"gemini"})).status,400);
    assert.equal((await member.call("aiRun",{...request,revision:"stale"})).status,409);
    assert.equal((await member.call("aiRun",{kind:"help",question:"key: sk-invalidsecret",revision})).status,400);
    const chat={kind:"chat",revision,conversation:{question:"Thử đọc đề"}};
    assert.equal((await member.call("aiRun",{...chat,endpoint:"https://other.invalid"})).status,400);
    assert.equal((await member.call("aiRun",{...chat,conversation:{question:"Tệp",files:[{text:"api_key=sample123"}]}})).status,400);
    assert.equal(events.length,2);
    assert.equal((await member.call("aiRun",request)).data.text,"Ví dụ mẫu");
    assert.equal((await member.call("aiRun",request)).status,429);
    const longPart={...chat,conversation:{question:"Tóm tắt",files:[{text:"Đề mẫu"}],batch:{stage:"part",index:1,total:2}}};
    assert.equal((await admin.call("aiRun",longPart)).data.failure,"insufficient");
    assert.equal((await admin.call("aiRun",request)).status,200);
    assert.equal((await admin.call("aiRun",request)).status,429);
    assert.equal(events.length,4);
    assert.equal((await admin.call("adminRead")).data.stats.used,4);
    const limits={change:"settings",revision,enabled:true,chat:true,perUser:0,total:0,maxTokens:4096,notice:""};
    assert.equal((await member.call("adminSave",limits)).status,403);
    assert.equal((await admin.call("adminSave",{...limits,total:-1})).status,400);
    for(const [perUser,total] of [[0,4],[3,0]]){
      const update=await admin.call("adminSave",{...limits,perUser,total});
      assert.equal(update.status,200);
      limits.revision=update.data.shared.revision;
      assert.equal((await member.call("aiRun",{...request,revision:limits.revision})).status,429);
    }
    const lastSlot=(await admin.call("adminSave",{...limits,total:5})).data.shared;
    collisions=1;
    const priorCalls=events.length;
    assert.equal((await member.call("aiRun",{...request,revision:lastSlot.revision})).status,429);
    assert.equal(collisions,0);
    assert.equal(events.length,priorCalls);
    assert.equal((await admin.call("adminRead")).data.stats.used,5);
    const unlimited=(await admin.call("adminSave",{...limits,revision:lastSlot.revision})).data.shared;
    assert.equal(unlimited.perUser,0);
    collisions=5;
    assert.equal((await member.call("aiRun",{...request,revision:unlimited.revision})).status,409);
    assert.equal(collisions,1);
    assert.equal(events.length,priorCalls);
    const beforeRace=(await admin.call("adminRead")).data.stats.used;
    collisions=1;
    assert.equal((await member.call("aiRun",{...request,revision:unlimited.revision})).status,200);
    assert.equal(collisions,0);
    assert.equal(events.length,priorCalls+1);
    assert.equal((await admin.call("adminRead")).data.stats.used,beforeRace+2);
    const picture={question:"Đọc câu 2",files:[{inlineData:{mimeType:"image/jpeg",data:"/9j/2Q=="}}]};
    const imageRequest={...chat,revision:unlimited.revision,conversation:picture};
    assert.equal((await member.call("aiRun",imageRequest)).status,200);
    assert.equal(events.at(-1).input[0].content[1].type,"input_image");
    assert(!JSON.stringify(events.at(-1)).includes("tryImages"));
    const ocr={kind:"ocr",revision:unlimited.revision,parts:[{text:"Đọc ảnh"},...picture.files]};
    assert.equal((await member.call("aiRun",ocr)).status,200);
    assert.equal(events.at(-1).input[0].content.at(-1).type,"input_image");
    assert.equal((await member.call("aiRun",{...longPart,revision:unlimited.revision})).status,200);
    assert.equal(JSON.parse(events.at(-1).input[0].content[0].text).batch.index,1);
    const large=await open(member,390,844);
    await large.waitForFunction(()=>!!QuizCloud.shared);
    await large.click("#btn-palette-toggle");
    await large.click("#help-open");
    const original="Câu 1 nha "+"x".repeat(192000)+" xem phần cuối.";
    const startOfBatch=events.length;
    await large.setInputFiles("#help-input",{name:"private-batch.txt",mimeType:"text/plain",buffer:Buffer.from(original)});
    await large.waitForSelector("#help-files select");
    assert.equal(await large.inputValue("#help-files select"),"-1");
    await large.fill("#help-question","Câu cuối là gì?");
    await large.click("#help-send");
    await large.waitForSelector("#help-messages .help-copy");
    const turns=events.slice(startOfBatch).map(row=>JSON.parse(row.input[0].content[0].text));
    assert.deepEqual(turns.map(t=>t.batch.stage),["part","part","merge"]);
    assert.equal(turns.slice(0,2).map(t=>t.documents[0].text).join(""),original);
    assert(!JSON.stringify(events).includes("private-batch.txt"));
    assert.deepEqual(events.slice(startOfBatch).map(e=>!!e.stream),[false,false,true]);
    await large.check("#help-skip");
    await large.fill("#help-question","Còn phương án B?");
    await large.click("#help-send");
    await large.locator(".help-copy").nth(1).waitFor();
    const follow=JSON.parse(events.at(-1).input[0].content[0].text);
    assert.equal(follow.previous.length,1);
    assert.deepEqual(follow.documents,[]);
    assert.equal(events.length,startOfBatch+4);
    await large.click("#help-new");
    await large.fill("#help-question","sample-lost-response");
    await large.click("#help-send");
    await large.waitForFunction(()=>document.querySelector("#help-status").textContent.includes("Không đọc được"));
    assert.equal(await large.inputValue("#help-question"),"sample-lost-response");
    assert(!(await large.innerText("#help-chat")).includes("private-test-fragment"));
    assert.equal(events.length,startOfBatch+5);
    const png=await large.locator("#help-attach").screenshot({type:"png"});
    await large.setInputFiles("#help-input",{name:"sample.png",mimeType:"image/png",buffer:png});
    await large.waitForSelector("#help-files summary");
    await large.fill("#help-question","sample-image-error");
    await large.click("#help-send");
    await large.waitForFunction(()=>document.querySelector("#help-status").textContent.includes("không nhận được ảnh"));
    assert.equal(await large.inputValue("#help-question"),"sample-image-error");
    assert.equal(await large.locator("#help-files summary").count(),1);
    assert.equal(events.length,startOfBatch+6);
    await large.close();
    const live=await open(other,1100,800);
    await live.waitForFunction(()=>!!QuizCloud.shared);
    await live.click("#btn-palette-toggle");
    await live.click("#help-open");
    const baseline=events.length;
    await live.fill("#help-question","sample-slow");
    await live.click("#help-send");
    await live.waitForSelector(".help-preview");
    assert.equal(await live.textContent(".help-preview"),"Đáp án là B. ");
    assert.equal(await live.locator(".help-copy").count(),0);
    await live.click("#help-minimize");
    await live.click("#help-resume");
    assert.equal(events.length,baseline+1);
    finishStream();
    await live.waitForSelector(".help-copy");
    assert.equal(await live.locator(".help-preview").count(),0);
    assert.equal(await live.locator(".help-reply").last().textContent(),"Đáp án là B. Đọc lại câu 3.");
    await live.fill("#help-question","sample-reject");
    await live.click("#help-send");
    await live.waitForFunction(()=>document.querySelector("#help-status").textContent.includes("chưa gửi lại"));
    assert.equal(events.length,baseline+2);
    assert.equal(await live.inputValue("#help-question"),"sample-reject");
    await live.click("#help-send");
    await live.locator(".help-copy").nth(1).waitFor();
    assert.equal(events.length,baseline+3);
    assert.equal(events.at(-1).stream,undefined);
    assert.match(await live.textContent("#help-mode"),/3 lượt chat/);
    await live.click("#help-new");
    // The chat reader cancels after the done frame. Clone before it consumes the stream.
    await live.evaluate(()=>{
      const send=window.fetch;
      window.chatResponses=[];
      window.fetch=async(...args)=>{
        const response=await send(...args);
        if(response.headers.get("content-type")?.startsWith("application/x-ndjson"))
          window.chatResponses.push(response.clone().text());
        return response;
      };
    });
    for(const {question,failure,expected} of denials) {
      const before=events.length;
      await live.fill("#help-question",question);
      await live.click("#help-send");
      await live.waitForSelector("#help-send");
      const body=await live.evaluate(()=>window.chatResponses.shift());
      const frames=body.trim().split("\n").map(line=>JSON.parse(line));
      assert(!JSON.stringify(frames).includes(privateMessage));
      assert.equal(frames.find(frame=>frame.phase==="done")?.data?.failure,failure);
      assert((await live.innerText("#help-status")).includes(expected),question);
      assert(!(await live.textContent("#help-chat")).includes(privateMessage));
      assert.equal(await live.inputValue("#help-question"),question);
      assert.equal(events.length,before+1);
    }
    assert.equal(await live.evaluate(()=>window.chatResponses.length),0);
    await live.close();

    const trial={provider:"openai",model:"gpt-6.1-sol",revision:unlimited.revision};
    const saved=records.get("management/settings-v1"),beforeTrial=events.length;
    const used=(await admin.call("adminRead")).data.stats.used;
    assert.equal((await member.call("adminTest",trial)).status,403);
    await page.click("#office-open");
    await page.waitForSelector("#office-home");
    await page.click("[data-office=provider]");
    await page.selectOption("#office-models","");
    await page.fill("#office-model",trial.model);
    assert.equal(await page.inputValue("#office-model"),trial.model);
    assert.equal(events.length,beforeTrial);
    const tested=page.waitForResponse(r=>r.url()===origin+"/api/sync" && r.request().postDataJSON()?.action==="adminTest");
    await page.click("#office-test");
    assert.deepEqual(await (await tested).json(),{ok:true});
    await page.waitForFunction(()=>document.querySelector("#office-test-result").textContent.includes("Đã nhận phản hồi"));
    const displayed=await page.textContent("#office-test-result");
    assert(!displayed.includes(privateMessage) && !displayed.includes(key));
    assert.equal(events.length,beforeTrial+1);
    const sample=events.at(-1);
    assert.equal(sample.model,trial.model);
    assert.equal(sample.instructions,undefined);
    assert.deepEqual(sample.input,[{role:"user",content:[{type:"input_text",text:"Hai cộng hai bằng mấy? Chỉ trả lời bằng một chữ số."}]}]);
    const afterTrial=(await admin.call("adminRead")).data;
    assert.equal(afterTrial.stats.used,used+1);
    assert.equal(afterTrial.revision,trial.revision);
    assert.equal(afterTrial.providers.find(p=>p.id===trial.provider).model,"demo-1");
    assert.equal(records.get("management/settings-v1"),saved);
    // Independent test window and fake sessions for conversation storage.
    handler=install(env);
    await require("./chat-history.cjs").checkHistory({login,open,post,events,records,blob,admin});
    const actor=await login("control@example.invalid");
    const plan=(question,extra={})=>actor.call("aiRun",{kind:"chat",revision:actor.data.shared.revision,
      conversation:{screen:"dashboard",question,...extra}});
    const beforeActions=events.length;
    assert.equal((await plan("sample-plan",{files:[{text:"example"}]})).status,400);
    assert.equal((await plan("sample-plan",{history:[]})).status,400);
    assert.deepEqual((await plan("sample-plan")).data,{proposal:{name:"style",theme:"dark"}});
    assert.deepEqual(JSON.parse(events.at(-1).input[0].content[0].text),{question:"sample-plan"});
    assert.match(events.at(-1).instructions,/Thư viện/);
    assert.deepEqual((await plan("sample-protected")).data,{proposal:null});
    assert.equal(events.length,beforeActions+2);
    assert.deepEqual((await actor.call("chatList")).data.chats,[]);
    assert.equal((await admin.call("adminSave",{change:"remove",provider:"openai",revision:unlimited.revision})).data.shared,null);
    assert.equal((await member.call("status")).data.shared,null);
    assert.equal((await admin.call("logout")).status,200);
    assert.equal((await admin.call("adminRead")).status,401);
    assert.deepEqual(guide.matches("Thời tiết hôm nay ra sao?"),[]);
    assert.equal(guide.matches("Làm sao nhập đề PDF?")[0],"upload");
    console.log("Management OK · role, session, private settings, quotas, browser, restricted help, key removal");
  } finally {
    await browser?.close();
    server.closeAllConnections();server.close();await staticHost.close();
  }
}
check().catch(error=>{ console.error(error);process.exitCode=1; });
