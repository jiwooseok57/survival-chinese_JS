// ===========================================================================
// 생존 중국어 — 학습 경로 (문장 1개 = 레슨 1개)
//  · 글자/문장을 누르면 발음이 나옵니다 (audio/words, audio/parts, audio/sentences)
//  · 레슨 흐름: 단어(처음 나올 때만 카드) → 문장 일부(카드 + 퀴즈 2종) → 전체 문장(카드 + 퀴즈 2종)
//  · 모든 퀴즈는 한>중 / 중>한 두 방향 (순서 랜덤), 틀린 문제는 레슨 끝에 한 번 더
// ===========================================================================
const STORAGE_KEY = "survival_chinese_progress_v1";

// ---- 조정용 상수 -----------------------------------------------------------
const KNOWN_WORD_QUESTIONS = 1;   // 이미 배운 단어가 다시 나올 때 내는 문제 수 (새 단어는 항상 2문제)
const PART_EXTRA_TILES = 1;       // 문장 일부 어순 문제에 섞는 오답 조각 수
const SENTENCE_EXTRA_TILES = 2;   // 전체 문장 어순 문제에 섞는 오답 조각 수
const LOOKAHEAD = 12;             // 오답 보기로 "곧 배울 단어"까지 허용하는 레슨 범위

const PHASE_LABEL = { word: "단어", part: "문장 조각", sentence: "전체 문장" };

const RADICALS = {
  "亻": "사람인변(사람)", "氵": "삼수변(물)", "扌": "재방변(손)", "讠": "말씀언변(말)",
  "艹": "초두머리(풀·식물)", "木": "나무목(나무)", "饣": "먹을식변(음식)", "心": "마음심(마음)",
  "忄": "심방변(마음)", "土": "흙토(흙·땅)", "日": "날일(해·날)", "口": "입구(입)",
  "辶": "책받침(가다·이동)", "钅": "쇠금변(쇠·금속)", "月": "달월(달·몸)", "大": "큰대(크다)",
  "小": "작을소(작다)", "女": "계집녀(여자)", "火": "불화(불)", "灬": "연화발(불)",
  "酉": "닭유(술·발효)", "冫": "이수변(얼음·차가움)", "彳": "두인변(걸음·길)", "纟": "실사변(실)",
  "刂": "선칼도방(칼)", "宀": "갓머리(집)", "页": "머리혈(머리)", "竹": "대죽(대나무)",
  "目": "눈목(눈)", "戈": "창과(창)", "人": "사람인(사람)", "门": "문문(문)", "水": "물수(물)",
  "雨": "비우(비)", "金": "쇠금(쇠)", "食": "먹을식(음식)", "衣": "옷의(옷)", "贝": "조개패(재물)",
  "走": "달릴주(달리다)", "立": "설립(서다)", "力": "힘력(힘)", "刀": "칼도(칼)", "夕": "저녁석(저녁)",
  "十": "열십(열)", "工": "장인공(일·장인)", "肉": "고기육(고기)", "米": "쌀미(쌀)",
  "鱼": "물고기어(물고기)", "牛": "소우(소)", "犭": "개사슴록변(짐승)", "虫": "벌레충(벌레)",
  "石": "돌석(돌)", "田": "밭전(밭)", "户": "지게호(문·집)", "方": "모방(방향)", "手": "손수(손)",
  "飞": "날비(날다)", "用": "쓸용(쓰다)", "里": "마을리(마을)", "白": "흰백(희다)", "玉": "구슬옥(옥)",
  "生": "날생(태어나다)", "言": "말씀언(말)", "甘": "달감(달다)", "辛": "매울신(맵다)",
  "囗": "에워쌀위(둘러싸다)", "入": "들입(들어가다)", "弓": "활궁(활)", "瓦": "기와와(기와)",
  "一": "한일(하나)", "二": "두이(둘)", "八": "여덟팔(여덟)", "勹": "쌀포몸(감싸다)",
};

// 오답 보기로 같이 나오면 헷갈리는(뜻이 비슷하거나 바꿔 써도 말이 되는) 단어 묶음
const CONFUSABLE_GROUPS = [
  ["要", "想"], ["会", "能", "可以"], ["元", "块"], ["厕所", "洗手间"], ["几", "多少"],
  ["吗", "呢"], ["没", "不"], ["他", "她"], ["这", "那"], ["好", "对"], ["错", "不"],
  ["二", "两"], ["早餐", "早上"], ["午餐", "中午"], ["晚餐", "晚上"], ["饭", "米饭"],
  ["饿", "饱"], ["忘", "忘记"], ["天", "今天"], ["远", "近"], ["大", "小"], ["贵", "便宜"],
  ["新", "旧"], ["冷", "热", "冰"], ["进", "出"], ["去", "来"], ["上", "下"], ["左", "右"],
  ["前", "后"], ["有", "没"], ["咖", "啡", "咖啡"], ["问", "题"], ["饭", "馆"], ["意", "思"],
  ["买", "买单"], ["打", "打包"], ["等", "等一下"], ["医院", "院"], ["店", "商店"],
];

// ---- 상태 -------------------------------------------------------------------
const state = {
  words: [],
  uniqueWords: [],            // 글자별 첫 항목 (중복 글자 제거)
  sentences: [],
  wordMap: new Map(),         // hanzi -> 단어 항목 (첫 항목)
  wordIds: new Map(),         // hanzi -> [id, ...] (같은 글자가 여러 번 있으면 전부)
  firstSeen: new Map(),       // hanzi -> 처음 등장하는 문장 index
  completedIds: new Set(),
  seenWords: new Set(),       // 뜻 카드를 이미 본 단어
  screen: "path",             // "path" | "lesson" | "complete"
  currentSentence: null,
  currentIndex: 0,
  steps: [],
  stepIndex: 0,
  selectedChoice: null,
  builtTokens: [],
  feedback: null,             // { ok, message, detail }
  attempts: 0,
  correctCount: 0,
  justEntered: true,          // 새 화면에 들어온 직후에만 등장 애니메이션
  currentAudio: null,
  audioToken: 0,
  kbIndex: -1,                // 키보드로 하이라이트한 항목 (-1 = 없음)
};

