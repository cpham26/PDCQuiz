const QuizOffice = (() => {
  const el = id => document.getElementById(id);
  const office = id => el("office-"+id);
  const help = id => el("help-"+id);
  const messages = {
    400:"Kiểm tra lại các ô. Không đưa khóa API hoặc liên kết vào thông báo.",
    401:"Phiên đã hết. Hãy đăng nhập lại.",
    403:"Bạn chưa có quyền hoặc tính năng đã tắt. Hãy tải lại trang.",
    409:"Cấu hình hoặc số lượt vừa thay đổi. Tải lại trước khi thử tiếp.",
    413:"Yêu cầu quá lớn. Hãy chia nhỏ nội dung hoặc giảm số ảnh.",
    429:"Đã đạt hạn mức hoặc gửi quá nhanh. Thử lại sau. Hạn mức ngày đặt lại lúc 7 giờ sáng.",
    timeout:"Nhà cung cấp phản hồi quá lâu. Hãy thử lại sau.",
    credentials:"Nhà cung cấp từ chối xác thực. Hãy kiểm tra khóa và quyền sử dụng API.",
    model:"Mã mô hình chưa hợp lệ hoặc chưa được cấp quyền.",
    quota:"Nhà cung cấp đang giới hạn lượt dùng hoặc đã hết số dư.",
    vision:"Cấu hình này chưa hỗ trợ ảnh.",
    unsupported:"Chưa hỗ trợ thao tác này. Bạn có thể nhập mã mô hình thủ công.",
    upstream:"Không đọc được phản hồi của nhà cung cấp. Hãy kiểm tra dịch vụ và mô hình."
  };
  const message = code => messages[code] || "Dịch vụ tạm thời không khả dụng. Hãy thử lại sau.";
  let settings, pending=false, generation=0, waiting, linked=false, chatRevision;
  const tabs = () => document.querySelectorAll("[data-office]");
  function tab(name) {
    for (const btn of tabs()) {
      const selected=btn.dataset.office===name;
      btn.setAttribute("aria-pressed",String(selected));
      office(btn.dataset.office).hidden=!selected;
    }
  }
  function status(text,failed=false) {
    office("status").textContent=text;
    office("status").classList.toggle("office-error",failed);
  }
  function selected() { return settings.providers.find(x=>x.id===office("route").value); }
  function profile() {
    const p=selected();
    office("address").textContent=p.base+" · "+p.protocol;
    const key=office("key");
    key.value="";
    key.required=!p.saved;
    key.placeholder=p.saved?"Đã lưu · Để trống để giữ nguyên":"Nhập khóa của "+p.label;
    office("key-info").textContent=p.saved?"Khóa chỉ dùng với "+p.label+". Nhập khóa mới để thay khóa đang lưu.":"Chỉ nhập khóa do "+p.label+" cấp. Khóa được mã hóa trên máy chủ.";
    office("models").replaceChildren();
    office("model").value=p.model;
    office("model").placeholder="Ví dụ "+p.example;
    office("model-info").textContent="Nhập mã mô hình hoặc chọn Tìm mô hình để kiểm tra khóa và xem danh sách.";
    office("active").checked=!settings.active || settings.active===p.id;
    office("active").disabled=settings.active===p.id;
    office("delete").hidden=!p.saved;
  }
  function draw(data,preferred) {
    settings=data;
    const live=data.providers.find(p=>p.id===data.active);
    office("live").textContent=data.enabled?"Đang bật · "+live.label:"Đang tắt";
    office("detail").textContent=live?live.label+" · "+live.model+" · "+data.perUser+" lượt/người/ngày":"Lưu khóa và chọn mô hình trước khi bật AI cho người dùng.";
    office("count").textContent=data.stats.used+" / "+data.total;
    office("users").textContent=data.stats.users;
    office("left").textContent=Math.max(0,data.total-data.stats.used);
    const breakdown=office("breakdown");
    breakdown.replaceChildren();
    for(const [id,name] of Object.entries({quiz:"Tạo đề",audit:"Rà soát",tutor:"Gia sư",ocr:"Đọc ảnh",help:"Trợ lý"})) {
      const group=document.createElement("div");
      const label=document.createElement("span"), count=document.createElement("strong");
      label.textContent=name;
      count.textContent=data.stats.kinds[id]||0;
      group.append(label,count);breakdown.append(group);
    }
    office("route").replaceChildren(...data.providers.map(p=>new Option(p.label+(p.id===data.active?" · Đã chọn":p.saved?" · Đã lưu":""),p.id)));
    office("route").value=preferred || data.active || data.providers[0].id;
    profile();
    office("enabled").checked=data.enabled;
    office("enabled").disabled=!live;
    office("enable-note").textContent=live?"Các yêu cầu sẽ dùng "+live.label+" · "+live.model+". Phí API tính theo tài khoản của bạn.":"Hãy chọn một cấu hình ở mục Nhà cung cấp trước.";
    office("chat").checked=data.chat;
    office("personal").value=data.perUser;
    office("total").value=data.total;
    office("tokens").value=data.maxTokens;
    office("announcement").value=data.notice;
    office("content").hidden=false;
  }
  async function work(action,payload={},preferred) {
    if (pending || !QuizCloud.admin) return;
    const n=generation;
    pending=true;
    office("retry").hidden=true;
    office("content").inert=true;
    status(action==="adminRead"?"Đang tải…":action==="adminModels"?"Đang lấy danh sách…":"Đang lưu…");
    try {
      const result=await QuizCloud.adminAction(action,{revision:settings?.revision,...payload});
      if (n!==generation) return;
      if (action==="adminModels") {
        const options=result.models.map(id=>new Option(id,id));
        office("models").replaceChildren(...options);
        office("model-info").textContent=options.length?"Đã tìm thấy "+options.length+" mô hình. Chọn hoặc gõ mã trong ô trên.":"Không có danh sách. Hãy nhập mã mô hình.";
        status("");
        office("content").inert=false;
        office("model").focus();
      } else {
        draw(result.overview || result,preferred);
        status(action==="adminRead"?"":payload.change==="remove"?"Đã xóa khóa và cấu hình.":payload.change==="profile"&&!result.overview.enabled?"Đã lưu. Vào Cài đặt để bật AI chung.":"Đã lưu thay đổi.");
      }
    } catch(error) {
      if (n!==generation) return;
      status(error.status?message(error.status):Object.values(messages).includes(error.message)?error.message:message(),true);
      office("retry").hidden=action!=="adminRead" && error.status!==409;
    } finally {
      if(n===generation) {
        pending=false;office("content").inert=false;
      }
    }
  }
  function open() {
    if (!QuizCloud.admin || el("office").open) return;
    el("sync-panel").close();
    office("content").hidden=true;
    tab("home");
    el("office").showModal();
    if (location.hash!=="#quan-tri" && !location.hash) history.replaceState(null,"","#quan-tri");
    work("adminRead");
  }
  function account(info) {
    office("open").hidden=office("account").hidden=!info.admin;
    office("notice").textContent=info.notice||"";
    office("notice").hidden=!info.notice;
    help("menu").hidden=help("open").hidden=info.chat===false;
    if (!info.admin && el("office").open) el("office").close();
    if (help("chat").open) {
      if (info.chat===false) help("chat").close();
      else if (chatRevision!==info.shared?.revision) {
        guideMode();
        help("status").textContent="Cấu hình vừa thay đổi. Hãy kiểm tra nơi nhận câu hỏi trước khi gửi.";
      }
    }
    if (!linked && location.hash==="#quan-tri" && info.admin) {
      linked=true;
      setTimeout(()=>{if (!el("sync-panel").open && location.hash==="#quan-tri") open();},0);
    }
  }
  function line(text,user=false) {
    const msg=document.createElement("p"),log=help("messages");
    msg.className=user?"help-user":"help-reply";
    msg.textContent=text;log.append(msg);
    while (log.childElementCount>30) log.firstElementChild.remove();
    log.scrollTop=log.scrollHeight;
  }
  function guideMode() {
    const mode=QuizCloud.shared;
    chatRevision=mode?.revision;
    help("mode").textContent=mode?"Khi bấm Gửi, câu hỏi được gửi tới "+mode.label+" để tìm hướng dẫn và tính một lượt AI. Các nút gợi ý không tốn lượt.":"Đang dùng hướng dẫn có sẵn. Bạn chỉ cần nhập thao tác muốn tìm.";
  }
  function requestHelp() {
    const query=help("question").value.trim();
    if (!query || waiting) return;
    if (PdcGuide.sensitive(query)) {
      help("status").textContent="Hãy bỏ khóa, liên kết và thông tin cá nhân trước khi gửi.";
      return;
    }
    help("question").value="";
    line(query,true);
    const matches=PdcGuide.matches(query);
    const fallback="Mình chỉ hướng dẫn sử dụng PDC Quiz. Bạn có thể hỏi cách tải đề lên, đồng bộ hoặc chia sẻ đề.";
    const shared=QuizCloud.shared;
    if (!shared) {
      line(PdcGuide.get(matches[0])?.answer || fallback);
      help("status").textContent="";
      return;
    }
    const ctl=waiting=new AbortController();
    help("form").querySelector("button").disabled=true;
    help("status").textContent="Đang tìm hướng dẫn…";
    QuizCloud.ask("help",query,ctl.signal,shared.revision).then(id=>{
      if (ctl.signal.aborted) return;
      help("status").textContent="";
      line(PdcGuide.get(id)?.answer || fallback);
    }).catch(err=>{
      if (ctl.signal.aborted) return;
      help("status").textContent="Đang dùng hướng dẫn có sẵn. "+(Object.values(messages).includes(err.message)?err.message:"Chưa kết nối được với AI.");
      line(PdcGuide.get(matches[0])?.answer || fallback);
    }).finally(()=>{
      if(waiting===ctl) {
        waiting=null;help("form").querySelector("button").disabled=false;
        help("question").focus();
      }
    });
  }
  function init() {
    if(!el("office")?.showModal) return;
    for(const btn of tabs()) btn.onclick=()=>{if(!pending) tab(btn.dataset.office)};
    office("open").onclick=office("account").onclick=open;
    window.addEventListener("hashchange",()=>{
      if(location.hash==="#quan-tri") open();
      else if(el("office").open) el("office").close();
    });
    office("close").onclick=()=>el("office").close();
    el("office").onclose=()=>{
      generation++;pending=false;settings=null;office("key").value="";
      office("content").hidden=true;
      if(location.hash==="#quan-tri") history.replaceState(null,"",location.pathname+location.search);
      if(!office("open").hidden)office("open").focus({preventScroll:true});
    };
    office("retry").onclick=office("update").onclick=()=>work("adminRead");
    office("start").onclick=()=>tab("provider");
    office("route").onchange=()=>{profile();status("");};
    const credentials=()=>({provider:selected().id,key:office("key").value.trim()||undefined});
    office("list").onclick=()=>{
      const p=selected();
      if(!office("key").reportValidity())return;
      if(confirm("Dùng khóa của "+p.label+" để lấy danh sách mô hình từ "+p.base+"?"))work("adminModels",credentials());
    };
    office("provider").onsubmit=e=>{
      e.preventDefault();
      const p=selected(),activate=office("active").checked;
      if ((activate&&settings.enabled || p.saved&&office("key").value) &&
        !confirm("Lưu cấu hình "+p.label+"? Thay đổi áp dụng ngay nếu cấu hình đang được dùng."))return;
      work("adminSave",{change:"profile",...credentials(),model:office("model").value.trim(),activate},p.id);
    };
    office("delete").onclick=()=>{
      const p=selected();
      if(confirm("Xóa khóa của "+p.label+"?"+(settings.active===p.id?" AI dùng chung sẽ tắt.":"")))work("adminSave",{change:"remove",provider:p.id},p.id);
    };
    office("settings").onsubmit=e=>{
      e.preventDefault();
      const enabled=office("enabled").checked;
      const perUser=office("personal").valueAsNumber,total=office("total").valueAsNumber;
      if(perUser>total)return status("Số lượt mỗi người phải nhỏ hơn hoặc bằng tổng lượt toàn web.",true);
      if(enabled && (!settings.enabled || total>settings.total || office("tokens").valueAsNumber>settings.maxTokens) &&
        !confirm("Cho phép tài khoản đã đăng nhập dùng tối đa "+total+" lượt AI mỗi ngày trên toàn web? Nhà cung cấp có thể tính phí."))return;
      work("adminSave",{change:"settings",enabled,perUser,total,chat:office("chat").checked,
        maxTokens:office("tokens").valueAsNumber,notice:office("announcement").value.trim()});
    };
    const chat=help("chat");
    help("open").onclick=()=>{
      guideMode();
      chat.showModal();
      line("Bạn đang vướng ở bước nào trong PDC Quiz? Mình có thể hướng dẫn từng thao tác. Đừng gửi khóa API hay thông tin cá nhân.");
      help("question").focus();
    };
    help("menu").onclick=()=>help("open").click();
    help("close").onclick=()=>chat.close();
    for(const dialog of [chat,el("office")])dialog.addEventListener("click",e=>{
      const box=dialog.getBoundingClientRect();
      if(e.target===dialog && (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom)) dialog.close();
    });
    chat.onclose=()=>{
      waiting?.abort();waiting=null;
      help("question").value="";help("messages").replaceChildren();
      help("status").textContent="";help("form").querySelector("button").disabled=false;
    };
    for (const id of ["upload","share","sync","answers"]) {
      const btn=document.createElement("button"),topic=PdcGuide.get(id);
      btn.type="button";btn.className="btn btn-secondary";btn.textContent=topic.title;
      btn.onclick=()=>{if(!waiting){line(topic.title,true);line(topic.answer);help("status").textContent="";}};
      help("examples").append(btn);
    }
    help("form").onsubmit=e=>{e.preventDefault();requestHelp();};
  }
  document.addEventListener("DOMContentLoaded",init);
  return {account,message};
})();
