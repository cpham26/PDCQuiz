// One record per quiz or review item. The ordered index is the commit marker,
// including when the last record is deleted. Never read legacy data on a DB error.
const quizCollection = { name: "quizzes" };
const mistakeCollection = { name: "mistakes" };
let libraryBusy = false;
let libraryReady;

function openLibraryDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) throw new DOMException("Storage unavailable", "SecurityError");
    const request = indexedDB.open("pdcquiz_library", 1);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new DOMException("Close other tabs", "InvalidStateError"));
    };
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      if (blocked) return request.transaction.abort();
      for (const name of ["index", "quizzes", "mistakes", "recovery"]) request.result.createObjectStore(name);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) return db.close();
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

function libraryTransaction(db, name, mode, start) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["index", name, "recovery"], mode);
    let value, failure;
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(failure || tx.error || new DOMException("Aborted", "AbortError"));
    tx.onerror = event => { failure ||= event.target.error; };
    const index = tx.objectStore("index");
    const request = index.get(name);
    request.onsuccess = () => {
      try {
        value = start(request.result, tx.objectStore(name), index, tx.objectStore("recovery"));
      } catch (err) {
        failure = err;
        tx.abort();
      }
    };
  });
}

function readLegacyCollection(collection) {
  const library = collection === quizCollection;
  let key = library ? STORAGE_KEYS.QUIZZES : STORAGE_KEYS.MISTAKE_VAULT;
  if (library && localStorage.getItem(key) === null && localStorage.getItem(STORAGE_KEYS.QUIZZES_LEGACY) !== null) {
    key = STORAGE_KEYS.QUIZZES_LEGACY;
  }
  const raw = localStorage.getItem(key);
  const { entries, damaged } = decodeRecords(raw, library ? q => Array.isArray(q?.questions) : validMistake);
  const first = library && !localStorage.getItem(STORAGE_KEYS.SAMPLES_REMOVED);
  const items = library ? normalizeQuizLibrary(first ? entries.filter(q => !isLegacySample(q)) : entries, [], { fromStorage: true })
    : entries.map((item, i) => ({...item, id: String(item.id || "legacy_" + i)}));
  if (!library) {
    const ids = new Set();
    for (const item of items) {
      while (ids.has(item.id)) item.id += "_";
      ids.add(item.id);
    }
  }
  return { key, raw, items, damaged };
}

// The editor exposes the first picture through both image and images[0].
// Store it only once and restore the compatibility field on read.
function mapPictures(row, loading) {
  function picture(q) {
    if (!Array.isArray(q?.images) || !q.images[0]) return q;
    if (loading) return q.image === undefined ? { ...q, image: q.images[0] } : q;
    if (q.image !== q.images[0]) return q;
    const copy = { ...q };
    delete copy.image;
    return copy;
  }
  return Array.isArray(row.questions) ? { ...row, questions: row.questions.map(picture) } : picture(row);
}

async function commitCollection(collection, next) {
  const { db, name, revision, items, legacy } = collection;
  if (!db) throw collection.error || new DOMException("Storage unavailable", "SecurityError");
  const ids = next.map(item => item.id);
  const remaining = new Set(ids);
  if (remaining.size !== ids.length) throw new Error("Duplicate ID");
  const previous = new Map(items.map(item => [item.id, item]));
  const token = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
  await libraryTransaction(db, name, "readwrite", (head, store, index, recovery) => {
    const changed = !head && legacy && (localStorage.getItem(legacy.key) !== legacy.raw ||
      (legacy.key === STORAGE_KEYS.QUIZZES_LEGACY && localStorage.getItem(STORAGE_KEYS.QUIZZES) !== null));
    if (head?.revision !== revision || changed) {
      throw new DOMException("Stale library", "VersionError");
    }
    if (legacy?.damaged) recovery.add(legacy.raw, name);
    for (const id of previous.keys()) if (!remaining.has(id)) store.delete(id);
    for (const row of next) {
      if (!head || previous.get(row.id) !== row) store.put(mapPictures(row, false), row.id);
    }
    index.put({ revision: token, ids }, name);
  });
  collection.error = null;
  collection.revision = token;
  collection.items = next;
  collection.legacy = null;
  // Retire only an unchanged source after oncomplete. A small tombstone also
  // keeps older aliases from becoming the default library on a later launch.
  if (legacy) {
    try {
      if (legacy.raw !== null && localStorage.getItem(legacy.key) === legacy.raw && !legacy.damaged) {
        localStorage.setItem(legacy.key, "[]");
      }
      if (collection === quizCollection) localStorage.setItem(STORAGE_KEYS.SAMPLES_REMOVED, "1");
    } catch { /* The committed index remains authoritative. */ }
  }
}

