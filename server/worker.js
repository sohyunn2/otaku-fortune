// ===== 덕질운 판독기 API (Cloudflare Worker) =====

const STEMS = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const STEM_EL = ["목", "목", "화", "화", "토", "토", "금", "금", "수", "수"];
const BRANCH_EL = ["수", "토", "목", "목", "토", "화", "화", "토", "금", "금", "토", "수"];
// 달마다 절기 시작일(대략). 경계 날짜는 하루 정도 오차가 날 수 있음
const TERM_DAY = [6, 4, 6, 5, 6, 6, 7, 8, 8, 8, 7, 7];

// 생년월일 → 년주·월주·일주
function pillars(y, m, d) {
  const before = d < TERM_DAY[m - 1];
  const sy = m < 2 || (m === 2 && before) ? y - 1 : y;
  const yi = (((sy - 4) % 60) + 60) % 60;
  const mb = (m + 12 - (before ? 1 : 0)) % 12;
  const ms = (((yi % 10) % 5) * 2 + 2 + ((mb - 2 + 12) % 12)) % 10;
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1900, 0, 1)) / 86400000);
  const di = (((10 + days) % 60) + 60) % 60;
  const list = [
    { name: "년주", s: yi % 10, b: yi % 12 },
    { name: "월주", s: ms, b: mb },
    { name: "일주", s: di % 10, b: di % 12 },
  ];
  return list.map((p) => ({
    name: p.name,
    text: STEMS[p.s] + BRANCHES[p.b],
    stemEl: STEM_EL[p.s],
    branchEl: BRANCH_EL[p.b],
  }));
}

// 생일 정보만 있는 2D 캐릭터용 (연도 없음 → 월주는 대략, 일주 없음)
function partial(m, d) {
  const before = d < TERM_DAY[m - 1];
  const mb = (m + 12 - (before ? 1 : 0)) % 12;
  return [{ name: "월지", text: BRANCHES[mb], stemEl: BRANCH_EL[mb], branchEl: BRANCH_EL[mb] }];
}

function countElements(ps) {
  const c = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  ps.forEach((p) => { c[p.stemEl]++; c[p.branchEl]++; });
  return c;
}

// 오행 관계: 내가 생해줌 / 날 생해줌 / 같음 / 극함 / 극당함
const GEN = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const CTL = { 목: "토", 토: "수", 수: "화", 화: "금", 금: "목" };
function relation(a, b) {
  if (a === b) return { type: "같은 기운", base: 70 };
  if (GEN[a] === b) return { type: `${a}이(가) ${b}을(를) 키워줌`, base: 76 };
  if (GEN[b] === a) return { type: `${b}이(가) ${a}을(를) 키워줌`, base: 80 };
  if (CTL[a] === b) return { type: `${a}이(가) ${b}을(를) 누름`, base: 50 };
  return { type: `${b}이(가) ${a}을(를) 누름`, base: 45 };
}

// ===== 퍼스널 컬러: 나 + 최애 사주에서 가장 센 기운 두 개로 결정 =====
const EL_ORDER = ["목", "화", "토", "금", "수"];
const COLORS = {
  목: { name: "말차라떼 그린", hex: "#8fc28e" },
  화: { name: "딸기우유 핑크", hex: "#ff94b0" },
  토: { name: "밀크티 베이지", hex: "#d4ae8a" },
  금: { name: "진주 라벤더", hex: "#bdb2ea" },
  수: { name: "소다 블루", hex: "#7fbdf0" },
  목화: { name: "복숭아 코랄", hex: "#ffa58c" },
  목토: { name: "올리브 카키", hex: "#b5b37a" },
  목금: { name: "민트 그레이", hex: "#9fcfc1" },
  목수: { name: "아쿠아 민트", hex: "#7fd3cb" },
  화토: { name: "살구 오렌지", hex: "#ffb67d" },
  화금: { name: "로즈 골드", hex: "#e3a096" },
  화수: { name: "라일락 퍼플", hex: "#c09bf0" },
  토금: { name: "바닐라 크림", hex: "#e8cf86" },
  토수: { name: "블루베리 요거트", hex: "#9fa9e6" },
  금수: { name: "아이스 실버블루", hex: "#a9c4de" },
};

