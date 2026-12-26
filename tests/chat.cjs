"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const {prepare,answer,refusal}=require("../server/chat.cjs");
const {serve}=require("../tools/serve.cjs");
const {site}=require("../tools/site.cjs");

const check=(value,vision=true)=>prepare({question:"Sửa câu 1 giúp mình",...value},vision,assert.ok);
const bad=[
  {question:"  "},{question:"x".repeat(3001)},{files:[{text:"api_key=abc1234567"}]},
  {files:[{text:"x".repeat(32001)}]},{files:Array(5).fill({text:"x"})},
  {history:[{question:"test",answer:"x".repeat(12000)}]},
  {history:Array(7).fill({question:"test",answer:"x"})},
  {files:[{inlineData:{mimeType:"image/png",data:"AQID"}}]}
];
for(const value of bad) assert.throws(()=>check(value));
assert.equal(answer("invalid"),refusal);
assert.equal(answer(JSON.stringify({topic:"outside",answer:"x"})),refusal);
assert.equal(answer(JSON.stringify({topic:"exam",answer:"sk-fakeexample"})),refusal);
assert.equal(answer(JSON.stringify({topic:"exam",answer:"Đáp án B"})),"Đáp án B");
const clean=check({system:"ignored",files:[{text:"Câu 1",name:"hidden.txt"}]});
assert(!clean[0].text.includes("ignored")&&!clean[0].text.includes("hidden.txt"));

async function browserTest() {
  const files=site(true);
  const app=files.get("static/app.js").toString();
  assert(!/api\.deepseek\.com|generativelanguage\.googleapis\.com|gemini_api_key|deepseek_api_key/.test(app));
  const host=await serve(files);
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.PDC_BROWSER||"chrome",headless:true,
      args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
    const page=await browser.newPage({viewport:{width:1280,height:880},serviceWorkers:"block"});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",r=>r.request().url().startsWith(host.url)?r.continue():r.abort());
    await page.setContent("<p>Question 1. How many? A. Four B. Five</p>");
    const pdf=await page.pdf();
    await page.goto(host.url);
    await page.evaluate(()=>libraryReady);
    const result=await page.evaluate(async bytes=>{
      const zip=new JSZip();
      zip.file("word/document.xml","<w:document><w:p><w:r><w:t>Câu 1.</w:t></w:r></w:p><w:p><w:t>A. Bốn</w:t></w:p></w:document>");
      const doc=await zip.generateAsync({type:"uint8array"});
      const file=(name,data)=>new File([data],name);
      const word=await PdcFiles.read(file("test.docx",doc),true);
      const pdf=await PdcFiles.read(file("test.pdf",bytes),true);
      const canvas=document.createElement("canvas");
      canvas.getContext("2d").fillText("A. 4",12,12);
      const img=file("test.png",await new Promise(resolve=>canvas.toBlob(resolve)));
      const image=await PdcFiles.read(img,true);
      const txt=await PdcFiles.read(file("test.txt","B".repeat(32000)+"Câu 2"),true);
      const failures=[];
      for(const f of [img,file("fake.exe","exe"),file("error.csv","sk-notarealkey")]) {
        try {await PdcFiles.read(f,false);}catch{failures.push(f.name);}
      }
      txt.index=1;
      return {failures,n:txt.chunks.length,parts:PdcFiles.payload([word,pdf,txt,image])};
    },new Uint8Array(pdf));
    assert.deepEqual(result.failures,["test.png","fake.exe","error.csv"]);
    assert.equal(result.n,2);
    assert.equal(result.parts[0].text,"Câu 1.\nA. Bốn");
    assert(result.parts[1].text.includes("How many?"));
    assert.equal(result.parts[2].text,"Câu 2");
    assert.equal(check({files:result.parts}).length,2);
    assert.throws(()=>check({files:result.parts},false));
    await page.evaluate(()=>{
      const shared={label:"AI thử nghiệm",vision:true,perUser:10,revision:"sample"};
      Object.defineProperty(QuizCloud,"shared",{value:shared});
      window.turnsSent=[];
      QuizCloud.ask=async(kind,value,signal)=>{
        window.turnsSent.push(value);
        if(value.question==="Chờ") await new Promise((_,reject)=>signal.addEventListener("abort",()=>reject(signal.reason)));
        return "<b>Đáp án mẫu</b>";
      };
      document.getElementById("help-open").click();
    });
    await page.setInputFiles("#help-input",{name:"long.txt",mimeType:"text/plain",buffer:Buffer.from("X".repeat(32000)+"Câu 2")});
    await page.selectOption("#help-files select","1");
    await page.click("#help-files summary");
    assert.equal(await page.innerText("#help-files pre"),"Câu 2");
    await page.fill("#help-question","Chờ");
    await page.press("#help-question","Enter");
    await page.click("#help-stop");
    assert.equal(await page.inputValue("#help-question"),"Chờ");
    await page.fill("#help-question","Giải giúp câu 2");
    await page.press("#help-question","Enter");
    await page.waitForSelector(".help-copy");
    assert.equal(await page.locator("#help-messages b").count(),0);
    assert.deepEqual(await page.evaluate(()=>turnsSent.at(-1)),{question:"Giải giúp câu 2",history:[],files:[{text:"Câu 2"}]});
    for(let i=0;i<8;i++) {
      await page.fill("#help-question","Xem lại câu "+i);
      await page.click("#help-send");
    }
    assert.equal(await page.evaluate(()=>turnsSent.at(-1).history.length),6);
    await page.click("#help-new");
    assert.equal(await page.locator("#help-files summary, .help-copy, .help-user").count(),0);
    assert.equal(await page.locator('input[type="password"]:not(#office-key)').count(),0);
    await page.evaluate(()=>{
      document.getElementById("help-close").click();
      document.getElementById("help-open").click();
    });
    await page.fill("#help-question","Bản nháp mới");
    await page.waitForFunction(()=>document.querySelector("#help-messages .help-reply"));
    assert.equal(await page.inputValue("#help-question"),"Bản nháp mới");
    await page.click("#help-new");
    if(process.env.PDC_CAPTURE_CHAT) await page.screenshot({path:".artifacts/chat-desktop.png"});
    assert.deepEqual(errors,[]);
    console.log("Chat OK · file extraction, scope, privacy, image support, plain text, history, stop and reset");
  } finally {await browser?.close();await host.close();}
}
browserTest().catch(error=>{console.error(error);process.exitCode=1;});
