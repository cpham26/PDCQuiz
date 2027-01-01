"use strict";
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");

// Same subject, independent sessions. No account data or browser profile is reused.
async function checkHistory({login,open,post,events,records,blob,admin}) {
  const subject=randomUUID();
  const first=await login("one@example.invalid",true,subject);
  const second=await login("one@example.invalid",true,subject);
  const other=await login("two@example.invalid");
  const list=async session=>(await session.call("chatList")).data.chats;
  const read=(session,thread)=>session.call("chatRead",{thread});
  const revision=first.data.shared.revision,base=events.length;
  const send=(session,thread,question)=>session.call("aiRun",{kind:"chat",revision,thread,conversation:{question}});
  for(const action of ["chatList","chatRead","chatDelete","aiRun"]) assert.equal((await post({action})).status,401);
  const page=await open(first,390,844);
  await page.waitForFunction(()=>!!QuizCloud.shared);
  await page.click("#btn-palette-toggle");
  await page.click("#help-open");
  const question="Dịch giúp <b>đoạn văn</b> này";
  await page.setInputFiles("#help-input",{name:"private.md",mimeType:"text/markdown",buffer:Buffer.from("ONLY_IN_ATTACHMENT")});
  await page.waitForSelector("#help-files summary");
  await page.fill("#help-question",question);
  await page.click("#help-send");
  await page.waitForSelector(".help-copy");
  const chats=await list(second);
  assert.equal(chats.length,1);
  const [row]=chats;
  assert.equal(row.title,question);
  assert.equal(row.count,1);
  assert(!("turns" in row));
  const original=(await read(second,row)).data;
  assert.equal(original.turns[0].question,question);
  assert(!/private\.md|ONLY_IN_ATTACHMENT/.test(JSON.stringify(original)));
  assert(!JSON.stringify(events.at(-1)).includes("private.md"));
  assert(![...records.values()].some(r=>r.bytes.includes(question)));
  assert(!(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).includes(question));
  assert.deepEqual(await list(other),[]);
  for(const outsider of [other,admin]) {
    assert.equal((await read(outsider,row)).status,409);
    assert.equal((await outsider.call("chatDelete",{thread:row})).status,409);
  }
  assert.equal((await send(other,row,"Khác tài khoản")).data.failure,"historyChanged");
  assert.equal((await first.call("chatList",{owner:"other"})).status,400);
  assert.equal(events.length,base+1);
  await page.click("#help-new");
  assert.equal(await page.locator("#help-files summary,.help-copy,.help-user").count(),0);
  await page.check("#help-temporary");
  await page.fill("#help-question","Bản tạm");
  await page.click("#help-send");
  await page.waitForSelector(".help-copy");
  assert.deepEqual(await list(first),chats);
  assert.deepEqual(JSON.parse(events.at(-1).input[0].content[0].text).previous,[]);
  await page.reload();
  await page.waitForFunction(()=>!!QuizCloud.shared);
  await page.click("#btn-palette-toggle");
  await page.click("#help-open");
  await page.click("#help-history");
  await page.waitForSelector(".thread-open");
  await page.fill("#help-filter","thu khong thay");
  assert.equal(await page.locator(".thread-open").count(),0);
  await page.fill("#help-filter","dich giup");
  await page.evaluate(()=>{
    document.querySelector(".thread-open").click();
    document.getElementById("help-minimize").click();
  });
  await page.locator(".help-copy").waitFor({state:"attached"});
  await page.click("#help-resume");
  await page.waitForSelector(".help-copy");
  assert.equal(await page.textContent(".help-user"),question);
  assert.equal(await page.locator("#help-messages b,#help-files summary").count(),0);
  await page.fill("#help-question","Rút gọn câu vừa rồi");
  await page.click("#help-send");
  await page.locator(".help-copy").nth(1).waitFor();
  const next=(await list(second))[0];
  assert.equal(next.id,row.id);
  assert.notEqual(next.version,row.version);
  assert.equal(next.count,2);
  const follow=JSON.parse(events.at(-1).input[0].content[0].text);
  assert.deepEqual(follow.previous,original.turns);
  assert.deepEqual(follow.documents,[]);
  assert.equal((await second.call("chatDelete",{thread:row})).status,409);
  assert.equal((await send(second,row,"Cũ")).data.failure,"historyChanged");
  await page.click("#help-history");
  await page.click(".thread-delete");
  await page.waitForFunction(()=>document.querySelector("#help-archive-status").textContent.includes("Chưa có"));
  await page.click("#help-history");
  assert.equal(await page.locator(".help-user,.help-copy").count(),0);
  assert.deepEqual(await list(second),[]);
  assert.equal((await send(second,next,"Đã xóa")).data.failure,"historyChanged");
  assert.equal(events.length,base+3);

  // A failed archive write must not consume a second model request or lose the reply.
  const write=blob.write;
  blob.write=(path,...args)=>path.endsWith("/conversations")?Promise.reject(Error("storage")):write(path,...args);
  try {
    await page.fill("#help-question","Giữ phần trả lời khi lỗi lưu");
    await page.click("#help-send");
    await page.waitForSelector(".help-copy");
    assert.match(await page.textContent("#help-status"),/Chưa xác nhận lưu/);
    assert(await page.isChecked("#help-temporary"));
    assert.equal(events.length,base+4);
    assert.deepEqual(await list(second),[]);
  } finally {blob.write=write;}
  await page.close();
  console.log("Conversation history OK · private, temporary, restore, delete, stale tabs and failed saves");
}
module.exports={checkHistory};