function personalColor(meP, favP) {
  const me = countElements(meP);
  const fav = countElements(favP);
  const total = {};
  EL_ORDER.forEach((e) => (total[e] = me[e] + fav[e]));
  const ranked = [...EL_ORDER].sort((a, b) => total[b] - total[a]);
  const [first, second] = ranked;
  // 한 기운이 압도적이면 단색, 아니면 두 기운 섞은 색
  const single = total[second] === 0 || total[first] >= total[second] * 2;
  const key = single ? first : EL_ORDER.filter((e) => e === first || e === second).join("");
  return { ...COLORS[key], elements: single ? [first] : [first, second], counts: total };
}

// 같은 입력이면 항상 같은 점수가 나오게 하는 해시
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const clamp = (n) => Math.max(7, Math.min(99, n));
const score = (seed, key, base) => clamp(base + (hash(seed + key) % 61) - 30); // 점수 폭 넓게: 확 낮은 것도 나오게

function parseDate(str, allowNoYear = false) {
  if (typeof str !== "string") return null;
  let m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  if (allowNoYear) {
    m = str.match(/^(\d{1,2})-(\d{1,2})$/);
    if (m) return { y: null, m: +m[1], d: +m[2] };
  }
  return null;
}

function analyze(input) {
  const me = parseDate(input.myBirth);
  const fav = parseDate(input.favBirth, true);
  if (!me || !fav || !input.favName) {
    throw new Error("입력값을 확인해줘 (myBirth, favName, favBirth)");
  }

  const meP = pillars(me.y, me.m, me.d);
  const favP = fav.y ? pillars(fav.y, fav.m, fav.d) : partial(fav.m, fav.d);

  const meEl = meP[2].stemEl; // 일간 = 나 자신
  const favEl = favP[favP.length - 1].stemEl;

  const rel = relation(meEl, favEl);
  const seed = `${input.myBirth}|${input.favBirth}`; // 생일만으로 점수 결정 (이름이 달라도 같은 점수)

  // 효자력: 최애 사주만으로 계산 → 같은 최애(같은 생일)면 누가 해도 같은 점수
  const favSeed = `fav|${input.favBirth}`;
  const fe = countElements(favP);
  const hyojaScore = (key, count) => clamp(40 + count * 12 + (hash(favSeed + key) % 41) - 20);
  const hyojaDetail = {
    소통빈도: hyojaScore("freq", fe.수 + fe.목), // 물·나무: 흐르고 뻗어나가는 기운
    소통퀄리티: hyojaScore("quality", fe.목 + fe.금), // 나무·쇠: 표현력과 섬세함
    라방출석률: hyojaScore("live", fe.화 * 2), // 불: 보여주고 싶은 기운
    팬사랑력: hyojaScore("fanlove", fe.토 + fe.화), // 흙·불: 다정함과 열정
  };
  const hyoja = Math.round(Object.values(hyojaDetail).reduce((a, b) => a + b, 0) / 4);

  return {
    favName: input.favName,
    color: personalColor(meP, favP),
    me: { pillars: meP, elements: countElements(meP), dayEl: meEl },
    fav: { pillars: favP, elements: countElements(favP), dayEl: favEl, noYear: !fav.y },
    compat: { relation: rel.type, score: score(seed, "compat", rel.base) },
    scores: {
      포카운: score(seed, "photocard", rel.base),
      티켓팅운: score(seed, "ticket", rel.base - 5),
      공방콘서트운: score(seed, "concert", rel.base),
      눈맞춤운: score(seed, "eye", rel.base),
      지갑방어운: score(seed, "wallet", 110 - rel.base),
    },
    hyoja,
    hyojaDetail,
  };
}

