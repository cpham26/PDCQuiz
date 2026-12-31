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
    hint.textContent=enabled?quizText(QuizIntent.screens[s]):quizText("Điều khiển PDC Quiz");
    el("action-list").hidden=!enabled;
    input.placeholder=enabled?quizText("Bạn muốn làm gì?"):quizText("Hỏi bất kỳ điều gì…");
    const welcome=el("messages").querySelector(".help-welcome");
    if(welcome && !QuizCloud.shared) {
      welcome.querySelector("p").textContent=quizText("Chưa có mô hình AI đang hoạt động.");
      welcome.querySelector("span").textContent=quizText("Mở Lịch sử để xem lại các cuộc trò chuyện đã lưu.");
    } else if(welcome) {
      welcome.querySelector("p").textContent=enabled?quizText("Bạn muốn làm gì?"):quizText("Bạn muốn hỏi gì hôm nay?");
      welcome.querySelector("span").textContent=enabled?
        quizText("Thử tìm đề, chỉnh giao diện hoặc thiết lập bài thi. Bạn duyệt trước khi lưu, chia sẻ hay xóa."):
        quizText("Nhập câu hỏi hoặc đính kèm tài liệu để cùng đọc, dịch và phân tích.");
    }
    for(const el of document.querySelectorAll("#help-examples button")) el.hidden=enabled;
    el("examples").querySelectorAll("[data-task]").forEach(b=>b.remove());
    if(enabled) for(const text of examples[s]||[]) el("examples").append(suggestion(quizText(text)));
    if(listing && listing.dataset.screen!==s) {listing.remove();listing=null;}
  }
  // Only exact examples on the current screen qualify as local commands.
  // Free-form text, user titles and chat history never go through translation.
  function exampleAction(text,screen) {
    if(!QuizLocale.en) return null;
    const key=text.replace(/^\/\s*/,"").trim().toLowerCase();
    const example=examples[screen]?.find(item=>quizText(item).toLowerCase()===key);
    if(!example) return null;
    const action=QuizLanguage.local(example,screen);
    if(action?.name==="rename") action.value="Review";
    if(action?.target==="Toán") action.target="math";
    return action;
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
    const labels=[...QuizIntent.controls.values()].filter(d=>d.views.includes(s)).map(d=>quizText(d.label));
    if(!labels.length) return status(quizText("Hãy đóng hộp thoại hiện tại để thao tác."));
    listing=line(quizText(QuizIntent.screens[s])+" · "+labels.join(" · "));
    listing.dataset.screen=s;
    const choices=document.createElement("div");choices.className="help-choices";
    for(const text of examples[s]||[]) choices.append(suggestion(quizText(text)));
    listing.append(choices);
    el("messages").scrollTop=listing.offsetTop;
  }
  function init() {
    QuizActions.init();
    document.addEventListener("quiz-language",()=>{listing?.remove();listing=null;});
    toggle.onclick=()=>{
      if(!ready()) return;
      discard(quizText("Đã hủy thao tác."));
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
      select.setAttribute("aria-label",quizText("Chọn đề"));
      select.add(new Option(quizText("Chọn một đề…"),""));
      options.forEach(({q,own},i)=>{
        const tag=own?(QuizCloud.active?quizText("Tài khoản"):quizText("Trên máy")):quizText("Công khai");
        select.add(new Option((i+1)+". "+q.title+" · "+(q.category||quizText("Chưa phân môn"))+" · "+quizCount(q.questions?.length??q.count)+" · "+tag,String(i)));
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
    const cancel=button(quizText("Hủy"),()=>{
      if(pending!==card || !ready()) return;
      discard(quizText("Đã hủy thao tác."));input.focus();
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
        if(report.isConnected) report.firstElementChild.textContent=quizText("Chưa thực hiện được. Hãy kiểm tra lại trên trang.");
      });
    } catch(error) {
      report.firstElementChild.textContent=quizText("Chưa thực hiện được thao tác.");
      showToast(error.message||quizText("Hãy kiểm tra lại trên trang."),"warning");
    }
  }
  function propose(action,token,automatic=false,chosen) {
    const task=QuizActions.resolve(action,token,chosen);
    if(task.info) {line(task.info);return;}
    const def=QuizIntent.controls.get(action.name);
    if(task.options) {
      confirmCard(quizText("Chọn đề để tiếp tục · ")+quizText(def.label),quizText("Xem trước"),token,
        row=>propose(action,token,false,row),task.options);
    } else if(automatic && !def.check) execute(task,token);
    else {
      const follow=["remove","deleteAll","share","access","finish","clearWrong","clearHistory"].includes(action.name);
      const label=follow?quizText("Mở xác nhận"):def.check?quizText("Xác nhận"):quizText("Thực hiện");
      confirmCard(task.label+(follow?quizText("\nKiểm tra lại trên màn hình tiếp theo."):""),label,token,()=>{
        const refreshed=QuizActions.resolve(action,token,chosen);
        if(!refreshed.apply || task.label!==refreshed.label) return status(QuizActions.stale);
        execute(refreshed,token);
      });
    }
  }
  function local(question,action,automatic) {
    discard(quizText("Đã bỏ đề xuất trước."));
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
      line(quizText("Bản trả lời còn câu chưa đủ phương án hoặc đáp án. Hãy yêu cầu sửa trước khi đưa vào trình soạn."));
      return;
    }
    const expected=question.match(/(\d+)\s*câu/i);
    const note=expected && +expected[1]!==parsed.totalCount?quizText(" (yêu cầu ")+expected[1]+quizText(" câu)"):"";
    const empty=()=>!by("smart-text-input").value.trim() && !manualQuestionsList.length &&
      !AppState.ocrImages?.length && !draftTask;
    function by(id){return document.getElementById(id);}
    if(token.screen!=="dashboard" && !empty()) return line(quizText("Đang có bản soạn. Hãy lưu hoặc xử lý bản đó trước khi chuyển đề mới."));
    confirmCard(quizText("Đã đọc ")+parsed.totalCount+quizText(" câu có đáp án")+note+quizText(". Kiểm tra nội dung trong bản nháp trước khi lưu."),
      quizText("Đưa vào bản soạn"),token,()=>execute({label:quizText("Mở bản nháp · ")+parsed.totalCount+quizText(" câu"),apply:()=>{
        if(token.screen==="ai-generator") closeAiGeneratorModal();
        if(token.screen==="dashboard") openCreator();
        if(!empty()) throw new Error(quizText("Đang có bản soạn. Chưa thay đổi nội dung."));
        if(!document.querySelector("#view-creator.active")) switchView("view-creator");
        document.querySelector('[data-tab="tab-smart-paste"]').click();
        const area=by("smart-text-input");
        area.value=raw;area.dispatchEvent(new Event("input",{bubbles:true}));
        updateSmartParsePreview();
        if(!by("input-quiz-title").value.trim()) by("input-quiz-title").value=quizText("Đề ôn tập · ")+parsed.totalCount+quizText(" câu");
        by("input-quiz-title").focus();
      }},token));
  }

  function requestQuestion(question,context,send) {
    el("examples").hidden=true;el("messages").querySelector(".help-welcome")?.remove();
    const title=quizText("Câu ")+context.number+" · "+QuizCloud.shared.label+quizText(" · 1 lượt\n")+context.body+
      quizText("\n\nChỉ gửi yêu cầu và phần chữ ở trên. Lượt này không lưu vào lịch sử.");
    confirmCard(title,quizText("Gửi cho AI"),context.token,()=>{
      if(input.value.trim()!==question) return status(quizText("Yêu cầu đã đổi. Hãy gửi lại."));
      send(question,context);
    });
  }
  function offerCorrection(text,context) {
    if(text.length>32000 || /\[HINHANH:|__IMG_TOKEN_|<\s*\/?\w+[^>]*>|data:image/i.test(text)) return;
    const parsed=parseRawQuestions(text,false);
    if(parsed.totalCount!==1 || parsed.validCount!==1 || parsed.skippedCount) return line(quizText("Chưa nhận diện được đúng một câu hoàn chỉnh để thay thế."));
    confirmCard(quizText("Thay câu ")+context.number+quizText(" trong bản nháp bằng nội dung trên? Hình minh họa cũ được giữ nguyên."),
      quizText("Thay trong bản nháp"),context.token,()=>execute({label:quizText("Chỉnh sửa câu ")+context.number,
        apply:()=>context.apply(parsed.questions[0])},context.token));
  }
  return {init,current,reset,refresh,disabled,exampleAction,get pending(){return !!pending;},propose,local,offerDraft,discard,requestQuestion,offerCorrection};
}
