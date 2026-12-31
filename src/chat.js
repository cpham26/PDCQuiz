const PdcChat = (() => {
  const el = id => document.getElementById("help-"+id);
  const files=[],turns=[];
  let active, revision, binding, thread, minimized=false, requests=0;
  const signedIn=()=>!!binding && QuizCloud.signedIn && !el("open").hidden;
  const canSwitch=()=>!(el("question").value.trim() || files.length) ||
    confirm(quizText("Mở cuộc trò chuyện khác sẽ bỏ bản nháp và tệp đang đính kèm. Tiếp tục?"));
  const actions=createChatControls({el,line,button,status,fit,isBusy:()=>!!active,onChange:describeMode});
  const archive=createChatHistory(el,{
    canSwitch,focusRoom,
    open:({thread:saved,turns:items})=>{
      start(items,saved);
      status(quizText("Đã mở lại phần hỏi đáp. Đính kèm lại tệp nếu cần đọc bản gốc."));
    },
    removed:id=>{
      if(thread?.id!==id) return;
      // Keep an unsent draft, but never recreate a deleted thread.
      thread=null;turns.length=0;
      el("messages").replaceChildren();
      el("temporary").checked=false;el("temporary").disabled=false;
      renderFiles();describeMode();status(quizText("Đã xóa cuộc trò chuyện. Bạn có thể bắt đầu câu hỏi mới."));
    }
  });
  function focusRoom() {
    if(!el("chat").open) return;
    showContext();actions.refresh();
    if(archive.visible) return el("filter").focus();
    fit();
    (active?el("stop"):QuizCloud.shared?el("question"):el("history")).focus();
  }
  function showContext() {
    const session=AppState.session;
    el("context").hidden=!QuizCloud.shared || !document.querySelector("#view-runner.active") ||
      !session?.questions?.[session.currentIndex];
  }
  function addQuestion() {
    const {questions,currentIndex}=AppState.session;
    const q=questions?.[currentIndex];
    if(!q || !document.querySelector("#view-runner.active")) return;
    const text=[q.text,...q.options.map((option,i)=>String.fromCharCode(65+i)+". "+option)].join("\n");
    attach([new File([text],quizText("Câu ")+(currentIndex+1)+quizText(" (chỉ chữ).txt"),{type:"text/plain"})]);
  }

  function status(message) { el("status").textContent=message; }
  function button(label,fn) {
    const btn=document.createElement("button");
    btn.type="button";btn.className="btn btn-secondary";btn.textContent=label;btn.onclick=fn;
    return btn;
  }
  function line(text,user=false,copy=false,temporary=false,fragment=null) {
    const box=document.createElement("div"),p=document.createElement("p"),log=el("messages");
    p.className=user?"help-user":"help-reply";
    if(temporary) {
      box.className="help-preview";
      box.setAttribute("aria-hidden","true");
    }
    p.textContent=text;box.append(p);
    if(copy) {
      const btn=button(quizText("Sao chép"),async()=>{
        try {await navigator.clipboard.writeText(text);btn.textContent=quizText("Đã chép");}
        catch {status(quizText("Hãy chọn phần trả lời và sao chép thủ công."));}
      });
      btn.className="help-copy";box.append(btn);
    }
    if(fragment) {fragment.append(box);return box;}
    log.append(box);
    while(log.childElementCount>122) log.firstElementChild.remove();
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
    if(ai && actions.current()) {
      el("mode").textContent=quizText("Lệnh quen thuộc chạy trên máy. Lệnh khác gửi yêu cầu và tên màn hình tới ")+ai.label+quizText(" để gợi ý (1 lượt). Tạo đề dùng tệp đã chọn và chế độ lưu chat hiện tại.");
      return;
    }
    const saving=el("temporary").checked?quizText("Chat tạm · Không lưu vào tài khoản."):quizText("Lưu hỏi đáp vào tài khoản, không lưu tệp gốc.");
    el("mode").textContent=ai
      ?saving+" "+ai.label+quizText(" nhận câu hỏi, tối đa 6 lượt gần nhất và phần tệp đã chọn.")+
        (requests?quizText(" Đã gửi ")+requests+quizText(" lượt chat trong tab này."):"")
      :quizText("AI đang tắt. Bạn vẫn có thể xem lại hoặc xóa lịch sử.");
  }
  function mode() {
    const ai=QuizCloud.shared;
    revision=ai?.revision;
    providerLabel(ai);
    describeMode();
    el("input").accept=PdcFiles.accept(ai?.vision);
    el("attach").title=quizText("Đính kèm tối đa 4 tệp · ")+el("input").accept;
    el("question").placeholder=quizText("Hỏi bất kỳ điều gì…");
    el("form").hidden=!ai;
    el("new").disabled=!ai;
  }
  function providerLabel(ai) {
    el("label").textContent=ai?ai.label+(ai.perUser?" · "+ai.perUser+quizText(" lượt/ngày"):""):"PDC Quiz";
  }
  function fileTitle(file) {
    if(file.inlineData) return file.name;
    return file.name+(file.index<0?quizText(" · Toàn bộ chữ"):quizText(" · Phần ")+(file.index+1)+"/"+file.chunks.length);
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
        img.alt=quizText("Ảnh sẽ gửi");img.src="data:image/jpeg;base64,"+file.inlineData.data;preview.append(img);
      } else {
        const text=document.createElement("pre");
        const update=()=>{
          const value=PdcFiles.selected(file);
          title.textContent=file.name+" · "+value.length.toLocaleString(QuizLocale.tag)+quizText(" ký tự")+
            (file.empty?" · "+file.empty+quizText(" trang không có chữ"):"");
          if(preview.open) {
            text.textContent=value.length<=64000?value:
              value.slice(0,32000)+quizText("\n\n… Xem trước đầu và cuối tệp. Chọn từng phần để xem chi tiết. …\n\n")+value.slice(-32000);
          } else text.textContent="";
        };
        preview.ontoggle=update;update();preview.append(text);
        if(file.chunks.length>1) {
          const parts=document.createElement("select");
          parts.setAttribute("aria-label",quizText("Phần sẽ gửi của ")+file.name);
          parts.add(new Option(quizText("Toàn bộ"),"-1"));
          file.chunks.forEach((_,i)=>parts.add(new Option(quizText("Phần ")+(i+1)+"/"+file.chunks.length,String(i))));
          parts.value=String(file.index);parts.disabled=!!active;
          parts.onchange=()=>{file.index=Number(parts.value);el("skip").checked=false;update();text.scrollTop=0;describe();};
          row.append(parts);
        }
      }
      const remove=button(quizText("×"),()=>{files.splice(index,1);renderFiles();describe();});
      remove.setAttribute("aria-label",quizText("Gỡ ")+file.name);remove.disabled=!!active;
      row.prepend(preview);row.append(remove);list.append(row);
    });
  }
  function describe() {
    if(!files.length) return status("");
    if(el("skip").checked) return status(quizText("Chỉ gửi câu hỏi và lịch sử gần nhất. Bỏ chọn để đọc lại tệp."));
    const selected=files.filter(f=>!f.inlineData);
    const omitted=selected.reduce((n,f)=>n+f.empty,0);
    let count;
    try {count=PdcFiles.plan(files).length;} catch(e) {return status(e.message);}
    const words=selected.reduce((n,f)=>n+PdcFiles.selected(f).length,0);
    const info=[words?words.toLocaleString(QuizLocale.tag)+quizText(" ký tự"):"",count===1?quizText("1 lượt AI"):count+quizText(" phần + 1 lượt tổng hợp")];
    if(omitted) info.push(omitted+quizText(" trang PDF không có lớp chữ"));
    status(info.filter(Boolean).join(" · ")+quizText(". Bấm tên tệp để xem trước."));
  }
  function resumeLabel() {
    el("resume").querySelector("span").textContent=active?(active.draft?quizText("Đang trả lời…"):quizText("Đang đọc tệp…")):quizText("Tiếp tục chat");
  }
  function busy(job) {
    clearInterval(active?.timer);
    el("elapsed").textContent="";
    active=job;actions.disabled(!!job);
    resumeLabel();
    el("question").readOnly=!!job;
    el("history").disabled=!!job;
    el("new").disabled=!!job || !QuizCloud.shared;
    el("current").disabled=!!job;
    el("temporary").disabled=!!job || !!thread || turns.length>0;
    el("temporary-label").hidden=archive.visible || !QuizCloud.shared;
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
  function reset(keepMinimized=false) {
    if(!keepMinimized) {minimized=false;el("resume").hidden=true;}
    files.length=turns.length=0;
    thread=null;
    archive.reset();actions.reset();
    el("temporary").checked=false;
    cancel();
    el("input").value=el("question").value="";
    el("messages").replaceChildren();
    el("mode").textContent=el("label").textContent="";
    status("");el("examples").hidden=true;
  }
  function start(items=[],saved=null) {
    // A history request can finish while the chat is minimized.
    reset(minimized && !!saved);mode();
    thread=saved;
    if(items.length) {
      const log=el("messages");
      const fragment=document.createDocumentFragment();
      for(const {question,answer} of items) {
        line(question,true,false,false,fragment);
        line(answer,false,true,false,fragment);
      }
      log.append(fragment);log.scrollTop=log.scrollHeight;
      turns.push(...items.slice(-6));
    } else {
      const greeting=line(QuizCloud.shared
        ?quizText("Bạn muốn hỏi gì hôm nay?")
        :quizText("Chưa có mô hình AI đang hoạt động."));
      greeting.className="help-welcome";
      const hint=document.createElement("span");
      hint.textContent=QuizCloud.shared
        ?quizText("Nhập câu hỏi hoặc đính kèm tài liệu để cùng đọc, dịch và phân tích.")
        :quizText("Mở Lịch sử để xem lại các cuộc trò chuyện đã lưu.");
      greeting.append(hint);
      el("examples").hidden=!QuizCloud.shared;
    }
    busy(null);focusRoom();
  }
  function account(info) {
    const disabled=info.chat===false;
    const changed=disabled || info.binding!==binding || info.shared?.revision!==revision;
    binding=info.binding;
    updateTriggerLabels(disabled);
    if(!changed) return;
    QuizActions.invalidate();
    requests=0;
    if(!signedIn()) {reset();el("chat").close();}
    else if(el("chat").open) {
      start();status(quizText("Tài khoản hoặc cấu hình AI vừa đổi. Đã mở cuộc trò chuyện mới."));
    } else reset();
    revision=info.shared?.revision;
  }
  function updateTriggerLabels(disabled) {
    const title=binding?quizText("Trợ lý AI"):quizText("Trợ lý AI · Đăng nhập để sử dụng");
    for(const btn of document.querySelectorAll("#help-open,#help-menu,[data-assistant]")) {
      btn.hidden=disabled;
      btn.title=title;btn.setAttribute("aria-label",title);
    }
  }

  async function attach(picked) {
    if(active || !picked.length || !signedIn() || !el("chat").open) return;
    const ai=QuizCloud.shared;
    if(!ai) return status(quizText("Cần đăng nhập và bật AI để gửi tệp."));
    if(files.length+picked.length>4) return status(quizText("Bạn có thể đính kèm tối đa 4 tệp."));
    const job={ctl:new AbortController()};
    busy(job);
    try {
      const prepared=[];
      for(const file of picked) {
        status(quizText("Đang đọc ")+file.name+quizText(" trên máy…"));
        prepared.push(await PdcFiles.read(file,ai.vision,job.ctl.signal,(n,total)=>{
          if(active===job) status(quizText("Đang đọc trang ")+n+"/"+total+quizText(" trên máy…"));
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
    const history=job.isolated?[]:context(),total=batches.length;
    const started=performance.now();
    const tick=()=>{
      const seconds=Math.floor((performance.now()-started)/1000);
      el("elapsed").textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    };
    tick();job.timer=setInterval(tick,1000);
    async function ask(attachments,batch) {
      job.ctl.signal.throwIfAborted();
      const prefix=!batch?"":batch.stage==="merge"?quizText("Tổng hợp · "):quizText("Phần ")+batch.index+"/"+total+" · ";
      const conversation={question,history,files:attachments};
      if(job.draftQuiz) conversation.draft=true;
      if(batch) conversation.batch=batch;
      let counted=false;
      const progress=(phase,delta)=>{
        if(active!==job) return;
        if(phase==="history") {
          job.saved=delta.thread;
          job.unsaved=delta.thread?null:delta.unsaved||"unknown";
          return;
        }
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
        const label={sending:quizText("Đang gửi…"),waiting:quizText("Đã gửi, đang chờ AI…"),receiving:quizText("Đang nhận phản hồi…")};
        status(prefix+label[phase]);
      };
      progress("sending");
      const save=!job.isolated && !el("temporary").checked && batch?.stage!=="part";
      const result=await QuizCloud.ask("chat",conversation,job.ctl.signal,revision,progress,save?(thread||true):undefined);
      job.ctl.signal.throwIfAborted();
      if(!result?.trim()) throw new Error(quizText("Chưa nhận được câu trả lời. Bạn thử lại nhé."));
      return result;
    }
    if(total===1) return ask(batches[0]);
    const notes=[];
    for(let i=0;i<total;i++) {
      const result=await ask(batches[i],{stage:"part",index:i+1,total});
      notes.push(quizText("Phần ")+(i+1)+"/"+total+"\n"+result);
      job.finished=notes.length;
    }
    const text=notes.join("\n\n");
    // Never silently truncate a model's analysis to fit the final call.
    if(text.length>PdcFiles.requestLimit) {
      if(!el("temporary").checked) job.unsaved="full";
      return quizText("Ghi chú quá dài để tổng hợp. Đây là kết quả từng phần.\n\n")+text;
    }
    return ask([{text}],{stage:"merge",total});
  }

  async function assistQuestion(question,context) {
    if(active || !signedIn() || !QuizActions.current(context.token)) return;
    const ai=QuizCloud.shared;
    const input=el("question");
    const job={ctl:new AbortController(),draft:question,isolated:true,draftQuiz:context.rewrite};
    job.pending=line(question,true);
    if(input.value.trim()===question) input.value="";
    fit();busy(job);
    try {
      const request=context.rewrite?question+"\nChỉ viết lại đúng một câu trắc nghiệm, giữ ý chính và sửa lỗi.":question;
      const answer=await discuss(job,ai,request,[[{text:context.body}]]);
      if(active!==job) return;
      job.preview?.remove();line(answer,false,true);status("");
      if(context.rewrite && QuizActions.current(context.token)) actions.offerCorrection(answer,context);
    } catch(e) {
      if(active!==job) return;
      job.preview?.remove();job.pending.remove();input.value=question;fit();
      status(e.message||quizText("Chưa nhận được kết quả."));
    } finally {
      if(active===job) {busy(null);if(!minimized) input.focus();}
    }
  }

  async function askForAction(question) {
    const token=QuizActions.snapshot();
    if(token.screen==="blocked") return status(quizText("Đóng hộp thoại hiện tại trước khi thao tác."));
    if(question.length>1200) return status(quizText("Hãy rút gọn lệnh còn tối đa 1.200 ký tự."));
    if(!QuizActions.current(token)) return status(QuizActions.stale);
    const job={ctl:new AbortController(),draft:question};
    actions.discard(quizText("Đã bỏ đề xuất trước."));
    el("examples").hidden=true;el("messages").querySelector(".help-welcome")?.remove();
    job.pending=line(question,true);
    el("question").value="";fit();busy(job);
    status(quizText("Đang xác định thao tác…"));
    let counted=false;
    try {
      const proposal=await QuizCloud.ask("chat",{question,screen:token.screen},job.ctl.signal,revision,phase=>{
        if(active===job && phase==="waiting" && !counted) {counted=true;requests++;describeMode();}
      });
      if(active!==job) return;
      status("");
      if(!QuizActions.current(token)) return line(QuizActions.stale);
      const action=QuizIntent.validate(proposal,token.screen);
      if(!QuizLanguage.agrees(question,action)) return line(quizText("Chưa xác định được thao tác. Hãy nêu một việc và tên đề hoặc chọn Xem lệnh."));
      try {actions.propose(action,token);}
      catch(e) {line(e.message);}
    } catch(e) {
      if(active!==job) return;
      job.pending.remove();el("question").value=question;fit();
      status(e.message||quizText("Chưa đọc được yêu cầu. Hãy thử lại."));
    } finally {
      if(active===job) {busy(null);if(!minimized) el("question").focus();}
    }
  }

  async function send() {
    const input=el("question"),question=input.value.trim(),ai=QuizCloud.shared;
    if(!question || active || !signedIn() || !el("chat").open || archive.visible) return;
    if(question.length>6000) return status(quizText("Câu hỏi dài quá 6.000 ký tự. Hãy đính kèm dưới dạng tệp."));
    if(!navigator.onLine) return status(quizText("Bạn đang ngoại tuyến. Kết nối mạng rồi gửi lại."));
    if(PdcGuide.secret(question)) return status(quizText("Hãy bỏ khóa, mật khẩu hoặc mã xác minh trước khi gửi."));
    if(revision!==ai?.revision) {start();status(quizText("Cấu hình AI đã thay đổi. Hãy kiểm tra lại nơi nhận."));return;}
    status("");
    if(!ai) return status(quizText("AI đang tắt."));
    const selected=el("skip").checked?[]:files;
    const slash=question.startsWith("/"),control=actions.current()||slash;
    const screen=QuizActions.screen();
    if((control || actions.pending) && QuizLanguage.blocked(question)) {
      actions.discard();
      return status(quizText("Không thực hiện thao tác. Hãy nhập một lệnh rõ ràng nếu muốn tiếp tục."));
    }
    if(control && QuizLanguage.needsEditor(question,screen)) {
      actions.discard();
      return status(quizText("Hãy mở đề ở chế độ chỉnh sửa trước khi thay đổi từng câu."));
    }
    if(!slash && !selected.length) {
      try {
        const item=QuizActions.questionContext(question,QuizActions.snapshot());
        if(item) return actions.requestQuestion(question,item,assistQuestion);
      } catch(error) {return status(error.message);}
    }
    if(!selected.length && ["dashboard","setup","creator","edit-quiz"].includes(screen) &&
        /^\/?(?:hãy )?(đổi tên|đặt tên) (?:bộ )?đề(?: này)?(?: giúp (?:tôi|mình))?[.!]?$/iu.test(question)) {
      actions.discard(quizText("Đã bỏ đề xuất trước."));
      input.value=(slash?"/":"")+"Đổi tên đề này thành ";
      input.focus();fit();
      return status(screen==="dashboard"?quizText("Nhập tên mới rồi chọn đề cần đổi tên."):quizText("Nhập tên mới để điền vào bản nháp."));
    }
    const direct=(control && actions.exampleAction(question,screen)) || QuizLanguage.local(question,screen);
    const draft=!slash && QuizLanguage.draft(question) && (!direct || selected.length>0);
    // Conversation mode can suggest an explicit request but never clicks.
    // A slash command never sends anything to the provider.
    const imperative=/^(?:hãy |giúp tôi |bạn |cho tôi )?(?:mở |đổi |chuyển |xóa |lưu |đặt |tìm đề |thi thử |tạo đề thi |ôn lại |cho tôi ôn lại |phân tích kết quả |đến câu |bật |tắt |chỉnh giao diện)/iu.test(question);
    if(!selected.length && direct && (control||imperative)) return actions.local(question,direct,control);
    if((control || direct && imperative) && !draft) {
      if(selected.length) return status(quizText("Bỏ chọn tệp để điều khiển. Để hỏi về tệp, tắt Thao tác hoặc yêu cầu tạo đề từ tệp."));
      if(slash) return status(quizText("Chưa nhận ra lệnh trên màn hình này. Chọn Thao tác rồi Xem lệnh để xem gợi ý."));
      return askForAction(question);
    }
    actions.discard(quizText("Đã bỏ đề xuất trước."));
    let batches;
    try {batches=PdcFiles.plan(selected);}
    catch(e) {return status(e.message);}
    const prompts=[];
    if(batches.length>1) {
      const turnsNeeded=batches.length+1;
      if(ai.perUser && turnsNeeded>ai.perUser)
        return status(quizText("Cần ")+turnsNeeded+quizText(" lượt, vượt hạn mức ")+ai.perUser+quizText(" lượt/ngày. Hãy chọn một phần hoặc gỡ bớt tệp."));
      prompts.push(quizText("Đọc ")+batches.length+quizText(" phần rồi tổng hợp cần tối đa ")+turnsNeeded+quizText(" lượt AI. Từng phần đã gửi vẫn tính lượt nếu dừng."));
    }
    if(selected.some(f=>f.empty)) prompts.push(quizText("Một số trang không có lớp chữ. Chỉ phần chữ đọc được sẽ được gửi."));
    if(prompts.length && !confirm(prompts.join("\n\n")+quizText("\n\nGửi tới ")+ai.label+"?")) return;
    const job={ctl:new AbortController(),draftQuiz:draft,token:QuizActions.snapshot()};
    el("examples").hidden=true;
    el("messages").querySelector(".help-welcome")?.remove();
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
      if(job.draftQuiz) {
        try {actions.offerDraft(answer,job.token,question);} catch {status(quizText("Hãy kiểm tra lại định dạng đề trong câu trả lời."));}
      }
      if(job.saved) thread=job.saved;
      if(job.unsaved) {
        thread=null;el("temporary").checked=true;describeMode();
        status((job.unsaved==="full"?quizText("Lịch sử đã đầy. "):job.unsaved==="conflict"?quizText("Lịch sử vừa thay đổi. "):"")+
          quizText("Chưa xác nhận lưu câu trả lời. Hãy sao chép trước khi đóng. Các lượt tiếp theo chỉ ở trong trang này."));
      }
      if(job.preview) log.scrollTop=follow?log.scrollHeight:scroll;
    } catch(e) {
      if(active!==job) return;
      job.preview?.remove();job.pending.remove();
      input.value=question;fit();
      status((job.finished?quizText("Đã đọc ")+job.finished+"/"+batches.length+quizText(" phần. Gửi lại sẽ tính lượt từ đầu. "):"")+
        (e.name==="AbortError"?quizText("Quá thời gian chờ. Hãy thử lại."):e.message||quizText("Chưa gửi được câu hỏi.")));
    } finally {
      if(active===job) {busy(null);if(!minimized) input.focus();}
    }
  }
  function guide() {
    const panel=document.getElementById("guide-panel"),search=document.getElementById("guide-search");
    const list=document.getElementById("guide-topics");
    function draw() {
      const query=foldQuery(search.value);
      list.replaceChildren();
      for(const topic of PdcGuide.topics) {
        const title=quizText(topic.title),answer=quizText(topic.answer),keys=topic.keys;
        if(!foldQuery(title+" "+keys+" "+answer).includes(query)) continue;
        const row=document.createElement("details"),name=document.createElement("summary"),text=document.createElement("p");
        name.textContent=title;text.textContent=answer;row.append(name,text);list.append(row);
      }
      if(!list.childElementCount) list.textContent=quizText("Không tìm thấy hướng dẫn phù hợp.");
    }
    search.oninput=draw;
    document.getElementById("guide-close").onclick=()=>panel.close();
    document.getElementById("guide-open").onclick=()=>{search.value="";draw();panel.showModal();search.focus();};
  }
  function init() {
    const dialog=el("chat"),question=el("question"),login=document.getElementById("sync-panel");
    guide();archive.init();actions.init();
    for(const close of document.querySelectorAll("#btn-close-analytics,#btn-close-mistake-vault,#btn-close-setup-modal,#btn-close-ai-tutor,#btn-close-ai-generator,#browse-close")) {
      const trigger=button("",()=>el("open").click());
      trigger.className="icon-control";trigger.innerHTML=glyph("stars");trigger.dataset.assistant="";
      trigger.title=quizText("Trợ lý AI");trigger.setAttribute("aria-label",trigger.title);
      trigger.setAttribute("aria-haspopup","dialog");
      close.before(trigger);
    }
    el("focus").onclick=()=>el("open").click();
    el("open").onclick=()=>{
      if(dialog.open || el("open").hidden) return;
      if(!signedIn()) {
        if(login.open) return;
        document.getElementById("sync-avatar").click();
        if(login.open) login.addEventListener("close",()=>{if(signedIn()) el("open").click();},{once:true});
        return;
      }
      dialog.showModal();
      if(!minimized) return start();
      minimized=false;el("resume").hidden=true;
      focusRoom();
    };
    el("minimize").onclick=()=>{
      minimized=true;dialog.close();
      el("resume").hidden=false;
      el("resume").focus({preventScroll:true});
    };
    el("resume").onclick=()=>el("open").click();
    el("temporary").onchange=describeMode;
    el("current").onclick=addQuestion;
    el("skip").onchange=describe;
    el("menu").onclick=()=>el("open").click();
    dialog.oncancel=e=>{
      if(archive.visible) {e.preventDefault();archive.back();}
      else reset();
    };
    dialog.onclose=()=>{ if(!dialog.open && !minimized) reset(); };
    el("close").onclick=()=>{reset();dialog.close();};
    el("new").onclick=()=>{if(!active && signedIn()) start();};
    el("stop").onclick=()=>{
      const draft=active?.draft;
      cancel();
      if(draft) {question.value=draft;fit();}
      status(draft?quizText("Đã dừng chờ. Lượt đã gửi có thể vẫn được tính."):quizText("Đã dừng đọc tệp."));
      question.focus();
    };
    el("attach").onclick=()=>el("input").click();
    el("input").onchange=e=>{attach([...e.target.files]);e.target.value="";};
    dialog.ondragover=e=>e.preventDefault();
    dialog.ondrop=e=>{e.preventDefault();if(!archive.visible) attach([...e.dataTransfer.files]);};
    question.onpaste=e=>{if(e.clipboardData?.files.length){e.preventDefault();attach([...e.clipboardData.files]);}};
    question.oninput=fit;
    window.addEventListener("resize",()=>{
      fit();
      if (!dialog.open || !actions.pending) return;
      const log=el("messages"),card=log.querySelector(".help-decision");
      // Keep the current confirmation in view after rotating a small display.
      if (card && card.offsetHeight <= log.clientHeight &&
          card.offsetTop + card.offsetHeight > log.scrollTop + log.clientHeight) {
        log.scrollTop=card.offsetTop;
      }
    });
    question.onkeydown=e=>{
      if(e.key==="Enter" && !e.isComposing && !e.shiftKey && !matchMedia("(pointer:coarse)").matches) {
        e.preventDefault();send();
      }
    };
    el("form").onsubmit=e=>{e.preventDefault();send();};
    for(const [title,prompt] of [
      ["Tóm tắt","Tóm tắt các ý chính của tài liệu sau và nêu những điểm cần nhớ. "],
      ["Dịch văn bản","Dịch sang tiếng Việt, giữ nguyên ý và cách trình bày. "],
      ["So sánh","So sánh các tài liệu, chỉ ra điểm giống nhau và khác nhau. "],
      ["Tạo câu hỏi","Soạn 5 câu trắc nghiệm kèm giải thích. Đặt dấu * trước phương án đúng. Chủ đề "]
    ]) {
      const sample=button(quizText(title),()=>{
        if(active) return;
        question.setRangeText(quizText(prompt),question.selectionStart,question.selectionEnd,"end");focusRoom();
      });
      document.addEventListener("quiz-language",()=>{sample.textContent=quizText(title);});
      el("examples").append(sample);
    }
    document.addEventListener("quiz-language",()=>{
      updateTriggerLabels(el("open").hidden);
      if(minimized) {
        providerLabel(QuizCloud.shared);
        el("attach").title=quizText("Đính kèm tối đa 4 tệp · ")+el("input").accept;
        describeMode();actions.refresh();resumeLabel();renderFiles();
      }
    });
  }
  return {init,account,reset};
})();
