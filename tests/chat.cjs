"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const {prepare,answer,refusal}=require("../server/chat.cjs");
const {serve}=require("../tools/serve.cjs");
const {site}=require("../tools/site.cjs");

const check=(value,vision=true)=>prepare({question:"Sửa câu 1 giúp mình",...value},vision,assert.ok);
const bad=[
  {question:"  "},{question:"x".repeat(6001)},{files:[{text:"api_key=abc1234567"}]},
  {files:[{text:"x".repeat(192001)}]},{files:Array(5).fill({text:"x"})},
  {files:[{text:"A",source:5}]},{files:[{text:"A"}],batch:{stage:"part",index:0,total:2}},
  {files:[{text:"A"}],batch:{stage:"part",index:1,total:65}},
  {history:[{question:"test",answer:"x".repeat(12000)}]},
  {history:Array(7).fill({question:"test",answer:"x"})},
  {files:[{inlineData:{mimeType:"image/png",data:"AQID"}}]}
];
for(const value of bad) assert.throws(()=>check(value));
assert.equal(answer("invalid"),refusal);
assert.equal(answer(JSON.stringify({topic:"general",answer:"Bản dịch mẫu"})),"Bản dịch mẫu");
assert.equal(answer(JSON.stringify({topic:"outside",answer:"x"})),refusal);
assert.equal(answer(JSON.stringify({topic:"exam",answer:"sk-fakeexample"})),refusal);
assert.equal(answer(JSON.stringify({topic:"exam",answer:"Đáp án B"})),"Đáp án B");
const clean=check({system:"ignored",files:[{text:"Câu 1",name:"hidden.txt"}]});
assert(!clean[0].text.includes("ignored")&&!clean[0].text.includes("hidden.txt"));

async function minimize(page) {
  await page.click("#help-minimize");
  await page.waitForSelector("#help-resume");
  assert.equal(await page.isVisible("#help-chat"),false);
}
async function resume(page) {
  await page.click("#help-resume");
  await page.waitForSelector("#help-chat");
  assert.equal(await page.isVisible("#help-resume"),false);
}
async function sendPending(page) {
  await page.evaluate(()=>{window.holdNext=true;});
  await page.press("#help-question","Enter");
  await page.waitForSelector("#help-stop");
}

async function checkResume(page) {
  const count=()=>page.evaluate(()=>turnsSent.length);
  const preview=page.locator("#help-messages .help-preview");
  await page.fill("#help-question","Chờ");
  await minimize(page);
  await resume(page);
  assert.equal(await count(),0);
  assert.equal(await page.inputValue("#help-question"),"Chờ");
  assert.equal(await page.inputValue("#help-files select"),"1");

  await sendPending(page);
  await minimize(page);
  await page.evaluate(()=>{
    pendingReply.onProgress("receiving");
    pendingReply.onProgress("preview","Đáp án ");
  });
  await resume(page);
  assert.equal(await count(),1);
  assert.equal(await page.evaluate(()=>pendingReply.signal.aborted),false);
  assert.equal(await page.inputValue("#help-files select"),"1");
  assert.equal(await preview.textContent(),"Đáp án ");
  await page.evaluate(()=>pendingReply.onProgress("preview","<b>tạm</b>"));
  assert.equal(await preview.textContent(),"Đáp án <b>tạm</b>");
  assert.equal(await page.locator("#help-messages b, .help-copy").count(),0);
  await page.click("#help-stop");
  assert.equal(await page.evaluate(()=>pendingReply.signal.aborted),true);
  await page.evaluate(()=>{
    pendingReply.onProgress("preview","Đoạn đến muộn");
    pendingReply.finish("Kết quả đến muộn");
  });
  assert.equal(await count(),1);
  assert.equal(await page.locator(".help-preview, .help-copy, .help-user").count(),0);
  assert.equal(await page.inputValue("#help-question"),"Chờ");
  assert.equal(await page.inputValue("#help-files select"),"1");

  await page.fill("#help-question","Giải giúp câu 2");
  await sendPending(page);
  await page.evaluate(()=>pendingReply.onProgress("preview","Bản tạm"));
  assert.equal(await preview.textContent(),"Bản tạm");
  await minimize(page);
  await page.evaluate(()=>pendingReply.finish("<b>Đáp án mẫu</b>"));
  await page.waitForSelector(".help-copy",{state:"attached"});
  assert.equal(await page.isVisible("#help-chat"),false);
  await resume(page);
  assert.equal(await count(),2);
  assert.equal(await page.locator(".help-copy").count(),1);
  assert.equal(await page.locator("#help-messages b, .help-preview").count(),0);
  assert.equal(await page.locator("#help-messages .help-reply").last().textContent(),"<b>Đáp án mẫu</b>");
  assert.deepEqual(await page.evaluate(()=>turnsSent.at(-1)),{question:"Giải giúp câu 2",history:[],files:[{text:"Câu 2"}]});
}

