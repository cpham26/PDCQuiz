// Public links contain only a random handle. Reopen through the server every time.
function createQuizAccess(call, explain) {
  const byId = id => document.getElementById(id);
  const panel = byId("access-panel");
  const browse = byId("browse-panel");
  const url = key => location.origin + "/#p=" + key;
  let avatarRequest, page, request = 0;

  function avatar(account) {
    const button = byId("sync-avatar");
    avatarRequest = null;
    button.hidden = !account;
    button.textContent = account ? account.initials || (account.account || "P").slice(0,1).toUpperCase() : "";
    if (!account?.picture || !/^https:\/\/lh3\.googleusercontent\.com\/[A-Za-z0-9_.=/-]+$/.test(account.picture)) return;
    const img = avatarRequest = new Image();
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.onload = () => { if (avatarRequest === img) button.replaceChildren(img); };
    img.src = account.picture;
  }
  async function copy(key) {
    try {
      await navigator.clipboard.writeText(url(key));
      if (panel.open) byId("access-copy").textContent = "Đã sao chép";
      else showToast("Đã sao chép liên kết.", "success");
      return true;
    } catch { prompt("Sao chép liên kết công khai",url(key)); }
  }
  function confirmPublic(count) {
    return confirm("Công khai " + count + " đề? Bất kỳ ai cũng có thể đọc và sao chép đề, ảnh và đáp án. Gỡ liên kết sau này không xóa được các bản đã sao chép.");
  }
  function choose(quiz, key, saving) {
    if (panel.open) return Promise.resolve(null);
    byId("access-title").textContent = saving ? "Lưu vào tài khoản" : "Quyền riêng tư";
    byId("access-name").textContent = quiz.title + " · Tối đa 12 đề công khai mỗi tài khoản.";
    const form = panel.querySelector("form");
    form.elements.scope.value = key ? "public" : "private";
    byId("access-url").hidden = !key;
    byId("access-link").value = key ? url(key) : "";
    byId("access-copy").textContent = "Sao chép liên kết";
    byId("access-copy").onclick = () => copy(key);
    const update = () => {
      const visible = form.elements.scope.value === "public";
      byId("access-url").hidden = !visible || !key;
      byId("access-ok").textContent = visible ? (saving ? "Lưu công khai" : key ? "Xong" : "Đăng công khai")
        : key ? "Chuyển thành riêng tư và gỡ liên kết" : saving ? "Lưu riêng tư" : "Xong";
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
    if (key || !page) byId("browse-list").replaceChildren();
    message.textContent = "Đang tải…";
    try {
      if (key) {
        const row = await call("readPublic",{key});
        if (id !== request || !browse.open) return;
        const [quiz] = syncQuizzes([{...row,id:"guest"}]);
        quiz.id = "public:" + key;
        for (const item of quiz.questions) item.image = item.images[0] || null;
        const list = byId("browse-list");
        message.textContent = quiz.title + " · " + quiz.questions.length + " câu";
        const start = document.createElement("button");
        start.className = "btn btn-primary";
        start.textContent = "Làm bài";
        start.onclick = () => {
          browse.close();
          history.replaceState(null,"",location.pathname);
          openSetupModal(quiz.id,"PRACTICE",quiz);
        };
        const share = document.createElement("button");
        share.textContent = "Sao chép liên kết";
        share.onclick = async () => { if (await copy(key)) share.textContent = "Đã sao chép"; };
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
              img.alt = "Hình câu "+(offset+1);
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
            label.textContent = "Xem đáp án";
            answer.append(label,String.fromCharCode(65+q.correctIndex)+". "+q.explanation);
            item.append(options,answer);
            list.append(item);
          }
          byId("browse-more").hidden = offset >= quiz.questions.length;
        }
        byId("browse-more").onclick = more;
        more();
        browse.scrollTop = 0;
        return;
      }
      const result = await call("browse",{cursor:page});
      if (id !== request || !browse.open) return;
      page = result.cursor;
      for (const row of result.rows) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = row.title;
        const info = document.createElement("small");
        info.textContent = row.count+" câu · Mở đề";
        button.append(info);
        button.onclick = () => show(row.key);
        byId("browse-list").append(button);
      }
      byId("browse-more").onclick = () => show();
      byId("browse-more").hidden = !page;
      message.textContent = byId("browse-list").childElementCount ?
        "Chọn đề để làm ngay. Bài làm chỉ giữ trong trang này." : page ? "Chọn Xem thêm để tiếp tục." : "Chưa có đề công khai.";
    } catch (err) {
      if (id === request) message.textContent = err.status === 404 ? "Đề đã được gỡ hoặc liên kết không hợp lệ." : explain(err);
    }
  }
  function init() {
    if (!byId("browse-open").hidden) return;
    byId("browse-open").hidden = false;
    byId("browse-open").onclick = () => { page = null; show(); };
    byId("browse-more").onclick = () => show();
    byId("browse-close").onclick = () => browse.close();
    browse.onclose = () => { request++; byId("browse-list").replaceChildren(); };
    const follow = () => {
      if (/^#p=[A-Za-z0-9_-]{22}$/.test(location.hash) && byId("view-dashboard").classList.contains("active")) show(location.hash.slice(3));
    };
    window.addEventListener("hashchange",follow);
    follow();
  }
  return {init, avatar, copy, choose, confirmPublic};
}
