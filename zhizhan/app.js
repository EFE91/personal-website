/* ============================================================
   知栈 · 计算机专业核心课程智能学习台
   app.js —— 交互逻辑 / 自测 / 错题本 / 答疑 / 学习统计

   数据存储：浏览器 localStorage（离线可用，不上传任何数据）
   ============================================================ */

var LS = {
  key: "zhizhan_data_v1",
  cfgKey: "zhizhan_cfg_v1",
  read: function () {
    try {
      var raw = localStorage.getItem(this.key);
      if (!raw) return { records: [], wrong: [], created: Date.now() };
      var d = JSON.parse(raw);
      if (!d.records) d.records = [];
      if (!d.wrong) d.wrong = [];
      return d;
    } catch (e) { return { records: [], wrong: [], created: Date.now() }; }
  },
  write: function (d) {
    try { localStorage.setItem(this.key, JSON.stringify(d)); return true; }
    catch (e) { alert("本地存储不可用（可能处于无痕模式），本次数据无法保存。"); return false; }
  },
  available: function () {
    try { var t = "__t__"; localStorage.setItem(t, t); localStorage.removeItem(t); return true; }
    catch (e) { return false; }
  }
};

var DATA = LS.read();
var CFG = (function () {
  try { return JSON.parse(localStorage.getItem(LS.cfgKey)) || {}; } catch (e) { return {}; }
})();

