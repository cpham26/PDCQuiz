const QuizOffice = (() => {
  const el = id => document.getElementById(id);
  const office = id => el("office-"+id);
  const messages = {
    400:"Kiểm tra lại các ô. Không đưa khóa API hoặc liên kết vào thông báo.",
    401:"Phiên đã hết. Hãy đăng nhập lại.",
    403:"Bạn chưa có quyền hoặc tính năng đã tắt. Hãy tải lại trang.",
    409:"Cấu hình hoặc số lượt vừa thay đổi. Tải lại trước khi thử tiếp.",
    413:"Yêu cầu quá lớn. Hãy chia nhỏ nội dung hoặc giảm số ảnh.",
    429:"Đã đạt hạn mức hoặc gửi quá nhanh. Thử lại sau. Hạn mức ngày đặt lại lúc 7 giờ sáng.",
    timeout:"Quá thời gian chờ. Lượt vừa gửi có thể đã được tính. Hãy thử lại sau hoặc chọn phần ngắn hơn.",
    streamUnsupported:"Nhà cung cấp từ chối trả lời từng đoạn. Quiz chưa gửi lại. Lần gửi tiếp theo trong trang này sẽ chờ câu trả lời đầy đủ và tính lượt mới.",
    historyChanged:"Cuộc trò chuyện đã thay đổi hoặc bị xóa. Mở Lịch sử để kiểm tra trước khi gửi. Chưa tính lượt AI.",
    historyFull:"Đã đầy lịch sử hoặc đạt 60 lượt trong cuộc trò chuyện. Mở Lịch sử để dọn hoặc bắt đầu chat tạm.",
    historyUnavailable:"Chưa đọc được lịch sử. Bạn có thể thử lại hoặc bắt đầu chat tạm.",
    streamRequired:"Nhà cung cấp yêu cầu nhận câu trả lời theo từng đoạn. Thao tác này cần cấu hình AI tương thích.",
    unauthorized:"Nhà cung cấp từ chối xác thực (401). Quản trị viên cần kiểm tra khóa API có đúng và còn hiệu lực không.",
    accessDenied:"Nhà cung cấp từ chối quyền truy cập (403). Hãy kiểm tra quyền của khóa, mô hình và ứng dụng.",
    clientDenied:"Nhà cung cấp không cho phép PDC Quiz gửi yêu cầu từ ứng dụng web (403). Quản trị viên cần dùng dịch vụ cho phép tích hợp web.",
    batchDenied:"Nhà cung cấp không cho phép cách xử lý yêu cầu này (403). Hãy kiểm tra quyền xử lý theo lô.",
    networkDenied:"Nhà cung cấp không cho phép địa chỉ mạng của máy chủ Quiz (403). Quản trị viên cần kiểm tra giới hạn IP của dịch vụ.",
    modelDenied:"Nhà cung cấp chưa cấp quyền dùng mô hình này (403). Quản trị viên cần chọn mô hình được phép.",
    notFound:"Không tìm thấy đường dẫn API hoặc mô hình (404). Quản trị viên cần kiểm tra nhà cung cấp và mã mô hình.",
    invalidRequest:"Nhà cung cấp không chấp nhận định dạng hoặc tham số yêu cầu (400 hoặc 422). Hãy kiểm tra tính tương thích của mô hình.",
    context:"Mô hình không nhận được nhiều nội dung như vậy. Hãy chọn một phần ngắn hơn hoặc gỡ bớt tệp.",
    insufficient:"Số lượt AI còn lại không đủ để đọc hết tài liệu. Hãy chọn một phần ngắn hơn hoặc đợi đến ngày mai.",
    credentials:"Nhà cung cấp từ chối xác thực. Hãy kiểm tra khóa và quyền sử dụng API.",
    model:"Mã mô hình chưa hợp lệ hoặc chưa được cấp quyền.",
    quota:"Nhà cung cấp đang giới hạn lượt dùng hoặc đã hết số dư.",
    vision:"Mô hình không nhận được ảnh. Hãy gỡ ảnh và gửi văn bản hoặc chọn mô hình hỗ trợ ảnh trong Quản trị.",
    unsupported:"Cấu hình AI hiện tại không hỗ trợ thao tác này.",
    upstream:"Không đọc được phản hồi của nhà cung cấp. Hãy kiểm tra dịch vụ và mô hình."
  };
  const message = code => quizText(messages[code]) || quizText("Dịch vụ tạm thời không khả dụng. Hãy thử lại sau.");
  let settings, pending=false, generation=0, linked=false;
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
  let listed;
  function testResult(text="",failed=false) {
    office("test-result").textContent=text;
    office("test-result").classList.toggle("office-error",failed);
  }
  function describeModel() {
    const p=selected(),id=office("model").value.trim();
    const note=listed
      ?p.label+quizText(" trả về ")+listed.size+quizText(" mô hình.")+(id && !listed.has(id)?quizText(" Mã đã chọn không có trong danh sách này."):"")
      :quizText("Bấm Tìm mô hình để lấy danh sách từ ")+p.label+".";
    office("model-info").textContent=note+quizText(" Thử mô hình dùng 1 lượt và không thay đổi cấu hình chung.");
  }
  function picker(models) {
    const p=selected(),menu=office("models"),input=office("model");
    listed=models?new Set(models):null;
    const seen=new Set();
    menu.replaceChildren();
    const add=(label,ids)=>{
      const group=document.createElement("optgroup");
      group.label=label;
      for(const id of ids) {
        if(!id || seen.has(id)) continue;
        seen.add(id);group.append(new Option(id,id));
      }
      if(group.childElementCount) menu.append(group);
    };
    add(quizText("Đã lưu"),[p.model]);
    if(listed) add(quizText("Danh sách từ ")+p.label,listed);
    menu.append(new Option(quizText("Nhập mã khác…"),""));
    menu.value=seen.has(input.value)?input.value:"";
    office("manual").hidden=!!menu.value;
    describeModel();
  }
  function profile() {
    const p=selected();
    office("address").textContent=p.base+" · "+p.protocol;
    const key=office("key");
    key.value="";
    key.required=!p.saved;
    office("key-state").textContent=p.saved?quizText("✓ Đã lưu khóa"):quizText("Chưa lưu khóa");
    office("key-state").classList.toggle("office-saved",p.saved);
    key.placeholder=p.saved?quizText("••••••••  Giữ khóa đã lưu"):quizText("Nhập khóa của ")+p.label;
    office("key-info").textContent=p.saved?quizText("Máy chủ đã lưu khóa ")+p.label+quizText(". Để trống nếu chỉ đổi mô hình. Chỉ nhập khi muốn thay khóa."):quizText("Chỉ nhập khóa do ")+p.label+quizText(" cấp. Khóa được mã hóa trên máy chủ.");
    office("model").value=p.model;
    office("model").placeholder=quizText("Ví dụ ")+p.example;
    picker();testResult();
    office("active").checked=!settings.active || settings.active===p.id;
    office("active").disabled=settings.active===p.id;
    office("delete").hidden=!p.saved;
  }
  function draw(data,preferred) {
    settings=data;
    const live=data.providers.find(p=>p.id===data.active);
    office("live").textContent=data.enabled?quizText("Đang bật · ")+live.label:quizText("Đang tắt");
    office("detail").textContent=live?live.label+" · "+live.model+" · "+(data.perUser?data.perUser+quizText(" lượt/người/ngày"):quizText("Không giới hạn mỗi người")):quizText("Lưu khóa và chọn mô hình trước khi bật AI cho người dùng.");
    office("count").textContent=data.stats.used+" / "+(data.total||"∞");
    office("users").textContent=data.stats.users;
    office("left").textContent=data.total?Math.max(0,data.total-data.stats.used):quizText("Không giới hạn");
    const breakdown=office("breakdown");
    breakdown.replaceChildren();
    for(const [id,name] of Object.entries({quiz:quizText("Tạo đề"),audit:quizText("Rà soát"),tutor:quizText("Gia sư"),ocr:quizText("Đọc ảnh"),help:quizText("Trợ lý"),modelTest:quizText("Thử mô hình")})) {
      const group=document.createElement("div");
      const label=document.createElement("span"), count=document.createElement("strong");
      label.textContent=name;
      count.textContent=data.stats.kinds[id]||0;
      group.append(label,count);breakdown.append(group);
    }
    office("route").replaceChildren(...data.providers.map(p=>new Option(p.label+(p.id===data.active?quizText(" · Đã chọn"):p.saved?quizText(" · Đã lưu"):""),p.id)));
    office("route").value=preferred || data.active || data.providers[0].id;
    profile();
    office("enabled").checked=data.enabled;
    office("enabled").disabled=!live;
    office("enable-note").textContent=live?quizText("Các yêu cầu sẽ dùng ")+live.label+" · "+live.model+quizText(". Phí API tính theo tài khoản của bạn."):quizText("Hãy chọn một cấu hình ở mục Nhà cung cấp trước.");
    office("chat").checked=data.chat;
    for(const [id,value,fallback] of [["personal",data.perUser,5],["total",data.total,50]]) {
      const field=office(id), free=office(id+"-free");
      field.value=value||fallback;
      field.disabled=free.checked=value===0;
      free.onchange=()=>{field.disabled=free.checked;};
    }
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
    const testing=action==="adminTest";
    if(testing) testResult(quizText("Đang thử ")+payload.model+"…");
    status(testing?"":action==="adminRead"?quizText("Đang tải…"):action==="adminModels"?quizText("Đang lấy danh sách…"):quizText("Đang lưu…"));
    try {
      const result=await QuizCloud.adminAction(action,{revision:settings?.revision,...payload});
      if (n!==generation) return;
      if(testing) {
        if(!result.ok) throw new Error(message("upstream"));
        testResult(quizText("Đã nhận phản hồi từ ")+payload.model+quizText(". Cấu hình chung vẫn giữ nguyên."));
      } else if (action==="adminModels") {
        picker(result.models);
        status("");
        office("content").inert=false;
        office("models").focus();
      } else {
        draw(result.overview || result,preferred);
        if(action==="adminRead") status("");
        else if(payload.change==="remove") status(quizText("Đã xóa khóa và cấu hình."));
        else if(payload.change==="profile") {
          const saved=payload.key?quizText("Đã lưu khóa ")+selected().label+".":quizText("Đã lưu cấu hình và giữ nguyên khóa.");
          status(saved+(settings.active!==preferred?quizText(" Cấu hình này chưa được chọn."):settings.enabled?quizText(" AI chung đang dùng cấu hình này."):quizText(" Vào Cài đặt để bật AI chung.")));
        } else status(quizText("Đã lưu thay đổi."));
      }
    } catch(error) {
      if (n!==generation) return;
      const reason=error.status?message(error.status):Object.values(messages).some(value=>quizText(value)===error.message)?error.message:message();
      if(testing) testResult(reason,true);
      else status(reason,true);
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
    // A new dialog owns its request even if the previous close event is still queued.
    generation++;pending=false;settings=null;office("key").value="";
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
    PdcChat.account(info);
    if (!info.admin && el("office").open) el("office").close();
    if (!linked && location.hash==="#quan-tri" && info.admin) {
      linked=true;
      setTimeout(()=>{if (!el("sync-panel").open && location.hash==="#quan-tri") open();},0);
    }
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
      if(el("office").open) return;
      generation++;pending=false;settings=null;office("key").value="";
      office("content").hidden=true;
      if(location.hash==="#quan-tri") history.replaceState(null,"",location.pathname+location.search);
      if(!office("open").hidden)office("open").focus({preventScroll:true});
    };
    office("retry").onclick=office("update").onclick=()=>work("adminRead");
    office("start").onclick=()=>tab("provider");
    office("route").onchange=()=>{profile();status("");};
    office("models").onchange=()=>{
      const id=office("models").value;
      office("model").value=id;
      office("manual").hidden=!!id;
      if(!id) office("model").focus();
      status("");testResult();describeModel();
    };
    office("model").oninput=()=>{status("");testResult();describeModel();};
    office("key").oninput=()=>{
      status("");testResult();
      if(listed) picker();
    };
    const credentials=()=>({provider:selected().id,key:office("key").value.trim()||undefined});
    const validSelection=()=>{
      if(!office("provider").reportValidity()) return false;
      const id=office("model").value.trim();
      if(!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id) || /^(?:sk-|AIza)/i.test(id)) {
        testResult(quizText("Hãy nhập mã mô hình, không nhập khóa API hay đường dẫn."),true);
        return false;
      }
      return true;
    };
    office("test").onclick=()=>{
      if(pending || !validSelection()) return;
      const p=selected(),model=office("model").value.trim();
      const caution=listed && !listed.has(model)?quizText("Mã này không có trong danh sách vừa tải. "):"";
      if(confirm(caution+quizText("Gửi một câu toán mẫu đến ")+p.label+quizText(" với ")+model+quizText("? Tính 1 lượt, có thể phát sinh phí. Không lưu thay đổi.")))
        work("adminTest",{...credentials(),model});
    };
    office("list").onclick=()=>{
      const p=selected();
      if(!office("key").reportValidity())return;
      if(confirm(quizText("Dùng khóa của ")+p.label+quizText(" để lấy danh sách mô hình từ ")+p.base+"?"))work("adminModels",credentials());
    };
    office("provider").onsubmit=e=>{
      e.preventDefault();
      if(!validSelection())return;
      const p=selected(),activate=office("active").checked;
      if ((activate&&settings.enabled || p.saved&&office("key").value) &&
        !confirm(quizText("Lưu ")+office("model").value.trim()+quizText(" cho ")+p.label+quizText("? Thay đổi áp dụng ngay nếu cấu hình đang được dùng.")))return;
      work("adminSave",{change:"profile",...credentials(),model:office("model").value.trim(),activate},p.id);
    };
    office("delete").onclick=()=>{
      const p=selected();
      if(confirm(quizText("Xóa khóa của ")+p.label+"?"+(settings.active===p.id?quizText(" AI dùng chung sẽ tắt."):"")))work("adminSave",{change:"remove",provider:p.id},p.id);
    };
    office("settings").onsubmit=e=>{
      e.preventDefault();
      const enabled=office("enabled").checked;
      const limit=id=>office(id+"-free").checked?0:office(id).valueAsNumber;
      const perUser=limit("personal"),total=limit("total");
      if(total && perUser>total)return status(quizText("Số lượt mỗi người phải nhỏ hơn hoặc bằng tổng lượt toàn web."),true);
      if(enabled && (!settings.enabled || total!==settings.total || perUser!==settings.perUser || office("tokens").valueAsNumber>settings.maxTokens)) {
        const show=n=>n?n+quizText(" lượt/ngày"):quizText("không giới hạn");
        if(!confirm(quizText("Mỗi người ")+show(perUser)+quizText(". Toàn web ")+show(total)+quizText(". Nhà cung cấp có thể tính phí. Lưu thay đổi?")))return;
      }
      work("adminSave",{change:"settings",enabled,perUser,total,chat:office("chat").checked,
        maxTokens:office("tokens").valueAsNumber,notice:office("announcement").value.trim()});
    };
    PdcChat.init();
    const dialog=el("office");
    dialog.addEventListener("click",e=>{
      const box=dialog.getBoundingClientRect();
      if(e.target===dialog && (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom)) dialog.close();
    });
  }
  document.addEventListener("DOMContentLoaded",init);
  return {account,message};
})();
