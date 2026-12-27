"use strict";

const { randomBytes, createHash, createHmac, timingSafeEqual } = require("node:crypto");
const { gzipSync, gunzipSync } = require("node:zlib");
const sanitize = require("../src/sync-schema.js");
const { createManagement } = require("./management.cjs");
const issuer = ["https://accounts.google.com", "accounts.google.com"];
const random = () => randomBytes(24).toString("hex");
const hash = value => createHash("sha256").update(value).digest("hex");
const partSize = 3000000;
const rawLimit = 80000000;
const sessionKey = "__Host-pdc-session";
const challengeKey = "__Host-pdc-login";
const day = 86400000;
const sessionLifetime = 365 * day;
const renewalWindow = sessionLifetime - 30 * day;
// Blob expiry is housekeeping only. The signed deadline and live record enforce access.
const sessionTtlDays = 370;

class Problem extends Error {
  constructor(status) { super(); this.status = status; }
}
function ensure(condition, status = 400) {
  if (!condition) throw new Problem(status);
}

let publicKeys;
async function verifyGoogle(token, audience, nonce, keys) {
  const { createRemoteJWKSet, jwtVerify } = await import("jose");
  publicKeys ||= createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
  const { payload } = await jwtVerify(token, keys || publicKeys, {
    issuer, audience, algorithms: ["RS256"], maxTokenAge: "10m",
    requiredClaims: ["iat", "exp", "sub", "nonce"]
  });
  ensure(payload.nonce === nonce && typeof payload.sub === "string" && payload.sub.length > 0 &&
    payload.aud === audience && (!payload.azp || payload.azp === audience), 401);
  const picture = typeof payload.picture === "string" && payload.picture.length <= 1024 &&
    /^https:\/\/lh3\.googleusercontent\.com\/[A-Za-z0-9_.=/-]+$/.test(payload.picture) ? payload.picture : "";
  const initials = [payload.given_name,payload.family_name].filter(v=>typeof v==="string" && v.trim())
    .map(v=>Array.from(v.trim())[0]).join("").toLocaleUpperCase("vi");
  return { picture, initials:initials || "P", owner: hash("google:" + payload.sub),
    label: payload.email_verified === true && typeof payload.email === "string" ? payload.email.slice(0, 254) : "Google" };
}

function privateStore(blob) {
  return {
    list(cursor) { return blob.list({prefix:"public/",limit:6,cursor}); },
    async read(path,headerOnly=false) {
      const result = await blob.get(path, { access: "private", useCache: false });
      if (!result) return null;
      ensure(result.statusCode === 200 && result.blob.etag, 503);
      if (headerOnly) {
        const reader = result.stream.getReader();
        let bytes = Buffer.alloc(0);
        try {
          while (bytes.length < 65536) {
            const {done,value} = await reader.read();
            if (done) break;
            bytes = Buffer.concat([bytes,Buffer.from(value.subarray(0,65536-bytes.length))]);
            if (bytes[48]===31 || bytes.indexOf(10,48)!==-1) break;
          }
        } finally { await reader.cancel(); }
        return {bytes};
      }
      return { bytes: Buffer.from(await new Response(result.stream).arrayBuffer()), etag: result.blob.etag };
    },
    async write(path, bytes, options) {
      try {
        await blob.put(path, bytes, { access: "private", contentType: "application/octet-stream",
          addRandomSuffix: false, ...options });
      } catch (err) {
        if (err instanceof blob.BlobPreconditionFailedError || /already exists/i.test(err.message)) throw new Problem(409);
        throw err;
      }
    },
    async remove(paths) { await blob.del(paths); }
  };
}


// Shared UTC counters use the same conditional writes as the quiz snapshot.
// Reserve before expensive work. Failed operations count against the budget.
async function reserve(store, owner, action, bytes = 0) {
  const key = "limits/" + owner + "/" + Math.floor(Date.now() / 86400000);
  const previous = await store.read(key);
  const budget = previous ? JSON.parse(previous.bytes) : { login:0, pull:0, part:0, commit:0, bytes:0 };
  const limits = { login:8, pull:20, part:32, commit:12 };
  budget[action]++;
  budget.bytes += bytes;
  ensure(budget[action] <= limits[action] && budget.bytes <= 72000000, 429);
  await store.write(key, Buffer.from(JSON.stringify(budget)), {
    ttlDays: 1, allowOverwrite: !!previous, ...(previous ? {ifMatch:previous.etag} : {})
  });
}

