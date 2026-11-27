// 내 Cloudflare Worker 주소
const API_URL = "https://myteddyvear-4me.wnxjik.workers.dev";

const $ = (id) => document.getElementById(id);
const form = $("form");
const loading = $("loading");
const result = $("result");

const LOADING_MESSAGES = [
  "사주 펼쳐보는 중…",
  "최애의 오행을 읽는 중…",
  "내 사주랑 맞춰보는 중…",
  "포카 운을 점치는 중…",
  "효자력 측정하는 중…",
];

// 사진 안 넣었을 때 기본 이미지 (기본 프사 모양)
const defaultAvatar = (bg) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/><circle cx="50" cy="41" r="20" fill="#fff"/><ellipse cx="50" cy="96" rx="33" ry="27" fill="#fff"/></svg>`
  );
const photos = { my: defaultAvatar("#d6d6d6"), fav: defaultAvatar("#f6bfcd") };

function setAvatar(node, src) {
  node.src = src;
}

// 사진을 가운데 기준 정사각형으로 잘라주기 (저장 이미지에서 안 찌그러지게)
function cropSquare(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 400;
      canvas.getContext("2d").drawImage(
        img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, 400, 400
      );
      resolve(canvas.toDataURL("image/jpeg", 0.9));
    };
    img.src = src;
  });
}
setAvatar($("myAvatarPreview"), photos.my);
setAvatar($("favAvatarPreview"), photos.fav);

// 사진 고르면 미리보기 (브라우저 안에서만 사용)
function bindPhoto(inputId, key, previewId) {
  $(inputId).addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      photos[key] = await cropSquare(reader.result);
      setAvatar($(previewId), photos[key]);
    };
    reader.readAsDataURL(file);
  });
}
bindPhoto("myPhoto", "my", "myAvatarPreview");
bindPhoto("favPhoto", "fav", "favAvatarPreview");

function show(section) {
  [form, loading, result].forEach((el) => el.classList.add("hidden"));
  section.classList.remove("hidden");
  document.body.classList.toggle("has-pc", section === result); // 결과 화면에서만 퍼컬 색
  // 로딩 중에는 궁합 순위 숨기기
  $("history").classList.toggle("hidden", section === loading || loadHistory().length === 0);
  window.scrollTo(0, 0);
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 1800);
}

// 태그를 만들고 글자를 안전하게 넣는 도우미
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function scoreRow(label, score, comment) {
  const row = el("div", "row");
  const head = el("div", "row-head");
  head.append(el("span", "", label), el("span", "", `${score}점`));
  const bar = el("div", "bar");
  const fill = el("span");
  fill.style.width = `${score}%`;
  bar.append(fill);
  row.append(head, bar);
  if (comment) row.append(el("p", "", comment));
  return row;
}

const LABELS = { 포카운: "포카", 티켓팅운: "티켓팅", 공방콘서트운: "공방·콘", 눈맞춤운: "눈맞춤", 과소비력: "과소비" };

// 색 섞기 도우미: hex 색을 흰색/검정과 섞어서 연한 색, 진한 색 만들기
function mix(hex, target, amount) {
  const n = parseInt(hex.slice(1), 16);
  const rgb = [n >> 16, (n >> 8) & 255, n & 255];
  const t = target === "white" ? 255 : 0;
  return "#" + rgb.map((v) => Math.round(v + (t - v) * amount).toString(16).padStart(2, "0")).join("");
}

function renderResult(data) {
  const t = data.text;

  // ----- 퍼컬 색 입히기 -----
  const root = document.documentElement.style;
  root.setProperty("--pc", data.color.hex);
  root.setProperty("--pc-light", mix(data.color.hex, "white", 0.75));
  root.setProperty("--pc-mid", mix(data.color.hex, "white", 0.4));
  root.setProperty("--pc-deep", mix(data.color.hex, "black", 0.45));
  root.setProperty("--pc-soft", mix(data.color.hex, "white", 0.9));
  root.setProperty("--pc-tile", mix(data.color.hex, "white", 0.86));
  root.setProperty("--pc-line", mix(data.color.hex, "white", 0.72));
  root.setProperty("--pc-shadow", mix(data.color.hex, "black", 0.12));
  $("cColor").textContent = data.color.name;

  // ----- 저장용 카드 -----
  const now = new Date();
  $("cDate").textContent = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")}`;
  setAvatar($("cMyAvatar"), photos.my);
  setAvatar($("cFavAvatar"), photos.fav);
  $("cLabel").textContent = `나 ♥ ${data.favName}`;
  $("cFavName").textContent = data.favName;
  $("cTitle").textContent = t.title;
  $("cSummary").textContent = t.summary;
  $("cHyoja").textContent = `${data.hyoja}점`;
  $("cCompat").textContent = `${data.compat.score}점`;

  const minis = $("cMinis");
  minis.innerHTML = "";
  Object.entries(data.scores).forEach(([k, v]) => {
    const box = el("div", "", LABELS[k] || k);
    box.prepend(el("b", "", v));
    minis.append(box);
  });

  const tags = $("cTags");
  tags.innerHTML = "";
  (t.hashtags || []).slice(0, 3).forEach((h) => tags.append(el("span", "", h)));

  // ----- 자세한 결과 -----
  const detail = $("detail");
  detail.innerHTML = "";

  const s0 = el("div", "d-section");
  const colorRow = el("div", "d-color");
  const swatch = el("span", "d-swatch");
  swatch.style.background = data.color.hex;
  const colorName = el("div");
  colorName.append(el("small", "", "우리의 퍼컬"), el("b", "", data.color.name));
  colorRow.append(swatch, colorName);
  s0.append(el("h3", "", "퍼스널 컬러"), colorRow);
  if (t.colorText) s0.append(el("p", "d-text", t.colorText));

  const s1 = el("div", "d-section");
  s1.append(el("h3", "", `효자력 ${data.hyoja}점`), el("p", "d-text", t.hyojaText));
  Object.entries(data.hyojaDetail).forEach(([k, v]) => s1.append(scoreRow(k, v)));

  const s2 = el("div", "d-section");
  s2.append(el("h3", "", `최애 궁합 ${data.compat.score}점 · ${data.compat.relation}`), el("p", "d-text", t.compatText));

  const s3 = el("div", "d-section");
  s3.append(el("h3", "", "덕질운"));
  Object.entries(data.scores).forEach(([k, v]) => {
    const label = k === "공방콘서트운" ? "공방·콘서트운" : k;
    s3.append(scoreRow(label, v, t.comments?.[k]));
  });

  detail.append(s0, s1, s2, s3);
  show(result);
  prepareCardImage();
}

