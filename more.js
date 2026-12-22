"use strict";
// אימונים, משקל גוף וגרפים. נטען אחרי app.js ומשתמש בפונקציות שלו.
const shortDate = (d) => { const [, m, x] = d.split("-").map(Number); return `${x}.${m}`; };
const longDate = (d) => d === localDay() ? "היום" : d === shiftDay(localDay(), -1) ? "אתמול" : new Date(d + "T12:00").toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric" });
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;
const setText = (s) => s.reps ? (s.kg ? `${s.kg} ק״ג × ${s.reps}` : `${s.reps} חזרות`) : [s.kg && `${s.kg} ק״ג`, s.km && `${s.km} ק״מ`, s.sec && `${clock(s.sec)} דק׳`].filter(Boolean).join(", ") || "סט";
const KINDS = { strength: "כוח", run: "ריצה", walk: "הליכה", barre: "בר" };
const cardioText = (w) => [w.km && `${Number(w.km)} ק״מ`, w.minutes && `${Number(w.minutes)} דק׳`, w.kind !== "barre" && w.km && w.minutes && `${clock(Math.round((w.minutes * 60) / w.km))} דק׳ לק״מ`].filter(Boolean).join(" · ");
const personSeg = (redraw) => members.length > 1 && seg(members.map((m) => [m.user_id, m.display_name]), viewing, (v) => { viewing = v; redraw(); });
const failCard = (retry) => el("div", { className: "card stack" }, el("p", {}, "לא הצלחנו לטעון את הנתונים."), el("button", { className: "primary", onclick: retry }, "לנסות שוב"));

/* ---------- אימונים ---------- */
// הטיוטה נשמרת בטלפון, כדי שאימון לא יאבד אם האפליקציה נסגרת באמצע
const draftKey = () => "workout-draft-" + me;
const readDraft = () => { try { const d = JSON.parse(localStorage.getItem(draftKey())); return d && Array.isArray(d.exercises) ? d : null; } catch { return null; } };
const keepDraft = (w) => { try { w ? localStorage.setItem(draftKey(), JSON.stringify(w)) : localStorage.removeItem(draftKey()); } catch { /* אין אחסון */ } };
const blankSet = (s = {}) => ({ kg: s.kg ?? "", reps: s.reps ?? "" });

async function workoutsScreen() {
  screen = "workouts"; const id = ++loadId;
  const { data, error } = await sb.from("workouts").select("*").eq("user_id", viewing).order("day", { ascending: false }).order("created_at", { ascending: false }).limit(60);
  if (id !== loadId || screen !== "workouts") return;
  const mine = viewing === me, pending = mine && readDraft();
  const open = (w) => w.external_id ? importedScreen(w) : w.kind === "strength" ? workoutScreen(structuredClone(w), data) : cardioScreen({ ...w });
  show(el("h1", {}, "אימונים"), personSeg(workoutsScreen),
    pending && el("button", { className: "card entry remind", onclick: () => workoutScreen(pending, data) }, el("span", {}, "המשך האימון", el("span", { className: "muted" }, pending.title || "אימון כוח שלא נשמר")), icon("left", 16)),
    error ? failCard(workoutsScreen) : !data.length ? el("p", { className: "muted center" }, "עוד לא תועד אימון.") :
      data.map((w) => el(mine ? "button" : "section", { className: "card workout", ...(mine ? { onclick: () => open(w) } : {}) },
        el("div", { className: "row" }, el("h2", {}, w.title), el("span", { className: "muted" }, longDate(w.day))),
        w.kind !== "strength" && el("p", {}, [w.title !== KINDS[w.kind] && KINDS[w.kind], cardioText(w)].filter(Boolean).join(" · ")),
        w.exercises.map((x) => el("p", {}, x.name, el("span", { className: "muted" }, x.sets.map(setText).join(" · ")))))),
    dock("workouts", mine && !error && el("button", { className: "primary", onclick: () => newWorkout(data, pending) }, "אימון חדש")));
}

