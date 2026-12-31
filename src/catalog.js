// Only short-lived public summaries live here. Never add these to AppState.quizzes.
function createPublicCatalog(call, open) {
  const byId = id => document.getElementById(id);
  const more = byId("library-more");
  const status = byId("library-status");
  const rows = new Map();
  const removed = new Set();
  const batch = 4;
  let enabled = false, loading = false, error = "", cursor = null;
  let generation = 0, budget = batch, refreshed = 0, searchTimer, observer;
  let owned = new Set();
  let previousY = window.scrollY;
  const filtered = () => !!AppState.searchQuery.trim() || AppState.activeFilter !== "ALL";

  function controls() {
    const searching = filtered() && AppState.activeFilter !== "CUSTOM";
    status.textContent = quizText(error) || (loading ? quizText("Đang tải thêm đề…") :
      cursor && searching && !budget ? quizText("Vẫn còn đề chưa tìm. Bấm Tìm tiếp để xem thêm kết quả.") : "");
    more.hidden = loading || (!error && (!cursor || AppState.activeFilter === "CUSTOM"));
    more.textContent = error ? quizText("Thử lại") : searching ? quizText("Tìm tiếp") : quizText("Xem thêm");
  }

  function update() {
    byId("quiz-list-container").setAttribute("aria-busy", String(loading));
    renderDashboard();
    scan();
  }
  function scan() {
    clearTimeout(searchTimer);
    controls();
    if (!enabled || loading || !cursor || error) return;
    observer?.unobserve(more);
    if (!filtered()) {
      observer?.observe(more);
      return;
    }
    if (!budget || AppState.activeFilter === "CUSTOM") return;
    searchTimer = setTimeout(() => {
      if (!document.hidden && byId("view-dashboard").classList.contains("active")) load();
    },300);
  }
  async function load() {
    if (!enabled || loading || !budget || error || !navigator.onLine) return;
    const current = generation;
    const next = cursor;
    loading = true;
    budget--;
    update();
    try {
      const result = await call("browse",next ? {cursor:next} : {});
      if (current !== generation) return;
      if (!Array.isArray(result.rows) || (next && result.cursor?.value === next.value)) throw Error("page");
      if (!next) rows.clear();
      for (const row of result.rows) {
        if (!/^[A-Za-z0-9_-]{22}$/.test(row.key) || removed.has(row.key) || owned.has(row.key)) continue;
        rows.set(row.key,{key:row.key,title:row.title,count:row.count,category:row.category || "",
          timeLimit:row.timeLimit});
      }
      cursor = result.cursor || null;
      if (!next) refreshed = Date.now();
    } catch (err) {
      if (current !== generation) return;
      if (!next) rows.clear();
      refreshed = Date.now();
      error = err.status === 429 ? "Đã đạt giới hạn tải. Hãy thử lại sau một phút." :
        "Chưa tải được thêm đề. Bạn vẫn có thể dùng thư viện hiện tại.";
    } finally {
      if (current === generation) {
        loading = false;
        update();
      }
    }
  }
  function reset() {
    generation++;
    clearTimeout(searchTimer);
    observer?.disconnect();
    if (!navigator.onLine) rows.clear();
    budget = batch;
    cursor = null;
    loading = false;
    error = "";
    if (navigator.onLine) load();
    else update();
  }
  function refreshIfNeeded() {
    if (enabled && !document.hidden && !loading && navigator.onLine &&
        byId("view-dashboard").classList.contains("active") && Date.now()-refreshed > 90000) reset();
  }
  function init() {
    if (enabled) return;
    enabled = true;
    document.addEventListener("quiz-language",controls);
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(entries=>{
        if (entries.some(item=>item.isIntersecting) && !document.hidden && !more.hidden &&
            cursor && AppState.activeFilter !== "CUSTOM" && !AppState.searchQuery.trim() && AppState.activeFilter === "ALL") load();
      },{rootMargin:"0px 0px 100px"});
    }
    // A deliberate scroll to the end grants another page, even after the automatic budget.
    window.addEventListener("scroll",()=>{
      const down = window.scrollY > previousY;
      previousY = window.scrollY;
      if (!down || loading || !cursor || more.hidden || error || document.hidden ||
          !byId("view-dashboard").classList.contains("active")) return;
      if (window.scrollY + innerHeight < document.documentElement.scrollHeight - 180) return;
      budget = Math.max(budget,1);
      load();
    },{passive:true});
    more.onclick = () => {
      if (loading) return;
      if (!navigator.onLine) return reset();
      error = "";
      budget = batch;
      load();
    };
    window.addEventListener("offline",reset);
    window.addEventListener("online",reset);
    document.addEventListener("visibilitychange",refreshIfNeeded);
    window.addEventListener("pageshow",refreshIfNeeded);
    reset();
  }
  function reconcile(links) {
    const next = new Set(links.values());
    for (const key of owned) if (!next.has(key)) removed.add(key);
    owned = next;
    for (const key of owned) rows.delete(key);
  }
  function forget(key) {
    removed.add(key);
    if (rows.delete(key)) update();
  }
  return {init, open, reconcile, forget, scan, refreshIfNeeded,
    get enabled(){return enabled;},
    get pending(){return loading || !!cursor;},
    get entries(){return rows.values();}};
}