const stageEl = document.getElementById("stage");
const statusBadgeEl = document.getElementById("status-badge");
let toastTimer = null;

// ---- 저장 -------------------------------------------------------------------
let storedSeenWords = null;

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.completedIds)) {
      state.completedIds = new Set(parsed.completedIds.map(String));
    }
    if (Array.isArray(parsed.seenWords)) {
      storedSeenWords = new Set(parsed.seenWords);
    }
  } catch (_) {
    // 저장소 접근 불가 시 무시
  }
}

function saveProgress() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        completedIds: Array.from(state.completedIds),
        seenWords: Array.from(state.seenWords),
      })
    );
  } catch (_) {
    // 저장소 접근 불가 시 무시
  }
}

// ---- 유틸 -------------------------------------------------------------------
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pad3(n) {
  return String(Number(n)).padStart(3, "0");
}

async function fetchJsonFirst(paths) {
  for (const path of paths) {
    try {
      const res = await fetch(path);
      if (res.ok) return await res.json();
    } catch (_) {}
  }
  throw new Error(`JSON 파일을 찾지 못했습니다: ${paths.join(", ")}`);
}

// ---- 단어 정보 ---------------------------------------------------------------
function cleanMeaning(m) {
  // "씻다 (氵 물수변 연계)" 처럼 뒤에 붙은 부수 힌트 제거
  return String(m ?? "").replace(/\s*\((?:[^()]*연계)\)\s*$/, "").trim();
}

