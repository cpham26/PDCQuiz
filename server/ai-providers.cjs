"use strict";

// Routes are server constants. Neither an admin form nor an AI request supplies a URL.
const providers = Object.freeze([
  {id:"gemini", label:"Google Gemini", base:"https://generativelanguage.googleapis.com/v1beta", protocol:"GenerateContent", example:"gemini-4-carbon", vision:true},
  {id:"deepseek", label:"DeepSeek", base:"https://api.deepseek.com", protocol:"Chat Completions", example:"deepseek-flash", vision:true},
  {id:"openai", label:"OpenAI", base:"https://api.openai.com/v1", protocol:"Responses", example:"gpt-5-mini", vision:true},
  {id:"openai-chat", label:"OpenAI Chat", base:"https://api.openai.com/v1", protocol:"Chat Completions", example:"gpt-5-mini", vision:true},
  {id:"xingchi", label:"Xingchi", base:"https://api.xingchiapi.com/v1", protocol:"Responses", example:"gpt-6.1-sol", vision:false}
].map(Object.freeze));

const validModel = id => typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(id);
const limit = 1024 * 1024;
const streamLimit = 16 * limit;
const errorLimit = 32 * 1024;
function fail(code) {
  throw Object.assign(new Error(code), {code});
}
function resolve(provider, key) {
  const route = providers.find(p => p.id === provider);
  if (!route) fail("unsupported");
  if (typeof key !== "string" || !/^[!-~]{1,2048}$/.test(key)) fail("credentials");
  return route;
}

// An API key may be allowed to list models but not generate content. Use
// explicit policy codes only. Never expose the upstream message to the UI.
function forbidden(error) {
  const fields=[error?.code,error?.type,error?.error?.code,error?.error?.type,error?.error,error];
  for (const field of fields) {
    if(typeof field!=="string" || field.length>100) continue;
    switch(field.trim().toLowerCase()) {
      case "client_not_allowed": case "client_not_supported": case "unsupported_client": return "clientDenied";
      case "batch_processing_not_allowed": return "batchDenied";
      case "ip_not_allowed": case "ip_restricted": return "networkDenied";
      case "model_not_allowed": case "model_access_denied": return "modelDenied";
    }
  }
  const detail=[error?.error?.message,error?.message,error?.error,error]
    .filter(v=>typeof v==="string").map(v=>v.slice(0,1024)).join(" ");
  if (/\bclient_not_allowed\b|仅支持.{0,20}编程客户端|only (?:supports?|allows?) (?:the )?(?:latest )?(?:official )?(?:interactive )?(?:coding|programming) clients/i.test(detail)) return "clientDenied";
  return "accessDenied";
}

