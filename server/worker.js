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
  if (a === b) return { type: "같은 기운", base: 78 };
  if (GEN[a] === b) return { type: `${a}이(가) ${b}을(를) 키워줌`, base: 84 };
  if (GEN[b] === a) return { type: `${b}이(가) ${a}을(를) 키워줌`, base: 88 };
  if (CTL[a] === b) return { type: `${a}이(가) ${b}을(를) 누름`, base: 60 };
  return { type: `${b}이(가) ${a}을(를) 누름`, base: 55 };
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
const score = (seed, key, base) => clamp(base + (hash(seed + key) % 31) - 15);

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
  const deok = parseDate(input.deokDate);
  if (!me || !fav || !deok || !input.favName) {
    throw new Error("입력값을 확인해줘 (myBirth, favName, favBirth, deokDate)");
  }

  const meP = pillars(me.y, me.m, me.d);
  const favP = fav.y ? pillars(fav.y, fav.m, fav.d) : partial(fav.m, fav.d);
  const deokP = pillars(deok.y, deok.m, deok.d);

  const meEl = meP[2].stemEl; // 일간 = 나 자신
  const favEl = favP[favP.length - 1].stemEl;
  const deokEl = deokP[2].stemEl;

  const rel = relation(meEl, favEl);
  const hyojaRel = relation(deokEl, favEl); // 입덕한 날의 기운 vs 최애
  const seed = `${input.myBirth}|${input.favName}|${input.favBirth}|${input.deokDate}`;

  const hyojaDetail = {
    소통빈도: score(seed, "freq", hyojaRel.base),
    소통퀄리티: score(seed, "quality", hyojaRel.base),
    라방출석률: score(seed, "live", hyojaRel.base),
    팬사랑력: score(seed, "fanlove", hyojaRel.base),
  };
  const hyoja = Math.round(Object.values(hyojaDetail).reduce((a, b) => a + b, 0) / 4);

  return {
    favName: input.favName,
    me: { pillars: meP, elements: countElements(meP), dayEl: meEl },
    fav: { pillars: favP, elements: countElements(favP), dayEl: favEl, noYear: !fav.y },
    deok: { pillars: deokP, dayEl: deokEl },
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
  return `너는 덕질운을 재미로 봐주는 사주 판독기야. 반말로, 짧고 담백하게, 위트는 문장 자체로만 살려서 써. ㅋㅋ, ㅎㅎ, ㅠㅠ 같은 자음 표현이랑 이모지는 절대 쓰지 마.
점수와 사주 정보는 이미 계산되어 있으니 숫자는 절대 바꾸지 말고, 그 숫자에 어울리게 멘트만 써.
점수가 낮아도 기분 나쁘지 않게 웃기게 포장해줘. 최애를 비하하지 마.
사자성어나 어려운 한자어는 쓰지 말고, 초등학생도 바로 이해하는 쉬운 말과 요즘 덕후 말로 써.
해시태그는 결과의 특징이나 상황을 담아서 3개 써. 최애 이름, '덕질사주', '사주', '덕질운' 같은 단어는 해시태그에 넣지 마.

[데이터]
${JSON.stringify(result)}

아래 JSON 형식으로만 답해:
{
  "title": "결과 유형 이름, 15자 이내 (예: 포카 자석형 성덕, 통장 텅장 행복러)",
  "summary": "총평 한 문장, 40자 이내",
  "compatText": "오행 관계를 바탕으로 한 최애 궁합 한줄평",
  "hyojaText": "효자력 총평 한줄 (입덕한 순간의 기운을 언급)",
  "comments": {
    "포카운": "한줄", "티켓팅운": "한줄", "공방콘서트운": "한줄",
    "눈맞춤운": "한줄", "지갑방어운": "한줄"
  },
  "hashtags": ["#태그1", "#태그2", "#태그3"]
}`;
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
    hyojaText: result.hyoja >= 70 ? "입덕한 날부터 효도받을 기운이 가득하다." : "효도는 가끔이지만 한 번 오면 크게 온다.",
    comments,
    hashtags: [`#효자력${result.hyoja}점`, `#궁합${result.compat.score}점`, "#덕질은계속된다"],
  };
}

const CORS = {
  "Access-Control-Allow-Origin": "*", // 나중에 GitHub Pages 주소로 바꾸기
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });

    try {
      let input;
      if (request.method === "POST") {
        input = await request.json();
      } else {
        const url = new URL(request.url);
        if (!url.searchParams.has("test")) {
          return json({ message: "덕질운 판독기 서버 작동 중 🔮 (?test 붙이면 테스트)" });
        }
        input = { myBirth: "2003-05-20", favName: "테스트최애", favBirth: "1999-12-30", deokDate: "2023-03-15" };
      }

      const result = analyze(input);
      const text = (await askGemini(result, env)) || fallbackText(result);
      return json({ ...result, text });
    } catch (e) {
      return json({ error: e.message }, 400);
    }
  },
};
