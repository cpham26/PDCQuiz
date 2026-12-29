"use strict";
// Measure the actual packed application in an ephemeral browser with synthetic data.
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { site, version } = require("../tools/site.cjs");
const { serve } = require("../tools/serve.cjs");
const { root, read, sha256 } = require("../tools/paths.cjs");
const { folder, filename, checksum } = require("../tools/package.cjs");

async function prior() {
  const name = filename("4.20.0");
  const path = folder + "/" + name;
  const zip = read(root, path);
  assert.equal(sha256(zip), "70a0f40cd2b98d9b2644d11f6e19cf4e162d06cf4f3d73cabe58abf47e58e8e2");
  assert.ok(read(root, path+".sha256").equals(checksum(zip,name)));
  const old = await require("../vendor/jszip.min.js").loadAsync(zip, {checkCRC32:true});
  const files = new Map();
  for (const entry of Object.values(old.files)) files.set(entry.name,await entry.async("nodebuffer"));
  return files;
}

async function measure() {
  const baseline = process.argv.includes("--baseline");
  const files = baseline ? await prior() : site(true);
  const browser = await chromium.launch({channel:process.env.PDC_BROWSER || "chrome", headless:true,
    args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const server = await serve(files);
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:1});
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("https://**/*",r=>r.abort());
    await page.goto(server.url);
    await page.evaluate(()=>libraryReady);
    await page.evaluate(()=>{
      const qs=Array.from({length:180},(_,i)=>({
        id:"sample-"+i, title:"Đề luyện tập thứ "+(i+1), timeLimit:20, isCustom:true,
        category:"Tin học", description:"Mô phỏng với dữ liệu trên máy",
        questions:[{id:"q",text:"Chọn số hai",options:["1","2"],correctIndex:1}]
      }));
      localStorage.setItem("pdcquiz_quizzes_v3",JSON.stringify(qs));
    });
    await page.reload();
    await page.evaluate(()=>libraryReady);
    assert.equal(await page.locator(".quiz-card").count(),180);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const stats=async()=>Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value]));
    await page.waitForTimeout(900);
    console.log(baseline?"4.20.0":version,browser.version(),"1366x768 DPR1");
    for(const action of ["layout","library-menu","quiz-menu"]){
      const begin=await stats();
      const data=await page.evaluate(async action=>{
        const times=[], frames=[];
        const pick=s=>document.querySelector(s);
        const pause=ms=>new Promise(done=>setTimeout(done,ms));
        let active=true;
        function frame(t){ frames.push(t); if(active)requestAnimationFrame(frame); }
        requestAnimationFrame(frame);
        for(let i=0;i<12;i++){
          const layout=action==="layout";
          const btn=pick(layout ? (i%2 ? "[data-layout=grid]":"[data-layout=list]") : '[aria-controls="'+action+'"]');
          const t=performance.now();
          btn.click();
          times.push(performance.now()-t);
          if(!layout){
            const panel=document.getElementById(action);
            if(panel.hidden || !panel.contains(document.activeElement)) throw Error("menu focus");
            await pause(250);
            document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
            if(document.activeElement!==btn) throw Error("opener focus");
          }
          await pause(layout?320:210);
        }
        active=false;
        const gaps=frames.slice(1).map((t,i)=>t-frames[i]);
        const summary=values=>{
          values.sort((a,b)=>a-b);
          return [.5,.95,.99,1].map(p=>+values[Math.ceil(values.length*p)-1].toFixed(2));
        };
        return {n:times.length,handler:summary(times),frames:gaps.length,interval:summary(gaps),late:gaps.filter(g=>g>20).length};
      },action);
      const end=await stats();
      console.log(action,JSON.stringify({...data,layout:end.LayoutCount-begin.LayoutCount,style:end.RecalcStyleCount-begin.RecalcStyleCount}));
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); await server.close(); }
}
if(require.main===module) measure().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={prior};