function courseById(id) { return COURSES.filter(function (c) { return c.id === id; })[0]; }
function kpById(id) { return KNOWLEDGE.filter(function (k) { return k.id === id; })[0]; }
function qById(id) { return QUESTIONS.filter(function (q) { return q.id === id; })[0]; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
function fmtTime(ts) { var d = new Date(ts); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }

/* ---------------- 标签切换 ---------------- */
document.getElementById("tabs").addEventListener("click", function (e) {
  var btn = e.target.closest(".tab");
  if (!btn) return;
  document.querySelectorAll(".tab").forEach(function (b) { b.classList.remove("active"); });
  btn.classList.add("active");
  document.querySelectorAll(".view").forEach(function (v) { v.style.display = "none"; });
  document.getElementById(btn.dataset.tab + "-view").style.display = "";
  if (btn.dataset.tab === "dash") renderDash();
  if (btn.dataset.tab === "wrong") renderWrong();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

/* ---------------- ① 知识地图 ---------------- */
var kpFilter = { course: "all", kw: "" };

function renderCourseChips() {
  var box = document.getElementById("course-chips");
  var html = '<button class="chip' + (kpFilter.course === "all" ? " active" : "") + '" data-c="all">全部课程</button>';
  COURSES.forEach(function (c) {
    html += '<button class="chip' + (kpFilter.course === c.id ? " active" : "") + '" data-c="' + c.id + '">' + c.name + '</button>';
  });
  box.innerHTML = html;
  box.querySelectorAll(".chip").forEach(function (b) {
    b.onclick = function () { kpFilter.course = b.dataset.c; renderCourseChips(); renderKP(); };
  });
}

function renderKP() {
  var kw = kpFilter.kw.trim().toLowerCase();
  var list = KNOWLEDGE.filter(function (k) {
    if (kpFilter.course !== "all" && k.course !== kpFilter.course) return false;
    if (!kw) return true;
    return (k.title + k.content + k.chapter + k.points.join("") + k.caution).toLowerCase().indexOf(kw) >= 0;
  });
  var box = document.getElementById("kp-list");
  if (!list.length) { box.innerHTML = '<div class="empty">没有找到匹配的知识点，换个关键词试试。</div>'; return; }
  box.innerHTML = list.map(function (k) {
    var c = courseById(k.course);
    return '<article class="kp-card" style="--kc:' + c.color + '">' +
      '<div class="kp-top"><span class="kp-course">' + c.name + '</span><span class="kp-chapter">' + esc(k.chapter) + '</span></div>' +
      '<h3>' + esc(k.title) + '</h3>' +
      '<p class="kp-content">' + esc(k.content) + '</p>' +
      '<ul class="kp-points">' + k.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join("") + '</ul>' +
      '<div class="kp-caution">易错提醒：' + esc(k.caution) + '</div>' +
      '</article>';
  }).join("");
}

document.getElementById("kp-search-btn").onclick = function () {
  kpFilter.kw = document.getElementById("kp-search").value; renderKP();
};
document.getElementById("kp-search").addEventListener("keydown", function (e) {
  if (e.key === "Enter") { kpFilter.kw = this.value; renderKP(); }
});
document.getElementById("kp-reset-btn").onclick = function () {
  kpFilter = { course: "all", kw: "" }; document.getElementById("kp-search").value = "";
  renderCourseChips(); renderKP();
};

/* ---------------- ② 智能自测 ---------------- */
var QZ = { list: [], idx: 0, picked: -1, answers: [], timer: null, sec: 0, wrongMode: false };

function initQuizCourses() {
  var sel = document.getElementById("quiz-course");
  COURSES.forEach(function (c) {
    var o = document.createElement("option"); o.value = c.id; o.textContent = c.name; sel.appendChild(o);
  });
}

function startQuiz(fromWrong) {
  var pool = QUESTIONS.slice();
  var wrongMode = !!fromWrong;
  if (wrongMode) {
    var ids = DATA.wrong.map(function (w) { return w.qid; });
    pool = QUESTIONS.filter(function (q) { return ids.indexOf(q.id) >= 0; });
    if (!pool.length) { alert("错题本还是空的，先做一组题吧。"); return; }
  } else {
    var cid = document.getElementById("quiz-course").value;
    var lv = document.getElementById("quiz-level").value;
    if (cid !== "all") pool = pool.filter(function (q) { return q.course === cid; });
    if (lv !== "all") pool = pool.filter(function (q) { return String(q.level) === lv; });
  }
  if (!pool.length) { alert("当前筛选条件下没有题目，请放宽条件。"); return; }
  // 洗牌后取指定数量
  pool.sort(function () { return Math.random() - 0.5; });
  var want = wrongMode ? Math.min(5, pool.length) : parseInt(document.getElementById("quiz-count").value, 10);
  QZ = { list: pool.slice(0, want), idx: 0, picked: -1, answers: [], timer: null, sec: 0, wrongMode: wrongMode };

  document.getElementById("quiz-setup").style.display = "none";
  document.getElementById("quiz-result").style.display = "none";
  document.getElementById("quiz-running").style.display = "";
  showQuestion();
  QZ.timer = setInterval(function () {
    QZ.sec++;
    document.getElementById("quiz-timer").textContent =
      String(Math.floor(QZ.sec / 60)).padStart(2, "0") + ":" + String(QZ.sec % 60).padStart(2, "0");
  }, 1000);
}

function showQuestion() {
  var q = QZ.list[QZ.idx], c = courseById(q.course), kp = kpById(q.kp);
  document.getElementById("quiz-progress").textContent = "第 " + (QZ.idx + 1) + " / " + QZ.list.length + " 题";
  document.getElementById("quiz-bar").style.width = (QZ.idx / QZ.list.length * 100) + "%";
  document.getElementById("q-tag").textContent = c.name + " · " + (kp ? kp.title : "") + " · " + ["", "基础", "进阶", "挑战"][q.level];
  document.getElementById("q-stem").textContent = q.stem;
  document.getElementById("q-options").innerHTML = q.options.map(function (o, i) {
    return '<div class="opt" data-i="' + i + '"><span class="key">' + "ABCD"[i] + '</span><span>' + esc(o) + '</span></div>';
  }).join("");
  document.querySelectorAll(".opt").forEach(function (el) {
    el.onclick = function () {
      if (QZ.picked >= 0) return; // 已提交
      QZ.picked = parseInt(el.dataset.i, 10);
      document.querySelectorAll(".opt").forEach(function (x) { x.classList.remove("sel"); });
      el.classList.add("sel");
    };
  });
  document.getElementById("q-submit").style.display = "";
  document.getElementById("q-next").style.display = "none";
  document.getElementById("q-feedback").style.display = "none";
  QZ.picked = -1;
}

document.getElementById("q-submit").onclick = function () {
  if (QZ.picked < 0) { alert("请先选择一个答案。"); return; }
  var q = QZ.list[QZ.idx], ok = QZ.picked === q.answer;
  QZ.answers.push({ qid: q.id, picked: QZ.picked, ok: ok, ts: Date.now() });
  // 标记选项
  document.querySelectorAll(".opt").forEach(function (el, i) {
    if (i === q.answer) el.classList.add("right");
    else if (i === QZ.picked) el.classList.add("wrong");
  });
  var fb = document.getElementById("q-feedback");
  fb.className = "feedback " + (ok ? "ok" : "no");
  fb.innerHTML = "<strong>" + (ok ? "✓ 回答正确" : "✗ 回答错误，正确答案：" + "ABCD"[q.answer]) + "</strong>" + esc(q.analysis);
  fb.style.display = "";
  document.getElementById("q-submit").style.display = "none";
  document.getElementById("q-next").style.display = "";
  // 写数据
  DATA.records.push({ qid: q.id, ok: ok, ts: Date.now() });
  var existing = DATA.wrong.filter(function (w) { return w.qid === q.id; })[0];
  if (!ok && !existing) DATA.wrong.push({ qid: q.id, ts: Date.now(), times: 1 });
  else if (!ok && existing) { existing.times++; existing.ts = Date.now(); }
  else if (ok && existing) { existing.times = 0; } // 答对后标记待移除
  LS.write(DATA);
  updateBadge();
};

document.getElementById("q-next").onclick = function () {
  QZ.idx++;
  if (QZ.idx < QZ.list.length) showQuestion();
  else finishQuiz();
};

function finishQuiz() {
  clearInterval(QZ.timer);
  var right = QZ.answers.filter(function (a) { return a.ok; }).length;
  var total = QZ.list.length;
  var score = Math.round(right / total * 100);
  document.getElementById("quiz-running").style.display = "none";
  document.getElementById("quiz-result").style.display = "";
  document.getElementById("score-big").textContent = score;
  document.getElementById("score-detail").textContent = "共 " + total + " 题，答对 " + right + " 题，用时 " + Math.floor(QZ.sec / 60) + " 分 " + (QZ.sec % 60) + " 秒";
  document.getElementById("score-comment").textContent =
    score >= 90 ? "扎实！可以试试挑战难度。" : score >= 70 ? "不错，错题记得回看解析。" : "别灰心，先去错题本把知识点过一遍。";
  document.getElementById("result-list").innerHTML = QZ.answers.map(function (a, i) {
    var q = qById(a.qid);
    var c = courseById(q.course);
    return '<div class="ri ' + (a.ok ? "ok" : "no") + '"><span class="mark">' + (a.ok ? "✓" : "✗") + '</span>' +
      '<span>' + (i + 1) + '. [' + c.short + '] ' + esc(q.stem) + '</span>' +
      '<span class="ans">你的：' + "ABCD"[a.picked] + ' / 正确：' + "ABCD"[q.answer] + '</span></div>';
  }).join("");
}

document.getElementById("quiz-start").onclick = function () { startQuiz(false); };
document.getElementById("quiz-again").onclick = function () { startQuiz(false); };
document.getElementById("quiz-back").onclick = function () {
  document.getElementById("quiz-result").style.display = "none";
  document.getElementById("quiz-setup").style.display = "";
};

/* ---------------- ③ 错题本 ---------------- */
var wrongFilter = "all";
function updateBadge() {
  var n = DATA.wrong.filter(function (w) { return w.times > 0; }).length;
  document.getElementById("badge").textContent = n;
}

function renderWrongChips() {
  var box = document.getElementById("wrong-course-chips");
  var html = '<button class="chip' + (wrongFilter === "all" ? " active" : "") + '" data-c="all">全部</button>';
  COURSES.forEach(function (c) {
    html += '<button class="chip' + (wrongFilter === c.id ? " active" : "") + '" data-c="' + c.id + '">' + c.short + '</button>';
  });
  box.innerHTML = html;
  box.querySelectorAll(".chip").forEach(function (b) {
    b.onclick = function () { wrongFilter = b.dataset.c; renderWrongChips(); renderWrong(); };
  });
}

function renderWrong() {
  updateBadge();
  var list = DATA.wrong.filter(function (w) {
    if (w.times <= 0) return false;
    var q = qById(w.qid);
    return q && (wrongFilter === "all" || q.course === wrongFilter);
  }).sort(function (a, b) { return b.ts - a.ts; });
  var box = document.getElementById("wrong-list");
  if (!list.length) { box.innerHTML = '<div class="empty">这里空空如也 —— 做错的题会自动收进来。</div>'; return; }
  box.innerHTML = list.map(function (w) {
    var q = qById(w.qid), c = courseById(q.course), kp = kpById(q.kp);
    return '<article class="wq">' +
      '<div class="wq-head"><span>' + c.name + ' · ' + (kp ? esc(kp.title) : "") + '</span><span>错 ' + w.times + ' 次 · ' + fmtTime(w.ts) + '</span></div>' +
      '<h3>' + esc(q.stem) + '</h3>' +
      '<div class="ans-line"><span style="color:var(--ok)">正确答案：' + "ABCD"[q.answer] + '. ' + esc(q.options[q.answer]) + '</span></div>' +
      '<div class="analysis"><b>解析：</b>' + esc(q.analysis) + '</div>' +
      '<div class="wq-actions">' +
      '<button class="primary" data-act="master" data-id="' + q.id + '">标记已掌握</button>' +
      '<button class="ghost" data-act="remove" data-id="' + q.id + '">删除</button>' +
      '</div></article>';
  }).join("");
  box.querySelectorAll("button[data-act]").forEach(function (b) {
    b.onclick = function () {
      var w = DATA.wrong.filter(function (x) { return x.qid === b.dataset.id; })[0];
      if (!w) return;
      if (b.dataset.act === "master") w.times = 0;
      else DATA.wrong = DATA.wrong.filter(function (x) { return x.qid !== b.dataset.id; });
      LS.write(DATA); renderWrong();
    };
  });
}

document.getElementById("wrong-review").onclick = function () { startQuiz(true); };
document.getElementById("wrong-clear").onclick = function () {
  if (!confirm("确定清空全部错题记录吗？此操作不可撤销。")) return;
  DATA.wrong = []; LS.write(DATA); renderWrong();
};

/* ---------------- ④ AI 答疑 ---------------- */
function addMsg(text, who) {
  var d = document.createElement("div");
  d.className = "msg " + who;
  d.textContent = text;
  document.getElementById("chat-log").appendChild(d);
  document.getElementById("chat-log").scrollTop = 99999;
  return d;
}

function localAnswer(question) {
  var q = question.toLowerCase().replace(/[？?。，,！!\s]/g, "");
  var best = null, bestScore = 0;
  FAQ.forEach(function (f) {
    var s = 0;
    f.kws.forEach(function (kw) { if (q.indexOf(kw.toLowerCase()) >= 0) s += 2; });
    // 按问题原文中的词逐一核对，命中一个关键词记 2 分，取最高分项
    if (s > bestScore) { bestScore = s; best = f; }
  });
  if (best && bestScore >= 2) {
    var kp = kpById(best.kp);
    return best.a + "\n\n（依据知识点：「" + (kp ? kp.title : best.kp) + "」）";
  }
  return "这个问题超出了我的内置知识库范围。我目前只熟悉 C 语言、数据结构、计算机网络、操作系统的基础概念，可以试试问：\n· TCP 和 UDP 有什么区别？\n· 进程和线程的区别？\n· 什么是虚拟内存？\n\n也可以到「知识地图」搜索相关关键词，或在右侧接入大模型获得更自由的回答。";
}

async function askAI(question) {
  var log = document.getElementById("chat-log");
  addMsg(question, "me");
  if (!CFG.apiKey) {
    setTimeout(function () { addMsg(localAnswer(question), "bot"); }, 260);
    return;
  }
  var typing = addMsg("思考中…", "bot");
  var sys = "你是「知栈」学习答疑助手，面向计算机专业大一学生。" +
    "规则：1. 只回答 C 语言、数据结构、计算机网络、操作系统相关的问题，无关问题礼貌拒绝；" +
    "2. 只依据基础知识回答，不编造教材中的具体页码、年份或数值；" +
    "3. 回答简洁，先给结论再给理由，必要时提示查阅教材；" +
    "4. 不直接给出考试题答案，引导用户自行推导。";
  try {
    var res = await fetch(CFG.apiUrl || "https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + CFG.apiKey },
      body: JSON.stringify({ model: CFG.model || "deepseek-chat", messages: [
        { role: "system", content: sys }, { role: "user", content: question }
      ], temperature: 0.3, max_tokens: 600 })
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    var data = await res.json();
    typing.textContent = data.choices[0].message.content;
  } catch (err) {
    typing.className = "msg err";
    typing.textContent = "大模型请求失败（" + err.message + "）。已自动切换到离线知识库作答：\n\n" + localAnswer(question);
  }
}

document.getElementById("chat-send").onclick = function () {
  var v = document.getElementById("chat-box").value.trim();
  if (!v) return;
  document.getElementById("chat-box").value = "";
  askAI(v);
};
document.getElementById("chat-box").addEventListener("keydown", function (e) {
  if (e.key === "Enter") document.getElementById("chat-send").click();
});
document.querySelectorAll(".quick").forEach(function (b) {
  b.onclick = function () { askAI(b.dataset.q); };
});

function renderCfg() {
  document.getElementById("api-key").value = CFG.apiKey || "";
  document.getElementById("api-url").value = CFG.apiUrl || "https://api.deepseek.com/chat/completions";
  document.getElementById("api-model").value = CFG.model || "deepseek-chat";
  var tag = document.getElementById("ai-mode");
  if (CFG.apiKey) { tag.textContent = "已接入大模型"; tag.className = "mode-tag online"; }
  else { tag.textContent = "离线知识库模式"; tag.className = "mode-tag"; }
}
document.getElementById("api-save").onclick = function () {
  CFG = {
    apiKey: document.getElementById("api-key").value.trim(),
    apiUrl: document.getElementById("api-url").value.trim(),
    model: document.getElementById("api-model").value.trim()
  };
  try { localStorage.setItem(LS.cfgKey, JSON.stringify(CFG)); } catch (e) {}
  renderCfg();
  alert(CFG.apiKey ? "设置已保存，现在可以使用大模型答疑。" : "设置已保存，当前为离线知识库模式。");
};
document.getElementById("api-clear").onclick = function () {
  CFG = {}; try { localStorage.removeItem(LS.cfgKey); } catch (e) {}
  renderCfg(); alert("已清除 API Key。");
};

/* ---------------- ⑤ 学习看板 ---------------- */
function renderDash() {
  var rec = DATA.records;
  var right = rec.filter(function (r) { return r.ok; }).length;
  document.getElementById("st-total").textContent = rec.length;
  document.getElementById("st-right").textContent = right;
  document.getElementById("st-rate").textContent = rec.length ? Math.round(right / rec.length * 100) : "—";
  document.getElementById("st-wrong").textContent = DATA.wrong.filter(function (w) { return w.times > 0; }).length;

  document.getElementById("course-bars").innerHTML = COURSES.map(function (c) {
    var rs = rec.filter(function (r) { var q = qById(r.qid); return q && q.course === c.id; });
    var ok = rs.filter(function (r) { return r.ok; }).length;
    var pct = rs.length ? Math.round(ok / rs.length * 100) : 0;
    return '<div class="bar-row"><span class="name">' + c.short + '</span>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:' + c.color + '"></div></div>' +
      '<span class="pct">' + (rs.length ? pct + "%" : "未答") + '</span></div>';
  }).join("");

  var recent = rec.slice(-12).reverse();
  document.getElementById("recent-log").innerHTML = recent.length ? recent.map(function (r) {
    var q = qById(r.qid); if (!q) return "";
    return '<div class="recent"><span class="dot ' + (r.ok ? "ok" : "no") + '"></span>' +
      '<span>[' + courseById(q.course).short + '] ' + esc(q.stem.slice(0, 32)) + '…</span>' +
      '<span class="t">' + (r.ok ? "正确" : "错误") + ' · ' + fmtTime(r.ts) + '</span></div>';
  }).join("") : '<div class="empty" style="padding:24px">还没有答题记录。</div>';
  updateBadge();
}

document.getElementById("export-data").onclick = function () {
  var blob = new Blob([JSON.stringify(DATA, null, 2)], { type: "application/json" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "知栈学习数据_" + new Date().toISOString().slice(0, 10) + ".json";
  a.click(); URL.revokeObjectURL(a.href);
};
document.getElementById("import-data-btn").onclick = function () { document.getElementById("import-data-file").click(); };
document.getElementById("import-data-file").onchange = function (e) {
  var f = e.target.files[0]; if (!f) return;
  var r = new FileReader();
  r.onload = function () {
    try {
      var d = JSON.parse(r.result);
      if (!d.records || !d.wrong) throw new Error("格式不符");
      DATA = d; LS.write(DATA); renderDash(); alert("数据导入成功。");
    } catch (err) { alert("导入失败：文件格式不正确。"); }
  };
  r.readAsText(f);
};
document.getElementById("reset-data").onclick = function () {
  if (!confirm("确定重置全部学习数据吗？此操作不可撤销。")) return;
  DATA = { records: [], wrong: [], created: Date.now() };
  LS.write(DATA); renderDash();
};

/* ---------------- 初始化 ---------------- */
renderCourseChips();
renderKP();
initQuizCourses();
renderWrongChips();
renderWrong();
renderCfg();
renderDash();
if (!LS.available()) {
  var tip = document.createElement("div");
  tip.style.cssText = "background:#fef3c7;color:#92400e;padding:10px 20px;text-align:center;font-size:13px";
  tip.textContent = "提示：当前浏览器禁用了本地存储（可能处于无痕模式），学习记录将无法保存。";
  document.body.insertBefore(tip, document.body.firstChild);
}