// AI한테 보낼 부탁 문장
function buildPrompt(result) {
  return `너는 덕후 친구들 사이에서 팩폭으로 유명한 "빠수니 최애 퍼컬 테스트" 판독기야. 재미로 보는 거지만 듣기 좋은 말만 하지 않아.

[말투]
- 반말. 짧고 단정하게 끝내. 한 줄에 한 방.
- 촌철살인: 덕후라면 뜨끔할 구체적인 상황(랜덤포카, 티켓팅 광탈, 막콘 시야제한석, 버블 읽씹, 통장 잔고 등)으로 찔러.
- 점수가 높으면 확실히 띄워주고, 낮으면 돌려 말하지 말고 웃기게 팩폭해. 전부 칭찬하는 결과는 실패야.
- 놀림 대상은 '나(사용자)의 덕질 운'이야. 최애 본인은 절대 비하하지 마.
- ㅋㅋ, ㅎㅎ, ㅠㅠ 같은 자음 표현, 이모지, 느낌표 남발 금지.
- 사자성어나 어려운 한자어 금지. 초등학생도 바로 알아듣는 쉬운 말과 요즘 덕후 말로.
- 점수와 사주 정보는 이미 계산되어 있으니 숫자는 절대 바꾸지 마.

[톤 예시]
- 포카운 23점: "앨범 열 장 까도 최애 얼굴은 남의 포카에서 보게 된다."
- 지갑방어운 14점: "지갑은 이미 최애 소속사 정직원이다."
- 티켓팅운 91점: "남들 대기번호 볼 때 혼자 좌석 고르고 있다."
- 효자력 30점대: "버블 알림은 꺼둬도 된다. 어차피 잘 안 온다."
- 유형 이름: "랜덤포카 기부천사", "광탈 전문 티켓러", "통장 텅장 행복러"

[데이터]
${JSON.stringify(result)}

아래 JSON 형식으로만 답해:
{
  "title": "결과 유형 이름, 15자 이내. 제일 높은 점수나 제일 낮은 점수에서 따와",
  "summary": "총평 한 문장, 45자 이내. 제일 센 운과 제일 약한 운을 둘 다 건드려",
  "compatText": "오행 관계를 바탕으로 한 최애 궁합 한줄평",
  "colorText": "데이터의 color(나와 최애의 퍼스널 컬러)가 왜 이 색인지 한 줄. 색 이름을 넣고 오행 기운을 덕질 상황에 빗대서",
  "hyojaText": "최애 사주로 본 효자력 총평 한줄 (팬들한테 얼마나 잘하는 최애인지)",
  "comments": {
    "포카운": "한줄", "티켓팅운": "한줄", "공방콘서트운": "한줄",
    "눈맞춤운": "한줄", "지갑방어운": "한줄"
  },
  "hashtags": ["#태그1", "#태그2", "#태그3"]
}
해시태그는 결과의 특징이나 상황을 담아서 3개. 최애 이름, '덕질사주', '사주', '덕질운' 같은 단어는 넣지 마.`;
}

