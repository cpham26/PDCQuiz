// Private history lives on the account. Keep only the current view in memory.
function createChatHistory(el,{open,removed,canSwitch,focusRoom}) {
  let rows=[],request;
  const panel=el("archive"),toggle=el("history"),list=el("threads"),filter=el("filter");
  const note=el("archive-status"),retry=el("retry");
  const date=()=>new Intl.DateTimeFormat(QuizLocale.tag,{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
  function display(visible) {
    request?.abort();request=null;
    rows=[];filter.value="";list.replaceChildren();note.textContent="";
    list.inert=false;retry.hidden=true;
    panel.hidden=!visible;el("room").hidden=visible;
    toggle.setAttribute("aria-expanded",String(visible));
    toggle.querySelector("span").textContent=visible?quizText("Quay lại"):quizText("Lịch sử");
  }
  function draw() {
    const query=foldQuery(filter.value);
    list.replaceChildren();
    const matches=rows.filter(row=>foldQuery(row.title).includes(query));
    note.textContent=!rows.length?quizText("Chưa có cuộc trò chuyện nào được lưu."):
      !matches.length?quizText("Không tìm thấy cuộc trò chuyện."):rows.length+quizText("/50 cuộc trò chuyện · Chỉ lưu phần hỏi đáp.");
    const format=date();
    for(const row of matches) {
      const item=document.createElement("div"),view=document.createElement("button");
      const title=document.createElement("strong"),meta=document.createElement("span");
      title.textContent=row.title;
      meta.textContent=format.format(row.updated)+" · "+row.count+(QuizLocale.en && row.count===1?" turn":quizText(" lượt"));
      view.type="button";view.className="thread-open";view.append(title,meta);
      const remove=document.createElement("button");
      remove.type="button";remove.className="icon-control thread-delete";
      remove.setAttribute("aria-label",quizText("Xóa cuộc trò chuyện ")+row.title);
      remove.title=quizText("Xóa cuộc trò chuyện");remove.innerHTML=glyph("trash");
      const target={id:row.id,version:row.version};
      view.onclick=()=>{if(canSwitch()) load("chatRead",target);};
      remove.onclick=()=>{
        if(confirm(quizText("Xóa cuộc trò chuyện này khỏi tài khoản trên mọi thiết bị? Không thể hoàn tác.")))
          load("chatDelete",target);
      };
      item.append(view,remove);list.append(item);
    }
  }
  async function load(action,target) {
    if(request || panel.hidden || !QuizCloud.signedIn) return;
    const ctrl=request=new AbortController();
    list.inert=true;retry.hidden=true;
    note.textContent=action==="chatDelete"?quizText("Đang xóa…"):quizText("Đang tải…");
    try {
      const data=await QuizCloud.chatHistory(action,target,ctrl.signal);
      if(ctrl.signal.aborted || panel.hidden) return;
      if(action==="chatRead") {display(false);open(data);return;}
      if(action==="chatDelete") removed(target.id);
      rows=data.chats;
      draw();
    } catch(e) {
      if(ctrl.signal.aborted) return;
      rows=[];list.replaceChildren();
      note.textContent=e.status===409?quizText("Lịch sử đã thay đổi. Hãy tải lại."):e.status===429?
        quizText("Bạn thao tác quá nhanh. Hãy thử lại sau một phút."):quizText("Chưa kết nối được với lịch sử. Hãy thử lại.");
      retry.hidden=false;
    } finally {
      if(request===ctrl) {request=null;list.inert=false;}
    }
  }
  function back() {display(false);focusRoom();}
  function init() {
    document.addEventListener("quiz-language",()=>{
      toggle.querySelector("span").textContent=panel.hidden?quizText("Lịch sử"):quizText("Quay lại");
      if(!panel.hidden && !request && retry.hidden) draw();
    });
    toggle.onclick=()=>{
      if(!panel.hidden) return back();
      display(true);load("chatList");
    };
    filter.oninput=()=>{if(!request && retry.hidden) draw();};
    retry.onclick=()=>load("chatList");
  }
  return {init,back,reset:()=>display(false),get visible(){return !panel.hidden;}};
}