// Fast, best-effort protection before touching Blob or the identity service.
function limiter() {
  const counters = new Map();
  let minute = 0;
  return (id, max) => {
    const now = Math.floor(Date.now()/60000);
    if (now !== minute) { counters.clear(); minute = now; }
    const count = counters.get(id) || 0;
    ensure(count < max && (count || counters.size < 5000), 429);
    counters.set(id, count + 1);
  };
}

// A link is a lookup hint only. Publication and contents share one conditional write.
// Old snapshots start with the gzip signature at byte 48 and have no public entries.
const publicKey = /^[A-Za-z0-9_-]{22}$/;
function snapshot(bytes) {
  const version = bytes.subarray(0,48).toString();
  ensure(/^[0-9a-f]{48}$/.test(version),503);
  if (bytes[48] === 31) return {version, links:[], data:bytes.subarray(48)};
  const end = bytes.indexOf(10,48);
  ensure(end > 48 && end < 65536,503);
  return {version, links:JSON.parse(bytes.subarray(48,end)), data:bytes.subarray(end+1)};
}
const pairs = links => links.map(({id,key}) => [id,key]);
function stream(res, data) {
  res.setHeader("Content-Type","application/octet-stream");
  for (let pos = 0; pos < data.length; pos += 65536) res.write(data.subarray(pos,pos+65536));
  return res.end();
}

async function publish(store, library, owner, old, data, links, guard) {
  const previous = old ? snapshot(old.bytes).links : [];
  const fresh = links.filter(link => !link.key);
  const version = random();
  const created = [];
  try {
    for (const link of fresh) {
      link.key = randomBytes(16).toString("base64url");
      const path = "public/" + link.key;
      await store.write(path,Buffer.from(owner),{allowOverwrite:false});
      created.push(path);
    }
    await guard();
    const bytes = Buffer.concat([Buffer.from(version + JSON.stringify(links) + "\n"), data]);
    await store.write(library,bytes,old ? {allowOverwrite:true,ifMatch:old.etag} : {allowOverwrite:false});
  } catch (err) {
    // On ambiguous storage failure a write may have succeeded. Never remove a live pointer.
    if (created.length && err instanceof Problem) await store.remove(created).catch(()=>{});
    throw err;
  }
  const retired = previous.filter(p => !links.some(link => link.key === p.key));
  if (retired.length) await store.remove(retired.map(p => "public/"+p.key)).catch(()=>{});
  return {version,links:pairs(links)};
}

async function lookup(store,key,headerOnly) {
  ensure(typeof key === "string" && publicKey.test(key),404);
  const pointer = await store.read("public/"+key);
  if (!pointer) return;
  const owner = pointer.bytes.toString();
  ensure(/^[0-9a-f]{64}$/.test(owner),503);
  const record = await store.read("accounts/"+owner+"/library",headerOnly);
  if (!record) return;
  const {links,data} = snapshot(record.bytes);
  const match = links.find(link => link.key === key);
  if (!match) return;
  if (headerOnly) return {key,title:match.title,count:match.count,category:match.category,timeLimit:match.timeLimit};
  const quiz = JSON.parse(gunzipSync(data,{maxOutputLength:rawLimit})).find(row=>row.id===match.id);
  ensure(quiz,404);
  const [clean] = sanitize([quiz]);
  delete clean.id;
  delete clean.isCustom;
  for (const q of clean.questions) delete q.id;
  return gzipSync(JSON.stringify(clean));
}