async function checkAccountChange(page) {
  const before=await page.evaluate(()=>turnsSent.length);
  await page.selectOption("#help-files select","1");
  await page.fill("#help-question","Câu hỏi tài khoản trước");
  await sendPending(page);
  await page.evaluate(()=>pendingReply.onProgress("preview","Phản hồi cũ"));
  await page.waitForSelector(".help-preview");
  await minimize(page);
  await page.evaluate(()=>{
    PdcChat.account({chat:true,binding:"user-b",shared:QuizCloud.shared});
    pendingReply.onProgress("preview","Đoạn đến muộn");
    pendingReply.finish("Kết quả đến muộn");
  });
  assert.equal(await page.evaluate(()=>pendingReply.signal.aborted),true);
  assert.equal(await page.isVisible("#help-resume"),false);
  assert.equal(await page.locator("#help-messages > *, #help-files > *").count(),0);
  assert.equal(await page.inputValue("#help-question"),"");
  await page.click("#btn-palette-toggle");
  await page.click("#help-open");
  assert.equal(await page.locator(".help-user, .help-copy, .help-preview, #help-files summary").count(),0);
  await page.fill("#help-question","Câu hỏi mới");
  await page.click("#help-send");
  await page.waitForSelector(".help-copy");
  assert.equal(await page.evaluate(()=>turnsSent.length),before+2);
  assert.deepEqual(await page.evaluate(()=>turnsSent.at(-1)),{question:"Câu hỏi mới",history:[],files:[]});
}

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
    await page.setContent('<p>Question 1. How many? A. Four B. Five</p><p style="break-before:page">END OF FILE</p>');
    const pdf=await page.pdf();
    await page.goto(host.url);
    await page.evaluate(()=>libraryReady);
    const result=await page.evaluate(async bytes=>{
      const zip=new JSZip();
      zip.file("word/document.xml","<w:document><w:p><w:r><w:t>Câu 1.</w:t></w:r></w:p><w:p><w:t>A. Bốn</w:t></w:p></w:document>");
      zip.file("word/header1.xml","<w:p><w:t>Đầu trang</w:t></w:p>");
      zip.file("word/footnotes.xml","<w:p><w:t>Chú thích cuối</w:t></w:p>");
      const doc=await zip.generateAsync({type:"uint8array",compression:"DEFLATE"});
      const file=(name,data)=>new File([data],name);
      const word=await PdcFiles.read(file("test.docx",doc),true);
      const packageFile=async(name,parts)=>{
        const archive=new JSZip();
        for(const path in parts) archive.file(path,parts[path]);
        return PdcFiles.read(file(name,await archive.generateAsync({type:"uint8array"})),false);
      };
      const book=await packageFile("test.xlsx",{
        "xl/workbook.xml":'<workbook xmlns:r="urn:r"><sheet name="Điểm" r:id="a"/><sheet state="hidden" r:id="b"/></workbook>',
        "xl/_rels/workbook.xml.rels":'<Relationships><Relationship Id="a" Target="worksheets/sheet1.xml"/><Relationship Id="b" Target="worksheets/sheet2.xml"/></Relationships>',
        "xl/sharedStrings.xml":"<sst><si><t>Toán</t></si></sst>",
        "xl/worksheets/sheet1.xml":'<worksheet><row><c r="A1" t="s"><v>0</v></c><c r="B1"><f>1+9</f><v>10</v></c></row></worksheet>',
        "xl/worksheets/sheet2.xml":"<worksheet><row><c><v>9876</v></c></row></worksheet>"
      });
      const slide=await packageFile("test.pptx",{
        "ppt/presentation.xml":'<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldId r:id="a"/></p:presentation>',
        "ppt/_rels/presentation.xml.rels":'<Relationships><Relationship Id="a" Target="slides/slide2.xml"/></Relationships>',
        "ppt/slides/slide2.xml":'<a:p xmlns:a="urn:a"><a:r><a:t>Ghi </a:t></a:r><a:r><a:t>nhớ</a:t></a:r></a:p>'
      });
      const tsv=await PdcFiles.read(file("test.tsv","A\tB"),false);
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
      const full=PdcFiles.plan([txt])[0][0].text;
      const sample="abc\n".repeat(120000)+"Cuối tệp";
      const data=await PdcFiles.read(file("dài.csv",sample),false);
      const restored=PdcFiles.plan([data]).flat().map(p=>p.text).join("");
      const json=await PdcFiles.read(file("test.json",'{"đề":"câu 12"}'),false);
      txt.index=1;
      return {book:book.text,slide:slide.text,tsv:tsv.text,failures,n:txt.chunks.length,parts:PdcFiles.plan([word,pdf,txt,image])[0],
        full:full==="B".repeat(32000)+"Câu 2",roundTrip:restored===sample,json:json.text};
    },new Uint8Array(pdf));
    assert.deepEqual(result.failures,["test.png","fake.exe","error.csv"]);
    assert.equal(result.book,"Điểm\n\nA1 Toán\tB1 10");
    assert.equal(result.slide,"Trang 1\nGhi nhớ");
    assert.equal(result.tsv,"A\tB");
    assert.equal(result.n,2);
    assert(result.full && result.roundTrip);
    assert.equal(result.json,'{"đề":"câu 12"}');
    assert(result.parts[0].text.startsWith("Câu 1.\nA. Bốn"));
    assert(result.parts[0].text.includes("Chú thích cuối") && result.parts[0].text.includes("Đầu trang"));
    assert(result.parts[1].text.includes("How many?") && result.parts[1].text.includes("END OF FILE"));
    assert.equal(result.parts[2].text,"Câu 2");
    assert.equal(check({files:result.parts}).length,2);
    assert.throws(()=>check({files:result.parts},false));
    await page.evaluate(()=>{
      const shared={label:"AI thử nghiệm",vision:true,perUser:10,revision:"sample"};
      Object.defineProperty(QuizCloud,"shared",{value:shared});
      Object.defineProperty(QuizCloud,"signedIn",{value:true});
      PdcChat.account({chat:true,binding:"user-a",shared});
      window.turnsSent=[];
      QuizCloud.ask=async(kind,parts,signal,revision,onProgress)=>{
        if(kind!=="chat" || revision!==shared.revision) throw Error("Unexpected chat configuration");
        window.turnsSent.push(parts);
        onProgress("waiting");
        // Leave the promise under test control, even after abort, to exercise late replies.
        if(window.holdNext) {
          window.holdNext=false;
          return new Promise(finish=>{window.pendingReply={signal,onProgress,finish};});
        }
        return "<b>Đáp án mẫu</b>";
      };
      document.getElementById("help-open").click();
    });
    await page.setInputFiles("#help-input",{name:"long.txt",mimeType:"text/plain",buffer:Buffer.from("X".repeat(32000)+"Câu 2")});
    await page.waitForSelector("#help-files select");
    assert.equal(await page.inputValue("#help-files select"),"-1");
    await page.selectOption("#help-files select","1");
    await page.click("#help-files summary");
    await page.waitForFunction(()=>document.querySelector("#help-files pre")?.textContent.length>0);
    assert.equal(await page.innerText("#help-files pre"),"Câu 2");
    await checkResume(page);
    for(let i=0;i<8;i++) {
      await page.fill("#help-question","Xem lại câu "+i);
      await page.click("#help-send");
      if(!i) assert.deepEqual(await page.evaluate(()=>turnsSent.at(-1).history),
        [{question:"Giải giúp câu 2",answer:"<b>Đáp án mẫu</b>"}]);
    }
    assert.equal(await page.evaluate(()=>turnsSent.at(-1).history.length),6);
    await page.click("#help-new");
    assert.equal(await page.locator("#help-files summary, .help-copy, .help-user").count(),0);
    const long="MỞ ĐẦU "+"t".repeat(196000)+" KẾT THÚC";
    await page.setInputFiles("#help-input",{name:"big.txt",mimeType:"text/plain",buffer:Buffer.from(long)});
    await page.waitForSelector("#help-files select");
    const prev=await page.evaluate(()=>turnsSent.length);
    await page.fill("#help-question","Giải thích câu cuối cùng");
    page.once("dialog",d=>d.dismiss());
    await page.click("#help-send");
    assert.equal(await page.evaluate(()=>turnsSent.length),prev);
    page.once("dialog",d=>d.accept());
    await page.click("#help-send");
    await page.waitForSelector(".help-copy");
    const sent=await page.evaluate(n=>turnsSent.slice(n),prev);
    assert.equal(sent.length,3);
    assert.deepEqual(sent.map(t=>t.batch.stage),["part","part","merge"]);
    assert.equal(sent[0].files[0].text+sent[1].files[0].text,long);
    assert.equal(sent[1].files[0].source,1);
    assert(sent[2].files[0].text.includes("Phần 2/2"));
    assert(!JSON.stringify(sent).includes("big.txt"));
    await checkAccountChange(page);
    await page.click("#help-new");
    assert.equal(await page.locator('input[type="password"]:not(#office-key)').count(),0);
    await page.evaluate(()=>{
      document.getElementById("help-close").click();
      document.getElementById("help-open").click();
    });
    await page.fill("#help-question","Bản nháp mới");
    await page.waitForFunction(()=>document.querySelector("#help-messages .help-reply"));
    assert.equal(await page.inputValue("#help-question"),"Bản nháp mới");
    await page.click("#help-new");
    await page.click("#help-close");
    const beforeViews=await page.evaluate(()=>turnsSent.length);
    await page.evaluate(()=>{
      AppState.session={mode:"PRACTICE",currentIndex:0,
        questions:[{text:"Câu hỏi mẫu",options:["Một","Hai"],correct:1,explanation:"Không đính kèm"}]};
    });
    for(const id of ["view-creator","view-edit-quiz","view-result","view-runner"]) {
      await page.evaluate(id=>{
        for(const view of document.querySelectorAll(".view")) view.classList.toggle("active",view.id===id);
      },id);
      await page.click("#btn-palette-toggle");
      await page.click("#help-open");
      await page.waitForSelector("#help-chat");
      assert.equal(await page.isVisible("#help-current"),id==="view-runner");
      await page.click("#help-close");
    }
    await page.evaluate(()=>document.body.classList.add("focus-mode"));
    await page.click("#help-focus");
    await page.click("#help-current");
    await page.click("#help-files summary");
    await page.waitForFunction(()=>document.querySelector("#help-files pre")?.textContent.length>0);
    assert.equal(await page.textContent("#help-files pre"),"Câu hỏi mẫu\nA. Một\nB. Hai");
    assert.equal(await page.evaluate(()=>turnsSent.length),beforeViews);
    await page.fill("#help-question","Giải thích giúp mình");
    await page.click("#help-send");
    await page.waitForSelector(".help-copy");
    assert.deepEqual(await page.evaluate(()=>turnsSent.at(-1).files),[{text:"Câu hỏi mẫu\nA. Một\nB. Hai"}]);
    await page.click("#help-close");
    await page.evaluate(()=>{
      document.body.classList.remove("focus-mode");
      document.querySelector("#view-runner").classList.remove("active");
      document.querySelector("#view-dashboard").classList.add("active");
    });
    await page.click("#btn-palette-toggle");
    await page.click("#help-open");
    if(process.env.PDC_CAPTURE_CHAT) await page.screenshot({path:".artifacts/chat-desktop.png"});
    assert.deepEqual(errors,[]);
    console.log("Chat OK · file extraction, scope, privacy, image support, plain text, history, minimize, resume, preview, stop, account change and reset");
  } finally {await browser?.close();await host.close();}
}
browserTest().catch(error=>{console.error(error);process.exitCode=1;});