function shortMeaning(m) {
  return cleanMeaning(m).split(/[,(]/)[0].trim();
}

function senseSet(m) {
  const base = cleanMeaning(m).replace(/\([^()]*\)/g, "");
  return new Set(base.split(/[,;/]/).map((s) => s.trim()).filter(Boolean));
}

function getWordInfo(hanzi) {
  const w = state.wordMap.get(hanzi) || {};
  return {
    hanzi,
    pinyin: w.pinyin || w.py || "",
    ko: cleanMeaning(w.meaning_ko || w.ko || w.meaning || w.gloss || ""),
  };
}

function radicalLines(hanzi) {
  const w = state.wordMap.get(hanzi);
  if (!w || !w.radical) return [];
  const name = RADICALS[w.radical];
  const lines = [`부수: ${w.radical}${name ? "  " + name : ""}`];
  const mates = state.uniqueWords
    .filter((x) => x.radical === w.radical && x.hanzi !== hanzi)
    .sort((a, b) => a.hanzi.length - b.hanzi.length || a.id - b.id)
    .slice(0, 3);
  if (mates.length) {
    lines.push("같은 부수: " + mates.map((x) => `${x.hanzi} ${x.pinyin} ${shortMeaning(x.meaning_ko)}`).join("  ·  "));
  }
  return lines;
}

// ---- 병음 (不·一 변조 반영) ---------------------------------------------------
const TONE_MARKS = { 1: "āēīōūǖ", 2: "áéíóúǘ", 3: "ǎěǐǒǔǚ", 4: "àèìòùǜ" };

function firstTone(py) {
  const syl = String(py).trim().split(/[\s-]/)[0];
  for (const ch of syl) {
    for (const [t, marks] of Object.entries(TONE_MARKS)) {
      if (marks.includes(ch)) return Number(t);
    }
  }
  return 5;
}

function renderPinyin(tokens, start = 0, end = tokens.length) {
  const out = [];
  for (let i = start; i < end; i++) {
    const h = tokens[i];
    let p = getWordInfo(h).pinyin;
    if (i + 1 < tokens.length) {
      const t = firstTone(getWordInfo(tokens[i + 1]).pinyin);
      if (h === "不" && t === 4) p = "bú";
      else if (h === "一") {
        if (t === 4) p = "yí";
        else if (t >= 1 && t <= 3) p = "yì";
      }
    }
    out.push(p);
  }
  return out.join(" ");
}

// ---- 오디오 (글자/문장을 누르면 재생) -------------------------------------------
// 파일명은 001.mp3 / 001_normal.mp3 둘 다 시도합니다.
function audioList(kind, key) {
  return [`./audio/${kind}/${key}.mp3`, `./audio/${kind}/${key}_normal.mp3`];
}

function wordAudio(hanzi) {
  const ids = state.wordIds.get(hanzi) || [];
  return ids.flatMap((id) => audioList("words", pad3(id)));
}

function sentenceAudio(s) {
  return s && s.id != null ? audioList("sentences", pad3(s.id)) : [];
}

function partAudio(s, partIndex) {
  return s && s.id != null ? audioList("parts", `${pad3(s.id)}_${partIndex + 1}`) : [];
}

const audioWorked = new Map(); // 첫 후보 -> 실제로 재생된 경로

function tryPlay(src) {
  return new Promise((resolve) => {
    const a = new Audio(src);
    let done = false;
    const fin = (ok) => {
      if (done) return;
      done = true;
      resolve(ok ? a : null);
    };
    a.addEventListener("error", () => fin(false), { once: true });
    a.play().then(() => fin(true)).catch(() => fin(false));
  });
}

function stopAudio() {
  state.audioToken += 1;
  if (state.currentAudio) {
    state.currentAudio.pause();
    state.currentAudio.currentTime = 0;
    state.currentAudio = null;
  }
}

async function playAudio(list) {
  if (!list || !list.length) return;
  stopAudio();
  const token = state.audioToken;
  const hit = audioWorked.get(list[0]);
  const ordered = hit ? [hit, ...list.filter((c) => c !== hit)] : list;
  for (const src of ordered) {
    const a = await tryPlay(src);
    if (a) {
      if (token !== state.audioToken) { a.pause(); return; }  // 그 사이 다른 소리를 눌렀다면 취소
      state.currentAudio = a;
      audioWorked.set(list[0], src);
      return;
    }
  }
  showToast("🔇 음성 파일을 찾지 못했어요");
}

function speakData(list) {
  if (!list || !list.length) return "";
  return `data-speak="${encodeURIComponent(JSON.stringify(list))}" role="button" tabindex="0" title="눌러서 발음 듣기"`;
}

function handleSpeak(el) {
  try {
    playAudio(JSON.parse(decodeURIComponent(el.dataset.speak)));
  } catch (_) {}
}

stageEl.addEventListener("click", (e) => {
  const el = e.target.closest("[data-speak]");
  if (el && stageEl.contains(el)) handleSpeak(el);
});

function updateBadge() {
  if (state.screen === "lesson") {
    statusBadgeEl.textContent = `단계 ${state.currentSentence?.id ?? ""}`;
  } else {
    statusBadgeEl.textContent = `완료 ${state.completedIds.size} / ${state.sentences.length}`;
  }
}

function showToast(msg) {
  statusBadgeEl.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(updateBadge, 1600);
}

// ---- 오답 보기 고르기 ---------------------------------------------------------
function confusable(a, b) {
  return CONFUSABLE_GROUPS.some((g) => g.includes(a) && g.includes(b));
}

function rankOf(hanzi, sIdx) {
  // 0 = 이미 배운 단어, 1 = 곧 배울 단어, 2 = 그 외
  const i = state.firstSeen.get(hanzi);
  if (i === undefined) return 2;
  return i <= sIdx ? 0 : i <= sIdx + LOOKAHEAD ? 1 : 2;
}

function wordDistractors(hanzi, sIdx, n, byMeaning) {
  const w = state.wordMap.get(hanzi);
  const base = senseSet(w.meaning_ko);
  const groups = Array.from({ length: 6 }, () => []);
  for (const c of state.uniqueWords) {
    if (c.hanzi === hanzi) continue;
    groups[rankOf(c.hanzi, sIdx) * 2 + (c.pos_tag === w.pos_tag ? 0 : 1)].push(c);
  }
  const picked = [];
  const used = new Set([byMeaning ? cleanMeaning(w.meaning_ko) : hanzi]);
  for (const g of groups) {
    for (const c of shuffle(g)) {
      if (picked.length >= n) break;
      if (confusable(hanzi, c.hanzi)) continue;
      if ([...senseSet(c.meaning_ko)].some((s) => base.has(s))) continue;
      const label = byMeaning ? cleanMeaning(c.meaning_ko) : c.hanzi;
      if (used.has(label)) continue;
      used.add(label);
      picked.push(c);
    }
  }
  return picked.map((c) => getWordInfo(c.hanzi));
}

function koDistractors(tokens, ko, sIdx, n, kind) {
  const me = new Set(tokens);
  const cand = [];
  state.sentences.forEach((s, j) => {
    const items = kind === "sentence"
      ? [[s.tokens, s.ko]]
      : (s.parts || []).filter((p) => p && Array.isArray(p.span))
          .map((p) => [s.tokens.slice(p.span[0], p.span[1]), p.ko]);
    items.forEach(([toks, k]) => {
      if (!k || k === ko) return;
      const st = new Set(toks);
      const inter = [...st].filter((x) => me.has(x)).length;
      if (inter === st.size || inter === me.size) return; // 부분집합/상위집합은 헷갈리니 제외
      cand.push({ o: inter > 0 ? 0 : 1, seen: j <= sIdx ? 0 : 1, k, r: Math.random() });
    });
  });
  cand.sort((a, b) => a.o - b.o || a.seen - b.seen || a.r - b.r);
  const out = [];
  for (const c of cand) {
    if (!out.includes(c.k)) out.push(c.k);
    if (out.length >= n) break;
  }
  return out;
}

function tileDistractors(sentenceTokens, answer, n, sIdx) {
  const sentSenses = new Set();
  sentenceTokens.forEach((h) => senseSet(state.wordMap.get(h)?.meaning_ko).forEach((s) => sentSenses.add(s)));
  const out = [];
  for (let k = 0; k < n; k++) {
    const target = state.wordMap.get(answer[Math.floor(Math.random() * answer.length)]);
    const tiers = Array.from({ length: 6 }, () => []);
    for (const c of state.uniqueWords) {
      const h = c.hanzi;
      if (sentenceTokens.includes(h) || out.includes(h)) continue;
      if (sentenceTokens.some((t) => confusable(h, t))) continue;
      if ([...senseSet(c.meaning_ko)].some((s) => sentSenses.has(s))) continue;
      tiers[rankOf(h, sIdx) * 2 + (c.pos_tag === target.pos_tag ? 0 : 1)].push(h);
    }
    const pool = tiers.find((t) => t.length);
    if (pool) out.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  return out;
}

function makeTiles(texts) {
  const stamp = Date.now();
  return shuffle(
    texts.map((text, i) => ({ id: `${stamp}_${i}_${text}`, text, pinyin: getWordInfo(text).pinyin }))
  );
}

// ---- 레슨(단계) 만들기 ----------------------------------------------------------
function makeWordQuiz(hanzi, dir, sIdx) {
  const info = getWordInfo(hanzi);
  const byMeaning = dir === "zh2ko";
  const wrong = wordDistractors(hanzi, sIdx, 3, byMeaning);
  const toOpt = (w, correct) =>
    byMeaning
      ? { label: w.ko, sub: "", correct }
      : { label: w.hanzi, sub: w.pinyin, correct };
  return {
    type: "choice", phase: "word", dir,
    zh: hanzi, pinyin: info.pinyin, ko: info.ko,
    options: shuffle([toOpt(info, true), ...wrong.map((w) => toOpt(w, false))]),
    audio: wordAudio(hanzi),
  };
}

function makeSpanQuiz(sentence, sIdx, a, b, ko, phase, dir, audio, extraTiles) {
  const full = sentence.tokens;
  const toks = full.slice(a, b);
  const zh = toks.join("");
  const pinyin = renderPinyin(full, a, b);
  if (dir === "zh2ko") {
    const wrong = koDistractors(toks, ko, sIdx, 3, phase === "sentence" ? "sentence" : "part");
    return {
      type: "choice", phase, dir, zh, pinyin, ko,
      options: shuffle([{ label: ko, sub: "", correct: true }, ...wrong.map((k) => ({ label: k, sub: "", correct: false }))]),
      audio,
    };
  }
  const extras = tileDistractors(full, toks, extraTiles, sIdx);
  return {
    type: "tiles", phase, dir, zh, pinyin, ko,
    tokens: toks,
    shuffled: makeTiles([...toks, ...extras]),
    audio,
  };
}

function buildStepsForSentence(sentence, sIdx) {
  const tokens = (Array.isArray(sentence.tokens) ? sentence.tokens : []).filter((t) => state.wordMap.has(t));
  const steps = [];
  const twoDirs = () => shuffle(["zh2ko", "ko2zh"]);

  // 1) 단어: 처음 나오는 단어만 뜻 카드, 이후에는 발음(병음)만 보여 주는 퀴즈
  Array.from(new Set(tokens)).forEach((hz) => {
    const isNew = !state.seenWords.has(hz);
    const info = getWordInfo(hz);
    if (isNew) {
      steps.push({
        type: "card", phase: "word", hanzi: hz, zh: hz,
        pinyin: info.pinyin, ko: info.ko, extra: radicalLines(hz), audio: wordAudio(hz),
      });
    }
    twoDirs().slice(0, isNew ? 2 : KNOWN_WORD_QUESTIONS).forEach((dir) => steps.push(makeWordQuiz(hz, dir, sIdx)));
  });

  // 2) 문장의 일부: 한>중, 중>한 퀴즈를 모아서 랜덤 순서로 출제
  const partSteps = [];
  (sentence.parts || []).forEach((part, k) => {
    if (!part || !Array.isArray(part.span)) return;
    const [a, b] = part.span;
    const audio = partAudio(sentence, k);
    twoDirs().forEach((dir) =>
      partSteps.push(makeSpanQuiz(sentence, sIdx, a, b, part.ko || "", "part", dir, audio, PART_EXTRA_TILES))
    );
  });
  steps.push(...shuffle(partSteps));

  // 3) 전체 문장: 맨 마지막에 고정 배치
  const sAudio = sentenceAudio(sentence);
  twoDirs().forEach((dir) =>
    steps.push(makeSpanQuiz(sentence, sIdx, 0, tokens.length, sentence.ko || "", "sentence", dir, sAudio, SENTENCE_EXTRA_TILES))
  );

  return steps;
}

function cloneForRetry(step) {
  const copy = { ...step, retry: true };
  if (step.type === "choice") copy.options = shuffle(step.options);
  if (step.type === "tiles") copy.shuffled = makeTiles(step.shuffled.map((t) => t.text));
  return copy;
}

// ---- 진행 ---------------------------------------------------------------------
function startLesson(sentence) {
  stopAudio();
  state.screen = "lesson";
  state.currentSentence = sentence;
  state.currentIndex = Math.max(0, state.sentences.indexOf(sentence));
  state.steps = buildStepsForSentence(sentence, state.currentIndex);
  state.stepIndex = 0;
  state.selectedChoice = null;
  state.builtTokens = [];
  state.feedback = null;
  state.attempts = 0;
  state.correctCount = 0;
  state.justEntered = true;
  state.kbIndex = -1;
  render();
}

function advanceStep() {
  stopAudio();
  const cur = state.steps[state.stepIndex];
  if (cur && cur.type === "card" && cur.phase === "word") {
    state.seenWords.add(cur.hanzi);   // 뜻 카드는 처음 한 번만
    saveProgress();
  }
  state.selectedChoice = null;
  state.builtTokens = [];
  state.feedback = null;
  state.justEntered = true;
  state.kbIndex = -1;

  if (state.stepIndex + 1 < state.steps.length) {
    state.stepIndex += 1;
    render();
    return;
  }

  if (state.currentSentence && state.currentSentence.id != null) {
    state.completedIds.add(String(state.currentSentence.id));
    saveProgress();
  }
  state.screen = "complete";
  render();
}

function goPath() {
  stopAudio();
  state.screen = "path";
  state.justEntered = true;
  state.kbIndex = -1;
  render();
}

function recordAnswer(step, ok, detail) {
  state.attempts += 1;
  if (ok) state.correctCount += 1;
  else if (!step.retry) state.steps.push(cloneForRetry(step));   // 틀린 문제는 레슨 끝에 한 번 더
  state.feedback = ok
    ? { ok: true, message: step.type === "tiles" ? "완벽해요!" : "정답입니다!", detail: detail.ok }
    : { ok: false, message: "다시 한 번 확인해 보세요.", detail: detail.wrong };
  playAudio(step.audio);
  render();
}

// ---- 화면: 경로 -----------------------------------------------------------------
if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

function scrollNextStepToCenter(index) {
  const cards = stageEl.querySelectorAll(".path-card");
  const target = cards[index];
  if (!target) return;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      target.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "auto",
      });
    });
  });
}

