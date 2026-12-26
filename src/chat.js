const PdcChat = (() => {
  const el = id => document.getElementById("help-"+id);
  const files=[],turns=[];
  let active, revision, binding, minimized=false, requests=0;
  function status(message) { el("status").textContent=message; }
  function button(label,fn) {
    const btn=document.createElement("button");
    btn.type="button";btn.className="btn btn-secondary";btn.textContent=label;btn.onclick=fn;
    return btn;
  }
  function line(text,user=false,copy=false,temporary=false) {
    const box=document.createElement("div"),p=document.createElement("p"),log=el("messages");
    p.className=user?"help-user":"help-reply";
    if(temporary) {
      box.className="help-preview";
      box.setAttribute("aria-hidden","true");
    }
    p.textContent=text;box.append(p);
    if(copy) {
      const btn=button("Sao chép",async()=>{
        try {await navigator.clipboard.writeText(text);btn.textContent="Đã chép";}
        catch {status("Hãy chọn phần trả lời và sao chép thủ công.");}
      });
      btn.className="help-copy";box.append(btn);
    }
    log.append(box);
    while(log.childElementCount>60) log.firstElementChild.remove();
    log.scrollTop=Math.min(box.offsetTop,log.scrollHeight);
    return box;
  }

  function context() {
    const history=[];
    let left=12000;
    for(const pair of turns.slice(-6).reverse()) {
      const n=pair.question.length+pair.answer.length;
      if(n>left) {
        if(!history.length && left>pair.question.length)
          history.push({question:pair.question,answer:pair.answer.slice(0,left-pair.question.length)});
        break;
      }
      history.unshift(pair);left-=n;
    }
    return history;
  }
  function fit() {
    if(!el("chat").open) return;
    const input=el("question");
    input.style.height="auto";
    input.style.height=Math.min(input.scrollHeight,128)+"px";
  }
  function describeMode() {
    const ai=QuizCloud.shared;
    el("mode").textContent=ai
      ?ai.label+" nhận câu hỏi, tối đa 6 lượt gần nhất và tệp đã chọn. Thu nhỏ để giữ chat, đóng để xóa."+
        (requests?" Đã gửi "+requests+" lượt chat trong tab này.":"")
      :(QuizCloud.signedIn?"AI đang tắt.":"Đăng nhập để chat và gửi tệp khi AI đã bật.")+" Hướng dẫn có sẵn dùng miễn phí.";
  }
  function mode() {
    const ai=QuizCloud.shared;
    revision=ai?.revision;
    el("label").textContent=ai?ai.label+" · "+(ai.perUser?ai.perUser+" lượt/ngày":"Không giới hạn mỗi người"):"Hướng dẫn nhanh";
    describeMode();
    el("input").accept=PdcFiles.accept(ai?.vision || ai?.trialImages);
    el("attach").title=ai?"Đính kèm tối đa 4 tệp · "+el("input").accept:"Cần đăng nhập và bật AI để gửi tệp";
    el("question").placeholder=ai?"Hỏi về đề hoặc cách dùng web…":"Tìm hướng dẫn PDC Quiz…";
  }
  function fileTitle(file) {
    if(file.inlineData) return file.name;
    return file.name+(file.index<0?" · Toàn bộ chữ":" · Phần "+(file.index+1)+"/"+file.chunks.length);
  }
  function renderFiles() {
    const list=el("files");
    el("followup").hidden=!files.length || !turns.length;
    if(el("followup").hidden) el("skip").checked=false;
    el("skip").disabled=!!active;
    list.replaceChildren();
    files.forEach((file,index)=>{
      const row=document.createElement("div"),preview=document.createElement("details"),title=document.createElement("summary");
      title.textContent=file.name;
      preview.append(title);
      if(file.inlineData) {
        const img=document.createElement("img");
        img.alt="Ảnh sẽ gửi";img.src="data:image/jpeg;base64,"+file.inlineData.data;preview.append(img);
      } else {
        const text=document.createElement("pre");
        const update=()=>{
          const value=PdcFiles.selected(file);
          title.textContent=file.name+" · "+value.length.toLocaleString("vi-VN")+" ký tự"+
            (file.empty?" · "+file.empty+" trang không có chữ":"");
          if(preview.open) {
            text.textContent=value.length<=64000?value:
              value.slice(0,32000)+"\n\n… Xem trước đầu và cuối tệp. Chọn từng phần để xem chi tiết. …\n\n"+value.slice(-32000);
          } else text.textContent="";
        };
        preview.ontoggle=update;update();preview.append(text);
        if(file.chunks.length>1) {
          const parts=document.createElement("select");
          parts.setAttribute("aria-label","Phần sẽ gửi của "+file.name);
          parts.add(new Option("Toàn bộ","-1"));
          file.chunks.forEach((_,i)=>parts.add(new Option("Phần "+(i+1)+"/"+file.chunks.length,String(i))));
          parts.value=String(file.index);parts.disabled=!!active;
          parts.onchange=()=>{file.index=Number(parts.value);el("skip").checked=false;update();text.scrollTop=0;describe();};
          row.append(parts);
        }
      }
      const remove=button("×",()=>{files.splice(index,1);renderFiles();describe();});
      remove.setAttribute("aria-label","Gỡ "+file.name);remove.disabled=!!active;
      row.prepend(preview);row.append(remove);list.append(row);
    });
  }
  function describe() {
    if(!files.length) return status("");
    if(el("skip").checked) return status("Chỉ gửi câu hỏi và lịch sử gần nhất. Bỏ chọn để đọc lại tệp.");
    const selected=files.filter(f=>!f.inlineData);
    const omitted=selected.reduce((n,f)=>n+f.empty,0);
    const hasTrial=QuizCloud.shared?.trialImages && files.some(f=>f.inlineData);
    const count=PdcFiles.plan(files).length;
    const words=selected.reduce((n,f)=>n+PdcFiles.selected(f).length,0);
    const info=[words?words.toLocaleString("vi-VN")+" ký tự":"",count===1?"1 lượt AI":count+" phần + 1 lượt tổng hợp"];
    if(omitted) info.push(omitted+" trang PDF không có lớp chữ");
    if(hasTrial) info.push("Chưa xác nhận mô hình nhận ảnh");
    status(info.filter(Boolean).join(" · ")+". Bấm tên tệp để xem trước.");
  }
  function resumeLabel() {
    el("resume").querySelector("span").textContent=active?(active.draft?"Đang trả lời…":"Đang đọc tệp…"):"Tiếp tục chat";
  }
  function busy(job) {
    clearInterval(active?.timer);
    el("elapsed").textContent="";
    active=job;
    resumeLabel();
    el("question").readOnly=!!job;
    el("attach").disabled=!!job || !QuizCloud.shared;
    el("send").hidden=!!job;el("stop").hidden=!job;
    el("form").setAttribute("aria-busy",String(!!job));
    renderFiles();
  }
  function cancel() {
    active?.ctl.abort();
    active?.pending?.remove();
    active?.preview?.remove();
    busy(null);
  }
  function reset() {
    minimized=false;el("resume").hidden=true;
    files.length=turns.length=0;
    cancel();
    el("input").value=el("question").value="";
    el("messages").replaceChildren();
    status("");el("examples").hidden=false;
  }
  function start() {
    reset();mode();
    line(QuizCloud.shared
      ?"Mình có thể kiểm tra đáp án, giải thích câu khó và hướng dẫn dùng PDC Quiz. Bấm + để gửi Word, PDF có chữ, TXT, CSV, JSON"+(QuizCloud.shared.vision || QuizCloud.shared.trialImages?" hoặc ảnh":"")+"."
      :"Bạn cần giúp gì trên PDC Quiz? Chọn một hướng dẫn hoặc nhập thao tác muốn tìm.");
    el("question").focus();fit();
  }
  function account(info) {
    el("menu").hidden=el("open").hidden=info.chat===false;
    if(info.chat===false || binding!==info.binding || revision!==info.shared?.revision) {
      requests=0;
      if(minimized) reset();
    }
    if(el("chat").open) {
      if(info.chat===false) {reset();el("chat").close();}
      else if(binding!==info.binding || revision!==info.shared?.revision) {
        start();status("Tài khoản hoặc cấu hình AI vừa đổi. Đã mở cuộc trò chuyện mới.");
      }
    }
    binding=info.binding;
  }

  async function attach(picked) {
    if(active || !picked.length) return;
    const ai=QuizCloud.shared;
    if(!ai) return status("Cần đăng nhập và bật AI để gửi tệp.");
    if(files.length+picked.length>4) return status("Bạn có thể đính kèm tối đa 4 tệp.");
    const job={ctl:new AbortController()};
    busy(job);
    try {
      const prepared=[];
      for(const file of picked) {
        status("Đang đọc "+file.name+" trên máy…");
        prepared.push(await PdcFiles.read(file,ai.vision || ai.trialImages,job.ctl.signal,(n,total)=>{
          if(active===job) status("Đang đọc trang "+n+"/"+total+" trên máy…");
        }));
        if(active!==job) return;
      }
      files.push(...prepared);
      el("skip").checked=false;
      el("examples").hidden=true;
      describe();
    } catch(e) { if(active===job) status(e.message); }
    finally { if(active===job) {busy(null);if(!minimized) el("question").focus();} }
  }

  // Part notes never enter the conversation. Only the final answer may be previewed.
  async function discuss(job,ai,question,batches) {
    const history=context(),total=batches.length;
    const started=performance.now();
    const tick=()=>{
      const seconds=Math.floor((performance.now()-started)/1000);
      el("elapsed").textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    };
    tick();job.timer=setInterval(tick,1000);
    async function ask(attachments,batch) {
      job.ctl.signal.throwIfAborted();
      const prefix=!batch?"":batch.stage==="merge"?"Tổng hợp · ":"Phần "+batch.index+"/"+total+" · ";
      const conversation={question,history,files:attachments};
      if(batch) conversation.batch=batch;
      if(ai.trialImages && attachments.some(p=>p.inlineData)) conversation.tryImages=true;
      let counted=false;
      const progress=(phase,delta)=>{
        if(active!==job) return;
        if(phase==="preview") {
          if(!delta || batch?.stage==="part") return;
          const log=el("messages");
          const follow=!job.preview || log.scrollHeight-log.scrollTop-log.clientHeight<48;
          job.preview??=line("",false,false,true);
          job.preview.firstElementChild.append(delta);
          if(follow && !minimized) log.scrollTop=log.scrollHeight;
          return;
        }
        if(phase==="waiting" && !counted) {counted=true;requests++;describeMode();}
        const label={sending:"Đang gửi…",waiting:"Đã gửi, đang chờ AI…",receiving:"Đang nhận phản hồi…"};
        status(prefix+label[phase]);
      };
      progress("sending");
      const result=await QuizCloud.ask("chat",conversation,job.ctl.signal,revision,progress);
      job.ctl.signal.throwIfAborted();
      if(!result?.trim()) throw new Error("Chưa nhận được câu trả lời. Bạn thử lại nhé.");
      return result;
    }
    if(total===1) return ask(batches[0]);
    const notes=[];
    for(let i=0;i<total;i++) {
      const result=await ask(batches[i],{stage:"part",index:i+1,total});
      notes.push("Phần "+(i+1)+"/"+total+"\n"+result);
      job.finished=notes.length;
    }
    const text=notes.join("\n\n");
    // Never silently truncate a model's analysis to fit the final call.
    if(text.length>PdcFiles.requestLimit) return "Ghi chú quá dài để tổng hợp. Đây là kết quả từng phần.\n\n"+text;
    return ask([{text}],{stage:"merge",total});
  }

  async function send() {
    const input=el("question"),question=input.value.trim(),ai=QuizCloud.shared;
    if(!question || active) return;
    if(PdcGuide.secret(question)) return status("Hãy bỏ khóa, mật khẩu hoặc mã xác minh trước khi gửi.");
    if(revision!==ai?.revision) {start();status("Cấu hình AI đã thay đổi. Hãy kiểm tra lại nơi nhận.");return;}
    status("");
    if(!ai) {
      const id=PdcGuide.matches(question)[0];
      line(question,true);
      line(PdcGuide.get(id)?.answer || "Mình chỉ tra cứu hướng dẫn về PDC Quiz. Bạn thử hỏi cách tải đề, chia sẻ hoặc đồng bộ nhé.");
      input.value="";fit();return;
    }
    const selected=el("skip").checked?[]:files;
    let batches;
    try {batches=PdcFiles.plan(selected);}
    catch(e) {return status(e.message);}
    const prompts=[];
    if(batches.length>1) {
      const turnsNeeded=batches.length+1;
      if(ai.perUser && turnsNeeded>ai.perUser)
        return status("Cần "+turnsNeeded+" lượt, vượt hạn mức "+ai.perUser+" lượt/ngày. Hãy chọn một phần hoặc gỡ bớt tệp.");
      prompts.push("Đọc "+batches.length+" phần rồi tổng hợp cần tối đa "+turnsNeeded+" lượt AI. Từng phần đã gửi vẫn tính lượt nếu dừng.");
    }
    if(selected.some(f=>f.empty)) prompts.push("Một số trang không có lớp chữ. Chỉ phần chữ đọc được sẽ được gửi.");
    if(ai.trialImages && selected.some(f=>f.inlineData))
      prompts.push("Chưa xác nhận "+ai.label+" nhận ảnh với mô hình này. Nếu bị từ chối, yêu cầu vẫn có thể tính lượt.");
    if(prompts.length && !confirm(prompts.join("\n\n")+"\n\nGửi tới "+ai.label+"?")) return;
    const job={ctl:new AbortController()};
    el("examples").hidden=true;
    job.pending=line([...selected.map(fileTitle),question].join("\n"),true);
    input.value="";fit();
    job.draft=question;
    busy(job);
    try {
      const answer=await discuss(job,ai,question,batches);
      if(active!==job) return;
      turns.push({question,answer});
      if(turns.length>6) turns.shift();
      const log=el("messages"),scroll=log.scrollTop;
      const follow=log.scrollHeight-scroll-log.clientHeight<48;
      job.preview?.remove();
      line(answer,false,true);status("");
      if(job.preview) log.scrollTop=follow?log.scrollHeight:scroll;
    } catch(e) {
      if(active!==job) return;
      job.preview?.remove();job.pending.remove();
      input.value=question;fit();
      status((job.finished?"Đã đọc "+job.finished+"/"+batches.length+" phần. Gửi lại sẽ tính lượt từ đầu. ":"")+
        (e.name==="AbortError"?"Quá thời gian chờ. Hãy thử lại.":e.message||"Chưa gửi được câu hỏi."));
    } finally {
      if(active===job) {busy(null);if(!minimized) input.focus();}
    }
  }
  function init() {
    const dialog=el("chat"),question=el("question");
    el("open").onclick=()=>{
      if(dialog.open || el("open").hidden) return;
      dialog.showModal();
      if(!minimized) return start();
      minimized=false;el("resume").hidden=true;
      fit();
      (active?el("stop"):question).focus();
    };
    el("minimize").onclick=()=>{
      minimized=true;dialog.close();
      el("resume").hidden=false;
      el("resume").focus({preventScroll:true});
    };
    el("resume").onclick=()=>el("open").click();
    el("skip").onchange=describe;
    el("menu").onclick=()=>el("open").click();
    // The close event is queued. Clear before hiding and ignore a late event after reopening.
    dialog.oncancel=reset;
    dialog.onclose=()=>{ if(!dialog.open && !minimized) reset(); };
    el("close").onclick=()=>{reset();dialog.close();};
    el("new").onclick=start;
    el("stop").onclick=()=>{
      const draft=active?.draft;
      cancel();
      if(draft) {question.value=draft;fit();}
      status(draft?"Đã dừng chờ. Lượt đã gửi có thể vẫn được tính.":"Đã dừng đọc tệp.");
      question.focus();
    };
    el("attach").onclick=()=>el("input").click();
    el("input").onchange=e=>{attach([...e.target.files]);e.target.value="";};
    dialog.ondragover=e=>e.preventDefault();
    dialog.ondrop=e=>{e.preventDefault();attach([...e.dataTransfer.files]);};
    question.onpaste=e=>{if(e.clipboardData?.files.length){e.preventDefault();attach([...e.clipboardData.files]);}};
    question.oninput=fit;
    window.addEventListener("resize",fit);
    question.onkeydown=e=>{
      if(e.key==="Enter" && !e.isComposing && !e.shiftKey && !matchMedia("(pointer:coarse)").matches) {
        e.preventDefault();send();
      }
    };
    el("form").onsubmit=e=>{e.preventDefault();send();};
    for(const id of ["upload","share","sync","answers"]) {
      const topic=PdcGuide.get(id);
      el("examples").append(button(topic.title,()=>{
        if(active)return;
        line(topic.title,true);line(topic.answer);status("Hướng dẫn có sẵn · Không tính lượt.");
      }));
    }
  }
  return {init,account,reset};
})();
