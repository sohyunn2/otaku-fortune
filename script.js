// 내 Cloudflare Worker 주소
const API_URL = "https://myteddyvear-4me.wnxjik.workers.dev";

const form = document.getElementById("form");
const loading = document.getElementById("loading");
const loadingText = document.getElementById("loadingText");
const result = document.getElementById("result");

const LOADING_MESSAGES = [
  "사주 펼쳐보는 중…",
  "최애의 오행을 읽는 중…",
  "입덕한 날의 기운을 확인하는 중…",
  "포카 운을 점치는 중…",
  "효자력 측정하는 중…",
];

function show(section) {
  [form, loading, result].forEach((el) => el.classList.add("hidden"));
  section.classList.remove("hidden");
}

// 태그를 만들고 글자를 안전하게 넣는 도우미 (AI 글을 그대로 HTML로 넣지 않기 위해)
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

function renderResult(data) {
  const t = data.text;
  result.innerHTML = "";

  result.append(
    el("p", "r-sub", `나 × ${data.favName}`),
    el("h2", "r-title", t.title),
    el("p", "r-summary", t.summary)
  );

  // 효자력
  const hyoja = el("div", "r-section");
  hyoja.append(el("h3", "", "효자력"), el("p", "big", `${data.hyoja}점`), el("p", "r-summary", t.hyojaText));
  Object.entries(data.hyojaDetail).forEach(([k, v]) => hyoja.append(scoreRow(k, v)));
  result.append(hyoja);

  // 궁합
  const compat = el("div", "r-section");
  compat.append(
    el("h3", "", `최애 궁합 · ${data.compat.relation}`),
    el("p", "big", `${data.compat.score}점`),
    el("p", "r-summary", t.compatText)
  );
  result.append(compat);

  // 덕질운 점수들
  const luck = el("div", "r-section");
  luck.append(el("h3", "", "덕질운"));
  Object.entries(data.scores).forEach(([k, v]) => {
    const label = k === "공방콘서트운" ? "공방·콘서트운" : k;
    luck.append(scoreRow(label, v, t.comments?.[k]));
  });
  result.append(luck);

  // 해시태그
  const tags = el("div", "tags");
  (t.hashtags || []).forEach((h) => tags.append(el("span", "", h)));
  result.append(tags);

  const retry = el("button", "retry", "다시 판독하기");
  retry.onclick = () => show(form);
  result.append(retry);

  show(result);
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const favBirthRaw = document.getElementById("favBirth").value; // YYYY-MM-DD
  const noYear = document.getElementById("noYear").checked;
  const body = {
    myBirth: document.getElementById("myBirth").value,
    favName: document.getElementById("favName").value.trim(),
    favBirth: noYear ? favBirthRaw.slice(5) : favBirthRaw, // 연도 모르면 MM-DD만
    deokDate: document.getElementById("deokDate").value,
  };

  // 로딩 문구 돌리기
  show(loading);
  let i = 0;
  loadingText.textContent = LOADING_MESSAGES[0];
  const timer = setInterval(() => {
    i = (i + 1) % LOADING_MESSAGES.length;
    loadingText.textContent = LOADING_MESSAGES[i];
  }, 2000);

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    renderResult(data);
  } catch (err) {
    alert("판독 실패! 잠시 후 다시 해줘\n\n" + err.message);
    show(form);
  } finally {
    clearInterval(timer);
  }
});