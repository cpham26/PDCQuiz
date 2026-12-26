const PdcChat = (() => {
  const el = id => document.getElementById("help-"+id);
  const files=[],turns=[];
  let active, revision, binding;
  function status(message) { el("status").textContent=message; }
  function button(label,fn) {
    const btn=document.createElement("button");
    btn.type="button";btn.className="btn btn-secondary";btn.textContent=label;btn.onclick=fn;
    return btn;
  }
  function line(text,user=false,copy=false) {
    const box=document.createElement("div"),p=document.createElement("p"),log=el("messages");
    p.className=user?"help-user":"help-reply";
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
    const input=el("question");
    input.style.height="auto";
    input.style.height=Math.min(input.scrollHeight,128)+"px";
  }
  function mode() {
    const ai=QuizCloud.shared;
    revision=ai?.revision;
    el("label").textContent=ai?ai.label+" · "+(ai.perUser?ai.perUser+" lượt/ngày":"Không giới hạn mỗi người"):"Hướng dẫn nhanh";
    el("mode").textContent=ai
      ?"Mỗi lần gửi dùng 1 lượt. "+ai.label+" nhận câu hỏi, tối đa 6 lượt gần nhất và phần tệp đang đính kèm. Đóng để xóa trò chuyện."
      :(QuizCloud.signedIn?"AI đang tắt.":"Đăng nhập để chat và gửi tệp khi AI đã bật.")+" Hướng dẫn có sẵn dùng miễn phí.";
    el("input").accept=PdcFiles.accept(ai?.vision);
    el("attach").title=ai?"Đính kèm tối đa 4 tệp · "+el("input").accept:"Cần đăng nhập và bật AI để gửi tệp";
    el("question").placeholder=ai?"Hỏi về đề hoặc cách dùng web…":"Tìm hướng dẫn PDC Quiz…";
  }
  function fileTitle(file) {
    return file.name+(file.chunks?.length>1?" · Phần "+(file.index+1)+"/"+file.chunks.length:"");
  }
  function renderFiles() {
    const list=el("files");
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
          text.textContent=file.chunks[file.index];
          title.textContent=file.name+" · "+text.textContent.length.toLocaleString("vi-VN")+" ký tự";
        };
        update();preview.append(text);
        if(file.chunks.length>1) {
          const parts=document.createElement("select");
          parts.setAttribute("aria-label","Phần sẽ gửi của "+file.name);
          file.chunks.forEach((_,i)=>parts.add(new Option("Phần "+(i+1)+"/"+file.chunks.length,String(i))));
          parts.selectedIndex=file.index;parts.disabled=!!active;
          parts.onchange=()=>{file.index=parts.selectedIndex;update();text.scrollTop=0;status("");};
          row.append(parts);
        }
      }
      const remove=button("×",()=>{files.splice(index,1);status("");renderFiles();});
      remove.setAttribute("aria-label","Gỡ "+file.name);remove.disabled=!!active;
      row.prepend(preview);row.append(remove);list.append(row);
    });
  }
  function busy(job) {
    active=job;
    el("question").readOnly=!!job;
    el("attach").disabled=!!job || !QuizCloud.shared;
    el("send").hidden=!!job;el("stop").hidden=!job;
    el("form").setAttribute("aria-busy",String(!!job));
    renderFiles();
  }
  function cancel() {
    active?.ctl.abort();
    active?.pending?.remove();
    busy(null);
  }
  function reset() {
    files.length=turns.length=0;
    cancel();
    el("input").value=el("question").value="";
    el("messages").replaceChildren();
    status("");el("examples").hidden=false;
  }
  function start() {
    reset();mode();
    line(QuizCloud.shared
      ?"Mình có thể kiểm tra đáp án, giải thích câu khó và hướng dẫn dùng PDC Quiz. Bấm + để gửi Word, PDF có chữ, TXT, CSV, JSON"+(QuizCloud.shared.vision?" hoặc ảnh":"")+"."
      :"Bạn cần giúp gì trên PDC Quiz? Chọn một hướng dẫn hoặc nhập thao tác muốn tìm.");
    el("question").focus();fit();
  }
  function account(info) {
    el("menu").hidden=el("open").hidden=info.chat===false;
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
        prepared.push(await PdcFiles.read(file,ai.vision,job.ctl.signal));
        if(active!==job) return;
      }
      files.push(...prepared);
      el("examples").hidden=true;
      status(files.some(f=>f.chunks?.length>1)
        ?"Tệp dài đã chia phần. Chọn phần muốn gửi rồi bấm tên tệp để xem trước."
        :"Bấm tên tệp để xem trước. Chỉ gửi khi bạn bấm Gửi.");
    } catch(e) { if(active===job) status(e.message); }
    finally { if(active===job) {busy(null);el("question").focus();} }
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
    let attachments;
    try {attachments=PdcFiles.payload(files);}
    catch(e) {return status(e.message);}
    const job={ctl:new AbortController()};
    el("examples").hidden=true;
    job.pending=line([...files.map(fileTitle),question].join("\n"),true);
    input.value="";fit();
    job.draft=question;
    busy(job);status("Đang trả lời…");
    try {
      const conversation={question,history:context(),files:attachments};
      const answer=await QuizCloud.ask("chat",conversation,job.ctl.signal,revision);
      if(active!==job) return;
      if(!answer) throw new Error("Chưa nhận được câu trả lời. Bạn thử lại nhé.");
      turns.push({question,answer});
      if(turns.length>6) turns.shift();
      line(answer,false,true);status("");
    } catch(e) {
      if(active!==job) return;
      job.pending.remove();
      input.value=question;fit();
      status(e.name==="AbortError"?"Quá thời gian chờ. Hãy thử lại.":e.message||"Chưa gửi được câu hỏi.");
    } finally {
      if(active===job) {busy(null);input.focus();}
    }
  }
  function init() {
    const dialog=el("chat"),question=el("question");
    el("open").onclick=()=>{dialog.showModal();start();};
    el("menu").onclick=()=>el("open").click();
    // The close event is queued. Clear before hiding and ignore a late event after reopening.
    dialog.oncancel=reset;
    dialog.onclose=()=>{ if(!dialog.open) reset(); };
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