function storageReason(error) {
  switch (error?.name) {
    case "QuotaExceededError": return quizText("Không đủ dung lượng lưu trữ. Hãy giải phóng dung lượng trên thiết bị.");
    case "VersionError": return quizText("Dữ liệu đã thay đổi ở thẻ khác. Hãy bảo toàn bản soạn trước khi tải lại trang.");
    case "SecurityError":
    case "NotAllowedError": return quizText("Trình duyệt đang chặn lưu trữ. Hãy cho phép trang lưu dữ liệu.");
    default: return quizText("Không truy cập được kho dữ liệu. Hãy kiểm tra quyền lưu, dung lượng và các thẻ đang mở.");
  }
}

async function loadCollection(db, collection) {
  const { name } = collection;
  const snapshot = await libraryTransaction(db, name, "readonly", (head, store) => {
    if (head) return { head, rows: store.getAll() };
    return { count: store.count() };
  });
  if (snapshot.head) {
    const { revision, ids } = snapshot.head;
    const rows = new Map(snapshot.rows.result.map(row => [row.id, mapPictures(row, true)]));
    const items = ids.map(id => rows.get(id));
    const valid = collection === quizCollection ? row => Array.isArray(row?.questions) : validMistake;
    if (!revision || !items.every(valid) || new Set(ids).size !== ids.length ||
        ids.length !== snapshot.rows.result.length) throw new Error("Invalid library index");
    Object.assign(collection, { db, items, revision, legacy: null, error: null });
    return;
  }
  if (snapshot.count.result) throw new Error("Missing library index");
  const legacy = readLegacyCollection(collection);
  Object.assign(collection, { db, legacy, items: legacy.items });
  if (legacy.raw === null) return;
  if (legacy.damaged) showToast(quizText("Có bản ghi lỗi. Bản gốc được giữ lại để khôi phục."), "warning");
  await commitCollection(collection, legacy.items);
}

async function loadQuizzes() {
  let db;
  for (const collection of [quizCollection, mistakeCollection]) {
    try {
      db ||= await openLibraryDatabase();
      await loadCollection(db, collection);
    } catch (err) {
      collection.error = err;
      const label = collection === quizCollection ? quizText("thư viện") : quizText("sổ câu sai");
      showToast(quizText("Chưa thể mở hoặc chuyển ") + label + ". " + storageReason(err), "warning");
    }
  }
  AppState.quizzes = quizCollection.items || [];
  updateMistakeVaultBadge();
  renderDashboard();
}

function offerDraftDownload(draft, reason) {
  const dialog = document.createElement("dialog");
  dialog.className = "storage-warning";
  dialog.setAttribute("aria-label", quizText("Chưa lưu được đề"));
  const message = document.createElement("p");
  message.textContent = quizText("Chưa lưu được đề. ") + reason + quizText(" Bạn có thể tải bản JSON có đủ ảnh rồi nhập lại từ tệp.");
  const download = document.createElement("button");
  download.className = "btn btn-primary";
  download.textContent = quizText("Tải bản JSON");
  download.onclick = () => downloadQuizJson(draft, "PDC Quiz - Bản soạn.json");
  const back = document.createElement("button");
  back.className = "btn btn-secondary";
  back.textContent = quizText("Quay lại");
  back.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.append(message, download, back);
  document.body.append(dialog);
  dialog.showModal();
}

async function saveQuizzes(next, draft, chooseAccess = false) {
  if (libraryBusy) return false;
  libraryBusy = true;
  let decision;
  if (QuizCloud.active && chooseAccess) {
    try { decision = await QuizCloud.choose(draft); }
    finally { if (!decision) libraryBusy = false; }
    if (!decision) return false;
  }
  const body = document.body;
  const wasInert = body.inert;
  body.inert = true;
  body.setAttribute("aria-busy", "true");
  const protect = event => { event.preventDefault(); event.returnValue = true; };
  window.addEventListener?.("beforeunload", protect);
  try {
    if (QuizCloud.active) next = await QuizCloud.save(next,decision);
    else await commitCollection(quizCollection, next);
    AppState.quizzes = next;
    return true;
  } catch (err) {
    const reason = QuizCloud.active ? QuizCloud.explain(err) : storageReason(err);
    if (draft) offerDraftDownload(draft, reason);
    else showToast(quizText("Thư viện chưa thay đổi. ") + reason, "danger");
    return false;
  } finally {
    libraryBusy = false;
    window.removeEventListener?.("beforeunload", protect);
    body.inert = wasInert;
    body.removeAttribute("aria-busy");
  }
}