function newWorkout(history, pending) {
  const seen = new Map(); for (const w of history) if (w.kind === "strength") if (!seen.has(w.title)) seen.set(w.title, w);
  const begin = (w) => workoutScreen({ title: w?.title ?? "", day: localDay(), exercises: w ? w.exercises.map((x) => ({ name: x.name, sets: x.sets.map(blankSet) })) : [{ name: "", sets: [blankSet()] }] }, history);
  screen = "pick";
  show(nav("אימון חדש", "ביטול", workoutsScreen, false),
    el("div", { className: "card list" }, Object.entries(KINDS).map(([k, t]) => el("button", { className: "entry", onclick: () => k !== "strength" ? cardioScreen({ kind: k, title: t, day: localDay() }) : pending ? workoutScreen(pending, history) : begin() },
      el("span", {}, t, k === "strength" && el("span", { className: "muted" }, pending ? "יש אימון שלא נשמר, ממשיכים ממנו" : "תרגילים, סטים ומשקלים")), icon("left", 16)))),
    !pending && seen.size > 0 && el("section", { className: "group" }, el("div", { className: "row" }, el("h2", {}, "להתחיל מאימון קודם")),
      el("div", { className: "card list" }, [...seen.values()].slice(0, 8).map((w) => el("button", { className: "entry", onclick: () => begin(w) },
        el("span", {}, w.title, el("span", { className: "muted" }, w.exercises.map((x) => x.name).join(", "))), el("span", { className: "end" }, shortDate(w.day), icon("left", 16)))))),
    el("button", { className: "link", onclick: hevyScreen }, "ייבוא מ-Hevy"));
}

function cardioScreen(w) {
  screen = "cardio";
  const isNew = !w.id, dist = w.kind !== "barre", err = el("p", { className: "err", role: "alert" }), pace = el("p", { className: "muted" }), btn = el("button", { className: "primary" }, "שמירה");
  const refresh = () => (pace.textContent = dist && w.km > 0 && w.minutes > 0 ? `קצב: ${clock(Math.round((w.minutes * 60) / w.km))} דקות לק״מ` : "");
  const num = (k, label, max) => field(label, { type: "number", inputMode: "decimal", min: 0, max, step: "any", value: w[k] ?? "", oninput: (e) => { w[k] = e.target.value; refresh(); } }).node;
  const title = field("שם (לא חובה)", { value: w.title === KINDS[w.kind] ? "" : w.title, maxLength: 60, placeholder: KINDS[w.kind], oninput: (e) => (w.title = e.target.value) });
  const date = field("תאריך", { type: "date", value: w.day, max: localDay(), required: true, onchange: (e) => (w.day = e.target.value) });
  show(nav(KINDS[w.kind], "חזרה", workoutsScreen),
    el("form", { className: "stack", onsubmit: (e) => { e.preventDefault(); err.textContent = "";
      const km = dist ? Number(w.km) || null : null, minutes = Number(w.minutes) || null;
      if (!km && !minutes) { err.textContent = dist ? "צריך מרחק או זמן." : "צריך זמן בדקות."; return; }
      busy(btn, "שומר…", async () => {
        const row = { kind: w.kind, title: w.title.trim() || KINDS[w.kind], day: w.day, km, minutes, exercises: [] };
        const { data, error } = isNew ? await sb.from("workouts").insert(row).select("id") : await sb.from("workouts").update(row).eq("id", w.id).select("id");
        if (error || !data.length) { console.error(error); err.textContent = "השמירה נכשלה, ומה שהזנת עדיין כאן. נסה שוב."; return; }
        await workoutsScreen(); toast("האימון נשמר");
      });
    } }, el("section", { className: "card stack" }, el("div", { className: "two" }, dist && num("km", "קילומטרים", 500), num("minutes", "דקות", 1440), !dist && date.node), pace, dist && date.node, title.node), err, btn),
    !isNew && removeWorkout(w));
  refresh();
}
const removeWorkout = (w) => twice("מחיקת האימון", async () => {
  const { error } = await sb.from("workouts").delete().eq("id", w.id);
  if (error) { toast("המחיקה נכשלה. נסה שוב."); return; } await workoutsScreen(); toast("נמחק");
});
function importedScreen(w) {
  screen = "imported";
  show(nav(w.title, "חזרה", workoutsScreen), el("p", { className: "muted foot" }, `${longDate(w.day)}. יובא מ-Hevy, לכן עורכים אותו שם ומייבאים שוב.`),
    cardioText(w) && el("p", { className: "card" }, cardioText(w)),
    w.exercises.map((x) => el("section", { className: "card" }, el("h2", {}, x.name), x.sets.map((t, i) => el("p", { className: "muted" }, `${i + 1}. ${setText(t)}`)))), removeWorkout(w));
}

