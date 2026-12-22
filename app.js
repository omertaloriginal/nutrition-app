"use strict";
const $app = document.getElementById("app"), $toast = document.getElementById("toast");
const MEALS = { breakfast: "בוקר", lunch: "צהריים", dinner: "ערב", snack: "נשנוש" };
const MACROS = [["protein", "חלבון", "p", 4], ["carbs", "פחמימות", "c", 4], ["fat", "שומן", "f", 9]];
const AI_ERRORS = {
  quota: "מכסת הניתוחים החינמית נגמרה כרגע. אפשר להזין ידנית או לנסות מאוחר יותר.",
  bad_key: "Gemini דחה את הבקשה. בדוק את GEMINI_API_KEY ב-Supabase.",
  no_key: "חסר GEMINI_API_KEY ב-Supabase.",
  not_allowed: "למשתמש הזה אין הרשאה. התחבר מחדש, ואם זה חוזר, הרץ שוב את קובץ ה-SQL.",
};
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shiftDay = (s, n) => { const [y, m, d] = s.split("-").map(Number); return localDay(new Date(y, m - 1, d + n)); };
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
const mealNow = () => { const h = new Date().getHours(); return h >= 5 && h < 11 ? "breakfast" : h >= 11 && h < 16 ? "lunch" : h >= 18 && h < 23 ? "dinner" : "snack"; };

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== "list") n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((k) => k != null && k !== false));
  return n;
}
const show = (...kids) => $app.replaceChildren(el("div", { className: "stack" }, ...kids));
let toastTimer;
function toast(msg) { $toast.textContent = msg; $toast.className = "on"; clearTimeout(toastTimer); toastTimer = setTimeout(() => ($toast.className = ""), 4000); }
async function busy(btn, label, fn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = label;
  try { await fn(); } catch (e) { console.error(e); toast("משהו השתבש. בדוק את החיבור ונסה שוב."); }
  finally { btn.disabled = false; btn.textContent = old; }
}
const field = (label, props) => { const input = el("input", props); return { input, node: el("label", {}, label, input) }; };
const seg = (options, current, pick) => el("div", { className: "seg" }, options.map(([v, t]) =>
  el("button", { type: "button", "aria-pressed": String(v === current), onclick: () => pick(v) }, t)));

let sb, me = null, members = [], viewing = null, day = localDay(), today = localDay(), screen = "";

function loginScreen() {
  screen = "login";
  const mail = field("אימייל", { type: "email", autocomplete: "username", required: true, dir: "ltr" });
  const pass = field("סיסמה", { type: "password", autocomplete: "current-password", required: true, dir: "ltr" });
  const err = el("p", { className: "err", role: "alert" }), btn = el("button", { className: "primary" }, "כניסה");
  show(el("h1", {}, "הצלחת שלנו"), el("form", { className: "card stack", onsubmit: (e) => {
    e.preventDefault(); err.textContent = "";
    busy(btn, "נכנס…", async () => {
      const { data, error } = await sb.auth.signInWithPassword({ email: mail.input.value.trim(), password: pass.input.value });
      if (error) { err.textContent = error.status === 400 ? "האימייל או הסיסמה לא נכונים." : "לא הצלחנו להתחבר. נסה שוב."; return; }
      await start(data.user);
    });
  } }, mail.node, pass.node, err, btn));
}

async function start(user) {
  me = user.id;
  const { data, error } = await sb.from("members").select("user_id,display_name");
  if (error || !data.some((m) => m.user_id === me)) {
    screen = "blocked";
    show(el("div", { className: "card stack" }, el("h2", {}, error ? "לא הצלחנו לטעון את הנתונים" : "המשתמש הזה לא ברשימה"),
      el("p", { className: "muted" }, error ? "בדוק את החיבור לאינטרנט, ושהפרויקט ב-Supabase פעיל." : "הרץ שוב את 1-setup.sql ב-Supabase."),
      el("button", { className: "primary", onclick: () => start(user) }, "לנסות שוב"),
      el("button", { className: "link", onclick: signOut }, "יציאה")));
    return;
  }
  members = data.sort((a, b) => (b.user_id === me) - (a.user_id === me));
  viewing = me;
  await dayScreen();
}
async function signOut() { await sb.auth.signOut({ scope: "local" }); me = null; loginScreen(); }

