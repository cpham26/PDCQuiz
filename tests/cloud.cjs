"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const { randomUUID, randomBytes, createHash } = require("node:crypto");
const { gzipSync, gunzipSync } = require("node:zlib");
const { createHandler, privateStore, verifyGoogle } = require("../server/sync.cjs");
const { site } = require("../tools/site.cjs");
const { serve } = require("../tools/serve.cjs");
const schema = require("../src/sync-schema.js");

const env = { GOOGLE_CLIENT_ID:"test-client", SESSION_SECRET:randomBytes(32).toString("hex"), BLOB_READ_WRITE_TOKEN:"fake" };
const fixture = {
  id:"same", title:"Đề <b>thử</b>", category:"A", questions:[
    {id:"q",text:"1+1?",correctIndex:0,options:["2","3"],explanation:"Lời giải"}
  ]
};

async function run() {
  const { generateKeyPair, SignJWT } = await import("jose");
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const sign = (sub, nonce, overrides = {}) => new SignJWT({
    sub, nonce, iat:Math.floor(Date.now()/1000), exp:Math.floor(Date.now()/1000)+600,
    given_name:sub, picture:sub==="Alice"?"https://lh3.googleusercontent.com/a/example":"https://lh3.googleusercontent.com.example.invalid/test",
    email_verified:true, email:sub+"@example.invalid", aud:env.GOOGLE_CLIENT_ID,
    iss:"https://accounts.google.com", ...overrides
  }).setProtectedHeader({alg:"RS256"}).sign(privateKey);
  for (const invalid of [{aud:"other"},{iss:"other"},{exp:1},{nonce:"other"},{azp:"other"}]) {
    await assert.rejects(verifyGoogle(await sign("A","nonce",invalid),env.GOOGLE_CLIENT_ID,"nonce",publicKey));
  }
  const fakeKey = (await generateKeyPair("RS256")).publicKey;
  await assert.rejects(verifyGoogle(await sign("A","nonce"),env.GOOGLE_CLIENT_ID,"nonce",fakeKey));
  const records = new Map();
  let full = false, mode = "normal";
  class BlobPreconditionFailedError extends Error {}
  let listCalls=0,holdList,failList=false;
  let renewalFailure=false,pauseRenewal;
  const store = privateStore({
    BlobPreconditionFailedError,
    async list({prefix,limit,cursor}) {
      listCalls++;
      if (holdList) await holdList;
      if (failList) throw Error("offline");
      assert.equal(prefix,"public/");
      const all=[...records.keys()].filter(p=>p.startsWith(prefix)).sort();
      const start=Number(cursor||0);
      return {blobs:all.slice(start,start+limit).map(pathname=>({pathname})),cursor:String(start+limit),hasMore:start+limit<all.length};
    },
    async get(path, opts) {
      assert.equal(opts.access,"private");
      assert.equal(opts.useCache,false);
      const item = records.get(path);
      return item ? {statusCode:200,blob:{etag:item.etag},stream:new Response(item.bytes).body} : null;
    },
    async put(path, bytes, opts) {
      assert.equal(opts.access,"private");
      if (path.startsWith("sessions/") && opts.allowOverwrite) {
        assert.ok(opts.ifMatch);
        if (renewalFailure) throw Error("offline");
        if (pauseRenewal) await pauseRenewal();
      }
      const existing = records.get(path);
      if (full && path.endsWith("/library")) throw Error("full");
      if ((!opts.allowOverwrite && existing) || (opts.ifMatch && existing?.etag !== opts.ifMatch)) throw new BlobPreconditionFailedError();
      records.set(path,{bytes,etag:randomUUID(),ttlDays:opts.ttlDays});
    },
    async del(paths) { for (const path of paths) records.delete(path); }
  });
  const staticHost = await serve(site(true));
  let handler;
  const server = http.createServer(async (req,res) => {
    if (req.url === "/api/sync") {
      if (mode === "network") return res.destroy();
      return handler(req,res);
    }
    const r = await fetch(staticHost.url + req.url.slice(1));
    const headers = Object.fromEntries(require("../vercel.json").headers[0].headers.map(h=>[h.key,h.value]));
    res.writeHead(r.status, {...headers,"Content-Type":r.headers.get("content-type") || "text/plain"});
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  const post = (data,cookie="",extra={}) => fetch(origin+"/api/sync",{method:"POST",body:JSON.stringify(data),headers:{
    origin, "Content-Type":"application/json", "X-PDC-Sync":"1",cookie,...extra
  }});
  const cookieOf = r => r.headers.getSetCookie().find(c=>c.includes("Max-Age=") && !c.endsWith("Max-Age=0")).split(";")[0];
  let browser;
  try {
    handler = createHandler({APP_ORIGIN:origin},store,publicKey);
    assert.equal((await post({action:"status"})).status,404);
    handler = createHandler({...env,APP_ORIGIN:origin},store,publicKey);
    for (const headers of [{origin:"https://other.invalid"},{"X-PDC-Sync":"0"},{"sec-fetch-site":"cross-site"}]) {
      assert.equal((await post({action:"status"},"",headers)).status,403);
    }
    const login = async sub => {
      const r = await post({action:"challenge"});
      const { nonce } = await r.json();
      const data = {action:"login",credential:await sign(sub,nonce)};
      const signed = await post(data,cookieOf(r));
      assert.equal(signed.status,200);
      assert.ok(signed.headers.getSetCookie().every(c=>c.includes("HttpOnly; Secure; SameSite=Strict")));
      assert.equal((await post(data,cookieOf(r))).status,409);
      const cookie = cookieOf(signed);
      const status = await post({action:"status"},cookie);
      assert.match(status.headers.get("Cache-Control"),/no-store/);
      const { binding } = await status.json();
      assert.ok(binding);
      return {cookie,binding,request:(action,args={})=>post({action,binding,...args},cookie)};
    };
    const a = await login("One"), b = await login("Two");
    assert.equal((await a.request("pull",{owner:"Two"})).status,400);
    assert.equal((await b.request("pull",{binding:a.binding})).status,401);
    assert.equal((await post({action:"pull",binding:a.binding},a.cookie+"x")).status,401);
    assert.equal((await (await b.request("status")).json()).picture,"");
    const data = gzipSync(JSON.stringify([{...fixture,apiKey:"excluded"}]));
    const input = {count:1,data:data.toString("base64"),version:"",digest:createHash("sha256").update(data).digest("hex")};
    const written = await a.request("commit",input);
    assert.equal(written.status,200);
    const { version } = await written.json();
    assert.equal((await a.request("commit",input)).status,409);
    const existing = Array.from(records).find(([k])=>k.endsWith("/library"))[1];
    // The 4.8.1 snapshot stores only a version and gzip bytes.
    existing.bytes=Buffer.concat([Buffer.from(version),gzipSync(JSON.stringify(schema([fixture])))]);
    const remote = await a.request("pull");
    assert.deepEqual(JSON.parse(gunzipSync(await remote.arrayBuffer())),schema([fixture]));
    assert.deepEqual((await (await b.request("pull")).json()).quizzes,[]);
    assert.equal((await b.request("commit",{...input,version})).status,409);
    assert.equal((await b.request("part",{index:8,data:"AQ=="})).status,400);
    assert.equal((await a.request("logout")).status,200);
    assert.equal((await a.request("pull")).status,401);
    for (let i = 0; i < 19; i++) assert.equal((await b.request("pull")).status,200);
    assert.equal((await b.request("pull")).status,429);
    const realNow=Date.now;
    const start=realNow(),day=86400000;
    const race=await login("Delayed");
    const legacySession=await login("Previous");
    const sessionPath=cookie=>"sessions/"+createHash("sha256").update(cookie.split("=")[1].split(".")[0]).digest("hex");
    const legacyRecord=records.get(sessionPath(legacySession.cookie));
    const oldAccount=JSON.parse(legacyRecord.bytes);
    delete oldAccount.until;
    legacyRecord.bytes=Buffer.from(JSON.stringify(oldAccount));
    const oldId=legacySession.cookie.split("=")[1].split(".")[0],oldExp=start+7200000;
    const oldMac=require("node:crypto").createHmac("sha256",env.SESSION_SECRET).update("__Host-pdc-session"+oldId+oldExp).digest("hex");
    const oldCookie="__Host-pdc-session="+oldId+"."+oldExp+"."+oldMac;
    const old=await post({action:"status"},oldCookie);
    assert.equal((await old.json()).expires,oldExp);
    assert.equal(old.headers.get("set-cookie"),null);
    const original=records.get(sessionPath(b.cookie));
    assert.equal(original.ttlDays,370);
    try {
      const challenge=await post({action:"challenge"});
      const nonce=(await challenge.json()).nonce;
      Date.now=()=>start+301000;
      assert.equal((await post({action:"login",credential:await sign("Expired",nonce)},cookieOf(challenge))).status,401);
      for(const age of [7300000,day+60000,29*day]){
        Date.now=()=>start+age;
        const status=await b.request("status");
        assert.equal((await status.json()).binding,b.binding);
        assert.equal(status.headers.get("set-cookie"),null);
        assert.equal(records.get(sessionPath(b.cookie)),original);
        assert.equal((await post({action:"pull",binding:legacySession.binding},oldCookie)).status,401);
      }
      Date.now=()=>start+31*day;
      renewalFailure=true;
      const preserved=await b.request("status");
      assert.equal((await preserved.json()).binding,b.binding);
      assert.equal(preserved.headers.get("set-cookie"),null);
      renewalFailure=false;
      const refreshed=await Promise.all([b.request("status"),b.request("status")]);
      const latest=cookieOf(refreshed[0]);
      assert.equal(latest,cookieOf(refreshed[1]));
      assert.match(refreshed[0].headers.get("set-cookie"),/HttpOnly; Secure; SameSite=Strict; Max-Age=31536000/);
      assert.notEqual(latest,b.cookie);
      assert.equal(records.get(sessionPath(latest)).ttlDays,370);
      const verified=await post({action:"status"},latest);
      assert.equal(verified.headers.get("set-cookie"),null);
      assert.equal((await verified.json()).binding,b.binding);
      let release;
      const waiting=new Promise(resolve=>{release=resolve;});
      let onStart;
      const blocked=new Promise(resolve=>{onStart=resolve;});
      pauseRenewal=async()=>{onStart();await waiting;};
      const delayed=race.request("status");
      await blocked;
      assert.equal((await race.request("logout")).status,200);
      release();
      pauseRenewal=null;
      const ended=await delayed;
      assert.equal(ended.headers.get("set-cookie"),null);
      assert.equal((await ended.json()).binding,undefined);
      assert.ok(!records.has(sessionPath(race.cookie)));
      let current=latest;
      for(const age of [180,360,540,720]){
        Date.now=()=>start+age*day;
        const keep=await post({action:"status"},current);
        assert.equal((await keep.json()).binding,b.binding);
        current=cookieOf(keep);
        assert.equal((await post({action:"pull",binding:b.binding},current)).status,200);
      }
      assert.equal((await b.request("pull")).status,401);
      assert.equal((await post({action:"logout",binding:"stale"},current)).status,401);
      assert.equal((await post({action:"logout",binding:b.binding},current)).status,200);
      assert.equal((await post({action:"pull",binding:b.binding},current)).status,401);
    } finally { Date.now=realNow; }
    console.log("Session OK · expiry, legacy, renewal, six-month intervals, lost write, logout race");
    assert.throws(()=>schema([{...fixture,questions:[{...fixture.questions[0],image:"https://outside.invalid/img"}]}]));
    assert.throws(()=>schema(Array(501).fill(fixture)));
    console.log("API OK · signed identities, nonce, expiry, CSRF, owner isolation, versions, revocation");

    handler = createHandler({...env,APP_ORIGIN:origin},store,publicKey);
    const {chromium}=require("playwright-core");
    browser=await chromium.launch({channel:process.env.PDC_BROWSER||"chrome",
      args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
    const errors=[];
    async function device(width) {
      const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:"reduce"});
      ctx.setDefaultTimeout(12500);
      await ctx.route("https://**/*",route=>route.request().url()==="https://accounts.google.com/gsi/client"
        ? route.fulfill({contentType:"text/javascript",body:mockGis}) : route.abort());
      await ctx.route("https://lh3.googleusercontent.com/a/example",route=>{
        assert.equal(route.request().headers().referer,undefined);
        return route.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64")});
      });
      const page=await ctx.newPage();
      page.on("pageerror",err=>errors.push(err.message));
      page.on("dialog",dialog=>dialog.accept());
      await page.exposeFunction("testLogin",sign);
      await page.goto(origin);
      await page.waitForFunction(()=>navigator.serviceWorker.controller && !document.querySelector("#sync-open").hidden);
      return page;
    }
    const mockGis = "window.google={accounts:{id:{initialize(o){this.o=o},renderButton(node){for(const id of ['Alice','Bob','Mix']){const b=document.createElement('button');b.id=id;b.textContent=id;b.onclick=async()=>this.o.callback({credential:await window.testLogin(id,this.o.nonce)});node.append(b)}}}}}";
    const open=async page=>{
      await page.click('[aria-controls="library-menu"]');
      await page.click("#sync-open");
      await page.waitForSelector("#sync-panel[open]");
    };
    async function enter(page,id) {
      await open(page);
      assert.ok(await page.locator("#sync-panel .privacy-link").isVisible());
      await page.click("#"+id);
      await page.waitForSelector("#sync-actions:not([hidden])");
      assert.match(await page.innerText("#sync-account"),new RegExp(id));
      assert.ok(await page.evaluate(()=>!document.cookie.includes("pdc-session") && document.documentElement.scrollWidth <= innerWidth));
    }
    // Use a brand-new browser profile twice, never a personal profile.
    const fs=require("node:fs"), path=require("node:path");
    const tmp=fs.realpathSync.native(require("node:os").tmpdir());
    const profile=fs.mkdtempSync(path.join(tmp,"pdcquiz-session-"));
    let persistent,googleLoads=0;
    const restart=async()=>{
      if (persistent) await persistent.close();
      persistent=await chromium.launchPersistentContext(profile,{
        channel:process.env.PDC_BROWSER||"chrome",headless:true,
        args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
        viewport:{width:320,height:810},reducedMotion:"reduce"
      });
      persistent.setDefaultTimeout(12500);
      await persistent.route("https://**/*",route=>{
        if (route.request().url()!=="https://accounts.google.com/gsi/client") return route.abort();
        googleLoads++;
        return route.fulfill({contentType:"text/javascript",body:mockGis});
      });
      const page=persistent.pages()[0] || await persistent.newPage();
      page.on("pageerror",err=>errors.push(err.message));
      page.on("dialog",dialog=>dialog.accept());
      await page.exposeFunction("testLogin",sign);
      await page.goto(origin);
      await page.waitForSelector("#sync-open",{state:"attached"});
      await page.waitForFunction(()=>!document.querySelector("#sync-open").hidden);
      return page;
    };
    try {
      const page=await restart();
      const avatar="#sync-avatar";
      const layouts=async tab=>{
        const boxes=[];
        for (const width of [320,390,1360]) {
          await tab.setViewportSize({width,height:810});
          for(const colorScheme of ["light","dark"]) {
            await tab.emulateMedia({colorScheme,reducedMotion:"reduce"});
            await tab.click("#btn-palette-toggle");
            const box=await tab.locator(avatar).boundingBox();
            await tab.click("#appearance-close");
            await tab.waitForSelector("#appearance-panel",{state:"hidden"});
            assert.ok(box && box.width>=32 && box.x+box.width<=width);
            assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
            boxes.push(box);
          }
        }
        return boxes;
      };
      const initial=await layouts(page);
      await page.waitForSelector("#sync-avatar svg",{state:"attached"});
      await persistent.setOffline(true);
      await page.click("#btn-palette-toggle");
      await page.click(avatar);
      await page.waitForSelector("#sync-retry");
      assert.match(await page.innerText("#sync-message"),/ngoại tuyến/);
      await persistent.setOffline(false);
      await page.click("#sync-retry");
      await page.click("#Alice");
      await page.waitForSelector("#sync-actions:not([hidden])");
      await page.click("#sync-close");
      assert.equal(await page.textContent("#sync-avatar-icon"),"A");
      assert.deepEqual(await layouts(page),initial);
      const cookie=(await persistent.cookies()).find(c=>c.name==="__Host-pdc-session");
      assert.ok(cookie?.secure && cookie.httpOnly && cookie.sameSite==="Strict" && cookie.expires>realNow()/1000+360*86400);
      const reopened=await restart();
      await reopened.waitForSelector("#sync-avatar[data-signed-in]",{state:"attached"});
      assert.equal(googleLoads,1);
      assert.equal(await reopened.evaluate(()=>QuizCloud.active),false);
      assert.equal(await reopened.textContent("#sync-avatar-icon"),"A");
      await reopened.click("#btn-open-create");
      await reopened.waitForSelector("#view-creator.active");
      await reopened.evaluate(()=>document.querySelector("#input-quiz-title").value="Bản soạn chưa lưu");
      await reopened.click("#btn-palette-toggle");
      await reopened.click(avatar);
      await reopened.waitForSelector("#sync-logout");
      for (const id of ["choose","pull","local"]) {
        assert.ok(await reopened.locator("#sync-"+id).evaluate(el=>el.hidden&&el.inert));
      }
      await reopened.click("#sync-close");
      await persistent.setOffline(true);
      await reopened.click("#btn-palette-toggle");
      await reopened.click(avatar);
      await reopened.waitForSelector("#sync-retry");
      await persistent.setOffline(false);
      await reopened.waitForSelector("#sync-logout");
      assert.equal(await reopened.inputValue("#input-quiz-title"),"Bản soạn chưa lưu");
      assert.equal(await reopened.evaluate(()=>QuizCloud.active),false);
      await reopened.click("#sync-close");
      await reopened.reload();
      await reopened.waitForSelector("#sync-avatar[data-signed-in]",{state:"attached"});
      await reopened.click("#btn-palette-toggle");
      await reopened.click(avatar);
      await reopened.click("#sync-pull");
      await reopened.waitForSelector("html[data-cloud]",{state:"attached"});
      await reopened.click("#sync-close");
      await reopened.click("#btn-open-create");
      await reopened.evaluate(()=>document.querySelector("#input-quiz-title").value="Bản soạn tài khoản");
      await persistent.setOffline(true);
      await reopened.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true})));
      await reopened.waitForSelector("#sync-verify[open]");
      await persistent.setOffline(false);
      await reopened.waitForSelector("#sync-verify",{state:"hidden"});
      assert.equal(await reopened.inputValue("#input-quiz-title"),"Bản soạn tài khoản");
      await reopened.click("#btn-palette-toggle");
      await reopened.click(avatar);
      await reopened.waitForSelector("#sync-logout");
      assert.ok(await reopened.locator("#sync-local").evaluate(el=>el.inert&&el.hidden));
      await reopened.click("#sync-close");
      const second=await persistent.newPage();
      await second.goto(origin);
      await second.waitForSelector("#sync-avatar[data-signed-in]",{state:"attached"});
      await second.click("#btn-palette-toggle");
      await second.click(avatar);
      await Promise.all([reopened.waitForEvent("load"),second.waitForEvent("load"),second.click("#sync-logout")]);
      for (const tab of [reopened,second]) {
        await tab.waitForSelector("#sync-avatar svg",{state:"attached"});
        await tab.waitForFunction(()=>!document.querySelector("#sync-open").hidden);
        assert.equal(await tab.evaluate(()=>QuizCloud.active),false);
        assert.ok(await tab.evaluate(()=>![localStorage,sessionStorage].some(s=>JSON.stringify(s).includes("Alice"))));
      }
      assert.ok(!(await persistent.cookies()).some(c=>c.name==="__Host-pdc-session"));
      assert.equal(googleLoads,1);
      console.log("Account UI OK · persistent browser restart, guest, fallback, offline draft and logout in two tabs");
    } finally {
      await persistent?.close();
      assert.equal(path.dirname(profile),tmp);
      assert.match(path.basename(profile),/^pdcquiz-session-[a-zA-Z0-9]{6}$/);
      assert.equal(fs.realpathSync.native(profile),profile);
      fs.rmSync(profile,{recursive:true,maxRetries:3});
    }
    handler=createHandler({...env,APP_ORIGIN:origin},store,publicKey);
    const desktop=await device(1360), phone=await device(390);
    const bytes=await desktop.evaluate(async quiz=>{
      const c=document.createElement("canvas");
      c.width=c.height=1200;
      const g=c.getContext("2d"), pixels=g.createImageData(c.width,c.height);
      for(let i=0;i<pixels.data.length;i+=65536)crypto.getRandomValues(pixels.data.subarray(i,i+65536));
      g.putImageData(pixels,0,0);
      quiz.questions[0].image=c.toDataURL();
      quiz.apiKey="private-setting";
      if(!await saveQuizzes([quiz]))throw Error("device");
      renderDashboard();
      return quiz.questions[0].image.length;
    },fixture);
    const digest = page => page.evaluate(async () => {
      const image=AppState.quizzes[0].questions[0].image;
      return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(image))));
    });
    const originalHash=await digest(desktop);
    const prior=Array.from(records.keys()).filter(k=>k.endsWith("/library")).length;
    await enter(desktop,"Alice");
    assert.equal(Array.from(records.keys()).filter(k=>k.endsWith("/library")).length,prior);
    await desktop.waitForSelector("#sync-avatar img",{state:"attached"});
    assert.ok(!(await desktop.innerText(".topbar")).includes("@"));
    await desktop.click("#sync-choose summary");
    await desktop.check("#sync-list input");
    assert.equal(await desktop.inputValue("#sync-list select"),"private");
    await desktop.click("#sync-send");
    await desktop.waitForSelector("html[data-cloud]",{state:"attached"});
    await desktop.click("#sync-close");
    async function switchLanguage() {
      await desktop.click("#btn-palette-toggle");
      await desktop.click("#appearance-panel #language-switch");
      await desktop.click("#appearance-close");
      await desktop.waitForSelector("#appearance-panel",{state:"hidden"});
    }
    await switchLanguage();
    assert.match(await desktop.innerText("#sync-banner"),/Account library/);
    assert.equal(await desktop.textContent("#sync-open"),"Account and sync");
    assert.match(await desktop.textContent('#quiz-menu [data-action="share"]'),/Privacy and link/);
    assert.deepEqual(await digest(desktop),originalHash);
    await switchLanguage();
    assert.match(await desktop.innerText("#sync-banner"),/Thư viện tài khoản/);
    const size=Math.max(...Array.from(records,([k,v])=>k.endsWith("/library")?v.bytes.length:0));
    assert.ok(size>4500000);
    await enter(phone,"Alice");
    await phone.click("#sync-pull");
    await phone.waitForSelector("html[data-cloud]",{state:"attached"});
    await phone.click("#sync-close");
    assert.equal(await phone.evaluate(()=>AppState.quizzes[0].questions[0].image.length),bytes);
    assert.deepEqual(await digest(phone),originalHash);
    assert.equal(await phone.locator(".quiz-card-title b").count(),0);
    assert.equal(await phone.evaluate(()=>AppState.quizzes[0].apiKey),undefined);
    assert.ok(await phone.evaluate(async()=>{
      const row={...AppState.quizzes[0],title:"Phone edit"};
      saveQuizHistory({score:9,quizTitle:row.title});
      writeRunnerRecords(STORAGE_KEYS.QUESTION_NOTES,{a:"secret note"});
      await addMistakesToVault(row.questions,row.title);
      return saveQuizzes([row]);
    }));
    assert.equal(await desktop.evaluate(()=>saveQuizzes([])),false);
    await desktop.click("#sync-banner");
    await desktop.click("#sync-pull");
    await desktop.waitForFunction(()=>AppState.quizzes[0]?.title==="Phone edit");
    await desktop.click("#sync-close");
    full=true;
    assert.equal(await desktop.evaluate(()=>saveQuizzes([])),false);
    full=false;
    mode="network";
    assert.equal(await desktop.evaluate(()=>saveQuizzes([])),false);
    mode="normal";
    assert.equal(await desktop.evaluate(()=>AppState.quizzes.length),1);
    assert.ok(await phone.evaluate(async()=>{
      const db=quizCollection.db;
      const counts=await Promise.all(["quizzes","mistakes"].map(name=>new Promise(resolve=>{
        const request=db.transaction(name).objectStore(name).count();
        request.onsuccess=()=>resolve(request.result);
      })));
      const cached=await Promise.all((await caches.keys()).map(async name=>(await(await caches.open(name)).keys()).map(r=>r.url)));
      return counts.every(n=>n===0)&&!cached.flat().some(url=>url.includes("/api/"))&&
        !JSON.stringify(localStorage).includes("secret note")&&!JSON.stringify(localStorage).includes("Phone edit");
    }));
    await phone.setViewportSize({width:320,height:760});
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await phone.click("#btn-palette-toggle");
    await phone.click("#sync-avatar");
    await Promise.all([phone.waitForEvent("load"),phone.click("#sync-logout")]);
    await phone.waitForFunction(()=>!document.querySelector("#sync-open").hidden);
    assert.equal(await phone.locator("#sync-avatar img").count(),0);
    await enter(phone,"Bob");
    await phone.click("#sync-pull");
    await phone.waitForSelector("html[data-cloud]",{state:"attached"});
    assert.equal(await phone.locator(".quiz-card").count(),0);
    assert.ok(!(await phone.content()).includes("Phone edit"));
    handler = createHandler({...env,APP_ORIGIN:origin},store,publicKey);
    const guest = await device(320);
    await guest.setViewportSize({width:390,height:810});
    const readPublic=key=>post({action:"readPublic",key});
    async function checkPanel(page,selector,button) {
      for (const colorScheme of ["light","dark"]) {
        await page.emulateMedia({colorScheme,reducedMotion:"reduce"});
        await page.waitForFunction(mode=>document.documentElement.dataset.theme===mode,colorScheme);
        if (button) await page.hover(button);
        const ratios = await page.evaluate(([selector,button])=>{
          function luminance(rgb) {
            const values=rgb.match(/[0-9.]+/g).map(Number);
            if(values.length!==3) throw Error("Transparent "+selector+" "+rgb);
            const [r,g,b]=values.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
            return .2126*r+.7152*g+.0722*b;
          }
          return [selector,button].filter(Boolean).map(sel=>{
            const elem=document.querySelector(sel);
            if(elem.scrollWidth>elem.clientWidth+1) throw Error("Overflow "+sel);
            const style=getComputedStyle(elem);
            const a=luminance(style.color),b=luminance(style.backgroundColor);
            return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
          });
        },[selector,button]);
        assert.ok(ratios.every(r=>r>=4.5),colorScheme+" "+selector+" "+ratios);
      }
    }
    const scope=async (page,visible)=>{
      await page.click('.quiz-card[data-id="same"] [aria-controls="quiz-menu"]');
      await page.click('#quiz-menu [data-action="share"]');
      assert.ok(await page.isVisible("#access-panel"));
      await checkPanel(page,"#access-panel","#access-ok");
      await page.check('#access-panel input[value="'+(visible?"public":"private")+'"]');
      await page.click("#access-ok");
      await page.waitForFunction(expected=>!!QuizCloud.link("same")===expected,visible);
      assert.equal(await page.innerText('.quiz-card[data-id="same"] .quiz-facts strong'),visible?"Công khai":"Riêng tư");
      return page.evaluate(()=>QuizCloud.link("same"));
    };
    assert.equal(await phone.locator("#sync-avatar-icon").textContent(),"B");
    await phone.click("#sync-close");
    assert.ok(await phone.evaluate(async quiz=>{
      const saved=await saveQuizzes([{...quiz,title:"Bob secret",public:true}]);
      renderDashboard();
      return saved&&!QuizCloud.link(quiz.id);
    },fixture));
    assert.deepEqual((await (await post({action:"browse"})).json()).rows,[]);
    await desktop.click('.quiz-card [data-mode="PRACTICE"]');
    await desktop.waitForSelector("#btn-setup-edit-quiz");
    await desktop.click("#btn-close-setup-modal");
    await desktop.click(".btn-tool-edit");
    await desktop.click("#btn-edit-quiz-save-top");
    await desktop.waitForSelector("#access-panel[open]");
    assert.equal(await desktop.isChecked('#access-panel [value="private"]'),true);
    await desktop.keyboard.press("Escape");
    await desktop.waitForFunction(()=>!libraryBusy);
    assert.equal(await desktop.evaluate(()=>QuizCloud.link("same")),undefined);
    await desktop.evaluate(()=>switchView("view-dashboard"));
    const key=await scope(desktop,true);
    assert.match(key,/^[a-zA-Z0-9_-]{22}$/);
    const before=await readPublic(key);
    assert.equal(before.status,200);
    assert.match(before.headers.get("Cache-Control"),/no-store/);
    assert.equal(before.headers.get("X-PDC-Version"),null);
    const visibleQuiz=JSON.parse(gunzipSync(await before.arrayBuffer()));
    assert.equal(visibleQuiz.title,"Phone edit");
    assert.equal(visibleQuiz.questions[0].images[0].length,bytes);
    assert.deepEqual(Object.keys(visibleQuiz).sort(),["category","description","questions","timeLimit","title"]);
    assert.deepEqual(Object.keys(visibleQuiz.questions[0]).sort(),["correctIndex","explanation","images","options","text"]);
    assert.equal((await post({action:"revoke",key})).status,401);
    assert.equal(await phone.evaluate(async key=>{
      const req=async body=>fetch("/api/sync",{method:"POST",headers:{"Content-Type":"application/json","X-PDC-Sync":"1"},body:JSON.stringify(body)});
      const {binding}=await (await req({action:"status"})).json();
      const version=(await req({action:"pull",binding})).headers.get("X-PDC-Version");
      return (await req({action:"revoke",key,binding,version})).status;
    },key),409);
    await guest.reload();
    await guest.waitForSelector(".quiz-card[data-public-key]");
    assert.equal(await guest.locator(".quiz-card[data-public-key]").count(),1);
    assert.equal(await guest.locator("#browse-open").count(),0);
    await guest.click(".quiz-card[data-public-key] .quiz-card-title");
    await guest.waitForSelector("#browse-list article");
    assert.ok(!(await guest.content()).includes("Bob secret"));
    await checkPanel(guest,"#browse-panel","#browse-list .btn");
    await guest.click("#browse-list summary");
    await guest.waitForFunction(()=>document.querySelector("#browse-list img")?.naturalWidth===1200);
    assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await guest.click("#browse-list .btn");
    await guest.waitForSelector("#btn-start-quiz-now");
    assert.equal(await guest.isVisible("#btn-setup-edit-quiz"),false);
    await guest.click("#btn-start-quiz-now");
    await guest.waitForFunction(()=>document.querySelector("#question-image-box img")?.naturalWidth===1200);
    assert.ok(await guest.evaluate(()=>!AppState.quizzes.length&&!JSON.stringify(localStorage).includes("Phone edit")));
    await guest.evaluate(()=>submitQuiz(true));
    await guest.waitForSelector("#btn-export-docx-result");
    assert.equal(await guest.isVisible("#btn-edit-current-quiz-result"),false);
    const [word]=await Promise.all([guest.waitForEvent("download"),guest.click("#btn-export-docx-result")]);
    assert.match(word.suggestedFilename(),/\.docx$/i);
    assert.equal(await word.failure(),null);
    await word.delete();
    await guest.click("#btn-retry-all");
    await guest.waitForSelector("#view-runner.active");
    assert.ok(await guest.evaluate(()=>!AppState.quizzes.length&&!JSON.stringify(localStorage).includes("Phone edit")));
    await guest.goto(origin+"/#p="+key);
    await guest.reload();
    await guest.waitForSelector("#browse-list article");
    assert.ok(await desktop.evaluate(async()=>{
      const [quiz]=AppState.quizzes;
      const saved=await saveQuizzes([{...quiz,title:"Revised"}]);
      renderDashboard();
      return saved;
    }));
    assert.equal(JSON.parse(gunzipSync(await (await readPublic(key)).arrayBuffer())).title,"Revised");
    await desktop.click('[data-layout="list"]');
    await scope(desktop,false);
    assert.equal((await readPublic(key)).status,404);
    const fresh=await scope(desktop,true);
    assert.notEqual(fresh,key);
    await desktop.click('[data-layout="grid"]');
    assert.equal(await desktop.innerText(".quiz-facts strong"),"Công khai");
    assert.equal((await readPublic(key)).status,404);
    assert.equal((await readPublic(fresh)).status,200);
    assert.ok(await desktop.evaluate(()=>saveQuizzes([])));
    assert.equal((await readPublic(fresh)).status,404);
    assert.equal(await phone.evaluate(()=>AppState.quizzes[0].title),"Bob secret");
    assert.deepEqual((await (await post({action:"browse"})).json()).rows,[]);
    await guest.reload();
    await guest.waitForFunction(()=>document.querySelector("#browse-status")?.textContent.includes("đã được gỡ"));
    assert.equal(await guest.locator("#browse-list article").count(),0);
    handler = createHandler({...env,APP_ORIGIN:origin},store,publicKey);
    const mix=await device(390);
    await mix.evaluate(async quiz=>{
      await saveQuizzes([{...quiz,title:"Đề mở"},{...quiz,id:"other",title:"Nội dung riêng"}]);
      renderDashboard();
    },fixture);
    await enter(mix,"Mix");
    await mix.click("#sync-choose summary");
    for (const box of await mix.locator("#sync-list input").all()) await box.check();
    await mix.locator("#sync-list select").first().selectOption("public");
    await mix.click("#sync-send");
    await mix.waitForSelector("html[data-cloud]",{state:"attached"});
    await mix.click("#sync-close");
    assert.deepEqual(await mix.locator(".quiz-facts strong").allTextContents(),["Công khai","Riêng tư"]);
    const catalog=async()=> (await (await post({action:"browse"})).json()).rows;
    const listed=await catalog();
    assert.equal(listed.length,1);
    assert.equal(listed[0].title,"Đề mở");
    assert.deepEqual(Object.keys(listed[0]).sort(),["category","count","key","timeLimit","title"]);
    await scope(mix,false);
    assert.deepEqual(await mix.locator(".quiz-facts strong").allTextContents(),["Riêng tư","Riêng tư"]);
    assert.deepEqual(await catalog(),[]);
    assert.equal((await readPublic(listed[0].key)).status,404);
    await mix.click(".btn-tool-edit");
    await mix.click("#btn-edit-quiz-save-top");
    await mix.check('#access-panel [value="public"]');
    await mix.click("#access-ok");
    await mix.waitForFunction(()=>!!QuizCloud.link("same"));
    assert.deepEqual(await mix.locator(".quiz-facts strong").allTextContents(),["Công khai","Riêng tư"]);
    assert.equal((await catalog()).length,1);
    assert.equal((await readPublic(listed[0].key)).status,404);
    await mix.click("#btn-palette-toggle");
    await mix.click("#sync-avatar");
    await Promise.all([mix.waitForEvent("load"),mix.click("#sync-local")]);
    await mix.waitForSelector(".quiz-card[data-public-key]");
    assert.equal(await mix.locator(".quiz-card").count(),3);
    assert.equal(await mix.locator(".quiz-card[data-id]").count(),2);
    const existingKey=(await catalog())[0].key;
    await mix.click('.quiz-card[data-id="other"] [aria-controls="quiz-menu"]');
    await mix.click('#quiz-menu [data-action="share"]');
    await mix.click("#share-publish");
    await mix.waitForSelector("#sync-choose[open]");
    assert.equal(await mix.locator("#sync-list input:checked").count(),1);
    assert.equal(await mix.inputValue('#sync-list select[aria-label="Quyền xem · Nội dung riêng"]'),"public");
    assert.equal((await catalog()).length,1);
    await mix.check('#sync-list input[value="0"]');
    await mix.click("#sync-send");
    await mix.waitForSelector("html[data-cloud]",{state:"attached"});
    assert.equal(await mix.locator(".quiz-card[data-public-key]").count(),0);
    assert.match(await mix.innerText("#sync-message"),/1 đề vẫn công khai/);
    assert.deepEqual(await mix.locator(".quiz-facts strong").allTextContents(),["Công khai","Công khai"]);
    assert.equal(await mix.evaluate(()=>QuizCloud.link("same")),existingKey);
    assert.equal((await catalog()).length,2);
    await mix.click("#sync-close");
    await scope(mix,false);
    assert.equal((await readPublic(existingKey)).status,404);
    assert.deepEqual((await catalog()).map(row=>row.title),["Nội dung riêng"]);
    handler = createHandler({...env,APP_ORIGIN:origin},store,publicKey);
    const author=await login("Author");
    const cards=Array.from({length:10},(_,i)=>({...fixture,id:"test"+i,title:"Học phần "+i,category:"Môn "+i,timeLimit:12}));
    const raw=gzipSync(JSON.stringify(cards));
    const saved=await author.request("commit",{count:1,data:raw.toString("base64"),version:"",
      digest:createHash("sha256").update(raw).digest("hex"),publish:cards.map(q=>q.id),confirmPublic:true});
    assert.equal(saved.status,200);
    const state=await saved.json();
    const ordered=[...records.keys()].filter(k=>k.startsWith("public/")).sort().map(k=>k.slice(7));
    const last=state.links.find(([id,k])=>id!=="test0" && ordered.indexOf(k)>=6);
    const late=cards.find(row=>row.id===last[0]);
    // A 4.9.0 header lacks the subject and duration. Keep the original link.
    const oldKey=state.links.find(([id,k])=>ordered.indexOf(k)<6)[1];
    const library=records.get("accounts/"+records.get("public/"+oldKey).bytes.toString()+"/library");
    const end=library.bytes.indexOf(10,48);
    const header=JSON.parse(library.bytes.subarray(48,end));
    const legacy=header.find(link=>link.key===oldKey);
    delete legacy.category;
    delete legacy.timeLimit;
    library.bytes=Buffer.concat([library.bytes.subarray(0,48),Buffer.from(JSON.stringify(header)),library.bytes.subarray(end)]);

    const initialCalls=listCalls;
    let releasePage;
    holdList=new Promise(resolve=>{releasePage=resolve;});
    const viewer=await device(320);
    const pub=".quiz-card[data-public-key]";
    const count=()=>viewer.locator(pub).count();
    const waitCount=n=>viewer.waitForFunction(n=>document.querySelectorAll(".quiz-card[data-public-key]").length===n,n);
    assert.equal(await viewer.locator(".library-empty").count(),0);
    const requests=[];
    viewer.on("request",req=>{
      if(req.url()===origin+"/api/sync") requests.push(req.postDataJSON());
    });
    await viewer.evaluate(async quiz=>{
      await saveQuizzes([{...quiz,title:"Học phần 0",category:"Trên máy"}]);
      renderDashboard();
    },fixture);
    assert.equal(await viewer.locator(".quiz-card").count(),1);
    holdList=null;
    releasePage();
    await waitCount(6);
    assert.equal(await viewer.locator(".quiz-card").first().getAttribute("data-id"),"same");
    assert.equal(await viewer.locator(pub+" [aria-controls], "+pub+" [data-action=edit]").count(),0);
    assert.match(await viewer.locator('[data-public-key="'+oldKey+'"]').innerText(),/Chưa phân môn/);
    await viewer.locator("#search-input").pressSequentially(late.title);
    await waitCount(1);
    await viewer.waitForSelector('[data-public-key="'+last[1]+'"]');
    assert.equal(await viewer.innerText("#quiz-count"),"1");
    await viewer.fill("#search-input","");
    await waitCount(ordered.length);
    assert.equal(await viewer.getByText("Học phần 0",{exact:true}).count(),2);
    await viewer.selectOption("#category-filters","subject:"+late.category);
    assert.equal(await count(),1);
    await viewer.selectOption("#category-filters","ALL");
    assert.equal(await viewer.innerText("#quiz-count"),String(ordered.length+1));
    for (const width of [320,390,1360]) {
      await viewer.setViewportSize({width,height:820});
      for(const layout of ["list","grid"]) {
        await viewer.click('[data-layout="'+layout+'"]');
        assert.ok(await viewer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll("[data-public-key]")].every(c=>c.scrollWidth<=c.clientWidth+1)));
      }
    }
    assert.equal(listCalls-initialCalls,2);
    assert.ok(requests.every(req=>req.action==="browse" && !Object.keys(req).some(k=>!["action","cursor"].includes(k))));
    assert.equal(await viewer.evaluate(()=>AppState.quizzes.length),1);
    await viewer.context().setOffline(true);
    await waitCount(0);
    assert.equal(await viewer.locator(".quiz-card[data-id]").count(),1);
    failList=true;
    await viewer.context().setOffline(false);
    await viewer.waitForSelector("#library-more");
    assert.equal(await viewer.innerText("#library-more"),"Thử lại");
    failList=false;
    await viewer.setViewportSize({width:320,height:780});
    await viewer.click("#library-more");
    await waitCount(6);
    await viewer.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    await waitCount(ordered.length);
    assert.equal((await author.request("revoke",{version:state.version,key:oldKey})).status,200);
    await viewer.click('[data-public-key="'+oldKey+'"]');
    await viewer.waitForFunction(()=>document.querySelector("#browse-status").textContent.includes("đã được gỡ"));
    await viewer.click("#browse-close");
    await waitCount(ordered.length-1);
    await viewer.evaluate(()=>renderDashboard());
    assert.equal(await viewer.locator('[data-public-key="'+oldKey+'"]').count(),0);
    assert.ok(await viewer.evaluate(()=>AppState.quizzes.length===1&&!JSON.stringify(localStorage).includes("Học phần 2")));
    // Retain the selected subject while refreshing both the first and second page.
    await viewer.selectOption("#category-filters","subject:"+late.category);
    holdList=new Promise(resolve=>{releasePage=resolve;});
    await viewer.evaluate(()=>{
      const now=Date.now;
      Date.now=()=>now()+96000;
      window.dispatchEvent(new Event("pageshow"));
      Date.now=now;
    });
    await viewer.waitForSelector('[aria-busy="true"]#quiz-list-container');
    assert.equal(await viewer.inputValue("#category-filters"),"subject:"+late.category);
    assert.equal(await count(),1);
    holdList=null;
    releasePage();
    await viewer.waitForFunction(()=>!QuizCloud.catalog.pending);
    assert.equal(await viewer.inputValue("#category-filters"),"subject:"+late.category);
    assert.equal(await count(),1);

    handler=createHandler({...env,APP_ORIGIN:origin},store,publicKey);
    for(const user of ["First","Second"]) {
      const writer=await login(user);
      const published=await writer.request("commit",{count:1,data:raw.toString("base64"),version:"",
        digest:createHash("sha256").update(raw).digest("hex"),publish:cards.map(q=>q.id),confirmPublic:true});
      assert.equal(published.status,200);
    }
    const tall=await device(320);
    const visible=n=>tall.waitForFunction(n=>document.querySelectorAll(".quiz-card[data-public-key]").length===n,n);
    await visible(6);
    for(const n of [12,18,24,30]) {
      await tall.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
      await visible(n);
    }
    assert.equal(await tall.innerText("#quiz-count"),"30");
    await tall.reload();
    await visible(6);
    await tall.fill("#search-input","ZZZZZZ");
    await tall.waitForFunction(()=>document.querySelector("#library-more").innerText==="Tìm tiếp" &&
      document.querySelector("#library-status").textContent.includes("chưa tìm"));
    assert.equal(await tall.evaluate(()=>Array.from(QuizCloud.catalog.entries).length),24);
    await tall.click("#library-more");
    await tall.waitForFunction(()=>!QuizCloud.catalog.pending);
    assert.equal(await tall.evaluate(()=>Array.from(QuizCloud.catalog.entries).length),30);
    await tall.fill("#search-input","");
    await visible(30);
    console.log("Catalog OK · mixed library, metadata, old links, search, pagination, retry, offline and revocation");
    console.log("Public OK · guest, avatar, isolation, large image, update, revoke, republish, delete");
    assert.deepEqual(errors,[]);
    console.log("Cloud OK",bytes,size,"· two isolated browsers, account switch, conflict, storage, network, offline cache");
  } finally {
    await browser?.close();
    await staticHost.close();
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
