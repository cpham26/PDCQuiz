// Shared allowlist. Never forward raw imported objects or application state.
function syncQuizzes(input) {
  function requireField(ok) {
    if (!ok) throw new Error("format");
  }
  function text(value, limit = 100000) {
    requireField(typeof value === "string" && value.length <= limit);
    return value;
  }
  function image(value) {
    requireField(typeof value === "string" && /^data:image\/(?:png|jpe?g|gif|webp|bmp|avif);base64,[A-Za-z0-9+/]+=*$/i.test(value));
    return value;
  }
  const ids = new Set();
  requireField(Array.isArray(input) && input.length <= 500);
  return input.map(quiz => {
    const id = text(quiz.id, 160);
    requireField(/^[\w-]+$/.test(id) && !ids.has(id));
    ids.add(id);
    requireField(typeof quiz.title === "string" && quiz.title.trim());
    requireField(Array.isArray(quiz.questions) && quiz.questions.length > 0 && quiz.questions.length <= 5000);
    const time = Number(quiz.timeLimit ?? 15);
    requireField(Number.isInteger(time) && time >= 1 && time <= 180);
    return {
      id, title: text(quiz.title, 500), category: text(quiz.category ?? "Chung", 200),
      description: text(quiz.description ?? ""), timeLimit: time, isCustom: true,
      questions: quiz.questions.map((q, i) => {
        requireField(Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 8);
        requireField(typeof q.text === "string" && q.text.trim() && q.options.every(v => typeof v === "string" && v.trim()));
        requireField(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length &&
          q.hasValidAnswer !== false && !q.hasConflictingAnswers);
        const images = q.images?.length ? q.images : q.image ? [q.image] : [];
        requireField(Array.isArray(images) && images.length <= 64);
        return {
          id: text(String(q.id ?? i), 256), text: text(q.text), options: q.options.map(v => text(v)),
          correctIndex: q.correctIndex, explanation: text(q.explanation ?? ""), images: images.map(image)
        };
      })
    };
  });
}

if (typeof module !== "undefined" && module.exports) module.exports = syncQuizzes;