let loadId = 0;
async function dayScreen() {
  screen = "day"; const id = ++loadId, max = localDay();
  const { data, error } = await sb.from("food_entries").select("*").eq("day", day).eq("user_id", viewing).order("created_at");
  if (id !== loadId || screen !== "day") return;
  const go = (d) => { if (d && d <= localDay()) { day = d; dayScreen(); } };
  const title = day === max ? "היום" : day === shiftDay(max, -1) ? "אתמול" : new Date(day + "T12:00").toLocaleDateString("he-IL", { weekday: "long" });
  const head = [
    el("div", { className: "row" }, el("h1", {}, title), el("button", { className: "link", onclick: settingsScreen }, "הגדרות")),
    members.length > 1 && seg(members.map((m) => [m.user_id, m.display_name]), viewing, (v) => { viewing = v; dayScreen(); }),
    el("div", { className: "row day" },
      el("button", { "aria-label": "היום הקודם", onclick: () => go(shiftDay(day, -1)) }, "‹"),
      el("input", { type: "date", value: day, max, "aria-label": "תאריך", onchange: (e) => go(e.target.value) }),
      el("button", { "aria-label": "היום הבא", disabled: day >= max, onclick: () => go(shiftDay(day, 1)) }, "›")),
  ];
  if (error) { show(head, el("div", { className: "card stack" }, el("p", {}, "לא הצלחנו לטעון את היום הזה."), el("button", { className: "primary", onclick: dayScreen }, "לנסות שוב"))); return; }
  const sum = (k, rows = data) => rows.reduce((t, e) => t + Number(e[k]), 0);
  const energy = MACROS.reduce((t, [k, , , f]) => t + sum(k) * f, 0);
  const mine = viewing === me;
  show(head,
    el("section", { className: "card" },
      el("p", { className: "kcal" }, Math.round(sum("kcal")).toLocaleString("he-IL"), el("small", {}, "קלוריות")),
      el("div", { className: "bar", "aria-hidden": "true" }, energy > 0 && MACROS.map(([k, , c, f]) => { const i = el("i", { className: c }); i.style.width = (sum(k) * f / energy) * 100 + "%"; return i; })),
      el("div", { className: "macros" }, MACROS.map(([k, t, c]) => el("div", {}, el("b", {}, Math.round(sum(k)) + " ג׳"), el("span", { className: "dot " + c }), t)))),
    mine && el("button", { className: "primary", onclick: addScreen }, "הוספת אוכל"),
    data.length ? Object.entries(MEALS).map(([m, t]) => {
      const rows = data.filter((e) => e.meal === m);
      return rows.length > 0 && el("section", { className: "card" },
        el("div", { className: "row" }, el("h2", {}, t), el("span", { className: "muted" }, Math.round(sum("kcal", rows)) + " קל׳")),
        rows.map((e) => el(mine ? "button" : "div", { className: "entry", ...(mine ? { onclick: () => reviewScreen([{ ...e }], e.meal, e.id) } : {}) },
          el("span", {}, e.name, el("span", { className: "muted" }, [e.grams != null && r1(e.grams) + " ג׳", "ח " + r1(e.protein), "פ " + r1(e.carbs), "ש " + r1(e.fat)].filter(Boolean).join(" · "))),
          el("b", {}, Math.round(e.kcal)))));
    }) : el("p", { className: "muted center" }, mine ? "עוד לא הוזן אוכל ביום הזה." : "לא הוזן אוכל ביום הזה."));
}