function renderPathScreen() {
  const doneCount = state.completedIds.size;
  const total = state.sentences.length;
  updateBadge();

  let nextIdx = state.sentences.findIndex((s) => !state.completedIds.has(String(s.id)));
  if (nextIdx < 0) nextIdx = Math.max(0, total - 1);

  const shouldCenterOnEnter = state.justEntered && state.kbIndex < 0;
  if (state.kbIndex < 0) {
    state.kbIndex = nextIdx + 2;
  }
  stageEl.innerHTML = "";

  const topCard = document.createElement("div");
  topCard.className = `lesson-card ${state.justEntered ? "anim-enter" : ""}`;
  topCard.innerHTML = `
    <div class="progress-wrap">
      <div class="progress-track">
        <div class="progress-fill" style="width: ${total ? Math.round((doneCount / total) * 100) : 0}%"></div>
      </div>
      <div class="progress-text">${doneCount}/${total}</div>
    </div>
    <div class="btn-row">
      <button type="button" class="btn btn-secondary" id="btn-continue">이어서 학습하기</button>
      <button type="button" class="btn btn-ghost" id="btn-reset">진행도 초기화</button>
    </div>
  `;
  stageEl.appendChild(topCard);

  topCard.querySelector("#btn-continue").addEventListener("click", () => {
    const next = state.sentences.find((s) => !state.completedIds.has(String(s.id))) || state.sentences[0];
    if (next) startLesson(next);
  });

  topCard.querySelector("#btn-reset").addEventListener("click", () => {
    if (!window.confirm("정말 전체 진행도를 초기화할까요?\n완료 기록이 모두 지워집니다.")) return;
    state.completedIds.clear();
    state.seenWords.clear();
    saveProgress();
    state.kbIndex = 0;
    state.justEntered = false;
    renderPathScreen();
    applyKbFocus();
    scrollNextStepToCenter(0);
  });

  let lastUnit = null;
  state.sentences.forEach((s, idx) => {
    if (s.unit && s.unit !== lastUnit) {
      lastUnit = s.unit;
      const head = document.createElement("div");
      head.className = "lesson-meta";
      head.style.cssText = "margin:10px 4px 0;font-weight:700;";
      head.textContent = s.unit;
      stageEl.appendChild(head);
    }
    const isDone = state.completedIds.has(String(s.id));
    const zh = Array.isArray(s.tokens) ? s.tokens.join("") : s.zh || "";
    const card = document.createElement("div");
    card.className = `lesson-card path-card ${isDone ? "is-done" : ""}`;
        card.innerHTML = `
      <div class="path-card-row">
        <div class="path-card-main">
          <div class="lesson-meta">단계 ${esc(s.id ?? idx + 1)} ${isDone ? "· ✅ 완료" : ""}</div>
          <div class="lesson-zh">${esc(zh)}</div>
          <div class="lesson-ko">${esc(s.ko || "")}</div>
        </div>
        ${isDone ? `<button type="button" class="btn btn-ghost btn-reset-one" aria-label="단계 초기화">단계<br>초기화</button>` : ""}
      </div>
    `;
    card.addEventListener("click", (e) => {
      if (e.target.closest(".btn-reset-one")) {
        e.stopPropagation();
        if (!window.confirm("이 단계의 완료 기록을 지울까요?")) return;
        state.completedIds.delete(String(s.id));
        (s.tokens || []).filter((h) => state.firstSeen.get(h) === idx).forEach((h) => state.seenWords.delete(h));
        saveProgress();
        state.justEntered = false;
        renderPathScreen();
        return;
      }
      startLesson(s);
    });
    stageEl.appendChild(card);
  });

  if (shouldCenterOnEnter) {
    scrollNextStepToCenter(nextIdx);
  }
  state.justEntered = false;
}

