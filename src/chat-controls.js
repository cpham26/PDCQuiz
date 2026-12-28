// A proposal is a single-use control, not part of the conversation. Reopening
// history, ending the session or receiving more text can never replay it.
function createChatControls({el,line,button,status,fit,isBusy,onChange}) {
  const toggle=el("actions"),input=el("question"),hint=el("action-hint");
  const examples={
    dashboard:["Mở đề Toán gần nhất","Thi thử 45 phút","Đổi màu xanh","Phân tích kết quả"],
    runner:["Câu tiếp theo","Đến câu 3","Đánh dấu câu này","Bật tập trung"],
    creator:["Đặt tên đề là Ôn tập","Đổi thời gian thành 45 phút","Soạn thủ công","Lưu đề"],
    "edit-quiz":["Đổi tên đề này thành Ôn tập","Đến câu 2","Đặt đáp án câu 2 là B","Lưu thay đổi"],
    setup:["Thi thử 45 phút","Đảo câu và đáp án","Flashcard","Bắt đầu làm bài"],
    result:["Xem câu sai","Làm lại câu sai","Phân tích kết quả","In kết quả"]
  };
  const current=()=>toggle.getAttribute("aria-pressed")==="true";
  let pending,listing;
  function ready() {
    return !isBusy() && el("chat").open && !el("room").hidden && QuizCloud.signedIn && QuizCloud.shared;
  }
  function discard(reason) {
    if(!pending) return;
    if(reason) {
      pending.firstElementChild.textContent=reason;
      pending.replaceChildren(pending.firstElementChild);
      pending.classList.remove("help-decision");
    } else pending.remove();
    pending=null;
  }
  function reset() {
    discard();listing=null;toggle.setAttribute("aria-pressed","false");
  }
  function refresh() {
    const s=QuizActions.screen(),enabled=current();
    hint.textContent=enabled?QuizIntent.screens[s]:"Điều khiển PDC Quiz";
    el("action-list").hidden=!enabled;
    input.placeholder=enabled?"Bạn muốn làm gì?":"Hỏi bất kỳ điều gì…";
    const welcome=el("messages").querySelector(".help-welcome");
    if(welcome && QuizCloud.shared) {
      welcome.querySelector("p").textContent=enabled?"Bạn muốn làm gì?":"Bạn muốn hỏi gì hôm nay?";
      welcome.querySelector("span").textContent=enabled?
        "Thử tìm đề, chỉnh giao diện hoặc thiết lập bài thi. Bạn duyệt trước khi lưu, chia sẻ hay xóa.":
        "Nhập câu hỏi hoặc đính kèm tài liệu để cùng đọc, dịch và phân tích.";
    }
    for(const el of document.querySelectorAll("#help-examples button")) el.hidden=enabled;
    el("examples").querySelectorAll("[data-task]").forEach(b=>b.remove());
    if(enabled) for(const text of examples[s]||[]) el("examples").append(suggestion(text));
    if(listing && listing.dataset.screen!==s) {listing.remove();listing=null;}
  }
  function suggestion(text) {
    const btn=button(text,()=>{
      if(!ready()) return;
      input.setRangeText(text,input.selectionStart,input.selectionEnd,"end");
      input.focus();fit();
    });
    btn.dataset.task="";
    return btn;
  }
  function showList() {
    if(!ready()) return;
    if(listing?.isConnected) {listing.remove();listing=null;return;}
    const s=QuizActions.screen();
    const labels=[...QuizIntent.controls.values()].filter(d=>d.views.includes(s)).map(d=>d.label);
    if(!labels.length) return status("Hãy đóng hộp thoại hiện tại để thao tác.");
    listing=line(QuizIntent.screens[s]+" · "+labels.join(" · "));
    listing.dataset.screen=s;
    const choices=document.createElement("div");choices.className="help-choices";
    for(const text of examples[s]||[]) choices.append(suggestion(text));
    listing.append(choices);
    el("messages").scrollTop=listing.offsetTop;
  }
  function init() {
    QuizActions.init();
    toggle.onclick=()=>{
      if(!ready()) return;
      discard("Đã hủy thao tác.");
      listing?.remove();listing=null;
      toggle.setAttribute("aria-pressed",String(!current()));
      refresh();onChange();status("");input.focus();fit();
    };
    el("action-list").onclick=showList;
  }
  function disabled(busy) {
    toggle.disabled=busy;el("action-list").disabled=busy;
    if(pending) pending.inert=busy;
  }
  function confirmCard(title,label,token,apply,options) {
    discard();
    const card=pending=line(title);
    card.className="help-decision";
    const row=document.createElement("div");row.className="help-choices";
    let select;
    if(options) {
      select=document.createElement("select");
      select.setAttribute("aria-label","Chọn đề");
      select.add(new Option("Chọn một đề…",""));
      options.forEach(({q,own},i)=>{
        const tag=own?(QuizCloud.active?"Tài khoản":"Trên máy"):"Công khai";
        select.add(new Option((i+1)+". "+q.title+" · "+(q.category||"Chung")+" · "+(q.questions?.length??q.count)+" câu · "+tag,String(i)));
      });
      card.append(select);
    }
    const approve=button(label,()=>{
      if(pending!==card || !ready()) return;
      if(!QuizActions.current(token)) return discard(QuizActions.stale);
      if(select && select.value==="") return select.focus();
      const chosen=select && options[Number(select.value)];
      discard();
      try {apply(chosen);} catch(error) {status(error.message);}
    });
    approve.className="btn btn-primary";approve.dataset.approve="";
    const cancel=button("Hủy",()=>{
      if(pending!==card || !ready()) return;
      discard("Đã hủy thao tác.");input.focus();
    });
    cancel.dataset.cancel="";
    row.append(approve,cancel);card.append(row);
    const log=el("messages");
    log.scrollTop=card.offsetTop;
  }
  function execute(task,token) {
    if(!ready() || !QuizActions.current(token)) return status(QuizActions.stale);
    const report=line(task.label);
    el("minimize").click();
    try {
      const outcome=task.apply();
      if(outcome?.catch) outcome.catch(()=>{
        if(report.isConnected) report.firstElementChild.textContent="Chưa thực hiện được. Hãy kiểm tra lại trên trang.";
      });
    } catch(error) {
      report.firstElementChild.textContent="Chưa thực hiện được thao tác.";
      showToast(error.message||"Hãy kiểm tra lại trên trang.","warning");
    }
  }
  function propose(action,token,automatic=false,chosen) {
    const task=QuizActions.resolve(action,token,chosen);
    if(task.info) {line(task.info);return;}
    const def=QuizIntent.controls.get(action.name);
    if(task.options) {
      confirmCard("Chọn đề để tiếp tục · "+def.label,"Xem trước",token,
        row=>propose(action,token,false,row),task.options);
    } else if(automatic && !def.check) execute(task,token);
    else {
      const follow=["remove","deleteAll","share","access","finish","clearWrong","clearHistory"].includes(action.name);
      const label=follow?"Mở xác nhận":def.check?"Xác nhận":"Thực hiện";
      confirmCard(task.label+(follow?"\nKiểm tra lại trên màn hình tiếp theo.":""),label,token,()=>{
        const refreshed=QuizActions.resolve(action,token,chosen);
        if(!refreshed.apply || task.label!==refreshed.label) return status(QuizActions.stale);
        execute(refreshed,token);
      });
    }
  }
  function local(question,action,automatic) {
    discard("Đã bỏ đề xuất trước.");
    status("");input.value="";fit();
    line(question,true);el("examples").hidden=true;el("messages").querySelector(".help-welcome")?.remove();
    try {propose(action,QuizActions.snapshot(),automatic);}
    catch(e) {line(e.message);}
  }

  // Generated content is data only. Check the same parser as the editor
  // without changing the live title, and never replace a draft or its images.
  function offerDraft(answer,token,question) {
    if(!["dashboard","creator","ai-generator"].includes(token.screen) ||
      !QuizActions.current(token) || !/^(?:Câu\s*1[.:]|1[.:)])/im.test(answer)) return;
    const raw=answer.replace(/^\x60{3}[^\n]*$/gm,"").trim();
    if(raw.length>32000 || /\[HINHANH:|__IMG_TOKEN_|<\s*\/?\w+[^>]*>|data:image/i.test(raw)) return;
    const parsed=parseRawQuestions(raw,false);
    if(!parsed.totalCount || parsed.skippedCount || parsed.validCount!==parsed.totalCount) {
      line("Bản trả lời còn câu chưa đủ phương án hoặc đáp án. Hãy yêu cầu sửa trước khi đưa vào trình soạn.");
      return;
    }
    const expected=question.match(/(\d+)\s*câu/i);
    const note=expected && +expected[1]!==parsed.totalCount?" (yêu cầu "+expected[1]+" câu)":"";
    const empty=()=>!by("smart-text-input").value.trim() && !manualQuestionsList.length &&
      !AppState.ocrImages?.length && !window.uploadedOcrImages?.length && !draftTask;
    function by(id){return document.getElementById(id);}
    if(token.screen!=="dashboard" && !empty()) return line("Đang có bản soạn. Hãy lưu hoặc xử lý bản đó trước khi chuyển đề mới.");
    confirmCard("Đã đọc "+parsed.totalCount+" câu có đáp án"+note+". Kiểm tra nội dung trong bản nháp trước khi lưu.",
      "Đưa vào bản soạn",token,()=>execute({label:"Mở bản nháp · "+parsed.totalCount+" câu",apply:()=>{
        if(token.screen==="ai-generator") closeAiGeneratorModal();
        if(token.screen==="dashboard") openCreator();
        if(!empty()) throw new Error("Đang có bản soạn. Chưa thay đổi nội dung.");
        if(!document.querySelector("#view-creator.active")) switchView("view-creator");
        document.querySelector('[data-tab="tab-smart-paste"]').click();
        const area=by("smart-text-input");
        area.value=raw;area.dispatchEvent(new Event("input",{bubbles:true}));
        updateSmartParsePreview();
        if(!by("input-quiz-title").value.trim()) by("input-quiz-title").value="Đề ôn tập · "+parsed.totalCount+" câu";
        by("input-quiz-title").focus();
      }},token));
  }

  function requestQuestion(question,context,send) {
    el("examples").hidden=true;el("messages").querySelector(".help-welcome")?.remove();
    const title="Câu "+context.number+" · "+QuizCloud.shared.label+" · 1 lượt\n"+context.body+
      "\n\nChỉ gửi yêu cầu và phần chữ ở trên. Lượt này không lưu vào lịch sử.";
    confirmCard(title,"Gửi cho AI",context.token,()=>{
      if(input.value.trim()!==question) return status("Yêu cầu đã đổi. Hãy gửi lại.");
      send(question,context);
    });
  }
  function offerCorrection(text,context) {
    if(text.length>32000 || /\[HINHANH:|__IMG_TOKEN_|<\s*\/?\w+[^>]*>|data:image/i.test(text)) return;
    const parsed=parseRawQuestions(text,false);
    if(parsed.totalCount!==1 || parsed.validCount!==1 || parsed.skippedCount) return line("Chưa nhận diện được đúng một câu hoàn chỉnh để thay thế.");
    confirmCard("Thay câu "+context.number+" trong bản nháp bằng nội dung trên? Hình minh họa cũ được giữ nguyên.",
      "Thay trong bản nháp",context.token,()=>execute({label:"Chỉnh sửa câu "+context.number,
        apply:()=>context.apply(parsed.questions[0])},context.token));
  }
  return {init,current,reset,refresh,disabled,get pending(){return !!pending;},propose,local,offerDraft,discard,requestQuestion,offerCorrection};
}
