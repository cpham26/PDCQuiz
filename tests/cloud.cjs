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
  const store = privateStore({
    BlobPreconditionFailedError,
    async get(path, opts) {
      assert.equal(opts.access,"private");
      assert.equal(opts.useCache,false);
      const item = records.get(path);
      return item ? {statusCode:200,blob:{etag:item.etag},stream:new Response(item.bytes).body} : null;
    },
    async put(path, bytes, opts) {
      assert.equal(opts.access,"private");
      const existing = records.get(path);
      if (full && path.endsWith("/library")) throw Error("full");
      if ((!opts.allowOverwrite && existing) || (opts.ifMatch && existing?.etag !== opts.ifMatch)) throw new BlobPreconditionFailedError();
      records.set(path,{bytes,etag:randomUUID()});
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
    const data = gzipSync(JSON.stringify([{...fixture,apiKey:"excluded"}]));
    const input = {count:1,data:data.toString("base64"),version:"",digest:createHash("sha256").update(data).digest("hex")};
    const written = await a.request("commit",input);
    assert.equal(written.status,200);
    const { version } = await written.json();
    assert.equal((await a.request("commit",input)).status,409);
    const remote = await a.request("pull");
    assert.deepEqual(JSON.parse(gunzipSync(await remote.arrayBuffer())),schema([fixture]));
    assert.deepEqual((await (await b.request("pull")).json()).quizzes,[]);
    assert.equal((await b.request("commit",{...input,version})).status,409);
    assert.equal((await b.request("part",{index:8,data:"AQ=="})).status,400);
    assert.equal((await a.request("logout")).status,200);
    assert.equal((await a.request("pull")).status,401);
    for (let i = 0; i < 19; i++) assert.equal((await b.request("pull")).status,200);
    assert.equal((await b.request("pull")).status,429);
    const realNow = Date.now;
    try {
      Date.now = () => realNow()+7300000;
      assert.equal((await b.request("pull")).status,401);
    } finally { Date.now = realNow; }
    assert.throws(()=>schema([{...fixture,questions:[{...fixture.questions[0],image:"https://outside.invalid/img"}]}]));
    assert.throws(()=>schema(Array(501).fill(fixture)));
    console.log("API OK · signed identities, nonce, expiry, CSRF, owner isolation, versions, revocation");

    const {chromium}=require("playwright-core");
    browser=await chromium.launch({channel:process.env.PDC_BROWSER||"chrome",
      args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
    const errors=[];
    async function device(width) {
      const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:"reduce"});
      ctx.setDefaultTimeout(12500);
      await ctx.route("https://**/*",route=>route.request().url()==="https://accounts.google.com/gsi/client"
        ? route.fulfill({contentType:"text/javascript",body:mockGis}) : route.abort());
      const page=await ctx.newPage();
      page.on("pageerror",err=>errors.push(err.message));
      page.on("dialog",dialog=>dialog.accept());
      await page.exposeFunction("testLogin",sign);
      await page.goto(origin);
      await page.waitForFunction(()=>navigator.serviceWorker.controller && !document.querySelector("#sync-open").hidden);
      return page;
    }
    const mockGis = "window.google={accounts:{id:{initialize(o){this.o=o},renderButton(node){for(const id of ['Alice','Bob']){const b=document.createElement('button');b.id=id;b.textContent=id;b.onclick=async()=>this.o.callback({credential:await window.testLogin(id,this.o.nonce)});node.append(b)}}}}}";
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
    await desktop.click("#sync-choose summary");
    await desktop.check("#sync-list input");
    await desktop.click("#sync-send");
    await desktop.waitForSelector("html[data-cloud]",{state:"attached"});
    await desktop.click("#sync-close");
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
    await phone.click("#sync-banner");
    await Promise.all([phone.waitForEvent("load"),phone.click("#sync-logout")]);
    await phone.waitForFunction(()=>!document.querySelector("#sync-open").hidden);
    await enter(phone,"Bob");
    await phone.click("#sync-pull");
    await phone.waitForSelector("html[data-cloud]",{state:"attached"});
    assert.equal(await phone.locator(".quiz-card").count(),0);
    assert.ok(!(await phone.content()).includes("Phone edit"));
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