// ---- 화면: 레슨 -----------------------------------------------------------------
function zhBlock(step) {
  // 중국어 글자/문장 + 병음. 누르면 발음 재생
  return `
    <div class="lesson-zh speakable" ${speakData(step.audio)}>${esc(step.zh)}</div>
    ${step.pinyin ? `<div class="lesson-pinyin">${esc(step.pinyin)}</div>` : ""}
  `;
}

function renderCard(step, bodyCard) {
  const label = { word: "새 단어", part: "문장 조각 익히기", sentence: "오늘의 문장" }[step.phase];
  const btnText = { word: "다음", part: "퀴즈로 넘어가기", sentence: "퀴즈로 넘어가기" }[step.phase];
  bodyCard.innerHTML = `
    <div class="lesson-meta">${label} · 글자를 누르면 발음이 나와요</div>
    ${zhBlock(step)}
    <div class="lesson-ko">${esc(step.ko || "뜻 정보 없음")}</div>
    ${step.extra && step.extra.length ? `<div class="lesson-meta" style="line-height:1.6;">${step.extra.map(esc).join("<br>")}</div>` : ""}
    <button type="button" class="btn" id="btn-next-step" style="margin-top:6px;">${btnText}</button>
  `;
  stageEl.appendChild(bodyCard);
  bodyCard.querySelector("#btn-next-step").addEventListener("click", advanceStep);
}

function renderChoice(step, bodyCard) {
  const kind = step.dir === "zh2ko" ? "뜻 고르기" : "중국어 고르기";
  const prompt = step.dir === "zh2ko"
    ? zhBlock(step)
    : `<div class="lesson-ko" style="font-size:1.35rem;font-weight:800;margin-bottom:6px;">${esc(step.ko)}</div>`;
  bodyCard.innerHTML = `
    <div class="lesson-meta">${PHASE_LABEL[step.phase]} · ${kind}</div>
    ${prompt}
    <div class="choices-grid" id="choices-wrap"></div>
    <div id="feedback-slot"></div>
  `;
  stageEl.appendChild(bodyCard);

  const wrap = bodyCard.querySelector("#choices-wrap");
  step.options.forEach((opt, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice-btn";
    btn.innerHTML = opt.sub
      ? `<span class="opt-zh">${esc(opt.label)}</span><span class="opt-py">${esc(opt.sub)}</span>`
      : esc(opt.label);
    if (state.feedback) {
      btn.disabled = true;
      if (opt.correct) btn.classList.add("is-correct");
      else if (state.selectedChoice === i) btn.classList.add("is-wrong");
    }
    btn.addEventListener("click", () => {
      if (state.feedback) return;
      state.selectedChoice = i;
      const answerZh = `${step.zh}${step.pinyin ? ` (${step.pinyin})` : ""}`;
      recordAnswer(step, opt.correct, {
        ok: step.dir === "zh2ko" ? "" : answerZh,    // 한>중 정답일 때만 글자+발음 복습, 중>한은 뜻을 다시 알려주지 않음
        wrong: step.dir === "zh2ko" ? `정답: ${step.ko}` : `정답: ${answerZh}`,
      });
    });
    wrap.appendChild(btn);
  });
}

