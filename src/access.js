// Public links contain only a random handle. Reopen through the server every time.
function createQuizAccess(call, explain) {
  const byId = id => document.getElementById(id);
  const panel = byId("access-panel");
  const browse = byId("browse-panel");
  const url = key => location.origin + "/#p=" + key;
  const icon = byId("sync-avatar-icon");
  const guestIcon = icon.querySelector("svg");
  let avatarRequest, request = 0;
  const catalog = createPublicCatalog(call,show);

  const button = byId("sync-avatar");
  function avatarLabel(account) {
    button.title = account ? quizText("Tài khoản và đồng bộ") : quizText("Tài khoản · Đăng nhập Google");
    button.setAttribute("aria-label",button.title);
  }
  document.addEventListener("quiz-language",()=>avatarLabel(button.hasAttribute("data-signed-in")));
  function avatar(account) {
    avatarRequest = null;
    avatarLabel(account);
    button.toggleAttribute("data-signed-in",!!account);
    if (!account) { icon.replaceChildren(guestIcon); return; }
    icon.textContent = account.initials || (account.account || "P").slice(0,1).toUpperCase();
    if (!account?.picture || !/^https:\/\/lh3\.googleusercontent\.com\/[A-Za-z0-9_.=/-]+$/.test(account.picture)) return;
    const img = avatarRequest = new Image();
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.onload = () => { if (avatarRequest === img) icon.replaceChildren(img); };
    img.src = account.picture;
  }
  async function copy(key) {
    try {
      await navigator.clipboard.writeText(url(key));
      if (panel.open) byId("access-copy").textContent = quizText("Đã sao chép");
      else showToast(quizText("Đã sao chép liên kết."), "success");
      return true;
    } catch { prompt(quizText("Sao chép liên kết công khai"),url(key)); }
  }
  function confirmPublic(count) {
    return confirm(quizFormat("Công khai {0} đề? Bất kỳ ai cũng có thể đọc và sao chép đề, ảnh và đáp án. Gỡ liên kết sau này không xóa được các bản đã sao chép.",count));
  }
  function choose(quiz, key, saving,scope) {
    if (panel.open) return Promise.resolve(null);
    byId("access-title").textContent = saving ? quizText("Lưu vào tài khoản") : quizText("Quyền riêng tư");
    byId("access-name").textContent = quiz.title + quizText(" · Tối đa 12 đề công khai mỗi tài khoản.");
    const form = panel.querySelector("form");
    form.elements.scope.value = ["public","private"].includes(scope) ? scope : key ? "public" : "private";
    byId("access-url").hidden = !key;
    byId("access-link").value = key ? url(key) : "";
    byId("access-copy").textContent = quizText("Sao chép liên kết");
    byId("access-copy").onclick = () => copy(key);
    const update = () => {
      const visible = form.elements.scope.value === "public";
      byId("access-url").hidden = !visible || !key;
      byId("access-ok").textContent = visible ? (saving ? quizText("Lưu công khai") : key ? "Xong" : quizText("Đăng công khai"))
        : key ? quizText("Chuyển thành riêng tư và gỡ liên kết") : saving ? quizText("Lưu riêng tư") : "Xong";
    };
    form.onchange = update;
    update();
    panel.returnValue = "";
    panel.showModal();
    return new Promise(resolve=>{
      panel.addEventListener("close",()=>{
        const visible = form.elements.scope.value === "public";
        if (panel.returnValue !== "apply" || (visible && (saving || !key) && !confirmPublic(1))) return resolve(null);
        resolve({id:quiz.id,visible});
      },{once:true});
    });
  }
  async function show(key) {
    const id = ++request;
    const message = byId("browse-status");
    if (!browse.open) browse.showModal();
    byId("browse-more").hidden = true;
    byId("browse-list").replaceChildren();
    message.textContent = quizText("Đang tải…");
    try {
      const row = await call("readPublic",{key});
      if (id !== request || !browse.open) return;
      const [quiz] = syncQuizzes([{...row,id:"guest"}]);
      quiz.id = "public:" + key;
      for (const item of quiz.questions) item.image = item.images[0] || null;
      const list = byId("browse-list");
      message.textContent = quiz.title + " · " + quizCount(quiz.questions.length);
      const start = document.createElement("button");
      start.className = "btn btn-primary";
      start.textContent = quizText("Làm bài");
      start.onclick = () => {
        browse.close();
        history.replaceState(null,"",location.pathname);
        openSetupModal(quiz.id,"PRACTICE",quiz);
      };
      const share = document.createElement("button");
      share.textContent = quizText("Sao chép liên kết");
      share.onclick = async () => { if (await copy(key)) share.textContent = quizText("Đã sao chép"); };
      list.append(start,share);
      const intro = document.createElement("p");
      intro.textContent = quiz.description;
      list.append(intro);
      let offset = 0;
      function more() {
        const limit = Math.min(offset+25,quiz.questions.length);
        for (;offset<limit;offset++) {
          const q = quiz.questions[offset];
          const item = document.createElement("article");
          const title = document.createElement("strong");
          title.textContent = (offset+1)+". "+q.text;
          item.append(title);
          for (const src of q.images) {
            const img = new Image();
            img.alt = quizText("Hình câu ")+(offset+1);
            img.loading = "lazy";
            img.src = src;
            item.append(img);
          }
          const options = document.createElement("ol");
          options.type = "A";
          for (const option of q.options) {
            const entry = document.createElement("li");
            entry.textContent = option;
            options.append(entry);
          }
          const answer = document.createElement("details");
          const label = document.createElement("summary");
          label.textContent = quizText("Xem đáp án");
          answer.append(label,String.fromCharCode(65+q.correctIndex)+". "+q.explanation);
          item.append(options,answer);
          list.append(item);
        }
        byId("browse-more").hidden = offset >= quiz.questions.length;
      }
      byId("browse-more").onclick = more;
      more();
      browse.scrollTop = 0;
    } catch (err) {
      if (err.status === 404) catalog.forget(key);
      if (id === request) message.textContent = err.status === 404 ? quizText("Đề đã được gỡ hoặc liên kết không hợp lệ.") : explain(err);
    }
  }
  function init() {
    if (catalog.enabled) return;
    catalog.init();
    byId("browse-close").onclick = () => browse.close();
    browse.onclose = () => {
      request++;
      byId("browse-list").replaceChildren();
      byId("browse-more").onclick = null;
      if (location.hash.startsWith("#p=")) history.replaceState(null,"",location.pathname+location.search);
    };
    const follow = () => {
      if (/^#p=[A-Za-z0-9_-]{22}$/.test(location.hash) && byId("view-dashboard").classList.contains("active")) show(location.hash.slice(3));
    };
    window.addEventListener("hashchange",follow);
    follow();
  }
  return {init, catalog, avatar, copy, choose, confirmPublic};
}