// 이미지로 저장 (PNG)
// 폰에서는 공유 창을 바로 띄워야 해서, 결과가 나오자마자 이미지를 미리 만들어둠
let cardBlobPromise = null;
const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

function prepareCardImage() {
  cardBlobPromise = (async () => {
    await Promise.all([...$("shareCard").querySelectorAll("img")].map((img) => img.decode().catch(() => {})));
    const canvas = await html2canvas($("shareCard"), { scale: 3, backgroundColor: null, useCORS: true, logging: false });
    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  })();
}

$("saveBtn").addEventListener("click", async () => {
  if (!cardBlobPromise) prepareCardImage();
  let blob;
  try {
    blob = await cardBlobPromise;
  } catch (e) {
    console.error(e);
    cardBlobPromise = null; // 다음에 누르면 다시 만들어보기
    toast("이미지를 못 만들었어, 한 번 더 눌러줘");
    return;
  }
  const fileName = `최애퍼컬_${$("cFavName").textContent}.png`;
  const file = new File([blob], fileName, { type: "image/png" });

  // 폰: 공유 창 → "이미지 저장" 누르면 사진첩에 저장됨
  if (isMobile && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (e.name !== "AbortError") toast("저장 창을 못 열었어, 한 번 더 눌러줘");
    }
    return;
  }

  // 컴퓨터: 바로 다운로드
  const link = document.createElement("a");
  link.download = fileName;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast("이미지 저장 완료!");
});

// 공유하기 (링크 복사)
$("shareBtn").addEventListener("click", async () => {
  const url = location.origin + location.pathname;
  try {
    await navigator.clipboard.writeText(url);
    toast("링크 복사 완료! 붙여넣기 해서 공유해줘");
  } catch {
    prompt("이 링크를 복사해줘", url);
  }
});

// 생년월일 칸: 숫자만 입력, 다 채우면 다음 칸으로 자동 이동, 빈 칸에서 지우면 앞 칸으로
document.querySelectorAll(".date-row").forEach((rowEl) => {
  const inputs = [...rowEl.querySelectorAll("input")];
  inputs.forEach((input, idx) => {
    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "");
      if (input.value.length === input.maxLength) {
        const next = inputs.slice(idx + 1).find((n) => n.offsetParent !== null);
        if (next) next.focus();
      }
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && input.value === "") {
        const prev = inputs.slice(0, idx).reverse().find((p) => p.offsetParent !== null);
        if (prev) prev.focus();
      }
    });
  });
});

// 태어난 시간 모름 체크하면 드롭다운 잠그기
$("noHour").addEventListener("change", (e) => {
  $("myHour").disabled = e.target.checked;
  if (e.target.checked) $("myHour").value = "";
});

// 연도 모름 체크하면 최애 생일의 연도 칸 숨기기
$("noYear").addEventListener("change", (e) => {
  const rowEl = $("favBirth");
  rowEl.querySelector(".y").style.display = e.target.checked ? "none" : "";
  rowEl.querySelector(".y-unit").style.display = e.target.checked ? "none" : "";
  rowEl.querySelector(".y").value = "";
});

