"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const {site}=require("../tools/site.cjs");
const {serve}=require("../tools/serve.cjs");

(async()=>{
  const host=await serve(site(true));
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.PDC_BROWSER||"chrome",headless:true,
      args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
    const page=await browser.newPage({reducedMotion:"reduce"});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.route("**/*",route=>route.request().url().startsWith(host.url)?route.continue():route.abort());
    await page.goto(host.url);
    await page.evaluate(async()=>{await libraryReady;await navigator.serviceWorker.ready;});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.context().setOffline(true);
    const tabs=page.locator(".site-nav button");
    const point=async index=>{
      const rect=await tabs.nth(index).boundingBox();
      return [rect.x+rect.width/2,rect.y+rect.height/2];
    };
    const drag=async(from,to,abort=false)=>{
      await page.mouse.move(...await point(from));
      await page.mouse.down();
      await page.mouse.move(...await point(to),{steps:5});
      if(abort) await page.keyboard.press("Escape");
      await page.mouse.up();
    };
    async function selected(index) {
      await page.waitForFunction(i=>{
        const b=document.querySelectorAll(".site-nav button")[i];
        const r=b.getBoundingClientRect();
        const m=document.querySelector(".site-nav .selection").getBoundingClientRect();
        return b.matches('[aria-current="page"]') && Math.abs(m.left-r.left)<1 && Math.abs(m.width-r.width)<1 &&
          b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      },index);
      assert.equal(await page.locator(".modal-backdrop.open,dialog[open]").count(),0);
      assert.equal(await page.locator(".main-header .site-nav").count(),1);
      assert(await tabs.evaluateAll(buttons => buttons.every(button => {
        const icon=button.querySelector("svg").getBoundingClientRect();
        const text=[...button.childNodes].find(n=>n.nodeType===3 && n.textContent.trim()) || button.querySelector("span");
        const range=document.createRange();
        range.selectNodeContents(text);
        const label=range.getBoundingClientRect();
        return icon.height>0 && label.height>0 && label.top >= icon.bottom-2;
      })), "Tab captions must stay below icons");
      const panel = page.locator("#"+await tabs.nth(index).getAttribute("aria-controls"));
      assert(await panel.isVisible());
      assert.equal(await page.locator("main > section:visible").count(),1);
      assert(!["absolute","fixed"].includes(await panel.evaluate(el=>getComputedStyle(el).position)));
      assert.equal(await page.locator("#appearance-panel").isVisible(),index===3);
      assert.equal(await tabs.nth(index).evaluate(b=>getComputedStyle(b).textDecorationLine),"none");
    }
    for(const [width,height,motion] of [[1360,848,"no-preference"],[320,700,"reduce"],[844,390,"reduce"]]){
      await page.setViewportSize({width,height});
      await page.emulateMedia({reducedMotion:motion});
      await selected(0);
      await page.evaluate(()=>{
        window.testClicks=[];
        document.querySelector(".site-nav").onclick=e=>{
          if(e.target.closest("button")) window.testClicks.push(e.target.closest("button").id);
        };
      });
      await drag(0,1);await selected(1);
      await drag(1,2,true);await selected(1);
      await drag(1,2);await selected(2);
      await drag(2,1);await selected(1);
      await drag(1,0);await selected(0);
      assert.deepEqual(await page.evaluate(()=>window.testClicks),
        ["btn-open-mistake-vault","btn-open-analytics","btn-open-mistake-vault","btn-nav-library"]);
      await drag(0,3);await selected(3);
      await drag(3,2,true);await selected(3);
      await drag(3,2);await selected(2);
      await drag(2,3);await selected(3);
      await drag(3,0);await selected(0);
      await tabs.nth(2).click();await selected(2);
      await page.keyboard.press("Tab");
      assert(await page.evaluate(()=>!!document.activeElement.closest(".nav-page,.site-nav")));
      await page.keyboard.press("Escape");await selected(0);
      assert.equal(await page.evaluate(()=>document.activeElement.id),"btn-open-analytics");
      await page.click("#btn-palette-toggle");
      await page.click("#appearance-panel #language-switch");
      await page.click("#appearance-done");
      await page.waitForSelector("#appearance-panel",{state:"hidden"});
      console.log(width,motion,"OK");
    }
    const cdp=await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
    const touch=async(type,i)=>{
      const [x,y]=i==null?[0,0]:await point(i);
      await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:i==null?[]:[{x,y}]});
    };
    await touch("touchStart",0);
    for(const i of [1,0,2]) await touch("touchMove",i);
    await touch("touchEnd");await selected(2);
    await touch("touchStart",2);await touch("touchMove",1);await touch("touchCancel");await selected(2);
    await touch("touchStart",2);await touch("touchMove",1);await touch("touchEnd");await selected(1);
    await cdp.detach();
    const focused=await page.evaluate(()=>{
      const before=document.activeElement;
      showToast("Copied","success");showToast("Kiểm tra lại","warning");showToast("Issue","danger");
      return document.activeElement===before;
    });
    assert(focused);
    const box=await page.locator(".toast-container").boundingBox();
    // Fixed positioning excludes the stable scrollbar gutter on desktop.
    const viewport=await page.evaluate(()=>{
      const probe=document.createElement("div");
      probe.style.cssText="position:fixed;inset:0;visibility:hidden;pointer-events:none";
      document.body.append(probe);
      const rect=probe.getBoundingClientRect().toJSON();
      probe.remove();
      return rect;
    });
    assert.equal(Math.round(viewport.x+viewport.width-box.x-box.width),16);
    assert.equal(Math.round(viewport.y+viewport.height-box.y-box.height),16);
    await page.setViewportSize({width:320,height:844});
    assert.deepEqual(await page.locator(".toast-container").evaluate(el=>{
      const style=getComputedStyle(el);
      return [style.right,style.bottom,style.pointerEvents];
    }),["12px","12px","none"]);
    await page.waitForSelector('.toast[data-type="success"]',{state:"detached"});
    assert.equal(await page.locator(".toast").count(),2);
    await page.waitForSelector(".toast",{state:"detached"});
    assert.deepEqual(errors,[]);
    console.log("Toast OK");
  } finally {await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
