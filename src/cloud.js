// Account quizzes never enter device storage. Reloading discards the whole private workspace.
const QuizCloud = (() => {
  const el = id => document.getElementById("sync-" + id);
  const records = new Map();
  let session, revision, panel, channel, expiry, active = false, busy = false, closed = false;
  let script, loginAttempt = 0, publishCandidate, noPreviewRevision;
  let access, links = new Map(), starting = true;
  function setLinks(next) {
    links = next;
    access.catalog.reconcile(links);
  }
  const messages = {
    414: "Mỗi tài khoản được công khai tối đa 12 đề. Hãy chuyển một đề về riêng tư trước.",
    401: "Phiên đã kết thúc. Vui lòng đăng nhập lại.",
    403: "Địa chỉ trang chưa được phép đồng bộ.",
    409: "Dữ liệu đã thay đổi. Hãy tải bản soạn về, đồng bộ lại rồi kiểm tra trước khi sửa tiếp.",
    412: "Đề trùng ID có nội dung khác. Hãy tạo bản sao trên máy rồi gửi bản sao để giữ cả hai.",
    413: "Tối đa 500 đề, 24 MB sau nén và 80 MB trước nén.",
    422: "Hãy kiểm tra đáp án và ảnh nhúng. Chỉ đồng bộ đề hợp lệ có ảnh PNG, JPEG, GIF, WebP, BMP hoặc AVIF.",
    429: "Đã đạt giới hạn. Hãy thử lại sau một phút hoặc sau 0 giờ UTC nếu đã hết lượt trong ngày.",
    503: "Kho riêng đang không khả dụng hoặc đã hết hạn mức. Vui lòng thử lại sau."
  };
  const explain = error => quizText(messages[error.status]) || (error.message === "format" ? quizText(messages[422]) :
    quizText("Không kết nối được. Hãy kiểm tra mạng và đồng bộ lại trước khi tiếp tục."));
  function problem(status) { return Object.assign(new Error("sync"), {status}); }
  function tell(message, failed = false) {
    el("message").textContent = message;
    el("message").toggleAttribute("data-error", failed);
  }
  function leave() {
    if (closed) return;
    closed = true;
    clearTimeout(expiry);
    session = null;
    if (typeof PdcChat !== "undefined") PdcChat.account({chat:false});
    access?.avatar(null);
    document.documentElement.style.visibility = "hidden";
    if (active) { AppState.quizzes = []; records.clear(); }
    QuizRecovery.accountReload();
    location.reload();
  }
  function invalidate() {
    channel?.postMessage("end");
    leave();
  }
  async function call(action, payload = {}) {
    // Serialize cookie changes across tabs so that a late response cannot overwrite a newer login.
    if (navigator.locks && ["status","challenge","login","logout"].includes(action)) {
      return navigator.locks.request("pdcquiz-auth",()=>send(action,payload));
    }
    return send(action,payload);
  }
  async function readChat(response,onProgress) {
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let buffer="",size=0;
    try {
      for(;;) {
        const {value,done}=await reader.read();
        if(done) break;
        size+=value.byteLength;
        if(size>512000) throw problem(502);
        buffer+=decoder.decode(value,{stream:true});
        const lines=buffer.split("\n");
        buffer=lines.pop();
        for(const line of lines) {
          if(!line.trim())continue;
          const event=JSON.parse(line);
          if(event.phase==="done" && event.data) return event.data;
          if(event.phase==="waiting" || event.phase==="receiving") onProgress?.(event.phase);
          if(event.phase==="preview" && typeof event.delta==="string") onProgress?.("preview",event.delta);
        }
      }
      throw problem(502);
    } finally { await reader.cancel().catch(()=>{}); }
  }
  async function send(action,payload,signal,onProgress) {
    if (closed) throw problem(401);
    const guest = action === "browse" || action === "readPublic";
    const response = await fetch("/api/sync", {
      method: "POST", credentials: guest ? "omit" : "same-origin", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json", "X-PDC-Sync": "1" },
      body: JSON.stringify({action, binding: guest ? undefined : session?.binding, ...payload}),
      signal: signal || AbortSignal.timeout(action==="adminTest"?235000:action === "browse" || action === "status" ? 10000 : 60000)
    });
    if (!guest && response.status === 401 && session) leave();
    if (!response.ok || closed) throw problem(response.status);
    if(action==="aiRun" && response.headers.get("content-type")?.startsWith("application/x-ndjson"))
      return readChat(response,onProgress);
    if (response.headers.get("content-type")?.startsWith("application/octet-stream")) {
      const version = response.headers.get("x-pdc-version");
      if (action !== "readPublic" && (!version || action !== "pull")) throw problem(503);
      const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
      const value = await new Response(stream).json();
      if (action === "readPublic") return value;
      return {version, quizzes:value,links:JSON.parse(atob(response.headers.get("x-pdc-links") || "W10="))};
    }
    return response.json();
  }
  async function upload(quizzes, version, publish) {
    if (publish.length > 12) throw problem(414);
    if (quizzes.length > 500) throw problem(413);
    const safe = syncQuizzes(quizzes);
    const raw = new Blob([JSON.stringify(safe)]);
    if (raw.size > 80000000) throw problem(413);
    const stream = raw.stream().pipeThrough(new CompressionStream("gzip"));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    if (data.length > 24000000) throw problem(413);
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),
      byte => byte.toString(16).padStart(2,"0")).join("");
    const count = Math.ceil(data.length / 3000000);
    let inline;
    for (let index = 0; index < count; index++) {
      const part = data.subarray(index * 3000000, (index + 1) * 3000000);
      const strings = [];
      for (let p = 0; p < part.length; p += 24000) strings.push(String.fromCharCode(...part.subarray(p,p+24000)));
      const encoded = btoa(strings.join(""));
      if (count === 1) inline = encoded;
      else await call("part", {index, data: encoded});
    }
    const result = await call("commit", {version, digest, count, data:inline, publish, confirmPublic:publish.length>0});
    if (!result.version) throw problem(503);
    return result;
  }
  function accountLabels() {
    el("open").textContent = session ? quizText("Tài khoản và đồng bộ") : quizText("Đăng nhập Google");
    if (!active) return;
    el("banner").querySelector("span").textContent = quizText("Thư viện tài khoản");
    document.querySelector('#quiz-menu [data-action="share"]').lastChild.textContent = quizText("Quyền riêng tư và liên kết");
  }
  function showRows(quizzes, version) {
    if (closed) return;
    active = true;
    for (const node of document.querySelectorAll("input, textarea")) node.autocomplete = "off";
    revision = version;
    document.documentElement.dataset.cloud = "";
    el("banner").hidden = false;
    accountLabels();
    AppState.quizzes = quizzes;
    AppState.searchQuery = "";
    AppState.activeFilter = "ALL";
    document.getElementById("search-input").value = "";
    pendingNotes.clear();
    updateMistakeVaultBadge();
    renderDashboard();
    present();
    tell(quizFormat("Đã đồng bộ {0} đề.",quizzes.length));
  }
  const onDashboard = () => document.getElementById("view-dashboard").classList.contains("active");
  async function sync(selected, approved = []) {
    if (libraryBusy || closed || !onDashboard()) return;
    if (!active && !confirm((selected.length ? quizFormat("Gửi {0} đề đã chọn cùng ảnh. ",selected.length) : "") +
        quizText("Mở thư viện tài khoản? Khi ở đây, lưu, sửa và xóa đề sẽ cập nhật lên tài khoản. Lịch sử, ghi chú và sổ câu sai chỉ giữ trong phiên."))) return;
    if (approved.length && !access.confirmPublic(approved.length)) return;
    tell(quizText("Đang đồng bộ…"));
    const result = await call("pull", {version:revision});
    if (result.unchanged) return tell(quizText("Đang dùng bản mới nhất."));
    const rows = syncQuizzes(result.quizzes);
    let version = result.version;
    let published = new Map(result.links);
    if (selected.length) {
      const byId = new Map(rows.map(row => [row.id,row]));
      const incoming = syncQuizzes(selected).filter(row => {
        const prev = byId.get(row.id);
        if (!prev) return true;
        if (JSON.stringify(prev) !== JSON.stringify(row)) throw problem(412);
        return false;
      });
      // A confirmed publication also applies to identical, already-synced quizzes.
      // The default private selection must never silently revoke an existing link.
      const ids = approved.filter(id => !published.has(id));
      if (incoming.length || ids.length) {
        rows.unshift(...incoming);
        const saved = await upload(rows,version,[...published.keys(),...ids]);
        version = saved.version;
        published = new Map(saved.links);
      }
    }
    for (const quiz of rows) for (const q of quiz.questions) q.image = q.images[0] || null;
    setLinks(published);
    showRows(rows, version);
    if (approved.length) tell(quizFormat("Đã đồng bộ và công khai {0} đề.",approved.length));
    const kept = selected.filter(row=>approved.includes(row.id)!==links.has(row.id));
    if (kept.length) {
      const open = kept.filter(row=>links.has(row.id)).length;
      const summary = [open && (open + quizText(" đề vẫn công khai")), kept.length-open && ((kept.length-open) + quizText(" đề vẫn riêng tư"))].filter(Boolean);
      tell(quizText("Đã đồng bộ. Giữ quyền của đề đã có trong tài khoản. ") + summary.join(", ") +
        quizText(". Để đổi, mở menu … trên từng đề → Quyền riêng tư và liên kết."),true);
    }
  }
  async function perform(fn) {
    if (busy || libraryBusy || closed) return;
    busy = true;
    el("actions").inert = true;
    el("login").inert = true;
    el("close").disabled = true;
    try { await fn(); }
    catch (error) {
      tell(explain(error),true);
      if (!session && !closed) el("retry").hidden = false;
    }
    finally {
      el("actions").inert = false;
      el("login").inert = false;
      el("close").disabled = false;
      busy = false;
    }
  }
  function present() {
    el("account").textContent = session.account;
    el("login").replaceChildren();
    el("actions").hidden = false;
    const dashboard = onDashboard();
    for (const id of ["choose","pull","local"]) el(id).inert = !dashboard;
    el("pull").hidden = !dashboard;
    el("local").hidden = !active || !dashboard;
    el("choose").hidden = active || !dashboard;
    el("choose").open = false;
    el("send").disabled = true;
    el("info").textContent = active ?
      quizText("Bạn đang dùng thư viện tài khoản. Lưu đề sẽ cập nhật trực tuyến. Bấm Đồng bộ để nhận thay đổi từ máy khác. Điểm, ghi chú và câu sai chỉ giữ trong phiên.") :
      quizText("Đồng bộ để mở thư viện tài khoản hoặc chọn đề để gửi. Đề trên máy vẫn dùng được ngoại tuyến và mọi người dùng chung trình duyệt đều có thể xem.");
    if (!dashboard) el("info").textContent = quizText("Về Thư viện để đồng bộ. Đăng xuất sẽ đóng trang hiện tại và bỏ các thay đổi chưa lưu.");
    const list = el("list");
    list.replaceChildren();
    if (active || !dashboard) return;
    AppState.quizzes.forEach((quiz, index) => {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = index;
      label.append(box,document.createTextNode(quiz.title));
      const choice = document.createElement("select");
      choice.setAttribute("aria-label",quizText("Quyền xem · ")+quiz.title);
      choice.append(new Option(quizText("Riêng tư"),"private"),new Option(quizText("Công khai"),"public"));
      choice.hidden = true;
      box.onchange = () => { choice.hidden = !box.checked; choice.value = "private"; };
      list.append(label,choice);
      if (quiz === publishCandidate) {
        box.checked = true;
        choice.hidden = false;
        choice.value = "public";
        el("choose").open = true;
        el("send").disabled = false;
        list.prepend(label,choice);
      }
    });
    if (!list.childElementCount) list.textContent = quizText("Chưa có đề trên máy.");
  }

  const day = 86400000;
  function schedule() {
    clearTimeout(expiry);
    if (!session || closed) return;
    const now = Date.now();
    const due = session.renewable ? Math.min(session.expires,Math.max(now+3600000,session.expires-335*day)) : session.expires;
    // Long delays overflow browser timers. Recompute without touching storage.
    expiry = setTimeout(()=>{
      if (closed || !session) return;
      if (Date.now()<due) return schedule();
      if (!document.hidden) resume();
    },Math.max(1000,Math.min(20*day,due-now)));
  }
  function bind(info) {
    if (closed) return;
    if (session?.binding !== info.binding) access.avatar(info);
    const changed = session?.binding !== info.binding || session?.shared?.revision !== info.shared?.revision;
    session = info;
    if (typeof QuizOffice !== "undefined") QuizOffice.account(info);
    if (changed) refreshAiProviderUi();
    schedule();
    el("open").textContent = quizText("Tài khoản và đồng bộ");
    el("open").hidden = false;
  }
  function unavailable(err) {
    if (!panel.open || closed) return;
    el("retry").hidden = false;
    tell(!navigator.onLine ? quizText("Bạn đang ngoại tuyến. Kết nối mạng rồi thử lại. Thư viện trên máy vẫn dùng được.") :
      [404,405].includes(err.status) ? quizText("Trang này chưa bật đăng nhập. Bạn vẫn có thể học trên máy.") :
      err.status===429 ? explain(err) : quizText("Chưa kết nối được với tài khoản. Hãy thử lại."),true);
  }
  async function login(client) {
    const attempt = loginAttempt;
    tell(quizText("Đang chuẩn bị đăng nhập…"));
    const {nonce} = await call("challenge");
    if (closed || !panel.open || attempt !== loginAttempt || session) return;
    if (!script) {
      script = new Promise((resolve,reject) => {
        const node = document.createElement("script");
        node.src = "https://accounts.google.com/gsi/client";
        node.referrerPolicy = "strict-origin";
        node.onload = resolve;
        node.onerror = reject;
        document.head.append(node);
      }).catch(error => { script = null; throw error; });
    }
    await script;
    if (closed || session || !panel.open || attempt !== loginAttempt) return;
    const identity = window.google.accounts.id;
    identity.initialize({client_id:client, nonce, auto_select:false, ux_mode:"popup",
      callback: ({credential}) => {
        if (!panel.open || session || attempt !== loginAttempt) return;
        perform(async () => {
          tell(quizText("Đang xác minh…"));
          await call("login",{credential});
          const info = await call("status");
          if (!info.binding) throw problem(401);
          bind(info);
          present();
          channel?.postMessage("signed-in");
          tell(quizText("Đã đăng nhập. Chưa gửi đề nào."));
        });
      }
    });
    identity.renderButton(el("login"), {locale:QuizLocale.en?"en":"vi",type:"standard",size:"large",theme:"outline",text:"signin_with"});
    tell("");
  }
  let checking, needsCheck = false;
  function check() {
    if (!checking) checking = call("status").then(info=>{
      if (closed) return;
      if (session && info.binding !== session.binding) { leave(); return; }
      if (info.binding) bind(info);
      if ((info.client || info.binding) && !access.catalog.enabled) {
        el("open").hidden = false;
        access.init();
        document.getElementById("share-publish").hidden = false;
      }
      return info;
    }).finally(()=>{ checking = null; });
    return checking;
  }
  async function resume() {
    if (closed || document.hidden) return;
    try {
      if (!navigator.onLine) throw problem(0);
      const info = await check();
      if (closed || !info) return;
      needsCheck = false;
      el("verify").close();
      if (panel.open && info.binding && el("actions").hidden) {
        el("retry").hidden = true;
        present();
        tell("");
      }
    } catch (err) {
      if (session && Date.now() >= session.expires) return leave();
      if (session) schedule();
      if ((active || session && document.getElementById("help-chat")?.open) && document.documentElement.style.visibility === "hidden") {
        if (!el("verify").open) el("verify").showModal();
      } else {
        if (session && panel.open) {
          el("account").textContent = "";
          el("actions").hidden = true;
        }
        unavailable(err);
      }
    } finally {
      if (!closed && !document.hidden && !el("verify").open) document.documentElement.style.visibility = "";
    }
  }
  async function init() {
    starting = false;
    panel = el("panel");
    const supported = (location.protocol === "https:" || ["127.0.0.1","localhost"].includes(location.hostname)) &&
      window.CompressionStream && window.DecompressionStream && window.crypto?.subtle;
    access = createQuizAccess(call,explain);
    document.addEventListener("quiz-language",()=>{
      accountLabels();
      const retry = document.getElementById("library-more");
      if (!access.catalog.enabled && !retry.hidden && retry.onclick === discover) {
        document.getElementById("library-status").textContent = quizText("Chưa kết nối được với máy chủ.");
        retry.textContent = quizText("Thử lại");
      }
    });
    if (supported && "BroadcastChannel" in window) {
      channel = new BroadcastChannel("pdcquiz-session");
      channel.onmessage = event => {
        if (event.data === "end") {
          needsCheck = false;
          if (session || checking || panel.open) leave();
        } else if (event.data === "signed-in") {
          if (session) leave();
          else { needsCheck = true; resume(); }
        }
      };
    }
    const connect = async () => {
      const attempt = ++loginAttempt;
      el("retry").hidden = true;
      el("actions").hidden = true;
      el("login").replaceChildren();
      el("account").textContent = "";
      el("info").textContent = quizText("Đăng nhập để dùng trợ lý AI và đồng bộ đề. Trình duyệt sẽ giữ đăng nhập. Trên máy dùng chung, hãy đăng xuất khi dùng xong.");
      tell(quizText("Đang kiểm tra tài khoản…"));
      try {
        if (!supported) throw problem(404);
        if (!navigator.onLine) throw problem(0);
        const info = await check();
        if (!info || !panel.open || attempt !== loginAttempt) return;
        if (info.binding) { present(); tell(""); }
        else if (info.client) await login(info.client);
      } catch (error) { if (attempt === loginAttempt) unavailable(error); }
    };
    const open = quiz => {
      if (busy || libraryBusy || panel.open) return;
      publishCandidate = quiz;
      panel.showModal();
      connect();
    };
    el("retry").onclick = () => { if (!busy) connect(); };
    el("avatar").onclick = el("open").onclick = el("banner").onclick = () => open();
    document.getElementById("share-publish").onclick = () => {
      if (!currentShareQuiz || active || !onDashboard()) return;
      const quiz = currentShareQuiz;
      closeShareQuizModal();
      open(quiz);
    };
    el("close").onclick = () => panel.close();
    panel.oncancel = event => { if (busy) event.preventDefault(); };
    panel.onclose = () => { publishCandidate = null; loginAttempt++; el("login").replaceChildren(); };
    el("pull").onclick = () => perform(() => sync([]));
    el("send").onclick = () => perform(() => {
      const boxes = Array.from(el("list").querySelectorAll("input:checked"));
      const quiz = box => AppState.quizzes[Number(box.value)];
      return sync(boxes.map(quiz),boxes.filter(box=>box.parentNode.nextElementSibling.value==="public").map(box=>quiz(box).id));
    });
    el("list").onchange = () => { el("send").disabled = !el("list").querySelector("input:checked"); };
    el("local").onclick = () => { if (onDashboard()) leave(); };
    el("logout").onclick = () => perform(async () => {
      if (!onDashboard() && !confirm(quizText("Đăng xuất và bỏ các thay đổi chưa lưu?"))) return;
      try { await call("logout"); }
      catch (error) { tell(quizText("Chưa đăng xuất được. Hãy kết nối mạng và thử lại trước khi rời máy."), true); return; }
      try { window.google?.accounts.id.disableAutoSelect?.(); } catch { /* The server session has ended. */ }
      QuizRecovery.clear();
      invalidate();
    });
    if (!supported) return renderDashboard();
    el("verify").oncancel = event => event.preventDefault();
    el("verify-retry").onclick = resume;
    window.addEventListener("pagehide", () => {
      if (active || session && (panel.open || document.getElementById("help-chat")?.open)) document.documentElement.style.visibility = "hidden";
    });
    window.addEventListener("pageshow", event => {
      if (event.persisted) {
        if (active) document.documentElement.style.visibility = "hidden";
        resume();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (active || session && (panel.open || document.getElementById("help-chat")?.open)) document.documentElement.style.visibility = "hidden";
      } else if (session || needsCheck || !channel || document.documentElement.style.visibility) resume();
    });
    async function discover() {
      if (access.catalog.enabled || closed) return;
      starting = true;
      const retry = document.getElementById("library-more");
      const message = document.getElementById("library-status");
      retry.hidden = true;
      message.textContent = "";
      try {
        await check();
      } catch (err) {
        if (err.status !== 404 && err.status !== 405 && navigator.onLine && !access.catalog.enabled) {
          message.textContent = quizText("Chưa kết nối được với máy chủ.");
          retry.hidden = false;
          retry.textContent = quizText("Thử lại");
          retry.onclick = discover;
        }
      } finally {
        starting = false;
        if (!access.catalog.enabled || !access.catalog.pending) renderDashboard();
      }
    }
    window.addEventListener("online", () => {
      if (!access.catalog.enabled) discover();
      else if (session || needsCheck) resume();
    });
    if (navigator.onLine) await discover();
    else renderDashboard();
  }
  return {
    init, records, explain, get catalog() { return access?.catalog; },
    get shared() { return session?.shared || null; },
    get admin() { return session?.admin === true; },
    get signedIn() { return !!session; },
    async adminAction(action, payload) {
      if (!session?.admin) throw problem(403);
      const data = await call(action,payload);
      if (data.failure) throw new Error(QuizOffice.message(data.failure));
      if (action === "adminSave" && session) bind({...session,shared:data.shared,chat:data.chat,notice:data.notice});
      return data;
    },
    async chatHistory(action,thread,signal) {
      if(!session || closed || !["chatList","chatRead","chatDelete"].includes(action)) throw problem(401);
      const binding=session.binding;
      const result=await send(action,{thread},AbortSignal.any([signal,AbortSignal.timeout(20000)]));
      if(closed || binding!==session?.binding) throw problem(401);
      return result;
    },
    async ask(kind,parts,signal,revision,onProgress,thread) {
      if (!session?.shared || session.shared.revision !== revision) throw new Error(quizText("Hãy tải lại trang để cập nhật cấu hình AI."));
      const body = kind==="chat" ? {conversation:parts,thread,progress:true,preview:!parts.screen && noPreviewRevision!==revision && parts.batch?.stage!=="part"} : {parts};
      try {
        const controller = new AbortController();
        const cancel = () => controller.abort();
        if (signal?.aborted) cancel();
        signal?.addEventListener("abort",cancel,{once:true});
        const timer = setTimeout(cancel,235000);
        let data;
        try { data = await send("aiRun",{kind,revision,...body},controller.signal,onProgress); }
        finally { clearTimeout(timer); signal?.removeEventListener("abort",cancel); }
        if(data.failure==="streamUnsupported") noPreviewRevision=revision;
        if (data.failure) throw new Error(QuizOffice.message(data.failure));
        if(kind==="chat" && parts.screen) return data.proposal;
        if(data.refused && parts?.batch?.stage==="part") throw new Error(data.text);
        if(kind==="chat" && thread!==undefined) onProgress?.("history",data);
        return data.text;
      } catch(error) {
        if (!signal?.aborted && (error.name==="AbortError" || error.status===504))
          throw new Error(QuizOffice.message("timeout"));
        if (error instanceof TypeError || error instanceof SyntaxError || error.status===502)
          throw new Error(quizText("Kết nối bị gián đoạn. Yêu cầu có thể đã được tính lượt. Hãy kiểm tra mạng trước khi gửi lại."));
        if (error.status===400) throw new Error(quizText("Hãy kiểm tra nội dung, định dạng tệp và bỏ thông tin xác thực trước khi gửi."));
        if (error.status) throw new Error(QuizOffice.message(error.status));
        throw error;
      }
    },
    get pending() { return starting || access?.catalog.pending; }, get active() { return active; },
    link:id=>links.get(id),
    copy:key=>access?.copy(key),
    choose:quiz=>access.choose(quiz,links.get(quiz.id),true),
    async manage(id,scope) {
      if (!active || busy || libraryBusy || closed) return;
      const quiz = AppState.quizzes.find(row=>row.id===id);
      if (!quiz) return;
      const key = links.get(id);
      const prior = revision;
      const decision = await access.choose(quiz,key,false,scope);
      if (!decision || closed || busy || libraryBusy || prior!==revision || decision.visible===!!key) return;
      busy = true;
      try {
        const result = key ? await call("revoke",{version:prior,key}) :
          await upload(AppState.quizzes,prior,[...links.keys(),id]);
        revision = result.version;
        setLinks(new Map(result.links));
        AppState.quizzes = AppState.quizzes.map(row=>row === quiz ? {...row} : row);
        renderDashboard();
        showToast(key ? quizText("Đã gỡ liên kết. Đề hiện ở chế độ riêng tư.") : quizText("Đã đăng công khai."), "success");

      } catch (err) { showToast(explain(err),"danger"); }
      finally { busy = false; }
    },
    async save(next,decision) {
      if (busy || closed) throw problem(409);
      const safe = syncQuizzes(next);
      const ids = new Set(safe.filter(row=>links.has(row.id)).map(row=>row.id));
      if (decision) {
        if (decision.visible) ids.add(decision.id);
        else ids.delete(decision.id);
      }
      const result = await upload(safe,revision,[...ids]);
      revision = result.version;
      setLinks(new Map(result.links));
      for (const row of safe) for (const q of row.questions) q.image = q.images[0] || null;
      return safe;
    }
  };
})();
