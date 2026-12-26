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
function fail(code) {
  throw Object.assign(new Error(code), {code});
}
function resolve(provider, key) {
  const route = providers.find(p => p.id === provider);
  if (!route) fail("unsupported");
  if (typeof key !== "string" || !/^[!-~]{1,2048}$/.test(key)) fail("credentials");
  return route;
}

// Never relay an upstream error body or exception. It may contain authentication
// headers, a request excerpt, or HTML from an intermediate gateway.
async function request(route, path, key, body, signal, fetcher) {
  const timeout = AbortSignal.timeout(body ? 45000 : 10000);
  const deadline = signal ? AbortSignal.any([signal,timeout]) : timeout;
  const headers = route.id === "gemini" ? {"x-goog-api-key":key} : {Authorization:"Bearer " + key};
  const options = {headers, signal:deadline, cache:"no-store", redirect:"error", credentials:"omit", method:"GET"};
  if (body) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(body);
  }
  let res, data;
  try {
    deadline.throwIfAborted();
    res = await fetcher(route.base + path, options);
    if (!res.ok || res.redirected || Number(res.headers.get("content-length")) > limit) {
      await res.body?.cancel();
    } else {
      let size = 0;
      const chunks = [];
      for await (const chunk of res.body) {
        deadline.throwIfAborted();
        size += chunk.length;
        if (size > limit) fail("upstream");
        chunks.push(chunk);
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      if (res.headers.get("content-type")?.startsWith("text/event-stream") && route.protocol === "Responses") {
        // Some gateways always stream. Accept only a complete final response,
        // never partial quiz text, tool output or reasoning deltas.
        for (const line of raw.split(/\r?\n/)) {
          if (!line.startsWith("data:")) continue;
          const value = line.slice(5).trim();
          if (!value || value === "[DONE]") continue;
          const event = JSON.parse(value);
          if (event.type === "response.completed") data = event.response;
          if (["response.failed","response.incomplete","error"].includes(event.type)) fail("upstream");
        }
      } else data = JSON.parse(raw);
    }
  } catch {
    fail(deadline.aborted ? "timeout" : "upstream");
  }
  if ([401,403].includes(res.status)) fail("credentials");
  if ([402,429].includes(res.status)) fail("quota");
  if ([408,504].includes(res.status)) fail("timeout");
  if ([400,404,422].includes(res.status)) fail(body ? "model" : "unsupported");
  if (!res.ok || !data || data.error) fail("upstream");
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

function payloadParts(parts,route,model) {
  if (!Array.isArray(parts) || !parts.length) fail("unsupported");
  return parts.map(part => {
    const responses = route.protocol === "Responses";
    if (typeof part?.text === "string") {
      if (route.id === "gemini") return {text:part.text};
      return {type:responses ? "input_text" : "text",text:part.text};
    }
    if (!route.vision || (route.id === "deepseek" && model !== "deepseek-flash")) fail("vision");
    const {mimeType,data} = part?.inlineData || {};
    if (!/^image\/(?:jpeg|png|webp|gif)$/.test(mimeType) || typeof data !== "string" ||
        !/^[a-zA-Z0-9+/]+=*$/.test(data)) fail("vision");
    if (route.id === "gemini") return {inlineData:{mimeType,data}};
    const url = "data:" + mimeType + ";base64," + data;
    return responses ? {type:"input_image",image_url:url} : {type:"image_url",image_url:{url}};
  });
}

async function generate({provider,model,key,parts,system,maxTokens=4096,temperature,signal},fetcher=globalThis.fetch) {
  const route = resolve(provider,key);
  if (!validModel(model)) fail("model");
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 65536) fail("unsupported");
  const content = payloadParts(parts,route,model);
  const temp = Number.isFinite(temperature) && temperature >= 0 && temperature <= 2 ? {temperature} : {};
  let text;
  if (provider === "gemini") {
    const result = await request(route,"/models/" + model + ":generateContent",key,{
      ...(system?{systemInstruction:{parts:[{text:system}]}}:{}),
      contents:[{role:"user",parts:content}], generationConfig:{maxOutputTokens:maxTokens,...temp}
    },signal,fetcher);
    const first = result.candidates?.[0];
    if (first?.finishReason && first.finishReason !== "STOP") fail("upstream");
    const output = first?.content?.parts;
    if (Array.isArray(output)) text = output.filter(p=>!p?.thought && typeof p?.text === "string").map(p=>p.text).join("");
  } else if (route.protocol === "Responses") {
    const result = await request(route,"/responses",key,{
      model,...(system?{instructions:system}:{}),input:[{role:"user",content}],store:false,max_output_tokens:maxTokens
    },signal,fetcher);
    if (result.status && result.status !== "completed") fail("upstream");
    text = result.output_text;
    if (Array.isArray(result.output)) {
      text = result.output.filter(row=>row?.type === "message" && row.role === "assistant")
        .flatMap(row=>row.content).filter(p=>p?.type === "output_text" && typeof p.text === "string").map(p=>p.text).join("\n");
    }
  } else {
    const options = provider === "deepseek" ? {max_tokens:maxTokens,thinking:{type:"disabled"},...temp}
      : {max_completion_tokens:maxTokens,store:false};
    const result = await request(route,"/chat/completions",key,{
      model,messages:[...(system?[{role:"system",content:system}]:[]),{role:"user",content}],...options
    },signal,fetcher);
    const first = result.choices?.[0];
    if (first?.finish_reason && first.finish_reason !== "stop") fail("upstream");
    text = first?.message?.content;
  }
  if (typeof text !== "string" || !text.trim() || text.includes(key)) fail("upstream");
  return text.trim();
}

module.exports = {providers, listModels, generate};