let mode = "text";
const draft = { text: "", foods: [{ name: "", grams: "" }] };
const resetDraft = () => { draft.text = ""; draft.foods = [{ name: "", grams: "" }]; };
function addScreen() {
  screen = "add";
  const err = el("p", { className: "err", role: "alert" });
  let body;
  if (mode === "text") {
    const box = el("textarea", { maxLength: 1000, value: draft.text, placeholder: "למשל: שתי ביצים מקושקשות, פרוסת לחם מלא וחצי אבוקדו", "aria-label": "מה אכלת?", oninput: (e) => (draft.text = e.target.value) });
    const btn = el("button", { className: "primary", onclick: () => analyze(btn, err, draft.text.trim()) }, "חישוב ערכים");
    body = [box, err, btn];
  } else {
    const rows = draft.foods.map((f, i) => el("div", { className: "weight" },
      el("input", { value: f.name, maxLength: 80, placeholder: "מוצר", "aria-label": `מוצר ${i + 1}`, oninput: (e) => (f.name = e.target.value) }),
      el("input", { value: f.grams, type: "number", inputMode: "decimal", min: 0, step: "any", placeholder: "גרם", "aria-label": `משקל בגרם ${i + 1}`, oninput: (e) => (f.grams = e.target.value) })));
    const btn = el("button", { className: "primary", onclick: () => {
      const full = draft.foods.filter((f) => f.name.trim() || f.grams);
      if (!full.length || full.some((f) => !f.name.trim() || !(Number(f.grams) > 0))) { err.textContent = "בכל שורה צריך שם מוצר ומשקל בגרמים."; return; }
      analyze(btn, err, full.map((f) => `${f.name.trim()}: ${f.grams} גרם`).join("\n"));
    } }, "חישוב ערכים");
    body = [rows, draft.foods.length < 10 && el("button", { className: "link", onclick: () => { draft.foods.push({ name: "", grams: "" }); addScreen(); } }, "עוד מוצר"), err, btn];
  }
  show(el("div", { className: "row" }, el("h1", {}, "מה אכלת?"), el("button", { className: "link", onclick: dayScreen }, "ביטול")),
    seg([["text", "טקסט חופשי"], ["weight", "לפי משקל"]], mode, (v) => { mode = v; addScreen(); }),
    el("section", { className: "card stack" }, body),
    el("button", { className: "link", onclick: () => reviewScreen([{ name: "", grams: null, kcal: 0, protein: 0, carbs: 0, fat: 0, source: "manual" }], mealNow()) }, "הזנה ידנית, בלי AI"),
    el("p", { className: "muted" }, "הטקסט נשלח ל-Gemini. אל תכתבו כאן פרטים אישיים."));
}
function analyze(btn, err, text) {
  err.textContent = "";
  if (!text) { err.textContent = "כתוב קודם מה אכלת."; return; }
  return busy(btn, "מחשב…", async () => {
    const { data, error } = await sb.functions.invoke("analyze-food", { body: { text } });
    if (screen !== "add") return;
    if (error) {
      let code = ""; try { code = (await error.context.json()).error; } catch { /* אין תשובה */ }
      err.textContent = AI_ERRORS[code] || "הניתוח לא הצליח. נסה שוב או הזן ידנית."; return;
    }
    if (!data.items?.length) { err.textContent = "לא זיהיתי אוכל בטקסט. נסה לנסח אחרת."; return; }
    reviewScreen(data.items.map((i) => ({ name: i.name, grams: r1(i.grams), estimated: i.estimated, source: "ai",
      per: { kcal: i.kcal100, protein: i.protein100, carbs: i.carbs100, fat: i.fat100 },
      ...Object.fromEntries(["kcal", "protein", "carbs", "fat"].map((k) => [k, r1(i[k + "100"] * i.grams / 100)])) })), mealNow());
  });
}

function reviewScreen(items, meal, editId = null) {
  screen = "review";
  // שינוי משקל מחשב מחדש את הערכים לפי היחס המקורי
  for (const it of items) if (!it.per && it.grams > 0) it.per = Object.fromEntries(["kcal", "protein", "carbs", "fat"].map((k) => [k, it[k] * 100 / it.grams]));
  const total = el("p", { className: "muted" }), err = el("p", { className: "err", role: "alert" });
  const refresh = () => (total.textContent = `סך הכול ${Math.round(items.reduce((t, i) => t + (Number(i.kcal) || 0), 0))} קלוריות`);
  const cards = items.map((it) => {
    const inputs = {}, warn = el("p", { className: "err" });
    const check = () => { const calc = it.protein * 4 + it.carbs * 4 + it.fat * 9; warn.textContent = calc > it.kcal * 1.25 + 40 ? "הקלוריות נמוכות מדי ביחס לערכים. כדאי לבדוק." : ""; };
    const numIn = (k, label) => {
      const f = field(label, { type: "number", inputMode: "decimal", min: 0, step: "any", value: it[k] ?? "", oninput: (e) => {
        it[k] = e.target.value === "" ? (k === "grams" ? null : 0) : Number(e.target.value);
        if (k === "grams" && it.per && it.grams > 0) for (const m of ["kcal", "protein", "carbs", "fat"]) { it[m] = r1(it.per[m] * it.grams / 100); inputs[m].value = it[m]; }
        if (k !== "grams") it.per = it.grams > 0 ? { ...it.per, [k]: it[k] * 100 / it.grams } : null;
        if (it.per && ["kcal", "protein", "carbs", "fat"].some((m) => it.per[m] == null)) it.per = null;
        check(); refresh();
      } });
      inputs[k] = f.input; return f.node;
    };
    const name = field("מוצר", { value: it.name, maxLength: 120, oninput: (e) => (it.name = e.target.value) });
    const nodes = [name.node, el("div", { className: "nums" }, numIn("grams", it.estimated ? "גרם (הערכה)" : "גרם"), numIn("kcal", "קלוריות"), el("span")),
      el("div", { className: "nums" }, MACROS.map(([k, t]) => numIn(k, t)))];
    check();
    return el("div", { className: "item" }, nodes, warn, items.length > 1 && el("button", { className: "link danger", onclick: () => reviewScreen(items.filter((x) => x !== it), meal) }, "הסרת המוצר"));
  });
  const btn = el("button", { className: "primary", onclick: () => {
    err.textContent = "";
    if (items.some((i) => !i.name.trim())) { err.textContent = "חסר שם מוצר."; return; }
    if (items.some((i) => [i.grams ?? 0, i.kcal, i.protein, i.carbs, i.fat].some((v) => !(v >= 0 && v <= 20000)))) { err.textContent = "אחד המספרים לא תקין."; return; }
    busy(btn, "שומר…", async () => {
      const rows = items.map((i) => ({ day, meal, name: i.name.trim(), grams: i.grams, kcal: i.kcal, protein: i.protein, carbs: i.carbs, fat: i.fat, source: i.source }));
      const { data, error } = editId ? await sb.from("food_entries").update(rows[0]).eq("id", editId).select("id") : await sb.from("food_entries").insert(rows).select("id");
      if (error || !data.length) { console.error(error); err.textContent = "השמירה נכשלה, ומה שהזנת עדיין כאן. נסה שוב."; return; }
      if (!editId) resetDraft();
      await dayScreen(); toast("נשמר");
    });
  } }, "שמירה");
  const pickMeal = () => seg(Object.entries(MEALS), meal, (v) => { meal = v; const n = pickMeal(); mealSeg.replaceWith(n); mealSeg = n; });
  let mealSeg = pickMeal();
  show(el("div", { className: "row" }, el("h1", {}, editId ? "עריכה" : "בדיקה לפני שמירה"), el("button", { className: "link", onclick: editId ? dayScreen : addScreen }, "חזרה")),
    items.some((i) => i.estimated) && el("p", { className: "muted" }, "המשקלים הם הערכה. תקן אותם, והערכים יתעדכנו לבד."),
    mealSeg, el("section", { className: "card stack" }, total, cards), err, btn,
    editId && el("button", { className: "link danger", onclick: (e) => {
      const b = e.currentTarget;
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "ללחוץ שוב כדי למחוק"; return; }
      busy(b, "מוחק…", async () => {
        const { error } = await sb.from("food_entries").delete().eq("id", editId);
        if (error) { toast("המחיקה נכשלה. נסה שוב."); return; }
        await dayScreen(); toast("נמחק");
      });
    } }, "מחיקה"));
  refresh();
}