function renderTiles(step, bodyCard) {
  bodyCard.innerHTML = `
    <div class="lesson-meta">${PHASE_LABEL[step.phase]} · 중국어로 만들기</div>
    <div class="lesson-ko" style="font-size:1.35rem;font-weight:800;margin-bottom:6px;">${esc(step.ko)}</div>
    <div class="tile-slot-box" id="tile-slots"></div>
    <div class="lesson-pinyin" id="built-pinyin" style="margin-top:8px;min-height:1.3em;"></div>
    <div class="tile-bank" id="tile-bank"></div>
    <div class="btn-row">
      <button type="button" class="btn btn-ghost" id="btn-clear-tiles">초기화</button>
      <button type="button" class="btn" id="btn-check-tiles">정답 확인</button>
    </div>
    <div id="feedback-slot"></div>
  `;
  stageEl.appendChild(bodyCard);

  const slotsEl = bodyCard.querySelector("#tile-slots");
  const bankEl = bodyCard.querySelector("#tile-bank");
  const chipHtml = (item) =>
    `<span class="chip-zh">${esc(item.text)}</span><span class="chip-py">${esc(item.pinyin)}</span>`;

  if (state.builtTokens.length === 0) {
    slotsEl.innerHTML = `<span class="lesson-meta" style="margin:0;">아래 조각을 눌러 문장을 완성하세요</span>`;
  } else {
    state.builtTokens.forEach((item, idx) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tile-chip";
      chip.innerHTML = chipHtml(item);
      chip.disabled = Boolean(state.feedback);
      chip.addEventListener("click", () => {
        state.builtTokens.splice(idx, 1);
        state.justEntered = false;
        render();
      });
      slotsEl.appendChild(chip);
    });
    bodyCard.querySelector("#built-pinyin").textContent = renderPinyin(state.builtTokens.map((x) => x.text));
  }

  const usedIds = new Set(state.builtTokens.map((x) => x.id));
  step.shuffled.forEach((item) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "tile-chip";
    chip.innerHTML = chipHtml(item);
    chip.disabled = Boolean(state.feedback) || usedIds.has(item.id);
    chip.addEventListener("click", () => {
      playAudio(wordAudio(item.text));      // 조각을 누르면 그 단어 발음
      state.builtTokens.push(item);
      state.justEntered = false;
      render();
    });
    bankEl.appendChild(chip);
  });

  bodyCard.querySelector("#btn-clear-tiles").addEventListener("click", () => {
    if (state.feedback) return;
    state.builtTokens = [];
    state.justEntered = false;
    render();
  });

  bodyCard.querySelector("#btn-check-tiles").addEventListener("click", () => {
    if (state.feedback || state.builtTokens.length === 0) return;
    const attempt = state.builtTokens.map((x) => x.text);
    const ok = attempt.length === step.tokens.length && attempt.every((t, i) => t === step.tokens[i]);
    const answer = `${step.zh} (${step.pinyin})`;
    recordAnswer(step, ok, { ok: answer, wrong: `정답 문장: ${answer}` });
  });
}

function renderLessonScreen() {
  const step = state.steps[state.stepIndex];
  const total = Math.max(state.steps.length, 1);
  const pct = Math.round(((state.stepIndex + 1) / total) * 100);
  const enter = state.justEntered;
  state.justEntered = false;
  updateBadge();
  stageEl.innerHTML = "";

  const headerCard = document.createElement("div");
  headerCard.className = `lesson-card ${enter ? "anim-enter" : ""}`;
  headerCard.innerHTML = `
    <div class="progress-wrap">
      <button type="button" class="btn btn-ghost" id="btn-back-path" style="width:auto;padding:0 12px;">← 목록</button>
      <div class="progress-track">
        <div class="progress-fill" style="width: ${pct}%"></div>
      </div>
      <div class="progress-text">${state.stepIndex + 1}/${total}</div>
    </div>
  `;
  stageEl.appendChild(headerCard);
  headerCard.querySelector("#btn-back-path").addEventListener("click", goPath);

  const bodyCard = document.createElement("div");
  bodyCard.className = `lesson-card ${enter ? "anim-enter" : ""} ${state.feedback && !state.feedback.ok ? "anim-shake" : ""}`;

  if (step.type === "card") renderCard(step, bodyCard);
  else if (step.type === "choice") renderChoice(step, bodyCard);
  else renderTiles(step, bodyCard);

  if (state.feedback) {
    const fbSlot = bodyCard.querySelector("#feedback-slot");
    if (fbSlot) {
      fbSlot.innerHTML = `
        <div class="feedback-box ${state.feedback.ok ? "ok" : "err"} anim-enter">
          <div><strong>${esc(state.feedback.message)}</strong></div>
          ${state.feedback.detail ? `<div style="margin-top:4px;">${esc(state.feedback.detail)}</div>` : ""}
          <button type="button" class="btn" id="btn-after-feedback" style="margin-top:10px;">계속하기</button>
        </div>
      `;
      fbSlot.querySelector("#btn-after-feedback").addEventListener("click", advanceStep);
    }
  }
}

// ---- 화면: 완료 -----------------------------------------------------------------
function renderCompleteScreen() {
  updateBadge();
  state.kbIndex = 0;        // 추가: 첫 번째 버튼(다음 단계)이 처음부터 하이라이트
  stageEl.innerHTML = "";
  stageEl.innerHTML = "";
  const nextSentence = state.sentences[state.currentIndex + 1] || null;
  const rate = state.attempts ? Math.round((state.correctCount / state.attempts) * 100) : 100;

  const card = document.createElement("div");
  card.className = "lesson-card anim-enter";
  card.innerHTML = `
    <div class="lesson-meta">레슨 완료</div>
    <div class="lesson-zh">🎉 수고하셨어요!</div>
    <div class="lesson-ko">${esc(state.currentSentence?.ko || "")} 학습을 마쳤습니다.</div>
    <div class="lesson-meta">정답률 ${rate}% (${state.correctCount}/${state.attempts})</div>
    ${nextSentence ? `<button type="button" class="btn" id="btn-next-lesson">다음 단계로 이동</button>` : ""}
    <button type="button" class="btn btn-secondary" id="btn-go-path" style="margin-top:10px;">전체 단계 목록으로</button>
  `;
  stageEl.appendChild(card);

  const nextBtn = card.querySelector("#btn-next-lesson");
  if (nextBtn && nextSentence) nextBtn.addEventListener("click", () => startLesson(nextSentence));
  card.querySelector("#btn-go-path").addEventListener("click", goPath);
}
let lastRepeatMoveAt = 0;
const REPEAT_STEP_MS = 150;