/* ---------- ייבוא מ-Hevy ---------- */
function parseCsv(text) {
  const rows = [[]]; let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += c; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { rows.at(-1).push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1).push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += c;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell);
  return rows.filter((r) => r.length > 1);
}
function hevyDate(t) { // "22 Dec 2026, 18:05" או תאריך ISO
  const m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4}),? (\d{1,2}):(\d{2})/.exec(t.trim());
  const d = m ? new Date(+m[3], ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[2].toLowerCase()), +m[1], +m[4], +m[5]) : /^\d{4}-\d{2}-\d{2}/.test(t) ? new Date(t.replace(" ", "T")) : new Date(NaN);
  return isNaN(d) || d.getFullYear() < 2000 ? null : d;
}
function readHevy(text) {
  const [head, ...rows] = parseCsv(text.replace(/^\uFEFF/, "")), col = Object.fromEntries((head ?? []).map((h, i) => [h.trim(), i]));
  if (!["title", "start_time", "exercise_title"].every((k) => k in col)) throw new Error("format");
  const found = new Map(), pos = (v, f = 1) => Math.round((Number(v) || 0) * f * 100) / 100;
  for (const r of rows) {
    const v = (k) => r[col[k]] ?? "", at = hevyDate(v("start_time")); if (!at) throw new Error("date");
    const day = localDay(at), key = `hevy:${day}T${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
    if (!found.has(key)) { const end = hevyDate(v("end_time")), min = end ? Math.round((end - at) / 60000) : 0; found.set(key, { user_id: me, external_id: key, day, title: v("title").trim().slice(0, 60) || "אימון", minutes: min > 0 && min <= 1440 ? min : null, exercises: [] }); }
    const w = found.get(key), name = v("exercise_title").trim().slice(0, 60); if (!name) continue;
    let x = w.exercises.at(-1); if (x?.name !== name) w.exercises.push((x = { name, sets: [] }));
    const set = { kg: "weight_lbs" in col ? pos(v("weight_lbs"), 0.45359237) : pos(v("weight_kg")), reps: pos(v("reps")) };
    const km = "distance_miles" in col ? pos(v("distance_miles"), 1.609344) : pos(v("distance_km")), sec = pos(v("duration_seconds")); if (km) set.km = km; if (sec) set.sec = sec;
    x.sets.push(set);
  }
  return [...found.values()].filter((w) => w.exercises.length).map((w) => {
    // אימון שכולו ריצה או הליכה נספר בקילומטרים
    const sets = w.exercises.flatMap((x) => x.sets), names = w.exercises.map((x) => x.name), all = (re) => names.every((n) => re.test(n)), km = pos(sets.reduce((t, x) => t + (x.km ?? 0), 0)), sec = sets.reduce((t, x) => t + (x.sec ?? 0), 0);
    const kind = sets.some((x) => x.reps) || !km ? "strength" : all(/walk|hik|הליכה/i) ? "walk" : all(/run|treadmill|jog|ריצה/i) ? "run" : "strength";
    return { ...w, kind, km: kind === "strength" ? null : km, minutes: kind !== "strength" && sec ? Math.round(sec / 6) / 10 : w.minutes };
  });
}
function hevyScreen() {
  screen = "hevy";
  const err = el("p", { className: "err", role: "alert" }), btn = el("button", { className: "primary", onclick: () => file.click() }, "בחירת הקובץ");
  const file = el("input", { type: "file", accept: ".csv,text/csv", hidden: true, onchange: () => { const f = file.files[0]; if (!f) return; err.textContent = ""; busy(btn, "מייבא…", async () => {
    let list; try { list = readHevy(await f.text()); } catch (e) { console.error(e); err.textContent = e.message === "date" ? "לא הצלחתי לקרוא את התאריכים בקובץ. שלח לקלוד את השורה הראשונה והשנייה ממנו." : "זה לא קובץ האימונים של Hevy. בייצוא צריך לבחור Export Workouts."; return; } finally { file.value = ""; }
    if (!list.length) { err.textContent = "אין אימונים בקובץ."; return; }
    for (let i = 0; i < list.length; i += 100) {
      const { error } = await sb.from("workouts").upsert(list.slice(i, i + 100), { onConflict: "user_id,external_id" });
      if (error) { console.error(error); err.textContent = "הייבוא נעצר באמצע. אפשר לייבא שוב, שום אימון לא ייכנס פעמיים."; return; }
    }
    viewing = me; await workoutsScreen(); toast(list.length === 1 ? "אימון אחד יובא" : `${list.length} אימונים יובאו`);
  }); } });
  show(nav("ייבוא מ-Hevy", "חזרה", workoutsScreen), el("section", { className: "card stack" },
    el("p", {}, "באפליקציית Hevy: Profile, אחר כך Settings, אחר כך Export & Import Data, ואז Export Workouts."), el("p", {}, "שמור את הקובץ בטלפון ובחר אותו כאן."),
    el("p", { className: "muted" }, "אפשר לייבא שוב מתי שרוצים: אימונים חדשים יתווספו, וקיימים יתעדכנו."), file, err, btn));
}

function workoutScreen(w, history) {
  screen = "workout";
  const isNew = !w.id, err = el("p", { className: "err", role: "alert" });
  const past = history.filter((h) => h.id !== w.id), save = () => isNew && keepDraft(w);
  const redraw = () => { save(); workoutScreen(w, history); };
  const names = [...new Set(past.flatMap((h) => h.exercises.map((x) => x.name)))];
  const lastTime = (name) => { for (const h of past) { const x = h.exercises.find((e) => e.name === name.trim()); if (x) return `פעם קודמת (${shortDate(h.day)}): ${x.sets.map(setText).join(" · ")}`; } return ""; };
  save();
  const title = field("שם האימון", { value: w.title, maxLength: 60, placeholder: "למשל: רגליים", oninput: (e) => { w.title = e.target.value; save(); } });
  const date = field("תאריך", { type: "date", value: w.day, max: localDay(), onchange: (e) => { if (e.target.value) { w.day = e.target.value; save(); } } });
  const cards = w.exercises.map((x, i) => {
    const hint = el("p", { className: "muted" }, lastTime(x.name));
    const name = field(`תרגיל ${i + 1}`, { value: x.name, maxLength: 60, oninput: (e) => { x.name = e.target.value; hint.textContent = lastTime(x.name); save(); } });
    name.input.setAttribute("list", "exercise-names");
    const cell = (s, k, label) => el("input", { type: "number", inputMode: "decimal", min: 0, step: "any", value: s[k], "aria-label": label, oninput: (e) => { s[k] = e.target.value; save(); } });
    return el("section", { className: "card item" }, name.node, hint,
      el("div", { className: "sets" }, el("span", {}, "סט"), el("span", {}, "ק״ג"), el("span", {}, "חזרות"), el("span"),
        x.sets.map((s, n) => [el("span", {}, String(n + 1)), cell(s, "kg", `סט ${n + 1}, קילוגרמים`), cell(s, "reps", `סט ${n + 1}, חזרות`),
          el("button", { className: "link danger", "aria-label": `הסרת סט ${n + 1}`, disabled: x.sets.length === 1, onclick: () => { x.sets.splice(n, 1); redraw(); } }, "✕")]).flat()),
      el("div", { className: "row" }, el("button", { className: "link", onclick: () => { x.sets.push(blankSet(x.sets.at(-1))); redraw(); } }, "עוד סט"),
        w.exercises.length > 1 && el("button", { className: "link danger", onclick: () => { w.exercises.splice(i, 1); redraw(); } }, "הסרת התרגיל")));
  });
  const btn = el("button", { className: "primary", onclick: () => {
    err.textContent = "";
    const exercises = w.exercises.map((x) => ({ name: x.name.trim(), sets: x.sets.filter((s) => Number(s.reps) > 0).map((s) => ({ kg: Number(s.kg) || 0, reps: Number(s.reps) })) })).filter((x) => x.name || x.sets.length);
    if (!w.title.trim()) { err.textContent = "חסר שם לאימון."; return; }
    if (!exercises.length || exercises.some((x) => !x.name || !x.sets.length)) { err.textContent = "לכל תרגיל צריך שם ולפחות סט אחד עם חזרות."; return; }
    busy(btn, "שומר…", async () => {
      const row = { title: w.title.trim(), day: w.day, exercises };
      const { data, error } = isNew ? await sb.from("workouts").insert(row).select("id") : await sb.from("workouts").update(row).eq("id", w.id).select("id");
      if (error || !data.length) { console.error(error); err.textContent = "השמירה נכשלה, ומה שהזנת עדיין כאן. נסה שוב."; return; }
      if (isNew) keepDraft(null);
      await workoutsScreen(); toast("האימון נשמר");
    });
  } }, "שמירת האימון");
  show(nav(isNew ? "אימון חדש" : "עריכת אימון", "חזרה", workoutsScreen), el("datalist", { id: "exercise-names" }, names.map((n) => el("option", { value: n }))),
    el("section", { className: "card two" }, title.node, date.node), cards,
    el("button", { className: "link", onclick: () => { w.exercises.push({ name: "", sets: [blankSet()] }); redraw(); } }, "עוד תרגיל"), err, btn,
    twice(isNew ? "מחיקת הטיוטה" : "מחיקת האימון", async () => {
      if (isNew) keepDraft(null); else { const { error } = await sb.from("workouts").delete().eq("id", w.id); if (error) { toast("המחיקה נכשלה. נסה שוב."); return; } }
      await workoutsScreen(); toast("נמחק");
    }));
}

/* ---------- גרפים ---------- */
let range = 30, pickedExercise = "";
async function allRows(build) { // Supabase מחזיר עד 1,000 שורות בכל פעם
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error; out.push(...data); if (data.length < 1000) return out;
  }
}
async function trendsScreen() {
  screen = "trends"; const id = ++loadId, to = localDay(), from = shiftDay(to, 1 - range), who = viewing;
  const get = (t, cols, key) => allRows(() => sb.from(t).select(cols).eq("user_id", who).gte("day", from).lte("day", to).order("day").order(key));
  let food, checks, workouts;
  try { [food, checks, workouts] = await Promise.all([get("food_entries", "day,kcal,protein,carbs,fat", "id"), allRows(() => sb.from("body_checks").select("*").eq("user_id", who).order("day")), get("workouts", "day,kind,km,exercises", "id")]); }
  catch (e) { console.error(e); if (id === loadId && screen === "trends") show(el("h1", {}, "מגמות"), personSeg(trendsScreen), failCard(trendsScreen), dock("trends")); return; }
  if (id !== loadId || screen !== "trends") return;
  const mine = who === me, days = Array.from({ length: range }, (_, i) => shiftDay(from, i)), byDay = new Map();
  for (const f of food) { const d = byDay.get(f.day) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 }; for (const k in d) d[k] += Number(f[k]); byDay.set(f.day, d); }
  // היום עוד לא נגמר, לכן הוא לא נכנס לממוצע אם יש ימים אחרים
  const full = [...byDay].filter(([d]) => d !== to || byDay.size === 1).map(([, v]) => v);
  const avg = (k) => Math.round(full.reduce((t, d) => t + d[k], 0) / full.length);
  const best = new Map();
  for (const w of workouts) for (const x of w.exercises) { const kg = Math.max(...x.sets.map((s) => Number(s.kg) || 0)); if (kg > 0) { const m = best.get(x.name) ?? best.set(x.name, new Map()).get(x.name); m.set(w.day, Math.max(m.get(w.day) ?? 0, kg)); } }
  const lifts = [...best.keys()].sort((a, b) => best.get(b).size - best.get(a).size); if (!best.has(pickedExercise)) pickedExercise = lifts[0] ?? "";
  const kmSum = (k) => workouts.reduce((t, w) => t + (w.kind === k ? Number(w.km) || 0 : 0), 0), kmDays = new Map();
  for (const w of workouts) if (w.km) kmDays.set(w.day, r1((kmDays.get(w.day) ?? 0) + Number(w.km)));
  const card = (title, big, note, ...body) => el("section", { className: "card stack" }, el("div", {}, el("h2", {}, title), big && el("p", { className: "big" }, big), note && el("p", { className: "muted" }, note)), ...body);
  const liftBox = el("div", { className: "stack" });
  const drawLift = () => liftBox.replaceChildren(lineChart(days, best.get(pickedExercise), "ק״ג"));
  if (pickedExercise) drawLift();
  show(el("h1", {}, "מגמות"), personSeg(trendsScreen), seg([[7, "שבוע"], [30, "חודש"], [90, "3 חודשים"]], range, (v) => { range = v; trendsScreen(); }),
    card("קלוריות", full.length && `${avg("kcal").toLocaleString("he-IL")} ביום`, full.length ? `ממוצע של ${full.length === 1 ? "יום אחד" : full.length + " ימים"} שבהם הוזן אוכל` : "אין עדיין נתונים בתקופה הזאת.",
      full.length > 0 && barChart(days, new Map([...byDay].map(([d, v]) => [d, Math.round(v.kcal)])), "קלוריות")),
    full.length > 0 && card("ממוצע יומי", "", "", el("div", { className: "macros" }, MACROS.map(([k, t, c]) => el("div", {}, el("span", {}, el("span", { className: "dot " + c }), t), el("b", {}, avg(k) + " ג׳"))))),
    bodyCard(checks, days, mine, card),
    card("אימונים", String(workouts.length), workouts.length ? "אימונים בתקופה" : "אין עדיין אימונים בתקופה הזאת.", workouts.length > 0 && el("div", { className: "macros" }, Object.entries(KINDS).map(([k, t]) => { const n = workouts.filter((w) => w.kind === k).length; return n > 0 && el("div", {}, el("span", {}, t), el("b", {}, String(n))); }))),
    kmDays.size > 0 && card("ריצות והליכות", `${r1(kmSum("run") + kmSum("walk"))} ק״מ`, [kmSum("run") && `ריצה ${r1(kmSum("run"))}`, kmSum("walk") && `הליכה ${r1(kmSum("walk"))}`].filter(Boolean).join(" · "), barChart(days, kmDays, "ק״מ")),
    pickedExercise && card("התקדמות בתרגיל", "", "המשקל הכבד ביותר בכל אימון", el("select", { "aria-label": "תרגיל", onchange: (e) => { pickedExercise = e.target.value; drawLift(); } }, lifts.map((n) => el("option", { value: n, selected: n === pickedExercise }, n))), liftBox),
    dock("trends"));
}
const PARTS = [["waist", "מותניים", 20, 300], ["chest", "חזה", 20, 300], ["arm", "זרוע", 10, 100], ["thigh", "ירך", 20, 200]];
const dayGap = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
const signed = (n) => (n === 0 ? "ללא שינוי" : `${Math.abs(n)} ${n > 0 ? "יותר" : "פחות"}`);
// תזכורת במסך היומי כשעבר שבוע מהשקילה האחרונה
async function weighReminder(slot) {
  const { data, error } = await sb.from("body_checks").select("day").eq("user_id", me).order("day", { ascending: false }).limit(1);
  if (error || !slot.isConnected || (data.length && dayGap(data[0].day, localDay()) < 7)) return;
  slot.replaceChildren(el("button", { className: "card entry remind", onclick: () => checkScreen(null, !data.length, dayScreen) },
    el("span", {}, data.length ? "הגיע הזמן לשקילה השבועית" : "מדדים התחלתיים", el("span", { className: "muted" }, data.length ? `השקילה האחרונה: ${longDate(data[0].day)}` : "משקל והיקפים, כדי שיהיה למה להשוות")), icon("left", 16)));
  slot.hidden = false;
}
function checkScreen(row, first, back) {
  screen = "check";
  const c = row ? { ...row } : { day: localDay() }, err = el("p", { className: "err", role: "alert" }), btn = el("button", { className: "primary" }, "שמירה");
  const num = (k, label, min, max, required) => field(label, { type: "number", inputMode: "decimal", min, max, step: "0.1", required, value: c[k] ?? "", oninput: (e) => (c[k] = e.target.value) }).node;
  const date = field("תאריך", { type: "date", value: c.day, max: localDay(), required: true, disabled: !!row, onchange: (e) => (c.day = e.target.value) });
  show(nav(row ? "עריכת מדידה" : first ? "מדדים התחלתיים" : "שקילה שבועית", "חזרה", back),
    el("form", { className: "stack", onsubmit: (e) => { e.preventDefault(); err.textContent = ""; busy(btn, "שומר…", async () => {
      const v = { user_id: me, day: c.day, kg: Number(c.kg) }; for (const [k] of PARTS) v[k] = c[k] === "" || c[k] == null ? null : Number(c[k]);
      const { error } = row ? await sb.from("body_checks").update(v).eq("user_id", me).eq("day", row.day) : await sb.from("body_checks").insert(v);
      if (error) { console.error(error); err.textContent = error.code === "23505" ? "כבר יש מדידה בתאריך הזה. אפשר לערוך אותה ב״כל המדידות״." : "השמירה נכשלה, ומה שהזנת עדיין כאן. נסה שוב."; return; }
      await back(); toast("נשמר");
    }); } },
      el("section", { className: "card two" }, num("kg", "משקל (ק״ג)", 20, 400, true), date.node),
      el("section", { className: "card stack" }, el("p", { className: "muted" }, "היקפים בס״מ, לא חובה"), el("div", { className: "two" }, PARTS.map(([k, t, a, b]) => num(k, t, a, b, false)))),
      el("p", { className: "muted foot" }, "כדי שההשוואה תהיה אמיתית: אותו יום בשבוע, בבוקר, לפני האוכל."), err, btn),
    row && twice("מחיקת המדידה", async () => {
      const { error } = await sb.from("body_checks").delete().eq("user_id", me).eq("day", row.day);
      if (error) { toast("המחיקה נכשלה. נסה שוב."); return; } await back(); toast("נמחק");
    }));
}
function checksScreen(checks) {
  screen = "checks"; const mine = viewing === me;
  show(nav("כל המדידות", "חזרה", trendsScreen), el("div", { className: "card list" }, checks.toReversed().map((c) =>
    el(mine ? "button" : "div", { className: "entry", ...(mine ? { onclick: () => checkScreen(c, false, trendsScreen) } : {}) },
      el("span", {}, longDate(c.day), el("span", { className: "muted" }, [c === checks[0] && "נקודת התחלה", ...PARTS.map(([k, t]) => c[k] != null && `${t} ${r1(c[k])}`)].filter(Boolean).join(" · "))),
      el("span", { className: "end" }, r1(c.kg) + " ק״ג", mine && icon("left", 16))))));
}
function bodyCard(checks, days, mine, card) {
  if (!checks.length) return card("משקל ומדדים", "", "אין עדיין מדידות.", mine && el("button", { className: "primary", onclick: () => checkScreen(null, true, trendsScreen) }, "מדדים התחלתיים"));
  const first = checks[0], last = checks.at(-1), prev = checks.at(-2), shown = new Map(checks.filter((c) => c.day >= days[0]).map((c) => [c.day, Number(c.kg)]));
  const parts = PARTS.map(([k, t]) => { const have = checks.filter((c) => c[k] != null); return have.length ? [t, Number(have[0][k]), Number(have.at(-1)[k])] : null; }).filter(Boolean);
  return card("משקל ומדדים", `${r1(last.kg)} ק״ג`, `נשקל: ${longDate(last.day)}`,
    prev && el("div", { className: "macros" }, el("div", {}, el("span", {}, `מההתחלה (${shortDate(first.day)})`), el("b", {}, signed(r1(last.kg - first.kg)))), el("div", {}, el("span", {}, `מהשקילה הקודמת (${shortDate(prev.day)})`), el("b", {}, signed(r1(last.kg - prev.kg))))),
    shown.size > 1 && lineChart(days, shown, "ק״ג"),
    parts.length > 0 && el("table", {}, el("tr", {}, ["ס״מ", "התחלה", "עכשיו"].map((h) => el("th", {}, h))), parts.map(([t, a, b]) => el("tr", {}, el("td", {}, t), el("td", {}, String(a)), el("td", {}, String(b))))),
    mine && el("button", { className: "primary", onclick: () => checkScreen(null, false, trendsScreen) }, "שקילה שבועית"),
    el("button", { className: "link", onclick: () => checksScreen(checks) }, "כל המדידות"));
}

const W = 326, H = 170, PAD = { t: 12, b: 22, l: 40, r: 10 };
function ticks(lo, hi) { // גבולות עגולים לציר
  const raw = (hi - lo || 1) / 3, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw) * p, out = [];
  for (let v = Math.floor(lo / step) * step; ; v += step) { out.push(Math.round(v * 100) / 100); if (v >= hi - 1e-9) return out; }
}
function frame(days, values, zero, unit, marks) {
  const tk = ticks(zero ? 0 : Math.min(...values), Math.max(...values, zero ? 1 : -Infinity)), lo = tk[0], hi = tk.at(-1);
  const slot = (W - PAD.l - PAD.r) / days.length, x = (i) => PAD.l + slot * (i + 0.5), y = (v) => H - PAD.b - ((v - lo) / (hi - lo || 1)) * (H - PAD.t - PAD.b);
  const text = (t, a) => svg("text", a, t), at = [0, Math.floor((days.length - 1) / 2), days.length - 1];
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", "aria-hidden": "true" },
    ...tk.flatMap((v) => [svg("line", { x1: PAD.l, x2: W - PAD.r, y1: y(v), y2: y(v), class: "grid" }), text(v.toLocaleString("he-IL"), { x: PAD.l - 6, y: y(v) + 4, "text-anchor": "end" })]),
    ...at.map((i, n) => text(shortDate(days[i]), { x: x(i), y: H - 5, "text-anchor": n === 2 ? "end" : n ? "middle" : "start" })), ...marks(x, y, slot));
  return { root, x, y, unit };
}
// נגיעה או מעבר עכבר מציגים את הערך של היום הקרוב, ויש גם טבלה עם כל הערכים
function interactive({ root, x, y, unit }, days, map) {
  const idx = days.map((d, i) => (map.has(d) ? i : -1)).filter((i) => i >= 0), tip = el("p", { className: "tip", "aria-hidden": "true" }), dot = svg("circle", { r: 5, class: "hot", visibility: "hidden" });
  root.append(dot);
  const point = (e) => {
    const b = root.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W, i = idx.reduce((a, c) => (Math.abs(x(c) - px) < Math.abs(x(a) - px) ? c : a), idx[0]);
    dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(map.get(days[i]))); dot.setAttribute("visibility", "visible");
    tip.replaceChildren(el("b", {}, `${map.get(days[i]).toLocaleString("he-IL")} ${unit}`), " " + longDate(days[i]));
  };
  root.addEventListener("pointerdown", point); root.addEventListener("pointermove", point);
  return el("div", {}, tip, root, el("details", {}, el("summary", {}, "כל הערכים"), el("table", {}, idx.toReversed().map((i) => el("tr", {}, el("td", {}, longDate(days[i])), el("td", {}, `${map.get(days[i]).toLocaleString("he-IL")} ${unit}`))))));
}
function barChart(days, map, unit) {
  return interactive(frame(days, [...map.values()], true, unit, (x, y, slot) => days.flatMap((d, i) => {
    if (!map.get(d)) return []; const w = Math.min(24, Math.max(1.5, slot - 2)), top = y(map.get(d)), h = y(0) - top, r = Math.min(4, w / 2, h);
    return [svg("path", { class: "bar1", d: `M${x(i) - w / 2} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` })];
  })), days, map);
}
function lineChart(days, map, unit) {
  return interactive(frame(days, [...map.values()], false, unit, (x, y) => {
    const pts = days.flatMap((d, i) => (map.has(d) ? [[x(i), y(map.get(d))]] : [])), end = pts.at(-1);
    return [svg("path", { class: "line1", d: "M" + pts.map((p) => p.join(" ")).join("L") }), svg("circle", { class: "end1", cx: end[0], cy: end[1], r: 5 })];
  }), days, map);
}