// Gemini 한 번 부르기 (timeoutMs 안에 답 없으면 포기)
async function callGemini(model, prompt, env, timeoutMs, useThinking) {
  const generationConfig = { responseMimeType: "application/json", temperature: 0.9 };
  if (useThinking) generationConfig.thinkingConfig = { thinkingLevel: "low" }; // 생각 단계 줄여서 빠르게

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig }),
      signal: AbortSignal.timeout(timeoutMs),
    }
  );
  if (!res.ok) {
    const err = new Error(`Gemini 오류 ${res.status} (${model}): ${await res.text()}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return JSON.parse(data.candidates[0].content.parts[0].text);
}

// 모델 두 개를 차례로 시도, 다 안 되면 null (→ 기본 멘트로 대체)
async function askGemini(result, env) {
  const prompt = buildPrompt(result);
  const models = [env.GEMINI_MODEL || "gemini-flash-latest", "gemini-flash-lite-latest"];
  const started = Date.now();

  for (const model of models) {
    const left = 20000 - (Date.now() - started); // 전체 20초 안에 끝내기
    if (left < 3000) break;
    try {
      return await callGemini(model, prompt, env, Math.min(left, 12000), true);
    } catch (e) {
      console.log(e.message);
      // 생각 단계 설정을 모르는 모델이면 설정 빼고 한 번 더
      if (e.status === 400) {
        try {
          return await callGemini(model, prompt, env, Math.min(20000 - (Date.now() - started), 12000), false);
        } catch (e2) {
          console.log(e2.message);
        }
      }
    }
  }
  return null;
}

// AI가 늦거나 바쁠 때 쓰는 기본 멘트
function fallbackText(result) {
  const TITLES = {
    포카운: "포카 자석형 덕후",
    티켓팅운: "티켓팅 금손형 덕후",
    공방콘서트운: "현장 체질 덕후",
    눈맞춤운: "눈맞춤 당첨형 덕후",
    지갑방어운: "지갑 철벽형 덕후",
  };
  const best = Object.entries(result.scores).sort((a, b) => b[1] - a[1])[0][0];
  const line = (n) => (n >= 80 ? "이번엔 운이 확실히 따라준다." : n >= 50 ? "적당히 노리면 충분히 건진다." : "마음을 비우면 오히려 찾아온다.");
  const comments = {};
  Object.entries(result.scores).forEach(([k, v]) => (comments[k] = line(v)));

  return {
    title: TITLES[best],
    summary: `제일 센 운은 ${best.replace("공방콘서트운", "공방·콘서트운")}, 여기서 승부 보면 된다.`,
    compatText: `오행으로 보면 ${result.compat.relation} 사이다.`,
    colorText: `둘이 합치면 ${result.color.elements.join("·")} 기운이 제일 세서 ${result.color.name} 퍼컬이 나왔다.`,
    hyojaText: result.hyoja >= 70 ? "팬 사랑이 사주에 박혀 있는 효자다." : "효도는 가끔이지만 한 번 오면 크게 온다.",
    comments,
    hashtags: [`#효자력${result.hyoja}점`, `#궁합${result.compat.score}점`, "#덕질은계속된다"],
  };
}

// 내 사이트에서만 서버를 쓸 수 있게 (로컬 테스트용 주소 포함)
const ALLOWED_ORIGINS = [
  "https://sohyunn2.github.io",
  "http://127.0.0.1:5500",
  "http://localhost:5500",
];
const DAILY_LIMIT = 10; // 한 사람(IP)당 하루 판독 횟수

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
  if (ALLOWED_ORIGINS.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

const json = (request, obj, status = 200) =>
  new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: { ...corsHeaders(request), "Content-Type": "application/json; charset=utf-8" },
  });

// 하루 사용 횟수 확인 (RATE_KV가 연결 안 돼 있으면 제한 없이 통과)
async function checkLimit(request, env) {
  if (!env.RATE_KV) return true;
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); // 한국 날짜
  const key = `rl:${today}:${ip}`;
  try {
    const count = Number((await env.RATE_KV.get(key)) || 0);
    if (count >= DAILY_LIMIT) return false;
    await env.RATE_KV.put(key, String(count + 1), { expirationTtl: 60 * 60 * 48 });
  } catch (e) {
    console.log("횟수 기록 실패:", e.message); // KV 한도 초과 등은 그냥 통과
  }
  return true;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders(request) });

    try {
      let input;
      if (request.method === "POST") {
        // 내 사이트가 아닌 곳에서 부르면 거절
        if (!ALLOWED_ORIGINS.includes(request.headers.get("Origin"))) {
          return json(request, { error: "허용되지 않은 사이트야" }, 403);
        }
        input = await request.json();
      } else {
        const url = new URL(request.url);
        if (!url.searchParams.has("test")) {
          return json(request, { message: "빠수니 최애 퍼컬 테스트 서버 작동 중 🎨 (?test 붙이면 테스트)" });
        }
        input = { myBirth: "2003-05-20", favName: "테스트최애", favBirth: "1999-12-30" };
      }

      if (!(await checkLimit(request, env))) {
        return json(request, { error: `오늘 판독 횟수(${DAILY_LIMIT}번)를 다 썼어! 내일 다시 와줘` }, 429);
      }

      const result = analyze(input);
      const text = (await askGemini(result, env)) || fallbackText(result);
      return json(request, { ...result, text });
    } catch (e) {
      return json(request, { error: e.message }, 400);
    }
  },
};