function pathNavItems() {
  const topBtns = Array.from(stageEl.querySelectorAll("#btn-continue, #btn-reset"));
  const cards = Array.from(stageEl.querySelectorAll(".path-card"));
  return [...topBtns, ...cards];
}

function kbItems() {
  if (state.screen === "path") return pathNavItems();
  if (state.screen === "complete") return Array.from(stageEl.querySelectorAll("#btn-next-lesson, #btn-go-path"));
  if (state.screen === "lesson" && !state.feedback) {
    const step = state.steps[state.stepIndex];
    if (step && step.type === "choice") return Array.from(stageEl.querySelectorAll(".choice-btn"));
    if (step && step.type === "tiles") return Array.from(stageEl.querySelectorAll("#tile-bank .tile-chip"));
  }
  return [];
}

function applyKbFocus() {
  kbItems().forEach((el, i) => el.classList.toggle("kb-focus", i === state.kbIndex));
}
function ensureKbDefault() {
  if (state.screen !== "lesson" || state.feedback) return;
  const step = state.steps[state.stepIndex];
  if (step && step.type === "tiles" && state.kbIndex < 0 && state.builtTokens.length === 0) {
    state.kbIndex = 0;
  }
}
function render() {
  if (state.screen === "lesson") renderLessonScreen();
  else if (state.screen === "complete") renderCompleteScreen();
  else renderPathScreen();
  ensureKbDefault();
  applyKbFocus();
}

