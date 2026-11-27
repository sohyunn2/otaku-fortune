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
    s: p.s,
    text: STEMS[p.s] + BRANCHES[p.b],
    stemEl: STEM_EL[p.s],
    branchEl: BRANCH_EL[p.b],
  }));
}

// 시주: 태어난 시(0=자시 … 11=해시) + 일간으로 계산
function hourPillar(dayStem, hourBranch) {
  const hs = ((dayStem % 5) * 2 + hourBranch) % 10;
  return { name: "시주", s: hs, text: STEMS[hs] + BRANCHES[hourBranch], stemEl: STEM_EL[hs], branchEl: BRANCH_EL[hourBranch] };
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
  // 내 태어난 시간을 알면 시주까지 (모르면 년·월·일만)
  const hour = Number.isInteger(input.myHour) && input.myHour >= 0 && input.myHour <= 11 ? input.myHour : null;
  if (hour !== null) meP.push(hourPillar(meP[2].s, hour));
  const favP = fav.y ? pillars(fav.y, fav.m, fav.d) : partial(fav.m, fav.d);

  const meEl = meP[2].stemEl; // 일간 = 나 자신
  const favEl = favP[favP.length - 1].stemEl;

  const rel = relation(meEl, favEl);
  // 생일(+태어난 시간)만으로 점수 결정 (이름이 달라도 같은 점수)
  const seed = hour === null ? `${input.myBirth}|${input.favBirth}` : `${input.myBirth}|${hour}|${input.favBirth}`;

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
      과소비력: score(seed, "spend", rel.base - 5), // 높을수록 돈을 많이 씀 (궁합 좋을수록 더 씀)
    },
    hyoja,
    hyojaDetail,
  };
}

// 점수 → 등급 (AI가 점수에 맞는 수위로 쓰게)
function tier(n) {
  if (n >= 85) return "최상";
  if (n >= 65) return "좋음";
  if (n >= 45) return "애매";
  if (n >= 25) return "나쁨";
  return "최악";
}

