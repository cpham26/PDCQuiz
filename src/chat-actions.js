// Capabilities are resolved locally from the current screen and active library.
// No selectors, paths, IDs or callbacks are supplied by the model.
const QuizActions = (() => {
  const {fold,controls,validate,screens}=QuizIntent;
  const by=id=>document.getElementById(id);
  const one=selector=>document.querySelector(selector);
  const unavailable="Thao tác này chưa khả dụng trên màn hình hiện tại.";
  const stale="Màn hình hoặc dữ liệu vừa thay đổi. Hãy yêu cầu lại thao tác.";
  const fail=message=>{throw new Error(message);};
  const need=(ok,message=unavailable)=>{if(!ok) fail(message===unavailable||message===stale?quizText(message):message);};
  let generation=0,lastCard,navigation;
  function invalidate() {generation++;lastCard=null;}
  function moved(records) {
    for(const {target,oldValue} of records) {
      const state=target.classList.contains("view")?"active":"open";
      if(target.classList.contains(state)!==(oldValue||"").split(/\s+/).includes(state)) {
        invalidate();break;
      }
    }
  }
  function init() {
    // Even a round trip to the same view invalidates the previous intent.
    navigation=new MutationObserver(moved);
    for(const node of document.querySelectorAll(".view,.modal-backdrop"))
      navigation.observe(node,{attributes:true,attributeFilter:["class"],attributeOldValue:true});
    document.addEventListener("focusin",e=>{
      const card=e.target.closest(".edit-question-card,#manual-questions-container .preview-question-card");
      if(card) lastCard=new WeakRef(card);
      else if(e.target.closest(".view")) lastCard=null;
    });
    const changed=e=>{
      if(e.target.closest(".view,.modal-backdrop") && !by("help-chat").contains(e.target)) generation++;
    };
    for(const type of ["input","change","click"]) document.addEventListener(type,changed,true);
  }
  function screen() {
    const modal=one("dialog[open]:not(#help-chat),.modal-backdrop.open,.nav-page.open");
    const id=modal?(modal.id==="browse-panel"?"browse":modal.id.replace(/^modal-/,"")):
      one(".view.active")?.id.slice(5);
    return Object.hasOwn(screens,id)?id:"blocked";
  }
  function snapshot() {
    if(navigation) moved(navigation.takeRecords());
    return {screen:screen(),generation,view:one(".view.active"),cloud:QuizCloud.active,
      shared:QuizCloud.shared?.revision,library:AppState.quizzes,editing:AppState.currentEditingQuizId,
      session:AppState.session,index:AppState.session?.currentIndex,setup:targetQuizForSetup,
      browse:one("#browse-list .btn-primary")};
  }
  function current(token) {
    const now=snapshot();
    return QuizCloud.signedIn && !!QuizCloud.shared && !document.body.inert && !document.hidden &&
      !document.documentElement.style.visibility && !libraryBusy &&
      Object.keys(now).every(key=>token[key]===now[key]);
  }
  function available(el) {
    return el?.isConnected && !el.matches(":disabled,[aria-disabled=true]") &&
      !el.closest("[hidden],[inert]") && el.getClientRects().length && getComputedStyle(el).visibility==="visible";
  }
  function click(el) {
    need(available(el));
    return ()=>{need(available(el));el.click();};
  }
  function fill(el,value,type="input") {
    need(el && !el.disabled && !el.readOnly);
    el.value=String(value);
    el.dispatchEvent(new Event(type,{bubbles:true}));
  }
  const describeStyle=a=>[
    {light:quizText("Sáng"),dark:quizText("Tối"),system:quizText("Theo hệ thống")}[a.theme],{mono:quizText("Đen trắng"),color:quizText("Có màu")}[a.palette],
    a.color,a.transparency!==undefined && quizText("Độ trong suốt ")+a.transparency+"%",
    a.intensity!==undefined && quizText("Độ đậm ")+a.intensity+"%",a.solid!==undefined && (a.solid?quizText("Tắt kính"):quizText("Bật kính")),
    a.motion!==undefined && (a.motion?quizText("Cho phép chuyển động"):quizText("Giảm chuyển động"))
  ].filter(Boolean).join(" · ");

  // A summary of local scores is computed on demand. Never include account
  // identifiers, question text, notes or titles in an automatic request.
  function analysis() {
    const rows=getQuizHistory().slice(0,12);
    if(!rows.length) return quizText("Chưa có lượt làm bài trong thư viện đang dùng. Hoàn thành một bài để xem phân tích.");
    const scores=rows.map(r=>Math.round(Math.max(0,Math.min(100,r.percent??(r.score10??r.score)*10))));
    const avg=values=>Math.round(values.reduce((s,v)=>s+v,0)/values.length);
    const total=rows.reduce((n,r)=>n+(r.total||0),0);
    const misses=rows.reduce((n,r)=>n+(r.skippedCount||0),0);
    const trend=Math.floor(scores.length/2);
    const diff=trend?avg(scores.slice(0,trend))-avg(scores.slice(-trend)):0;
    const weak=avg(scores)<75;
    return [quizFormat("Điểm trung bình của {0} lượt gần nhất là {1}%. Lượt mới nhất đạt {2}%.",rows.length,avg(scores),scores[0]),
      trend?quizText("So với ")+trend+quizText(" lượt trước, ")+trend+quizText(" lượt gần nhất ")+(diff?(diff>0?quizText("tăng "):quizText("giảm "))+Math.abs(diff)+quizText(" điểm phần trăm."):quizText("giữ nguyên điểm trung bình.")):"",
      misses?quizText("Bạn bỏ trống ")+misses+quizText(" trên ")+total+quizText(" câu. Hãy chia thời gian cho từng nhóm câu và dành 5 phút cuối kiểm tra lại."):"",
      weak?quizText("Hôm nay, luyện lại các câu sai theo từng nhóm nhỏ. Ngày mai, thi thử lại và đối chiếu kết quả."):
        quizText("Hôm nay, ôn lại câu sai. Sau hai ngày, thử một đề đảo thứ tự câu và đáp án để kiểm tra khả năng ghi nhớ.")
    ].filter(Boolean).join("\n");
  }

  const modeLabels={EXAM:"Thi thử",PRACTICE:"Ôn tập",FLASHCARD:"Flashcard",SURVIVAL:"Sinh tồn"};
  function matches(a) {
    const key=fold(a.target||"");
    const own=AppState.quizzes.map(q=>({q,own:true}));
    const catalog=a.name==="study" && !a.latest ?Array.from(QuizCloud.catalog?.entries||[],q=>({q,own:false})):[];
    const rows=own.concat(catalog);
    if(!key || key==="*") {
      if(!a.latest) return rows;
      const recent=getQuizHistory().find(r=>own.some(({q})=>q.id===r.quizId));
      return recent?own.filter(({q})=>q.id===recent.quizId):own.slice(0,1);
    }
    const exact=rows.filter(({q})=>fold(q.title)===key);
    const found=exact.length?exact:rows.filter(({q})=>[q.title,q.category].some(s=>fold(s||"").includes(key)));
    if(!a.latest) return found;
    const recent=getQuizHistory().find(r=>found.some(({q})=>q.id===r.quizId));
    return recent?found.filter(({q})=>q.id===recent.quizId):found.slice(0,1);
  }
  function setup(a,quiz,already) {
    const mode=a.mode||(a.minutes?"EXAM":already?currentSetupMode:"PRACTICE");
    const total=quiz.questions.length;
    need(!a.limit || a.limit<=total,quizText("Đề chỉ có ")+total+quizText(" câu. Hãy chọn số câu nhỏ hơn."));
    const items=[quizText(modeLabels[mode]),quiz.title,a.minutes && a.minutes+quizText(" phút"),a.limit && quizCount(a.limit),
      a.shuffleQ!==undefined && (a.shuffleQ?quizText("Đảo câu hỏi"):quizText("Giữ thứ tự câu")),
      a.shuffleA!==undefined && (a.shuffleA?quizText("Đảo đáp án"):quizText("Giữ thứ tự đáp án"))];
    return {label:items.filter(Boolean).join(" · "),apply:()=>{
      if(!already) openSetupModal(quiz.id,mode);
      else updateModeSelectionCards(mode);
      if(a.minutes) fill(by("input-custom-duration"),a.minutes);
      if(a.limit) {
        const list=by("select-question-limit");
        if(a.limit<total && ![...list.options].some(o=>o.value===String(a.limit)))
          list.add(new Option(quizText("Chọn ngẫu nhiên ")+quizCount(a.limit),String(a.limit)));
        fill(list,a.limit===total?"ALL":a.limit,"change");
      }
      if(a.shuffleQ!==undefined) by("toggle-shuffle-questions").checked=a.shuffleQ;
      if(a.shuffleA!==undefined) by("toggle-shuffle-options").checked=a.shuffleA;
    }};
  }

  function library(a,s,row) {
    const already=s==="setup", editing=["creator","edit-quiz"].includes(s);
    if(!row && !already && !editing) {
      const options=matches(a);
      need(options.length,quizText("Chưa tìm thấy đề phù hợp trong thư viện đang dùng. Hãy tìm theo từ khóa hoặc thử tên khác."));
      if(options.length>1 || !a.target && a.name!=="study") return {options};
      row=options[0];
    }
    if(already) {
      const q=targetQuizForSetup;
      need(q && (!a.target || [q.title,"đề này","này"].some(v=>fold(v)===fold(a.target))),quizText("Hãy đóng phần thiết lập trước khi chọn đề khác."));
      row={q,own:AppState.quizzes.includes(q)};
    }
    if(row && !row.own) {
      need(a.name==="study",quizText("Bạn chỉ có thể xem và làm đề công khai của người khác."));
      if(!already) {
        need(Array.from(QuizCloud.catalog.entries).includes(row.q),stale);
        return {label:quizText("Xem đề công khai · ")+row.q.title,apply:()=>QuizCloud.catalog.open(row.q.key)};
      }
    }
    const quiz=row?.q;
    if(quiz && row.own) need(AppState.quizzes.includes(quiz),stale);
    if(a.name==="study") return setup(a,quiz,already);
    if(a.name==="rename") {
      const input=s==="creator"?"input-quiz-title":"edit-quiz-title";
      const title=editing?by(input).value:quiz.title;
      need(!editing || !a.target || fold(a.target)===fold(title),quizText("Hãy hoàn tất đề đang sửa trước."));
      need(a.value.length<=160,quizText("Hãy chọn tên đề ngắn hơn."));
      return {label:quizText("Đổi tên bản nháp")+(title?" “"+title+"”":"")+quizText(" thành “")+a.value+"”",apply:()=>{
        if(already) closeSetupModal();
        if(!editing) openEditQuiz(quiz.id);
        fill(by(input),a.value);by(input).focus();
      }};
    }
    const id=quiz.id;
    if(a.name==="access") {
      need(QuizCloud.active,quizText("Đề trên máy chưa được gửi lên tài khoản. Mở Tài khoản và đồng bộ để chọn đề và quyền chia sẻ."));
      const visible=!!QuizCloud.link(id);
      if(a.visibility && visible===(a.visibility==="public")) return {info:quizText("Đề này đã ở chế độ ")+(visible?quizText("công khai."):quizText("riêng tư."))};
      return {label:quizText("Mở quyền riêng tư · ")+quiz.title+(a.visibility==="public"?quizText(" · Mọi người có thể sao chép cả ảnh và đáp án."):a.visibility==="private"?quizText(" · Liên kết cũ sẽ ngừng hoạt động."):""),
        apply:()=>QuizCloud.manage(id,a.visibility)};
    }
    const operation={edit:openEditQuiz,remove:openDeleteQuizModal,share:openShareQuizModal,
      codes:openMultiCodeModal,word:exportQuizDocxById,json:exportSingleQuiz,print:printQuizById}[a.name];
    need(operation);
    return {label:quizText(controls.get(a.name).label)+" · "+quiz.title,apply:()=>{
      if(already) closeSetupModal();
      return operation(id);
    }};
  }
  function editQuestion(a,s) {
    const i=a.index-1;
    if(s==="runner") {
      need(AppState.session.mode!=="SURVIVAL" && i<AppState.session.questions.length && !AppState.session.isSubmitted);
      return {label:quizText("Đến câu ")+a.index,apply:()=>loadQuestion(i)};
    }
    const edit=s==="edit-quiz";
    need(edit?editRawSnapshot===null:one('[data-tab="tab-manual-builder"].active'),
      edit?quizText("Hãy chuyển sang sửa bằng thẻ trước."):quizText("Chuyển sang Soạn thủ công trước để kiểm tra từng câu."));
    const q=(edit?editQuizQuestionsList:manualQuestionsList)[i];
    need(q,quizText("Không tìm thấy câu ")+a.index+".");
    const index=a.name==="correct"?a.value.toUpperCase().charCodeAt(0)-65:null;
    if(index!==null) need(index<q.options.length && q.options[index]?.trim(),quizText("Phương án chưa có nội dung."));
    const option=a.name==="option"?a.letter.toUpperCase().charCodeAt(0)-65:null;
    if(option!==null) need(option<q.options.length,quizText("Chưa có phương án này trong câu hỏi."));
    const label=quizText(controls.get(a.name).label)+(a.letter?" "+a.letter+quizText(" câu"):"")+" "+a.index+" · "+String(q.text).slice(0,100)+(a.value?" → "+a.value:"");
    return {label,apply:()=>{
      if(a.name==="removeQuestion" || a.name==="duplicate") {
        if(a.name==="duplicate") duplicateEditQuestion(i);
        else if(edit) deleteEditQuestion(i);
        else removeManualQuestion(i);
        by(edit?"edit-quiz-title":"input-quiz-title").dispatchEvent(new Event("input",{bubbles:true}));
        return;
      }
      if(a.name==="correct") (edit?setEditQuestionCorrect:setManualCorrect)(i,index);
      if(a.name==="option") q.options[option]=a.value;
      if(a.name==="revise") q.text=a.value;
      if(a.name==="solution") q.explanation=a.value;
      if(a.name!=="question") {
        if(edit) renderEditQuestionsList();else renderManualQuestions();
      }
      const card=edit?by("edit-q-card-"+i):document.querySelectorAll("#manual-questions-container .preview-question-card")[i];
      const field=card?.querySelector("textarea");
      field?.focus({preventScroll:true});card?.scrollIntoView({block:"center"});
      if(edit && a.name!=="question") by("edit-quiz-title").dispatchEvent(new Event("input",{bubbles:true}));
    }};
  }

  const buttons={
    account:"sync-avatar",appearance:"btn-palette-toggle",fullscreen:"btn-fullscreen",help:"guide-open",
    keys:"btn-open-shortcuts",stats:"btn-open-analytics",wrong:"btn-open-mistake-vault",home:"btn-nav-home",
    backup:"btn-export-all",restore:"btn-import-all",deleteAll:"btn-delete-all-quizzes",
    cards:"tab-btn-edit-cards",raw:"tab-btn-edit-text",audit:"btn-open-gemini-modal",preview:"btn-toggle-parsed-preview",
    saveStart:"btn-save-and-start-quiz",next:"btn-next-question",prev:"btn-prev-question",
    note:"btn-toggle-note",flip:"btn-flashcard-flip-btn",mastered:"btn-flashcard-mastered",again:"btn-flashcard-need-review",
    finish:"btn-finish-quiz",restart:"btn-runner-restart",retry:"btn-retry-all",retryWrong:"btn-retry-wrongs",
    tutor:"btn-ai-tutor-wrongs",printResult:"btn-print-result",wordResult:"btn-export-docx-result",
    editResult:"btn-edit-current-quiz-result",clearHistory:"btn-clear-test-history",clearWrong:"btn-clear-mistake-vault"
  };
  const closeButtons={setup:"btn-close-setup-modal",analytics:"btn-close-analytics","mistake-vault":"btn-close-mistake-vault",
    "ai-generator":"btn-close-ai-generator","ai-tutor":"btn-close-ai-tutor",browse:"browse-close"};
  function resolve(request,token,row) {
    need(current(token),stale);
    const s=token.screen,a=validate(request,s);
    need(a);
    const name=a.name,def=controls.get(name);
    const edit=s==="edit-quiz";
    if(["study","rename","edit","share","access","remove","codes","word","json","print"].includes(name))
      return library(a,s,row);
    if(a.index) return editQuestion(a,s);
    const action=(apply,label=quizText(def.label))=>({apply,label});
    switch(name) {
      case "next":
        need(token.index+1<token.session.questions.length,quizText("Đã đến câu cuối. Dùng Nộp bài khi bạn đã sẵn sàng."));
        return action(click(by(buttons.next)));
      case "analysis":return {info:analysis()};
      case "style":return action(()=>Appearance.configure(a),describeStyle(a));
      case "shortcuts":return action(()=>{
        by("toggle-setup-shortcuts").checked=a.enabled;
        if(s!=="setup") {
          setShortcutsEnabled(a.enabled);
          by("toggle-shortcuts-enabled").checked=a.enabled;
        }
      },a.enabled?quizText("Bật phím tắt"):quizText("Tắt phím tắt"));
      case "sound":return action(()=>{if(isSoundEnabled()!==a.enabled) toggleSoundSetting();},a.enabled?quizText("Bật âm thanh"):quizText("Tắt âm thanh"));
      case "filter":case "search":case "reset":{
        const match=name==="filter" && [...by("category-filters").options].find(o=>fold(o.textContent)===fold(a.target));
        if(name==="filter") need(match,quizText("Chưa thấy môn đó. Thử tìm đề theo từ khóa."));
        return action(()=>{
          AppState.activeFilter=match?.value||"ALL";
          fill(by("search-input"),name==="search"?a.target:"");
          by("search-input").focus();
        },quizText(def.label)+(a.target?" · "+a.target:""));
      }
      case "grid":case "list":return action(click(one('[data-layout="'+name+'"]')));
      case "practiceWrong":
        need(getMistakeVault().length,quizText("Bạn chưa có câu sai để ôn."));
        return action(startPracticeMistakeVault);
      case "close":return action(click(by(closeButtons[s])));
      case "newQuiz":return action(()=>{
        openCreator();if(a.value) fill(by("input-quiz-title"),a.value);
        if(a.minutes) fill(by("input-quiz-time"),a.minutes);
      },[quizText(def.label),a.value,a.minutes && a.minutes+quizText(" phút")].filter(Boolean).join(" · "));
      case "generator":return action(()=>s==="dashboard"?by("btn-hero-ai").click():openAiGeneratorModal());
      case "paste":case "manual":case "upload":case "ocr":case "add":{
        if(name==="add" && edit) return action(click(by("btn-edit-add-question-top")));
        const tab={paste:"smart-paste",manual:"manual-builder",add:"manual-builder",upload:"upload-file",ocr:"ai-ocr"}[name];
        const btn=one('[data-tab="tab-'+tab+'"]');
        need(btn && !btn.disabled);
        return action(()=>{
          if(s==="dashboard") openCreator();
          btn.click();if(name==="add" && btn.classList.contains("active")) addManualQuestion();
        });
      }
      case "subject":case "description":case "duration":{
        const id=(edit?"edit":"input")+"-quiz-"+{subject:"category",description:"desc",duration:"time"}[name];
        return action(()=>fill(by(id),a.value??a.minutes),quizText(def.label)+" · "+(a.value??a.minutes+quizText(" phút")));
      }
      case "start":return action(click(s==="setup"?by("btn-start-quiz-now"):token.browse),
        s==="setup"?quizText("Bắt đầu làm bài · ")+targetQuizForSetup.title:quizText("Mở thiết lập bài công khai"));
      case "save":case "saveCopy":case "saveStart":{
        const title=by((edit?"edit":"input")+"-quiz-title").value.trim();
        need(title,quizText("Nhập tên đề trước khi lưu."));
        const copy=name==="saveCopy";
        const ids=edit?["top","bottom"].map(end=>"btn-edit-quiz-save-"+(copy?"copy-":"")+end):
          [copy?"btn-save-as-copy-quiz":name==="save"?"btn-save-quiz":buttons.saveStart];
        return action(click(ids.map(by).find(available)),(edit&&!copy?quizText("Ghi đè đề đang sửa"):quizText(def.label))+" · "+title+
          (QuizCloud.active?quizText(" · Tài khoản"):quizText(" · Trên máy")));
      }
      case "flag":case "focus":{
        const focus=name==="focus",on=focus?document.body.classList.contains("focus-mode"):AppState.session.flags.has(token.index);
        const enabled=a.enabled??!on;
        if(enabled===on) return {info:quizText("Đã ở trạng thái bạn yêu cầu.")};
        return action(focus?toggleFocusMode:toggleFlagCurrentQuestion,focus?(enabled?quizText("Bật tập trung"):quizText("Tắt tập trung")):
          (enabled?quizText("Đánh dấu câu "):quizText("Bỏ đánh dấu câu "))+(token.index+1));
      }
      case "auto":return action(()=>setAutoAdvanceSetting(a.value),a.value==="off"?quizText("Tắt tự chuyển câu"):quizText("Tự chuyển câu sau ")+a.value+quizText(" giây"));
      case "review":return action(click(one('[data-review-filter="'+(a.filter||"ALL")+'"]')),
        {WRONG:quizText("Xem câu sai"),CORRECT:quizText("Xem câu đúng"),ALL:quizText("Xem tất cả câu")}[a.filter||"ALL"]);
      default:{
        const el=by(buttons[name]);
        // Library menu entries are normally hidden until the user opens that menu.
        if(["backup","restore","deleteAll","help","keys","home"].includes(name)) {
          need(el && !el.disabled);
          return action(()=>el.click(),name==="home"?quizText("Về thư viện và rời màn hình hiện tại"):quizText(def.label));
        }
        return action(click(el));
      }
    }
  }

  function questionContext(text,token) {
    const key=fold(text);
    const match=key.match(/^(?:(?:hay|vui long|ban) )?(giai thich|sua|viet lai|chinh sua|kiem tra|goi y)(?: giup toi)? (?:cau hoi|cau|phan) (?:so )?(nay|dang xem|\d+)(?: |$)/);
    if(!match || !["edit-quiz","creator","runner","result"].includes(token.screen)) return;
    const runner=["runner","result"].includes(token.screen);
    const edit=token.screen==="edit-quiz";
    const rewrite=/^(sua|viet lai|chinh sua)$/.test(match[1]);
    need(!runner || !rewrite,quizText("Hãy mở trình sửa đề để thay đổi câu hỏi."));
    if(!runner) need(edit?editRawSnapshot===null:one('[data-tab="tab-manual-builder"].active'),
      quizText("Chuyển sang chế độ soạn từng câu rồi thử lại."));
    const questions=runner?token.session.questions:edit?editQuizQuestionsList:manualQuestionsList;
    const selectedCard=lastCard?.deref();
    const focused=selectedCard?.isConnected?[...document.querySelectorAll(edit?".edit-question-card":"#manual-questions-container .preview-question-card")].indexOf(selectedCard):-1;
    const i=Number.isInteger(+match[2])?+match[2]-1:token.screen==="runner"?token.index:questions.length===1?0:focused;
    need(QuizLanguage.agrees(text,{index:i+1}),quizText("Hãy chọn một câu duy nhất."));
    const q=questions[i];
    need(q && q.text.trim(),quizText("Hãy nêu rõ số câu, ví dụ “Sửa câu 2 giúp tôi”."));
    const body=[q.text,...q.options.map((option,k)=>String.fromCharCode(65+k)+". "+option)].join("\n");
    need(body.length<12000 && !PdcGuide.secret(body) && !/data:image|\[HINHANH:/i.test(body),
      quizText("Nội dung quá dài hoặc chứa dữ liệu nhạy cảm. Hãy kiểm tra lại."));
    return {token,rewrite,body,number:i+1,apply:next=>{
      need(!runner && rewrite && (edit?editQuizQuestionsList:manualQuestionsList)[i]===q,stale);
      Object.assign(q,{text:next.text,options:[...next.options],correctIndex:next.correctIndex,
        explanation:next.explanation||"",hasValidAnswer:true});
      delete q.hasConflictingAnswers;
      if(edit) renderEditQuestionsList();else renderManualQuestions();
      by(edit?"edit-quiz-title":"input-quiz-title").dispatchEvent(new Event("input",{bubbles:true}));
      const card=edit?by("edit-q-card-"+i):document.querySelectorAll("#manual-questions-container .preview-question-card")[i];
      card?.scrollIntoView({block:"center"});
    }};
  }
  return {init,invalidate,screen,snapshot,current,resolve,questionContext,get stale(){return quizText(stale);}};
})();