// ---- 시작 -----------------------------------------------------------------------
async function init() {
  loadProgress();
  try {
    const [words, sentences] = await Promise.all([
      fetchJsonFirst(["./단어.json", "./단어_1.json", "./data/단어.json", "./data/단어_1.json"]),
      fetchJsonFirst(["./문장.json", "./data/문장.json"]),
    ]);

    state.words = Array.isArray(words) ? words : [];
    state.sentences = Array.isArray(sentences) ? sentences : [];

    state.words.filter((w) => w && w.hanzi).forEach((w) => {
      if (!state.wordMap.has(w.hanzi)) {          // 중복 글자(饿)는 첫 항목 사용
        state.wordMap.set(w.hanzi, w);
        state.uniqueWords.push(w);
      }
      if (!state.wordIds.has(w.hanzi)) state.wordIds.set(w.hanzi, []);
      state.wordIds.get(w.hanzi).push(w.id);      // 음성 파일은 중복 id 둘 다 찾아 봄
    });
    state.sentences.forEach((s, i) => (s.tokens || []).forEach((h) => {
      if (!state.firstSeen.has(h)) state.firstSeen.set(h, i);
    }));

    if (storedSeenWords) {
      state.seenWords = storedSeenWords;
    } else {
      // 예전 저장본(완료 기록만 있음): 완료한 문장의 단어는 이미 본 것으로 간주
      state.sentences
        .filter((s) => state.completedIds.has(String(s.id)))
        .forEach((s) => (s.tokens || []).forEach((h) => state.seenWords.add(h)));
    }

    render();
  } catch (err) {
    statusBadgeEl.textContent = "로드 오류";
    stageEl.innerHTML = `
      <div class="lesson-card anim-enter">
        <div class="lesson-meta">데이터 불러오기 실패</div>
        <div class="lesson-ko">${esc(err.message)}</div>
        <div class="lesson-meta">로컬 HTTP 서버 또는 Live Server로 열었는지 확인해 주세요.</div>
      </div>
    `;
  }
}
// ---- 키보드 조작 ------------------------------------------------------------

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key;
  const isSelect = key === "Enter" || key === " ";
  const isUp = key === "ArrowUp", isDown = key === "ArrowDown";
  const isLeft = key === "ArrowLeft", isRight = key === "ArrowRight";
  const isNum = /^[1-9]$/.test(key);
  if (!(isSelect || isUp || isDown || isLeft || isRight || isNum || key === "Backspace" || key === "Escape")) return;

  const canRepeatPathVertical =
    state.screen === "path" && (isUp || isDown) && !e.shiftKey;

  if (e.repeat) {
    if (!canRepeatPathVertical) return;
    const now = performance.now();
    if (now - lastRepeatMoveAt < REPEAT_STEP_MS) {
      e.preventDefault();
      return;
    }
    lastRepeatMoveAt = now;
  } else if (canRepeatPathVertical) {
    lastRepeatMoveAt = performance.now();
  }

  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

  const items = kbItems();
  const focusAt = (idx) => {
  if (!items.length) return;
  state.kbIndex = Math.min(items.length - 1, Math.max(0, idx));
  applyKbFocus();
  items[state.kbIndex].scrollIntoView({
    block: "center",
    behavior: e.repeat ? "auto" : "smooth",
  });
};

  const moveList = (d, wrap) => {
    if (!items.length) return;
    let i = state.kbIndex;
    if (i < 0) i = d > 0 ? 0 : items.length - 1;
    else i = wrap ? (i + d + items.length) % items.length
                  : Math.min(items.length - 1, Math.max(0, i + d));
    focusAt(i);
  };

  // 시작 화면: 이어서 학습하기(0), 진행도 초기화(1), 단계 1(2)~
  if (state.screen === "path") {
    const topCount = Math.min(2, items.length);
    const firstCardIdx = topCount;
    if (state.kbIndex < 0) state.kbIndex = firstCardIdx;

    if (isUp) {
      e.preventDefault();
      if (state.kbIndex === firstCardIdx && topCount > 0) {
        focusAt(0); // 단계 1에서 ↑ -> 이어서 학습하기
      } else {
        moveList(-1, false);
      }
    } else if (isDown) {
      e.preventDefault();
      if (state.kbIndex < firstCardIdx && items.length > firstCardIdx) {
        focusAt(firstCardIdx); // 상단 버튼에서 ↓ -> 단계 1
      } else {
        moveList(1, false);
      }
    } else if (isLeft || isRight) {
      e.preventDefault();
      if (state.kbIndex < firstCardIdx && topCount >= 2) {
        const nextTop = isRight
          ? Math.min(topCount - 1, state.kbIndex + 1)
          : Math.max(0, state.kbIndex - 1);
        focusAt(nextTop);
      } else if (isRight) {
        items[state.kbIndex]?.click();
      }
    } else if (isSelect) {
      e.preventDefault();
      items[state.kbIndex]?.click();
    }
    return;
  }

  // ---- 여기서부터는 기존 complete / lesson 코드 그대로 유지 ----
  if (state.screen === "complete") {
    if (isUp || isDown) { e.preventDefault(); moveList(isDown ? 1 : -1, true); }
    else if (isRight || isSelect) { e.preventDefault(); items[state.kbIndex]?.click(); }
    return;
  }

  // 완료 화면: ↑↓ 버튼 이동, → (또는 Enter/Space) 선택
  if (state.screen === "complete") {
    if (isUp || isDown) { e.preventDefault(); moveList(isDown ? 1 : -1, true); }
    else if (isRight || isSelect) { e.preventDefault(); items[state.kbIndex]?.click(); }
    return;
  }

  if (state.screen !== "lesson") return;

    const step = state.steps[state.stepIndex];
  if (!step) return;

  // 레슨 첫 화면(0번째 스텝)에서 ← 한 번 = 단계 선택 화면으로 복귀
  if (isLeft && !e.repeat && state.stepIndex === 0 && !state.feedback && state.builtTokens.length === 0) {
    e.preventDefault();
    const idx = state.currentIndex;
    goPath();
    state.kbIndex = idx + 2;          // 위쪽 버튼 2개 뒤가 단계 카드
    applyKbFocus();
    scrollNextStepToCenter(idx);      // Gemini가 만든 스크롤 함수 재사용
    return;
  }

  // 정답/오답 피드백이 떠 있을 때: → = 계속하기
  if (state.feedback) {
    if (isRight || isSelect) { e.preventDefault(); advanceStep(); }
    return;
  }

  // 카드: → = 다음
  if (step.type === "card") {
    if (isRight || isSelect) { e.preventDefault(); advanceStep(); }
    return;
  }

  // 4지선다: ↑↓ 이동, → 선택 (Enter/Space, 숫자 1~4도 그대로 가능)
  if (step.type === "choice") {
    if (isUp || isDown) { e.preventDefault(); moveList(isDown ? 1 : -1, true); }
    else if (isRight || isSelect) { e.preventDefault(); items[state.kbIndex]?.click(); }
    else if (isNum) { e.preventDefault(); items[Number(key) - 1]?.click(); }
    return;
  }

  // 어순 배열
  if (step.type === "tiles") {
    const bank = step.shuffled;
    const usedIds = new Set(state.builtTokens.map((x) => x.id));
    const isUsed = (i) => i >= 0 && i < bank.length && usedIds.has(bank[i].id);
    const isFree = (i) => i >= 0 && i < bank.length && !usedIds.has(bank[i].id);
    const nextFree = (from, d) => {
      for (let i = from + d; i >= 0 && i < bank.length; i += d) if (isFree(i)) return i;
      return -1;
    };
    const complete = state.builtTokens.length >= step.tokens.length;

    if (isLeft || isRight) {
      e.preventDefault();
      // 문장을 다 채운 상태에서 → 는 조각 이동이 아니라 제출
      if (isRight && complete) { stageEl.querySelector("#btn-check-tiles")?.click(); return; }
      // 이미 올린 조각도 건너뛰지 않고 아래 줄 전체를 차례로 오감
      const d = isRight ? 1 : -1;
      const from = state.kbIndex < 0 ? (d > 0 ? -1 : bank.length) : state.kbIndex;
      state.kbIndex = Math.min(bank.length - 1, Math.max(0, from + d));
      applyKbFocus();
    } else if (isUp) {
      // ↑ = 하이라이트된 조각을 위로 올리고, 선택(하이라이트)은 그대로 유지
      e.preventDefault();
      if (complete || !isFree(state.kbIndex)) return;
      const item = bank[state.kbIndex];
      playAudio(wordAudio(item.text));
      state.builtTokens.push(item);
      state.justEntered = false;
      render();
    } else if (isDown) {
      e.preventDefault();
      if (isUsed(state.kbIndex)) {
        // 올라가 있는 조각을 하이라이트한 채 ↓ = 그 조각만 아래로 돌아옴 (하이라이트는 그대로 유지)
        const id = bank[state.kbIndex].id;
        state.builtTokens = state.builtTokens.filter((x) => x.id !== id);
      } else {
        // 아래 줄의 안 쓴 조각을 하이라이트한 상태에서 ↓ = 마지막에 올린 조각을 내리고 그쪽으로 이동
        const last = state.builtTokens.pop();
        if (!last) return;
        state.kbIndex = bank.findIndex((t) => t.id === last.id);
      }
      state.justEntered = false;
      render();
    } else if (isNum) {
      e.preventDefault();
      stageEl.querySelectorAll("#tile-bank .tile-chip")[Number(key) - 1]?.click();
    } else if (key === "Backspace") {
      e.preventDefault();
      const built = stageEl.querySelectorAll("#tile-slots .tile-chip");
      built[built.length - 1]?.click();
    } else if (key === "Escape") {
      e.preventDefault();
      stageEl.querySelector("#btn-clear-tiles")?.click();
    } else if (isSelect) {
      e.preventDefault();
      stageEl.querySelector("#btn-check-tiles")?.click();
    }
  }
});
document.querySelector(".brand")?.addEventListener("click", () => {
  if (state.sentences.length) goPath();
});
// ---- 다크 모드 ------------------------------------------------------------------
const THEME_KEY = "survival_chinese_theme";
const themeBtn = document.getElementById("theme-toggle");

function setTheme(t) {
  document.documentElement.dataset.theme = t;
  themeBtn.textContent = t === "dark" ? "☀️" : "🌙";
  try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
}

themeBtn.textContent = document.documentElement.dataset.theme === "dark" ? "☀️" : "🌙";
themeBtn.addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});
init();