// AI한테 보낼 부탁 문장
function buildPrompt(result) {
  const label = { 공방콘서트운: "공방·콘서트운" };
  const lines = Object.entries(result.scores)
    .map(([k, v]) => `- ${label[k] || k}: ${v}점 (${tier(v)})`)
    .join("\n");
  const hyojaLines = Object.entries(result.hyojaDetail)
    .map(([k, v]) => `${k} ${v}점(${tier(v)})`)
    .join(", ");
  const sorted = Object.entries(result.scores).filter(([k]) => k !== "과소비력").sort((a, b) => b[1] - a[1]);
  const best = sorted[0], worst = sorted[sorted.length - 1];

  return `너는 덕후 친구들 사이에서 팩폭으로 유명한 "빠수니 최애 퍼컬 테스트" 판독기야.
재미로 보는 거지만 듣기 좋은 말만 하지 않아. 친구가 캡처해서 단톡에 올리고 싶어질 만큼 웃기고 뜨끔해야 해.

[결과 데이터]
- 최애 이름: ${result.favName}
- 우리의 퍼컬: ${result.color.name} (가장 센 기운: ${result.color.elements.join("·")})
- 최애 궁합: ${result.compat.score}점 (${tier(result.compat.score)}) / 오행 관계: ${result.compat.relation}
- 최애 효자력: ${result.hyoja}점 (${tier(result.hyoja)}) / ${hyojaLines}
${lines}
- 제일 센 운: ${label[best[0]] || best[0]} ${best[1]}점 / 제일 약한 운: ${label[worst[0]] || worst[0]} ${worst[1]}점

[등급별 수위]
- 최상: 대놓고 자랑해도 되는 수준으로 띄워줘.
- 좋음: 칭찬하되 한 끗 아쉬운 점을 살짝 찔러.
- 애매: 될 듯 말 듯한 상황으로 놀려.
- 나쁨/최악: 돌려 말하지 말고 웃기게 팩폭해.
- 등급과 반대되는 말은 절대 쓰지 마. (예: 90점인데 광탈한다, 20점인데 쉽게 된다 → 금지)
- 단, 과소비력은 반대야. 점수가 높을수록 돈을 많이 쓴다는 뜻이라 높으면 카드값으로 팩폭하고, 낮으면 알뜰한 덕후라고 칭찬해.

[촌철살인 규칙]
- 한 줄에 한 방. 반말로 짧고 단정하게 끝내. 25자 안팎.
- 뻔한 말(운이 좋다, 노력하면 된다, 행운이 따른다) 금지. 덕후라면 바로 그림이 그려지는 구체적인 장면으로 써.
  쓸 수 있는 장면: 랜덤포카, 앨범 개봉, 중고거래, 티켓팅 대기번호, 광탈, 취소표, 시야제한석, 막콘, 하이터치, 버블·위버스, 라방 알림, 생카, 통장 잔고, 카드값.
- 같은 장면이나 표현을 두 번 쓰지 마. 항목마다 다른 장면으로.
- 놀림 대상은 '나(사용자)의 덕질 운'이야. 최애 본인의 외모나 인성은 절대 비하하지 마.
  단, 효자력은 최애가 팬한테 얼마나 잘하는지라서 낮으면 "소통 장인은 아니다" 정도로 귀엽게 놀려도 돼.
- ㅋㅋ, ㅎㅎ, ㅠㅠ 같은 자음 표현, 이모지, 느낌표 금지.
- 사자성어나 어려운 한자어 금지. 초등학생도 바로 알아듣는 쉬운 말과 요즘 덕후 말로.
- 사주 용어는 colorText와 compatText에서만 쉬운 말로 살짝 써.
- 숫자는 절대 바꾸지 마.

[톤 예시]
- 포카운 23점(최악): "앨범 열 장 까도 최애 얼굴은 남의 포카에서 본다."
- 과소비력 94점(최상): "지갑은 이미 최애 소속사 정직원이다."
- 티켓팅운 91점(최상): "남들 대기번호 볼 때 혼자 좌석 고르고 있다."
- 눈맞춤운 70점(좋음): "눈은 마주치는데 하필 그때 눈 감고 있다."
- 공방운 50점(애매): "취소표는 잡는데 꼭 시야제한석이다."
- 효자력 30점대(나쁨): "버블 알림은 꺼둬도 된다. 어차피 잘 안 온다."
- 유형 이름: "랜덤포카 기부천사", "광탈 전문 티켓러", "통장 텅장 행복러"

아래 JSON 형식으로만 답해:
{
  "title": "결과 유형 이름, 12자 이내. 제일 센 운이나 제일 약한 운에서 따와",
  "summary": "총평 한 문장, 45자 이내. 제일 센 운과 제일 약한 운을 한 문장에 같이 엮어",
  "compatText": "궁합 한 줄. 오행 관계를 쉬운 말로 풀고 덕질 장면에 빗대",
  "colorText": "퍼컬 한 줄. '${result.color.name}' 색 이름을 넣고, 이 색 느낌이랑 우리 덕질 스타일을 엮어",
  "hyojaText": "효자력 한 줄. 최애가 팬한테 얼마나 잘하는지 등급에 맞게",
  "comments": {
    "포카운": "한 줄", "티켓팅운": "한 줄", "공방콘서트운": "한 줄",
    "눈맞춤운": "한 줄", "과소비력": "한 줄"
  },
  "hashtags": ["#태그1", "#태그2", "#태그3"]
}
해시태그는 결과 장면을 담은 짧은 말로 3개. 최애 이름, 사주, 덕질운 같은 단어는 넣지 마.`;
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
  };
  const best = Object.entries(result.scores).filter(([k]) => k !== "과소비력").sort((a, b) => b[1] - a[1])[0][0];
  const line = (n) => (n >= 80 ? "이번엔 운이 확실히 따라준다." : n >= 50 ? "적당히 노리면 충분히 건진다." : "마음을 비우면 오히려 찾아온다.");
  const comments = {};
  Object.entries(result.scores).forEach(([k, v]) => (comments[k] = line(v)));
  const spend = result.scores.과소비력;
  comments.과소비력 = spend >= 70 ? "카드값 문자는 안 열어보는 게 낫다." : spend >= 40 ? "아끼는 척하다가 굿즈 앞에서 무너진다." : "이 정도면 덕계의 알뜰 살림꾼이다.";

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
    "Access-Control-Allow-Headers": "Content-Type, X-Dev-Key",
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
  // 개발자(나)는 비밀 키가 맞으면 횟수 제한 없음
  const devKey = request.headers.get("X-Dev-Key");
  if (env.DEV_KEY && devKey && devKey === env.DEV_KEY) return true;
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