function issue(error,streamRequested) {
  // Consult only a short excerpt in memory. Return a fixed local code.
  const fields = [error,error?.code,error?.type,error?.param,error?.message];
  const detail = fields.filter(s=>typeof s==="string").map(s=>s.slice(0,1024)).join(" ")
    .toLowerCase().replace(/[_-]/g," ");
  if (/\bmodel (?:not found|not allowed|access denied|does not exist|is not available|not supported)\b/.test(detail)) return "model";
  if (/context (?:length|window)|(?:prompt|input|request|payload)(?: size)? too (?:long|large)|too many (?:input )?tokens|(?:input|prompt) token count exceeds/.test(detail)) return "context";
  if (/\b(?:images?|vision)\b/.test(detail) &&
      /unsupported|not support|doesn't support|only supported|not allowed|invalid (?:image|content type)|text only/.test(detail)) return "vision";
  if (streamRequested && /\bstream(?:ing)?\b/.test(detail) &&
      /unsupported|not support|doesn't support|not allowed|not permitted|unrecognized|unknown (?:parameter|argument)|must be false|must be set to false|not available|disabled/.test(detail)) return "streamUnsupported";
  if (/\bstream(?:ing)?\b.{0,35}(?:required|must be (?:set to )?true)/.test(detail)) return "streamRequired";
}

async function readBody(body,deadline,maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of body) {
    deadline.throwIfAborted();
    size += chunk.length;
    if (size > maxBytes) fail("upstream");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

const finalChannel = item => (item.phase == null || item.phase === "final_answer") &&
  (item.channel == null || item.channel === "final") && (item.role == null || item.role === "assistant");
const finalMessage = item => item?.type === "message" && item.role === "assistant" && finalChannel(item);

// The completed response is authoritative. Some gateways omit its output.
// onText is a server-only preview of unvalidated JSON. The caller must check
// its scope and contents before displaying anything. Never resolve early.
function responseEvents(onText) {
  const items = new Map(), indexes = new Map();
  let responseId, sequence, ordered = true, bytes = 0, preview;
  return event => {
    const {type,sequence_number:n} = event;
    if (event.error || event.response?.error ||
        ["response.failed","response.incomplete","response.cancelled","response.error","error"].includes(type)) {
      return {error:event.response?.error || event.error || event};
    }
    const id = event.response?.id ?? event.response_id;
    if (id != null) {
      if (responseId != null && responseId !== id) fail("upstream");
      responseId = id;
    }
    if (n != null) {
      if (!Number.isSafeInteger(n) || n < 0 || (sequence == null ? n > 1 : n !== sequence+1)) ordered = false;
      sequence = n;
    }
    if (type === "response.completed") {
      const result = event.response ?? event;
      if (result.incomplete_details || (result.status && result.status !== "completed")) fail("upstream");
      if (result.output_text || (result.output != null && (!Array.isArray(result.output) || result.output.length))) return result;
      const answers = [...items.values()].filter(item=>!item.ignore && item.text != null);
      if (answers.length !== 1 || (!answers[0].done && !ordered)) fail("upstream");
      return {status:"completed",output_text:answers[0].text};
    }

    const metadata = type === "response.output_item.added" || type === "response.output_item.done";
    const content = type === "response.content_part.added";
    if (!metadata && !content && type !== "response.output_text.delta" && type !== "response.output_text.done") return;
    const itemId = event.item?.id ?? event.item_id;
    const index = event.output_index ?? indexes.get(itemId) ?? itemId ?? 0;
    if (itemId != null) {
      if (indexes.has(itemId) && indexes.get(itemId) !== index) fail("upstream");
      indexes.set(itemId,index);
    }
    const item = items.get(index) || {};
    if (item.id != null && itemId != null && item.id !== itemId) fail("upstream");
    item.id ??= itemId;
    items.set(index,item);
    if (items.size > 128) fail("upstream");
    if (!finalChannel(event) || (event.item && !finalMessage(event.item))) item.ignore = true;
    if (metadata) {
      if (!event.item) item.ignore = true;
      if (item.ignore) return;
      if (type === "response.output_item.done") {
        if (event.item.status && event.item.status !== "completed") fail("upstream");
        item.closed = true;
      } else if (preview || item.text != null || item.closed || (event.item.status && event.item.status !== "in_progress")) {
        onText = undefined; // multiple possible answers or late metadata
      } else {
        preview = item;
      }
      return;
    }
    if (content) {
      if (event.part?.type !== "output_text" || !finalChannel(event.part)) item.ignore = true;
      if (item === preview && (event.content_index ?? 0) !== 0) onText = undefined;
      return;
    }
    if (item.ignore) return;
    if (item.closed) fail("upstream");
    const part = event.content_index ?? 0;
    if (item.done || (item.part != null && item.part !== part)) fail("upstream");
    item.part = part;
    item.done = type === "response.output_text.done";
    if (!item.done && n == null) ordered = false;
    const text = item.done ? event.text : event.delta;
    if (typeof text !== "string") fail("upstream");
    if (item.done) bytes -= Buffer.byteLength(item.text || "");
    bytes += Buffer.byteLength(text);
    if (bytes > limit) fail("upstream");
    item.text = item.done ? text : (item.text || "") + text;
    if (onText) {
      // Once the preview is ambiguous, only the final response may be used.
      if (!ordered || item !== preview || part !== 0 || typeof item.id !== "string" ||
          !item.id || event.item_id !== item.id || !Number.isSafeInteger(index) || index < 0) onText = undefined;
      else if (!item.done && text) onText(text);
    }
  };
}

async function readEvents(body,deadline,onText) {
  const consume = responseEvents(onText);
  const decoder = new TextDecoder("utf-8",{fatal:true});
  const reader = body.getReader();
  const cancel = () => { reader.cancel().catch(()=>{}); };
  let size = 0, line = "", name = "", data = "";
  function parseLine(value) {
    if (value.startsWith("event:")) name = value.slice(6).trim();
    if (value.startsWith("data:")) data += value.slice(5) + "\n";
    if (data.length > limit) fail("upstream");
    if (value) return;
    const type = name, payload = data.trim();
    name = data = "";
    if (!payload || type === "ping" || type === "heartbeat" || payload === "ping" || payload === "heartbeat") return;
    if (payload === "[DONE]") fail("upstream"); // no response.completed
    const event = JSON.parse(payload);
    if (type && type !== "message" && event.type && type !== event.type) fail("upstream");
    event.type ??= type;
    deadline.throwIfAborted();
    return consume(event);
  }
  deadline.addEventListener("abort",cancel,{once:true});
  try {
    for (;;) {
      const {value,done} = await reader.read();
      deadline.throwIfAborted();
      // Bound the full stream, but discard reasoning and heartbeats as they
      // arrive so their cumulative size does not consume the answer budget.
      size += value?.length || 0;
      if (size > streamLimit) fail("upstream");
      const chunk = decoder.decode(value,{stream:!done}) + (done ? "\n\n" : "");
      let start = 0;
      for (let end; (end = chunk.indexOf("\n",start)) !== -1; start = end+1) {
        line += chunk.slice(start,end);
        if (line.length > limit) fail("upstream");
        const result = parseLine(line.endsWith("\r") ? line.slice(0,-1) : line);
        if (result) return result;
        line = "";
      }
      line += chunk.slice(start);
      if (done || line.length > limit) fail("upstream");
    }
  } finally {
    deadline.removeEventListener("abort",cancel);
    cancel(); // a gateway may keep the connection open after completion
    reader.releaseLock();
  }
}

// Never relay an upstream error body or exception. It may contain authentication
// headers, a request excerpt, or HTML from an intermediate gateway.
async function request(route, path, key, body, signal, fetcher, onResponse, onText) {
  const timeout = AbortSignal.timeout(body ? 210000 : 10000);
  const deadline = signal ? AbortSignal.any([signal,timeout]) : timeout;
  const headers = route.id === "gemini" ? {"x-goog-api-key":key} : {Authorization:"Bearer " + key};
  const options = {headers, signal:deadline, cache:"no-store", redirect:"error", credentials:"omit", method:"GET"};
  if (body) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(body);
  }
  let res, data, problem;
  try {
    deadline.throwIfAborted();
    res = await fetcher(route.base + path, options);
    deadline.throwIfAborted();
    const length = Number(res.headers.get("content-length"));
    const stream = route.protocol === "Responses" && res.headers.get("content-type")?.toLowerCase().startsWith("text/event-stream");
    if (!res.redirected && (res.status===403 || (body && [400,404,422].includes(res.status))) && length <= errorLimit) {
      try {
        const raw = await readBody(res.body,deadline,errorLimit);
        let error;
        try { error = JSON.parse(raw); } catch { error = raw; }
        problem = res.status===403 ? forbidden(error) : issue(error?.error ?? error,body.stream);
      } catch { deadline.throwIfAborted(); } // retain the HTTP status for unreadable errors
    } else if (!res.ok || res.redirected || length > (stream ? streamLimit : limit)) {
      res.body?.cancel().catch(()=>{});
    } else {
      onResponse?.();
      deadline.throwIfAborted();
      data = stream ? await readEvents(res.body,deadline,onText) : JSON.parse(await readBody(res.body,deadline,limit));
      deadline.throwIfAborted();
    }
  } catch {
    fail(deadline.aborted ? "timeout" : "upstream");
  }
  if (res.status===401) fail("unauthorized");
  if (res.status===403) fail(problem || "accessDenied");
  if ([402,429].includes(res.status)) fail("quota");
  if ([408,504].includes(res.status)) fail("timeout");
  if (body && res.status === 413) fail("context");
  if (problem) fail(problem);
  if (res.status===404) fail("notFound");
  if ([400,422].includes(res.status)) fail(body ? "invalidRequest" : "unsupported");
  if (!res.ok || !data || data.error) fail((body && issue(data?.error,body.stream)) || "upstream");
  return data;
}

async function listModels({provider,key,signal},fetcher=globalThis.fetch) {
  const route = resolve(provider,key);
  const gemini = provider === "gemini";
  const data = await request(route,gemini ? "/models?pageSize=1000" : "/models",key,null,signal,fetcher);
  const rows = gemini ? data.models : data.data;
  if (!Array.isArray(rows)) fail("unsupported");
  const ids = new Set();
  for (const row of rows) {
    if (gemini && row?.supportedGenerationMethods && !row.supportedGenerationMethods.includes?.("generateContent")) continue;
    const id = gemini ? row?.name?.replace?.(/^models\//,"") : row?.id;
    if (validModel(id) && !id.includes(key)) ids.add(id);
    if (ids.size === 500) break;
  }
  if (!ids.size) fail("unsupported");
  return [...ids].sort();
}

function payloadParts(parts,route,model,visionEnabled) {
  if (!Array.isArray(parts) || !parts.length) fail("unsupported");
  const vision = route.id === "xingchi" ? visionEnabled === true : route.vision;
  return parts.map(part => {
    const responses = route.protocol === "Responses";
    if (typeof part?.text === "string") {
      if (route.id === "gemini") return {text:part.text};
      return {type:responses ? "input_text" : "text",text:part.text};
    }
    if (!vision || (route.id === "deepseek" && model !== "deepseek-flash")) fail("vision");
    const {mimeType,data} = part?.inlineData || {};
    if (!/^image\/(?:jpeg|png|webp|gif)$/.test(mimeType) || typeof data !== "string" ||
        !/^[a-zA-Z0-9+/]+=*$/.test(data)) fail("vision");
    if (route.id === "gemini") return {inlineData:{mimeType,data}};
    const url = "data:" + mimeType + ";base64," + data;
    return responses ? {type:"input_image",image_url:url} : {type:"image_url",image_url:{url}};
  });
}

async function generate({provider,model,key,parts,system,maxTokens=4096,temperature,signal,visionEnabled,onResponse,onText},fetcher=globalThis.fetch) {
  const route = resolve(provider,key);
  if (!validModel(model)) fail("model");
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 65536) fail("unsupported");
  const content = payloadParts(parts,route,model,visionEnabled);
  const temp = Number.isFinite(temperature) && temperature >= 0 && temperature <= 2 ? {temperature} : {};
  let text;
  if (provider === "gemini") {
    const result = await request(route,"/models/" + model + ":generateContent",key,{
      ...(system?{systemInstruction:{parts:[{text:system}]}}:{}),
      contents:[{role:"user",parts:content}], generationConfig:{maxOutputTokens:maxTokens,...temp}
    },signal,fetcher,onResponse);
    const first = result.candidates?.[0];
    if (first?.finishReason && first.finishReason !== "STOP") fail("upstream");
    const output = first?.content?.parts;
    if (Array.isArray(output)) text = output.filter(p=>!p?.thought && typeof p?.text === "string").map(p=>p.text).join("");
  } else if (route.protocol === "Responses") {
    const preview = typeof onText === "function" ? onText : undefined;
    const result = await request(route,"/responses",key,{
      model,...(system?{instructions:system}:{}),input:[{role:"user",content}],store:false,max_output_tokens:maxTokens,
      ...(preview ? {stream:true} : {})
    },signal,fetcher,onResponse,preview);
    if (!finalChannel(result) || result.incomplete_details || (result.status && result.status !== "completed")) fail("upstream");
    text = result.output_text;
    if (Array.isArray(result.output) && result.output.length) {
      const messages = result.output.filter(finalMessage);
      if (messages.some(row=>row.status && row.status !== "completed")) fail("upstream");
      text = messages
        .flatMap(row=>row.content).filter(p=>p?.type === "output_text" && finalChannel(p) && typeof p.text === "string").map(p=>p.text).join("\n");
    }
  } else {
    const options = provider === "deepseek" ? {max_tokens:maxTokens,thinking:{type:"disabled"},...temp}
      : {max_completion_tokens:maxTokens,store:false};
    const result = await request(route,"/chat/completions",key,{
      model,messages:[...(system?[{role:"system",content:system}]:[]),{role:"user",content}],...options
    },signal,fetcher,onResponse);
    const first = result.choices?.[0];
    if (first?.finish_reason && first.finish_reason !== "stop") fail("upstream");
    text = first?.message?.content;
  }
  if (typeof text !== "string" || Buffer.byteLength(text) > limit || !text.trim() || text.includes(key)) fail("upstream");
  return text.trim();
}

module.exports = {providers, listModels, generate};
