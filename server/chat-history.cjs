"use strict";
const {randomUUID,hkdfSync}=require("node:crypto");
const {gzipSync,gunzipSync}=require("node:zlib");

// One private snapshot per account. A conditional replacement also protects an
// empty archive from a stale writer after its last conversation was removed.
const maxBytes=2000000, maxChats=50, maxTurns=60;
const ref=row=>({id:row.id,version:row.version});
const summary=row=>({...ref(row),title:row.turns[0].question.slice(0,100),updated:row.updated,count:row.turns.length});

async function openHistory(store,secret,session,ensure,guard) {
  const path="accounts/"+session.owner+"/conversations";
  const key=new Uint8Array(hkdfSync("sha256",secret,session.owner,"PDC Quiz/chat/v1",32));
  const record=await store.read(path);
  const {compactDecrypt,CompactEncrypt}=await import("jose");
  let rows=[];
  if(record) {
    ensure(record.etag,503);
    const {plaintext}=await compactDecrypt(record.bytes.toString("utf8"),key,
      {keyManagementAlgorithms:["dir"],contentEncryptionAlgorithms:["A256GCM"]});
    rows=JSON.parse(gunzipSync(plaintext,{maxOutputLength:maxBytes}));
    ensure(Array.isArray(rows),503);
  }
  async function write(next,signal) {
    const bytes=Buffer.from(JSON.stringify(next));
    ensure(bytes.length<=maxBytes,413);
    const data=await new CompactEncrypt(gzipSync(bytes,{level:3}))
      .setProtectedHeader({alg:"dir",enc:"A256GCM"}).encrypt(key);
    await guard();
    signal?.throwIfAborted();
    await store.write(path,Buffer.from(data),record?{allowOverwrite:true,ifMatch:record.etag}:{allowOverwrite:false});
  }
  function find(target) {
    ensure(typeof target?.id==="string" && typeof target.version==="string");
    const row=rows.find(item=>item.id===target.id);
    ensure(row && row.version===target.version,409);
    return row;
  }
  return {
    async manage(action,target) {
      if(action==="chatList") return {chats:rows.map(summary)};
      const current=find(target);
      if(action==="chatRead") return {thread:ref(current),turns:current.turns};
      ensure(action==="chatDelete");
      const next=rows.filter(row=>row!==current);
      await write(next);
      return {chats:next.map(summary)};
    },
    // Check stale references before spending a provider request. Only the
    // final validated exchange is persisted, never files or intermediate notes.
    prepare(target) {
      const current=target===true?null:find(target);
      ensure(current?current.turns.length<maxTurns:rows.length<maxChats,413);
      return async (question,answer,signal)=>{
        const turns=[...(current?.turns||[]),{question,answer}];
        const next={id:current?.id||randomUUID(),version:randomUUID(),updated:Date.now(),turns};
        await write([next,...rows.filter(row=>row!==current)],signal);
        return ref(next);
      };
    }
  };
}

module.exports={openHistory};