// 연도·월·일 칸 → "2003-05-20" (잘못된 날짜면 null)
function readDate(id, noYear = false) {
  const rowEl = $(id);
  const y = noYear ? 2000 : Number(rowEl.querySelector(".y").value);
  const m = Number(rowEl.querySelector(".m").value);
  const d = Number(rowEl.querySelector(".d").value);
  const date = new Date(y, m - 1, d);
  if ((!noYear && y < 1900) || !m || !d || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  const mm = String(m).padStart(2, "0");
  const dd = String(d).padStart(2, "0");
  return noYear ? `${mm}-${dd}` : `${y}-${mm}-${dd}`;
}

// ===== 내가 본 최애 기록: 최근 5명까지 저장, 궁합 높은 순으로 보여주기 =====
const HISTORY_KEY = "otaku-fortune-history";

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

// 최애 사진을 작게 줄여서 저장 (용량 아끼기)
function makeThumb(src) {
  return new Promise((resolve) => {
    if (src.startsWith("data:image/svg")) return resolve(null); // 기본 사진은 저장 안 함
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 96;
      canvas.getContext("2d").drawImage(img, 0, 0, 96, 96);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function saveHistory(data, favBirth) {
  const entry = {
    id: `${data.favName}|${favBirth}`, // 같은 최애를 또 보면 덮어쓰기
    name: data.favName,
    compat: data.compat.score,
    color: data.color.name,
    hex: data.color.hex,
    thumb: await makeThumb(photos.fav),
    at: Date.now(),
  };
  const list = [entry, ...loadHistory().filter((h) => h.id !== entry.id)]
    .sort((a, b) => b.at - a.at)
    .slice(0, 5); // 최근에 본 5명까지만
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {}
  renderHistory();
}

function renderHistory() {
  const list = loadHistory().sort((a, b) => b.compat - a.compat); // 궁합 높은 순
  $("history").classList.toggle("hidden", list.length === 0);
  const ol = $("historyList");
  ol.innerHTML = "";
  list.forEach((h, i) => {
    const li = el("li");
    const avatar = el("img", "h-avatar");
    avatar.src = h.thumb || defaultAvatar("#f6bfcd");
    avatar.alt = "";
    const info = el("div", "h-info");
    const color = el("div", "h-color");
    const dot = el("i");
    dot.style.background = h.hex;
    color.append(dot, el("span", "", h.color));
    info.append(el("div", "h-name", h.name), color);
    const score = el("div", "h-score", h.compat);
    score.append(el("small", "", "점"));
    li.append(el("span", "h-rank", i + 1), avatar, info, score);
    ol.append(li);
  });
}

$("clearHistory").addEventListener("click", () => {
  if (!confirm("최애 궁합 기록을 다 지울까?")) return;
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {}
  renderHistory();
});

renderHistory();

// ===== 개발자 모드: ?dev=비밀키 로 한 번 들어오면 이 브라우저는 횟수 제한 없음 =====
const DEV_STORAGE = "otaku-fortune-dev";
(function setupDevMode() {
  const params = new URLSearchParams(location.search);
  const key = params.get("dev");
  if (key === null) return;
  try {
    if (key === "off") localStorage.removeItem(DEV_STORAGE);
    else localStorage.setItem(DEV_STORAGE, key);
  } catch {}
  history.replaceState(null, "", location.pathname); // 주소창에서 비밀키 지우기
  setTimeout(() => toast(key === "off" ? "개발자 모드 꺼짐" : "개발자 모드 켜짐 🛠️"), 300);
})();

function apiHeaders() {
  const headers = { "Content-Type": "application/json" };
  try {
    const key = localStorage.getItem(DEV_STORAGE);
    if (key) headers["X-Dev-Key"] = key;
  } catch {}
  return headers;
}

$("retryBtn").addEventListener("click", () => show(form));

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const body = {
    myBirth: readDate("myBirth"),
    favName: $("favName").value.trim(),
    favBirth: readDate("favBirth", $("noYear").checked),
  };
  // 태어난 시간: 모름이면 null (시간 해석 안 함)
  const hourValue = $("myHour").value;
  if (!$("noHour").checked && hourValue === "") {
    alert("태어난 시간을 골라줘! 모르면 '태어난 시간은 몰라'에 체크");
    return;
  }
  body.myHour = $("noHour").checked ? null : Number(hourValue);

  if (!body.myBirth || !body.favBirth) {
    alert("날짜를 다시 확인해줘! 연도는 4자리, 월·일은 숫자로");
    return;
  }

  show(loading);
  let i = 0;
  $("loadingText").textContent = LOADING_MESSAGES[0];
  const timer = setInterval(() => {
    i = (i + 1) % LOADING_MESSAGES.length;
    $("loadingText").textContent = LOADING_MESSAGES[i];
  }, 2000);

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(35000), // 35초 넘으면 포기
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    renderResult(data);
    saveHistory(data, body.favBirth);
  } catch (err) {
    const msg = err.name === "TimeoutError" ? "서버가 너무 바빠서 시간이 초과됐어" : err.message;
    alert("판독 실패! 잠시 후 다시 해줘\n\n" + msg);
    show(form);
  } finally {
    clearInterval(timer);
  }
});
