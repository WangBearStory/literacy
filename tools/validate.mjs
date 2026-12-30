// 사용법: node tools/validate.mjs days/2027-01-04.json [더 많은 파일...]
// days/ 에 올리기 전에 그날 파일의 형식을 검사한다. 하나라도 틀리면 종료 코드 1.
import fs from "node:fs";
import path from "node:path";

const ANIMS = ["", "hop", "in", "out", "shake", "fall", "pop"];
const len = s => Array.from(s).length;
const errs = [];
const titles = new Map();

function check(file) {
  const bad = m => errs.push(`${file}: ${m}`);
  let d;
  try { d = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { return bad("JSON을 읽을 수 없음: " + e.message); }
  const str = (v, where, max) => {
    if (typeof v !== "string" || !v.trim()) return bad(`${where}: 빈 값이거나 글자가 아님`);
    if (/[<>&]/.test(v)) bad(`${where}: < > & 는 쓸 수 없음`);
    if (max && len(v) > max) bad(`${where}: ${len(v)}자, 최대 ${max}자`);
  };
  const options = (a, w1, w2, where) => {
    [a, w1, w2].forEach((o, i) => str(o, `${where} 보기${i + 1}`, 22));
    if (new Set([a, w1, w2]).size !== 3) bad(`${where}: 보기가 서로 달라야 함`);
    if ([a, w1, w2].every(o => typeof o === "string") && len(a) > Math.max(len(w1), len(w2)) + 3) bad(`${where}: 정답만 눈에 띄게 김. 오답 길이를 맞출 것`);
  };
  const title = (t, where) => {
    str(t, where, 24);
    if (titles.has(t)) bad(`${where}: 제목 "${t}" 이(가) ${titles.get(t)} 와 겹침`);
    else titles.set(t, file);
  };

  const base = path.basename(file, ".json");
  if (/^\d{4}-\d{2}-\d{2}$/.test(base) && d.date !== base) bad(`date(${d.date})가 파일 이름과 다름`);

  for (const k of ["game", "life"]) {
    const s = d[k];
    if (!s || typeof s !== "object") { bad(`${k} 없음`); continue; }
    str(s.e, `${k}.e`, 4); title(s.t, `${k}.t`); str(s.talk, `${k}.talk`, 45);
    if (k === "game" && !/^(포켓몬|마인크래프트|로블록스): /.test(String(s.t))) bad(`game.t: "포켓몬: ", "마인크래프트: ", "로블록스: " 중 하나로 시작해야 함`);
    if (!Array.isArray(s.p) || s.p.length < 4 || s.p.length > 6) bad(`${k}.p: 문장은 4~6개`);
    else s.p.forEach((x, i) => str(x, `${k}.p[${i}]`, 48));
    if (!Array.isArray(s.q) || s.q.length !== 3) { bad(`${k}.q: 문제는 3개`); continue; }
    s.q.forEach((q, i) => {
      const w = `${k}.q[${i}]`;
      if (!Array.isArray(q) || q.length !== 6) return bad(`${w}: [질문, 정답, 오답, 오답, 근거 문장 번호, 풀이] 6칸`);
      str(q[0], `${w} 질문`, 40); options(q[1], q[2], q[3], w); str(q[5], `${w} 풀이`, 55);
      if (!Number.isInteger(q[4]) || q[4] < 0 || q[4] >= (s.p || []).length) bad(`${w}: 근거 문장 번호가 범위를 벗어남`);
    });
  }

  const c = d.clip;
  if (!c || typeof c !== "object") bad("clip 없음");
  else {
    title(c.t, "clip.t");
    if (!Array.isArray(c.s) || c.s.length !== 4) bad("clip.s: 장면은 4개");
    else c.s.forEach((s, i) => {
      const w = `clip.s[${i}]`;
      if (!Array.isArray(s) || s.length !== 4) return bad(`${w}: [배경색, 땅색, 자막, 등장 요소들] 4칸`);
      if (!/^#[0-9a-f]{6}$/i.test(s[0]) || !/^#[0-9a-f]{6}$/i.test(s[1])) bad(`${w}: 색은 #rrggbb`);
      str(s[2], `${w} 자막`, 40);
      if (!Array.isArray(s[3]) || s[3].length < 1 || s[3].length > 5) return bad(`${w}: 등장 요소는 1~5개`);
      s[3].forEach((e, j) => {
        const we = `${w} 요소${j}`;
        if (!Array.isArray(e) || e.length !== 5) return bad(`${we}: [이모지, x, y, 크기, 움직임] 5칸`);
        str(e[0], `${we} 이모지`, 4);
        if (/[A-Za-z0-9가-힣]/.test(String(e[0]))) bad(`${we}: 이모지만 쓸 것`);
        if (![e[1], e[2]].every(v => typeof v === "number" && v >= 5 && v <= 95)) bad(`${we}: x, y 는 5~95`);
        if (!(typeof e[3] === "number" && e[3] >= 5 && e[3] <= 30)) bad(`${we}: 크기는 5~30`);
        if (!ANIMS.includes(e[4])) bad(`${we}: 움직임은 ${ANIMS.map(a => `"${a}"`).join(" ")} 중 하나`);
      });
    });
    if (!Array.isArray(c.q) || c.q.length !== 2) bad("clip.q: 문제는 2개");
    else c.q.forEach((q, i) => {
      const w = `clip.q[${i}]`;
      if (!Array.isArray(q) || q.length !== 5) return bad(`${w}: [질문, 정답, 오답, 오답, 풀이] 5칸`);
      str(q[0], `${w} 질문`, 40); options(q[1], q[2], q[3], w); str(q[4], `${w} 풀이`, 55);
    });
  }

  const w = d.word;
  if (!Array.isArray(w) || w.length !== 5) bad("word: [질문, 정답, 오답, 오답, 풀이] 5칸");
  else { str(w[0], "word 질문", 40); options(w[1], w[2], w[3], "word"); str(w[4], "word 풀이", 55); }
}

const files = process.argv.slice(2);
if (!files.length) { console.error("검사할 파일을 알려 주세요."); process.exit(1); }
files.forEach(check);
if (errs.length) { console.error(errs.join("\n")); console.error(`\n문제 ${errs.length}건`); process.exit(1); }
console.log(`통과: ${files.length}개 파일`);
