"use strict";

const { randomBytes, createHash, createHmac, timingSafeEqual } = require("node:crypto");
const { gzipSync, gunzipSync } = require("node:zlib");
const sanitize = require("../src/sync-schema.js");
const issuer = ["https://accounts.google.com", "accounts.google.com"];
const random = () => randomBytes(24).toString("hex");
const hash = value => createHash("sha256").update(value).digest("hex");
const partSize = 3000000;
const rawLimit = 80000000;
const sessionKey = "__Host-pdc-session";
const challengeKey = "__Host-pdc-login";
const sessionSeconds = 7200;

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
  return { owner: hash("google:" + payload.sub),
    label: payload.email_verified === true && typeof payload.email === "string" ? payload.email.slice(0, 254) : "Google" };
}

function privateStore(blob) {
  return {
    async read(path) {
      const result = await blob.get(path, { access: "private", useCache: false });
      if (!result) return null;
      ensure(result.statusCode === 200 && result.blob.etag, 503);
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

function createHandler(env, store, keys) {
  const limit = limiter();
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
  function issue(key, id, seconds) {
    const exp = Date.now() + seconds * 1000;
    const value = seconds ? id + "." + exp + "." + sign(key + id + exp) : "";
    return key + "=" + value + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + seconds;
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
      ensure(["status","challenge","login","logout","part","pull","commit"].includes(action));
      const ip = req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown";
      if (action !== "logout") limit(ip, 100);
      if (action === "login" || action === "challenge") limit("login:" + ip, 16);
      const ticket = cookie(req, sessionKey);
      const sessionPath = id => "sessions/" + hash(id);
      const binding = id => hash("tab:" + id);
      if (ticket && action !== "logout") limit("ticket:" + ticket.id, 45);
      const record = ticket && await store.read(sessionPath(ticket.id));
      const session = record && JSON.parse(record.bytes);
      if (session) ensure(/^[a-f0-9]{64}$/.test(session.owner), 401);
      if (action === "status") {
        return reply(session ? { account: session.label, binding: binding(ticket.id), expires: ticket.exp } : { client });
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
        await store.write(sessionPath(id), Buffer.from(JSON.stringify(account)), { ttlDays: 1 });
        res.setHeader("Set-Cookie", [issue(challengeKey, "", 0), issue(sessionKey, id, sessionSeconds)]);
        return reply({ ok: true });
      }
      ensure(session && body.binding === binding(ticket.id), 401);
      if (action === "logout") {
        await store.remove([sessionPath(ticket.id)]);
        res.setHeader("Set-Cookie", [issue(sessionKey, "", 0), issue(challengeKey, "", 0)]);
        return reply({ ok: true });
      }
      const root = "accounts/" + session.owner + "/";
      const library = root + "library";
      const part = i => root + "pending/" + i;
      if (action === "pull") {
        await reserve(store,session.owner,"pull");
        const value = await store.read(library);
        if (!value) return reply({ version: "", quizzes: [] });
        const version = value.bytes.subarray(0,48).toString();
        ensure(/^[a-f0-9]{48}$/.test(version), 503);
        if (body.version === version) return reply({ unchanged: true });
        res.setHeader("Content-Type", "application/octet-stream");
        res.setHeader("X-PDC-Version", version);
        const data = value.bytes.subarray(48);
        for (let pos = 0; pos < data.length; pos += 65536) res.write(data.subarray(pos, pos + 65536));
        return res.end();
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
      let packed;
      try {
        const input = JSON.parse(gunzipSync(data, {maxOutputLength: rawLimit}));
        const clean = JSON.stringify(sanitize(input));
        ensure(Buffer.byteLength(clean) <= rawLimit, 413);
        packed = gzipSync(clean, {level: 3});
      } catch (error) { throw new Problem(error.status || (error.code === "ERR_BUFFER_TOO_LARGE" ? 413 : 422)); }
      ensure(packed.length <= 8 * partSize, 413);
      // Re-check revocation after assembling an upload. Conditional replace is the commit point.
      ensure(ticket.exp > Date.now() && await store.read(sessionPath(ticket.id)), 401);
      const version = random();
      await store.write(library, Buffer.concat([Buffer.from(version), packed]),
        old ? { allowOverwrite: true, ifMatch: old.etag } : { allowOverwrite: false });
      // Staging slots expire independently. Do not delete slots belonging to a concurrent writer.
      return reply({version});
    } catch (error) {
      if (res.headersSent) return res.destroy();
      res.statusCode = error instanceof Problem ? error.status : 503;
      return reply({error:res.statusCode});
    }
  };
}

module.exports = { createHandler, privateStore, verifyGoogle };
