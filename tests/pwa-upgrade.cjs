"use strict";
// Run before retiring the verified baseline ZIP. One origin, a clean browser
// profile for each transition, and a deliberately missing asset in one run.
const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const {prior}=require("./library-perf.cjs");
const {site,version}=require("../tools/site.cjs");
const {serve}=require("../tools/serve.cjs");

async function check(browser,incomplete) {
  const files=await prior();
  const next=site(true);
  const server=await serve(files);
  const context=await browser.newContext();
  try {
    await context.route("https://**/*",r=>r.abort());
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(server.url);
    await page.evaluate(()=>libraryReady);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const inspect=()=>page.evaluate(async()=>{
      await libraryReady;
      const quiz=AppState.quizzes.find(q=>q.id==="offline-quiz");
      return [document.querySelector('meta[name="application-version"]').content,quiz?.questions[0].correctIndex];
    });
    await page.evaluate(()=>{
      localStorage.setItem("pdcquiz_quizzes_v3",JSON.stringify([{id:"offline-quiz",isCustom:true,title:"Mẫu ngoại tuyến",
        category:"Tin học",timeLimit:10,description:"",questions:[{id:"q",text:"Chọn hai",options:["1","2"],correctIndex:1}]}]));
    });
    await page.reload();
    assert.deepEqual(await inspect(),["4.20.0",1]);
    files.clear();
    for(const [name,bytes] of next)files.set(name,bytes);
    if(incomplete)files.delete("static/app.js");
    const state=await page.evaluate(async v=>{
      const reg=await navigator.serviceWorker.register("./sw.js?v="+v);
      const worker=reg.installing || reg.waiting || reg.active;
      if(!["activated","redundant"].includes(worker.state))await new Promise(resolve=>{
        worker.addEventListener("statechange",()=>{if(["activated","redundant"].includes(worker.state))resolve();});
      });
      return worker.state;
    },version);
    assert.equal(state,incomplete?"redundant":"activated");
    if(!incomplete)await page.waitForFunction(v=>navigator.serviceWorker.controller?.scriptURL.endsWith("?v="+v),version);
    await context.setOffline(true);
    await page.reload();
    assert.deepEqual(await inspect(),[incomplete?"4.20.0":version,1]);
    const keys=await page.evaluate(()=>caches.keys());
    if(!incomplete)assert.deepEqual(keys,["pdcquiz-cache-v"+version]);
    else assert(keys.includes("pdcquiz-cache-v4.20.0"));
    assert.deepEqual(errors,[]);
    console.log(incomplete?"Incomplete cache kept 4.20.0 offline":"Offline upgrade 4.20.0 -> "+version+" passed");
  } finally {await context.close();await server.close();}
}
async function run(){
  const browser=await chromium.launch({channel:process.env.PDC_BROWSER || "chrome",headless:true,
    args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  try {await check(browser,true);await check(browser,false);} finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