function settingsScreen() {
  screen = "settings";
  const self = members.find((m) => m.user_id === me);
  const name = field("השם שיוצג", { value: self.display_name, maxLength: 30, required: true });
  const pass = field("סיסמה חדשה", { type: "password", autocomplete: "new-password", minLength: 10, required: true, dir: "ltr" });
  const b1 = el("button", { className: "primary" }, "שמירת השם"), b2 = el("button", { className: "primary" }, "החלפת סיסמה");
  show(el("div", { className: "row" }, el("h1", {}, "הגדרות"), el("button", { className: "link", onclick: dayScreen }, "חזרה")),
    el("form", { className: "card stack", onsubmit: (e) => { e.preventDefault(); const v = name.input.value.trim(); if (v) busy(b1, "שומר…", async () => {
      const { data, error } = await sb.from("members").update({ display_name: v }).eq("user_id", me).select("user_id");
      if (error || !data.length) { toast("השמירה נכשלה."); return; } self.display_name = v; toast("השם נשמר");
    }); } }, name.node, b1),
    el("form", { className: "card stack", onsubmit: (e) => { e.preventDefault(); busy(b2, "מחליף…", async () => {
      const { error } = await sb.auth.updateUser({ password: pass.input.value });
      if (error) { toast("ההחלפה נכשלה. נסה סיסמה אחרת, או צא והתחבר מחדש."); return; } pass.input.value = ""; toast("הסיסמה הוחלפה");
    }); } }, pass.node, el("p", { className: "muted" }, "לפחות 10 תווים."), b2),
    el("button", { className: "link danger", onclick: signOut }, "יציאה"));
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !me) return;
  const now = localDay();
  if (screen === "day") { if (day === today) day = now; dayScreen(); }
  today = now;
});

(async () => {
  const { url, key } = window.CONFIG || {};
  if (!/^https:\/\//.test(url || "") || !key || key.startsWith("PASTE")) { show(el("div", { className: "card stack" }, el("h2", {}, "חסרים פרטי חיבור"), el("p", {}, "ערוך את config.js והדבק את הכתובת והמפתח מ-Supabase."))); return; }
  if (key.startsWith("sb_secret")) { show(el("div", { className: "card stack" }, el("h2", {}, "זה המפתח הלא נכון"), el("p", {}, "ב-config.js הודבק מפתח סודי. מחק אותו ב-Supabase, צור חדש, והדבק כאן את ה-Publishable key."))); return; }
  try {
    sb = supabase.createClient(new URL(url).origin, key.trim());
    const { data } = await sb.auth.getSession();
    if (data.session) await start(data.session.user); else loginScreen();
  } catch (e) { console.error(e); show(el("div", { className: "card stack" }, el("p", {}, "לא הצלחנו לטעון את האתר. רענן את הדף."))); }
})();