function createHandler(env, store, keys, aiFetch) {
  const limit = limiter();
  const management = createManagement(env,store,ensure,aiFetch);
  const client = env.GOOGLE_CLIENT_ID;
  const secret = env.SESSION_SECRET;
  const origin = env.APP_ORIGIN || "https://pdcquiz.vercel.app";
  const enabled = !!(client && secret?.length >= 32 && env.BLOB_READ_WRITE_TOKEN);
  const sign = data => createHmac("sha256", secret).update(data).digest("hex");
  function cookie(req, key) {
    const value = (req.headers.cookie || "").split(/;\s*/).find(k => k.startsWith(key + "="))?.slice(key.length+1);
    if (!value || !/^[a-f0-9]{48}\.\d{13}\.[a-f0-9]{64}$/.test(value)) return null;
    const [id, exp, mac] = value.split(".");
    if (Number(exp) <= Date.now() || !timingSafeEqual(Buffer.from(mac), Buffer.from(sign(key + id + exp)))) return null;
    return { id, exp: Number(exp) };
  }
  function issue(key, id, seconds, exp = Date.now() + seconds * 1000) {
    const value = seconds ? id + "." + exp + "." + sign(key + id + exp) : "";
    return key + "=" + value + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + seconds;
  }
  const sessionPath = id => "sessions/" + hash(id);
  const binding = id => hash("tab:" + id);
  function sessionCookie(id, until) {
    return issue(sessionKey,id,Math.max(0,Math.floor((until-Date.now())/1000)),until);
  }
  function readAccount(ticket,record) {
    if (!ticket || !record || ticket.exp <= Date.now()) return null;
    const account = JSON.parse(record.bytes);
    ensure(/^[a-f0-9]{64}$/.test(account.owner),401);
    // Legacy records have no renewable deadline. Honor only the original short ticket.
    if (account.until === undefined) return ticket.exp-Date.now() <= 7200000 ? account : null;
    return Number.isSafeInteger(account.until) && ticket.exp <= account.until ? account : null;
  }
  async function refresh(ticket,record,account) {
    if (!account.until || account.until-Date.now() > renewalWindow) return account;
    ensure(record.etag,503);
    const updated = {...account,until:Date.now()+sessionLifetime};
    try {
      // Never create a record here. A concurrent logout must win, even across instances.
      await store.write(sessionPath(ticket.id),Buffer.from(JSON.stringify(updated)),
        {ttlDays:sessionTtlDays,ifMatch:record.etag,allowOverwrite:true});
    } catch { /* Re-read even on timeout. Never discard a still-valid session. */ }
    // A concurrent renewal may have won or the session may now be revoked.
    return readAccount(ticket,await store.read(sessionPath(ticket.id)));
  }
  return async function sync(req, res) {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("CDN-Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Content-Type", "application/json");
    const reply = data => res.end(JSON.stringify(data));
    try {
      ensure(req.method === "POST", 405);
      ensure(req.headers.origin === origin && req.headers["x-pdc-sync"] === "1" &&
        (!req.headers["sec-fetch-site"] || req.headers["sec-fetch-site"] === "same-origin") &&
        /^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""), 403);
      ensure(enabled, 404);
      ensure(Number(req.headers["content-length"] || 0) <= 4100000, 413);
      let body = req.body;
      if (body === undefined) {
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          ensure(size <= 4100000, 413);
          chunks.push(chunk);
        }
        body = Buffer.concat(chunks).toString();
      }
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch { throw new Problem(400); }
      }
      ensure(body && !Array.isArray(body) && typeof body === "object" &&
        !("owner" in body || "sub" in body || "path" in body || "url" in body || "userId" in body));
      const { action } = body;
      const managed = ["aiRun","adminRead","adminSave","adminModels","adminTest","chatList","chatRead","chatDelete"].includes(action);
      ensure(managed || ["status","challenge","login","logout","part","pull","commit","revoke","browse","readPublic"].includes(action));
      const ip = req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown";
      if (action !== "logout") limit(ip, 100);
      if (action === "login" || action === "challenge") limit("login:" + ip, 16);
      if (action === "browse" || action === "readPublic") {
        limit("guest:"+ip,20);
        if (action === "readPublic") {
          limit("download:"+ip,10);
          const data = await lookup(store,body.key,false);
          ensure(data,404);
          return stream(res,data);
        }
        const cursor = body.cursor;
        if (cursor) ensure(typeof cursor.value==="string" && cursor.value.length<2048 &&
          cursor.mac===sign("page:"+cursor.value),400);
        const page = await store.list(cursor?.value);
        const rows = await Promise.all(page.blobs.map(file=>{
          ensure(/^public\/[a-zA-Z0-9_-]{22}$/.test(file.pathname),503);
          return lookup(store,file.pathname.slice(7),true);
        }));
        return reply({rows:rows.filter(Boolean),cursor:page.hasMore ?
          {value:page.cursor,mac:sign("page:"+page.cursor)} : null});
      }
      const ticket = cookie(req, sessionKey);
      if (ticket && action !== "logout") limit("ticket:" + ticket.id, 45);
      const record = ticket && await store.read(sessionPath(ticket.id));
      const session = readAccount(ticket,record);
      if (action === "status") {
        if (!session) return reply({client});
        if (body.binding !== undefined) ensure(body.binding === binding(ticket.id),401);
        const current = await refresh(ticket,record,session);
        if (!current) return reply({client});
        const expires = current.until || ticket.exp;
        if (expires > ticket.exp) res.setHeader("Set-Cookie",sessionCookie(ticket.id,expires));
        return reply({account:current.label,picture:current.picture,initials:current.initials,
          binding:binding(ticket.id),expires,renewable:!!current.until,...await management.status(current)});
      }
      if (action === "challenge") {
        ensure(!session, 409);
        const nonce = random();
        res.setHeader("Set-Cookie", issue(challengeKey, nonce, 300));
        return reply({nonce});
      }
      if (action === "login") {
        const challenge = cookie(req, challengeKey);
        ensure(challenge && !session && typeof body.credential === "string" && body.credential.length < 16000, 401);
        res.setHeader("Set-Cookie", issue(challengeKey, "", 0));
        let account;
        try { account = await verifyGoogle(body.credential, client, challenge.id, keys); }
        catch { throw new Problem(401); }
        // Reject a second redemption even if the original challenge cookie was copied.
        await store.write("used/" + hash(challenge.id), Buffer.from("1"), { ttlDays: 1, allowOverwrite: false });
        await reserve(store,account.owner,"login");
        const id = random();
        const until = Date.now()+sessionLifetime;
        await store.write(sessionPath(id), Buffer.from(JSON.stringify({...account,until})),
          {ttlDays:sessionTtlDays,allowOverwrite:false});
        res.setHeader("Set-Cookie", [issue(challengeKey, "", 0), sessionCookie(id,until)]);
        return reply({ ok: true });
      }
      ensure(ticket && body.binding === binding(ticket.id),401);
      if (action === "logout") {
        if (record) await store.remove([sessionPath(ticket.id)]);
        res.setHeader("Set-Cookie", [issue(sessionKey, "", 0), issue(challengeKey, "", 0)]);
        return reply({ ok: true });
      }
      ensure(session,401);
      const guard = async () => ensure(ticket.exp > Date.now() && await store.read(sessionPath(ticket.id)),401);
      if (managed) {
        limit("manage:"+session.owner,30);
        if(action==="aiRun" && body.kind==="chat" && body.progress===true) {
          // Preview only the filtered text supplied by chat, never raw events.
          const controller=new AbortController();
          const stop=()=>controller.abort();
          let timer;
          function progress(phase,delta) {
            if(controller.signal.aborted || res.destroyed || res.writableEnded) return;
            if(!res.headersSent) {
              res.setHeader("Content-Type","application/x-ndjson; charset=utf-8");
              timer=setInterval(()=>progress("ping"),12000);
              timer.unref?.();
            }
            res.write(JSON.stringify({phase,delta})+"\n");
          }
          res.once("close",stop);
          try {
            const data=await management.run(body,session,guard,{progress,signal:controller.signal});
            if(controller.signal.aborted || res.destroyed) return;
            // Preflight failures retain standard HTTP and JSON error semantics.
            if(!res.headersSent) return reply(data);
            return res.end(JSON.stringify({phase:"done",data})+"\n");
          } finally {
            clearInterval(timer);
            res.off("close",stop);
          }
        }
        return reply(await management.run(body,session,guard));
      }
      const root = "accounts/" + session.owner + "/";
      const library = root + "library";
      const part = i => root + "pending/" + i;
      if (action === "pull") {
        await reserve(store,session.owner,"pull");
        const value = await store.read(library);
        if (!value) return reply({ version: "", quizzes: [] });
        const {version,links,data} = snapshot(value.bytes);
        if (body.version === version) return reply({ unchanged:true });
        res.setHeader("X-PDC-Version",version);
        res.setHeader("X-PDC-Links",Buffer.from(JSON.stringify(pairs(links))).toString("base64"));
        return stream(res,data);
      }
      if (action === "revoke") {
        const old = await store.read(library);
        ensure(old,409);
        const {version,links,data} = snapshot(old.bytes);
        ensure(body.version === version && links.some(l=>l.key===body.key),409);
        return reply(await publish(store,library,session.owner,old,data,links.filter(l=>l.key!==body.key),guard));
      }
      if (action === "part") {
        ensure(Number.isInteger(body.index) && body.index >= 0 && body.index < 8 &&
          typeof body.data === "string" && body.data.length <= 4000000);
        const bytes = Buffer.from(body.data, "base64");
        ensure(bytes.length && bytes.length <= partSize, 413);
        await reserve(store,session.owner,"part",bytes.length);
        await store.write(part(body.index), bytes, { allowOverwrite: true, ttlDays: 1 });
        return reply({ok:true});
      }
      ensure(action === "commit" && Number.isInteger(body.count) && body.count >= 1 && body.count <= 8 &&
        typeof body.digest === "string" && /^[a-f0-9]{64}$/.test(body.digest));
      const inline = body.count === 1 && typeof body.data === "string";
      if (inline) ensure(body.data.length <= 4000000, 413);
      await reserve(store,session.owner,"commit",inline ? Buffer.byteLength(body.data,"base64") : 0);
      const old = await store.read(library);
      ensure(body.version === (old ? old.bytes.subarray(0,48).toString() : ""), 409);
      const buffers = inline ? [Buffer.from(body.data,"base64")] : [];
      for (let i = buffers.length; i < body.count; i++) {
        const item = await store.read(part(i));
        ensure(item, 409);
        buffers.push(item.bytes);
      }
      const data = Buffer.concat(buffers);
      ensure(hash(data) === body.digest, 409);
      let packed,rows;
      try {
        const input = JSON.parse(gunzipSync(data, {maxOutputLength: rawLimit}));
        rows = sanitize(input);
        const clean = JSON.stringify(rows);
        ensure(Buffer.byteLength(clean) <= rawLimit, 413);
        packed = gzipSync(clean, {level: 3});
      } catch (error) { throw new Problem(error.status || (error.code === "ERR_BUFFER_TOO_LARGE" ? 413 : 422)); }
      ensure(packed.length <= 8 * partSize, 413);
      const previous = old ? snapshot(old.bytes).links : [];
      const requested = body.publish ?? [];
      ensure(Array.isArray(requested) && new Set(requested).size === requested.length,400);
      ensure(requested.length <= 12,414);
      // A legacy client must refresh before writing to a library containing publications.
      ensure(!previous.length || Array.isArray(body.publish),409);
      const links = requested.map(id=>{
        const row = rows.find(q=>q.id===id);
        ensure(row && body.confirmPublic === true,400);
        return {id,key:previous.find(link=>link.id===id)?.key,title:row.title,count:row.questions.length,
          category:row.category,timeLimit:row.timeLimit};
      });
      return reply(await publish(store,library,session.owner,old,packed,links,guard));
    } catch (error) {
      if (res.headersSent) return res.destroy();
      res.statusCode = error instanceof Problem ? error.status : 503;
      return reply({error:res.statusCode});
    }
  };
}

module.exports = { createHandler, privateStore, verifyGoogle };
