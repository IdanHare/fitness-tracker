import React, { useState, useEffect, useRef, useMemo, useId, useCallback, createContext, useContext } from "react";
import {
  LayoutDashboard, Dumbbell, UtensilsCrossed, BarChart3, Flame, Droplet, Droplets,
  Plus, Minus, X, Trash2, Check, Timer, Play, Pause, RotateCcw, ChevronLeft, ChevronRight,
  Target, Award, TrendingUp, TrendingDown, Settings, Coffee, Sun, Moon, Cookie, Scale,
  Sparkles, Calendar, Activity, Save, Gauge, User as UserIcon, Globe, LogIn, LogOut, Cloud, CloudOff, Loader2, Mail, Lock
} from "lucide-react";

/* =====================================================================================
   VITAL — Health, Calisthenics & Nutrition Tracker
   Self-contained single-file React component.
   - Styling is fully inline (no Tailwind dependency) so it looks identical everywhere.
   - Bilingual: Hebrew (default) + English, with RTL support and a language toggle.
   - Personal profile (goal + timeframe) auto-computes calories & macros.
   - Persistence: localStorage cache + optional Supabase account sync (full state).
===================================================================================== */

/* ------------------------------------ Theme tokens ----------------------------------- */
const C = {
  bg: "#020617",
  card: "rgba(255,255,255,0.035)",
  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.16)",
  text: "#e2e8f0",
  sub: "#94a3b8",
  faint: "#64748b",
  input: "rgba(255,255,255,0.04)",
  emerald: "#10b981",
  emerald2: "#34d399",
  purple: "#a855f7",
  purple2: "#c084fc",
  aqua: "#22d3ee",
  aqua2: "#67e8f9",
  amber: "#f59e0b",
  pink: "#f472b6",
  rose: "#fb7185",
  red: "#ef4444",
};

/* ------------------------------------ Helpers ---------------------------------------- */
const pad2 = (n) => String(n).padStart(2, "0");
const dateToKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayKey = () => dateToKey(new Date());
const keyToDate = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = keyToDate(k); d.setDate(d.getDate() + n); return dateToKey(d); };
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sum = (arr, f) => arr.reduce((a, x) => a + (f ? f(x) : x), 0);
const isToday = (k) => k === todayKey();
function num(v, fallback = 0) { const n = parseFloat(v); return Number.isFinite(n) ? n : fallback; }
const mmss = (s) => `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
const localeOf = (lang) => (lang === "he" ? "he-IL" : "en-US");
const fmtLong = (k, lang) => keyToDate(k).toLocaleDateString(localeOf(lang), { weekday: "short", month: "short", day: "numeric" });
const fmtShort = (k, lang) => keyToDate(k).toLocaleDateString(localeOf(lang), { month: "short", day: "numeric" });
const presetName = (p, lang) => (lang === "he" ? p.he : p.en);
const interp = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (_, k) => (p[k] != null ? p[k] : "{" + k + "}")) : s);

const emptyDay = () => ({ meals: { breakfast: [], lunch: [], dinner: [], snacks: [] }, water: 0, workouts: [], burned: 0 });

const storage = {
  get(key, fallback) {
    try { const v = window.localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  },
  set(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  },
};

function playAlarm() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [0, 0.22, 0.46].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.type = "sine";
      o.frequency.value = i === 2 ? 1244 : 880;
      g.gain.setValueAtTime(0.0001, now + t);
      g.gain.exponentialRampToValueAtTime(0.28, now + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.2);
      o.start(now + t); o.stop(now + t + 0.22);
    });
    setTimeout(() => { try { ctx.close(); } catch (e) {} }, 1200);
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([130, 60, 130, 60, 220]); } catch (e) {}
}

/* ===================================== Supabase ====================================== */
/* The anon (public) key is safe to ship in client code — that is its purpose.
   NEVER place the service_role / secret keys here. */
const SB_URL = "https://ubbtizfimfvlasehuwda.supabase.co";
const SB_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViYnRpemZpbWZ2bGFzZWh1d2RhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4NjQ0NDYsImV4cCI6MjA5NzQ0MDQ0Nn0.Ve4hFGzHgZSzgy4EByNVdKJrJVEinP23iDV_c2Yyfm0";
const SB_TABLE = "vital_state";

let _sbPromise = null;
async function getSupabase() {
  // In a bundler (Vite/Next): replace this dynamic import with
  //   import { createClient } from "@supabase/supabase-js";
  if (_sbPromise) return _sbPromise;
  _sbPromise = (async () => {
    try {
      const mod = await import(/* @vite-ignore */ "https://esm.sh/@supabase/supabase-js@2");
      return mod.createClient(SB_URL, SB_ANON, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    } catch (e) {
      return null; // offline / blocked → app stays local-only
    }
  })();
  return _sbPromise;
}

// Merge two app states so nothing is ever lost (union of days/entries; prefer the side with content).
function mergeState(local, remote) {
  if (!remote) return local;
  if (!local) return remote;
  const out = { ...local, ...remote };
  // daily: union by date key, keep whichever day has more logged content
  const score = (d) => d ? (sum(Object.values(d.meals || {}), (a) => a.length) + (d.workouts ? d.workouts.length : 0) + (d.water || 0) + (d.burned ? 1 : 0)) : -1;
  out.daily = {};
  const allDays = new Set([...Object.keys(local.daily || {}), ...Object.keys(remote.daily || {})]);
  allDays.forEach((k) => { const a = local.daily?.[k], b = remote.daily?.[k]; out.daily[k] = score(b) >= score(a) ? (b || a) : a; });
  // bodyweight: union by date, prefer remote value on conflict
  const bwMap = {};
  (local.bodyweight || []).forEach((e) => { bwMap[e.date] = e; });
  (remote.bodyweight || []).forEach((e) => { bwMap[e.date] = e; });
  out.bodyweight = Object.values(bwMap).sort((a, b) => (a.date < b.date ? -1 : 1));
  // frequent: union by id (remote first, then any local not present)
  const seen = new Set();
  const freq = [];
  [...(remote.frequent || []), ...(local.frequent || [])].forEach((f) => { if (!seen.has(f.id)) { seen.add(f.id); freq.push(f); } });
  out.frequent = freq.length ? freq : (local.frequent || remote.frequent);
  // targets / profile: prefer remote if present, else local
  out.targets = remote.targets || local.targets;
  out.profile = remote.profile || local.profile;
  out.lang = local.lang || remote.lang;
  return out;
}

/* ------------------------------------ i18n strings ----------------------------------- */
const STR = {
  he: {
    tagline: "מערכת בריאות",
    navHub: "ראשי", navTrain: "אימון", navFuel: "תזונה", navStats: "נתונים",
    headerDashboard: "סקירה כללית", headerWorkout: "כוח וקליסטניקס", headerNutrition: "יומן תזונה", headerAnalytics: "נתונים ורצפים",
    today: "היום", jumpToday: "חזרה להיום",
    calorieBudget: "מאזן קלוריות", remaining: "נותרו", overBy: "חריגה של", ofKcal: "מתוך {n} קק״ל",
    consumed: "נצרכו", burned: "נשרפו", left: "נותרו", over: "חריגה",
    activeBurn: "שריפה פעילה", auto: "אוטו", autoTip: "הערכה מהאימון של היום (~{n} קק״ל)",
    macroBreakdown: "פירוט מאקרו", hydration: "שתייה", glass: "כוס", litersOf: "{a} ל׳ מתוך {b} ל׳",
    protein: "חלבון", carbs: "פחמימה", fats: "שומן", abbrP: "ח", abbrC: "פ", abbrF: "ש",
    pctOfTarget: "{n}% מהיעד", overG: "+{n}גר׳ חריגה",
    mealBreakfast: "ארוחת בוקר", mealLunch: "ארוחת צהריים", mealDinner: "ארוחת ערב", mealSnacks: "נשנושים",
    restTimer: "טיימר מנוחה", restDone: "סיום מנוחה", resting: "במנוחה", ready: "מוכן",
    pause: "השהה", start: "התחל", restart: "התחל מחדש",
    addToMeal: "הוספה ל{meal}", addFoodSub: "בחר פריט שמור או הזן מאקרו ידני",
    quickLog: "מהיר", customEntry: "הזנה ידנית",
    noSavedFoods: "אין עדיין מאכלים שמורים. הוסף פריט ידני ושמור אותו לרשימה המהירה.",
    foodName: "שם המאכל", foodNamePh: "לדוגמה: פילה סלמון",
    caloriesKcal: "קלוריות (קק״ל)", proteinG: "חלבון (גרם)", carbsG: "פחמימה (גרם)", fatsG: "שומן (גרם)",
    saveToQuick: "שמור לרשימה המהירה",
    addExercise: "הוספת תרגיל", addExerciseSub: "בחר תרגיל מוכן או בנה תנועה משלך",
    presetsLabel: "תרגילים מוכנים", customMovement: "תנועה מותאמת", movementNamePh: "שם התנועה",
    repsSets: "חזרות וסטים", isometricHold: "אחזקה איזומטרית", addMovement: "הוסף תנועה",
    holdWord: "אחזקה", repsWord: "חזרות",
    catStrength: "כוח", catSkills: "מיומנויות", catConditioning: "סיבולת",
    todaysSession: "האימון של היום", exercise: "תרגיל", exercises: "תרגילים", totalSets: "סך סטים",
    isometric: "איזומטרי", holdSec: "אחזקה (שנ׳)", addedKg: "תוספת ק״ג", setWord: "סט",
    noMovements: "לא תועדו תנועות", noMovementsSub: "הוסף תרגיל כדי להתחיל לעקוב אחר סטים ואחזקות.",
    addFirstExercise: "הוסף תרגיל ראשון",
    dailySummary: "סיכום יומי", nothingLogged: "עדיין לא תועד דבר.",
    currentStreak: "רצף נוכחי", best: "שיא",
    workouts7d: "אימונים / 7 ימים", sets7d: "סטים / 7 ימים", avgKcal: "ממוצע קק״ל", avgWater: "ממוצע מים",
    consistency5w: "עקביות · 5 שבועות", less: "פחות", more: "יותר",
    latest: "אחרון", kgTotal: "ק״ג סה״כ", logWord: "תיעוד",
    noBodyweight: "אין עדיין רישומי משקל גוף. תעד את הראשון למטה.", workoutsN: "{n} אימונים",
    logBodyweight: "תיעוד משקל גוף", logBodyweightSub: "עקוב אחרי המגמה לאורך זמן",
    weightKg: "משקל (ק״ג)", weightPh: "לדוגמה: 74.5", dateLabel: "תאריך", saveEntry: "שמור רישום",
    profileTitle: "פרופיל ומטרות", profileSub: "הנתונים שלך קובעים את התזונה היומית אוטומטית",
    yourStats: "הנתונים שלך", male: "זכר", female: "נקבה",
    ageYr: "גיל (שנים)", heightCm: "גובה (ס״מ)", weightKgShort: "משקל (ק״ג)",
    activityLevel: "רמת פעילות", goalLabel: "מטרה", timeframe: "תוך כמה זמן?",
    recommended: "ההמלצה עבורך", useTargets: "השתמש ביעדים האלה",
    dailyTargets: "יעדים יומיים", targetsHint: "אפשר לכוונן כל ערך — לפי זה האפליקציה עוקבת.",
    caloriesLabel: "קלוריות", glassesLabel: "כוסות", glassSize: "גודל כוס", saveProfileBtn: "שמור פרופיל ויעדים",
    perWeek: "≈ {n} ק״ג בשבוע", deficitWord: "גירעון", surplusWord: "עודף", maintainWord: "שמירה",
    actSedentary: "יושבני", actLight: "קל", actModerate: "בינוני", actHigh: "גבוה", actAthlete: "ספורטאי",
    actSedentaryH: "עבודה משרדית, מעט תנועה", actLightH: "1–3 אימונים בשבוע", actModerateH: "3–5 אימונים בשבוע",
    actHighH: "6–7 אימונים בשבוע", actAthleteH: "אימון יומי קשה / פעמיים ביום",
    goalLose: "ירידה במשקל", goalAbs: "קוביות בטן", goalFlat: "בטן שטוחה",
    goalRecomp: "חיטוב ושמירה", goalMuscle: "עליית מסת שריר", goalMass: "מסה מקסימלית",
    goalLoseH: "שריפת שומן", goalAbsH: "אחוז שומן נמוך", goalFlatH: "חיטוב קל",
    goalRecompH: "שמירה על שריר", goalMuscleH: "עלייה רזה", goalMassH: "עודף אגרסיבי",
    tlGradual: "הדרגתי", tlSteady: "מתון", tlFast: "מהיר",
    tlGradualH: "≈ שנה", tlSteadyH: "≈ חצי שנה", tlFastH: "≈ 3 חודשים",
    streakLabel: "רצף", profileGoals: "פרופיל ומטרות", language: "שפה",
    kcalShort: "קק״ל", gShort: "גר׳", kgShort: "ק״ג", secShort: "שנ׳", minShort: "ד׳",
    account: "חשבון", signIn: "התחברות", signUp: "הרשמה", signOut: "התנתקות",
    email: "אימייל", password: "סיסמה", createAccount: "צור חשבון", haveAccount: "כבר יש לך חשבון? התחבר",
    noAccount: "אין לך חשבון? הירשם", syncedAs: "מסונכרן: {email}", localOnly: "מקומי בלבד", syncing: "מסנכרן…",
    synced: "נשמר בענן", authSub: "התחבר כדי לשמור את הנתונים שלך בענן ולגשת מכל מכשיר",
    cloudOffline: "סנכרון ענן לא זמין בתצוגה הזו — הנתונים נשמרים מקומית.",
    passwordHint: "לפחות 6 תווים", checkEmail: "נשלח אימייל אימות. אשר אותו ואז התחבר.",
    weeklyChange: "שינוי שבועי צפוי",
  },
  en: {
    tagline: "Health OS",
    navHub: "Hub", navTrain: "Train", navFuel: "Fuel", navStats: "Stats",
    headerDashboard: "Dashboard", headerWorkout: "Calisthenics & Strength", headerNutrition: "Nutrition Vault", headerAnalytics: "Analytics & Streaks",
    today: "Today", jumpToday: "Jump to today",
    calorieBudget: "Calorie Budget", remaining: "Remaining", overBy: "Over by", ofKcal: "of {n} kcal",
    consumed: "Consumed", burned: "Burned", left: "Left", over: "Over",
    activeBurn: "Active burn", auto: "Auto", autoTip: "Estimate from today's workout (~{n} kcal)",
    macroBreakdown: "Macro Breakdown", hydration: "Hydration", glass: "Glass", litersOf: "{a}L of {b}L",
    protein: "Protein", carbs: "Carbs", fats: "Fats", abbrP: "P", abbrC: "C", abbrF: "F",
    pctOfTarget: "{n}% of target", overG: "+{n}g over",
    mealBreakfast: "Breakfast", mealLunch: "Lunch", mealDinner: "Dinner", mealSnacks: "Snacks",
    restTimer: "Rest Timer", restDone: "Rest done", resting: "Resting", ready: "Ready",
    pause: "Pause", start: "Start", restart: "Restart",
    addToMeal: "Add to {meal}", addFoodSub: "Log a frequent item or enter custom macros",
    quickLog: "Quick log", customEntry: "Custom entry",
    noSavedFoods: "No saved foods yet. Add a custom entry and save it to quick log.",
    foodName: "Food name", foodNamePh: "e.g. Salmon fillet",
    caloriesKcal: "Calories (kcal)", proteinG: "Protein (g)", carbsG: "Carbs (g)", fatsG: "Fats (g)",
    saveToQuick: "Save to quick log",
    addExercise: "Add Exercise", addExerciseSub: "Pick a preset or build a custom movement",
    presetsLabel: "Presets", customMovement: "Custom movement", movementNamePh: "Movement name",
    repsSets: "Reps & Sets", isometricHold: "Isometric Hold", addMovement: "Add movement",
    holdWord: "Hold", repsWord: "Reps",
    catStrength: "Strength", catSkills: "Skills", catConditioning: "Conditioning",
    todaysSession: "Today's Session", exercise: "Exercise", exercises: "Exercises", totalSets: "Total sets",
    isometric: "Isometric", holdSec: "Hold (sec)", addedKg: "Added kg", setWord: "Set",
    noMovements: "No movements logged", noMovementsSub: "Add an exercise to start tracking sets and holds.",
    addFirstExercise: "Add first exercise",
    dailySummary: "Daily Summary", nothingLogged: "Nothing logged yet.",
    currentStreak: "Current streak", best: "Best",
    workouts7d: "Workouts / 7d", sets7d: "Sets / 7d", avgKcal: "Avg kcal", avgWater: "Avg water",
    consistency5w: "Consistency · 5 weeks", less: "Less", more: "More",
    latest: "Latest", kgTotal: "kg total", logWord: "Log",
    noBodyweight: "No bodyweight entries yet. Log your first below.", workoutsN: "{n} workouts",
    logBodyweight: "Log Bodyweight", logBodyweightSub: "Track the trend over time",
    weightKg: "Weight (kg)", weightPh: "e.g. 74.5", dateLabel: "Date", saveEntry: "Save entry",
    profileTitle: "Profile & Goals", profileSub: "Your stats set your daily nutrition automatically",
    yourStats: "Your Stats", male: "Male", female: "Female",
    ageYr: "Age (yr)", heightCm: "Height (cm)", weightKgShort: "Weight (kg)",
    activityLevel: "Activity level", goalLabel: "Goal", timeframe: "Timeframe",
    recommended: "Recommended for you", useTargets: "Use these targets",
    dailyTargets: "Daily Targets", targetsHint: "Fine-tune anything below — these are what the app tracks against.",
    caloriesLabel: "Calories", glassesLabel: "glasses", glassSize: "Glass size", saveProfileBtn: "Save profile & targets",
    perWeek: "≈ {n} kg / week", deficitWord: "deficit", surplusWord: "surplus", maintainWord: "maintenance",
    actSedentary: "Sedentary", actLight: "Light", actModerate: "Moderate", actHigh: "High", actAthlete: "Athlete",
    actSedentaryH: "Desk job, little movement", actLightH: "1–3 sessions / week", actModerateH: "3–5 sessions / week",
    actHighH: "6–7 sessions / week", actAthleteH: "Hard daily / 2× a day",
    goalLose: "Lose weight", goalAbs: "Six-pack abs", goalFlat: "Flat stomach",
    goalRecomp: "Tone & maintain", goalMuscle: "Build muscle", goalMass: "Max mass",
    goalLoseH: "Burn fat", goalAbsH: "Get lean", goalFlatH: "Light cut",
    goalRecompH: "Recomposition", goalMuscleH: "Lean gain", goalMassH: "Aggressive surplus",
    tlGradual: "Gradual", tlSteady: "Steady", tlFast: "Fast",
    tlGradualH: "≈ 1 year", tlSteadyH: "≈ 6 months", tlFastH: "≈ 3 months",
    streakLabel: "Streak", profileGoals: "Profile & Goals", language: "Language",
    kcalShort: "kcal", gShort: "g", kgShort: "kg", secShort: "s", minShort: "m",
    account: "Account", signIn: "Sign in", signUp: "Sign up", signOut: "Sign out",
    email: "Email", password: "Password", createAccount: "Create account", haveAccount: "Have an account? Sign in",
    noAccount: "No account? Sign up", syncedAs: "Synced: {email}", localOnly: "Local only", syncing: "Syncing…",
    synced: "Saved to cloud", authSub: "Sign in to save your data to the cloud and access it from any device",
    cloudOffline: "Cloud sync isn't available in this view — data is saved locally.",
    passwordHint: "At least 6 characters", checkEmail: "Confirmation email sent. Confirm it, then sign in.",
    weeklyChange: "Expected weekly change",
  },
};

const AppCtx = createContext({ lang: "he", dir: "rtl", isDesktop: true, t: (k) => k, setLang: () => {} });
const useApp = () => useContext(AppCtx);

/* ------------------------------------ Data defaults ---------------------------------- */
const DEFAULT_TARGETS = { calories: 2400, protein: 180, carbs: 240, fats: 70, water: 8, glassMl: 250 };

const DEFAULT_FREQUENT = (lang) => {
  const he = lang === "he";
  return [
    { id: "f1", name: he ? "חזה עוף · 150 גר׳" : "Chicken Breast · 150g", calories: 248, protein: 46, carbs: 0, fats: 5 },
    { id: "f2", name: he ? "אורז לבן · כוס" : "White Rice · 1 cup", calories: 205, protein: 4, carbs: 45, fats: 0 },
    { id: "f3", name: he ? "ביצים שלמות · 2" : "Whole Eggs · 2", calories: 156, protein: 13, carbs: 1, fats: 11 },
    { id: "f4", name: he ? "בננה" : "Banana", calories: 105, protein: 1, carbs: 27, fats: 0 },
    { id: "f5", name: he ? "יוגורט יווני · 170 גר׳" : "Greek Yogurt · 170g", calories: 100, protein: 17, carbs: 6, fats: 0 },
    { id: "f6", name: he ? "סקופ חלבון" : "Whey Scoop", calories: 120, protein: 24, carbs: 3, fats: 1 },
    { id: "f7", name: he ? "שיבולת שועל · 50 גר׳" : "Oats · 50g", calories: 190, protein: 7, carbs: 33, fats: 3 },
    { id: "f8", name: he ? "שקדים · 28 גר׳" : "Almonds · 28g", calories: 164, protein: 6, carbs: 6, fats: 14 },
  ];
};

const MACRO_STYLE = {
  protein: { color: C.purple, glow: "rgba(168,85,247,0.45)" },
  carbs:   { color: C.amber,  glow: "rgba(245,158,11,0.45)" },
  fats:    { color: C.pink,   glow: "rgba(244,114,182,0.45)" },
};

const MEAL_KEYS = ["breakfast", "lunch", "dinner", "snacks"];
const MEAL_META = {
  breakfast: { Icon: Coffee, color: C.amber },
  lunch:     { Icon: Sun,    color: C.emerald2 },
  dinner:    { Icon: Moon,   color: C.purple2 },
  snacks:    { Icon: Cookie, color: C.aqua2 },
};
const MEAL_STR = { breakfast: "mealBreakfast", lunch: "mealLunch", dinner: "mealDinner", snacks: "mealSnacks" };

const CATEGORY_KEYS = ["Strength", "Skills", "Conditioning"];
const CATEGORY_META = {
  Strength:     { Icon: Dumbbell, color: C.emerald },
  Skills:       { Icon: Sparkles, color: C.purple },
  Conditioning: { Icon: Flame,    color: C.amber },
};
const CAT_STR = { Strength: "catStrength", Skills: "catSkills", Conditioning: "catConditioning" };

const WORKOUT_PRESETS = {
  Strength: [
    { en: "Weighted Pull-ups", he: "מתח עם משקל", type: "reps" },
    { en: "Weighted Dips", he: "מקבילים עם משקל", type: "reps" },
    { en: "Pistol Squats", he: "סקוואט פיסטול", type: "reps" },
    { en: "Archer Push-ups", he: "שכיבות סמיכה קשת", type: "reps" },
    { en: "Muscle-ups", he: "מאסל-אפ", type: "reps" },
    { en: "Nordic Curls", he: "כפיפות נורדיות", type: "reps" },
  ],
  Skills: [
    { en: "Handstand Hold", he: "עמידת ידיים", type: "hold" },
    { en: "L-Sit", he: "ישיבת L", type: "hold" },
    { en: "Planche Lean", he: "נטיית פלאנש", type: "hold" },
    { en: "Tuck Front Lever", he: "פרונט-לבר מכונס", type: "hold" },
    { en: "Tuck Planche", he: "פלאנש מכונס", type: "hold" },
    { en: "Back Lever", he: "בק-לבר", type: "hold" },
  ],
  Conditioning: [
    { en: "Burpees", he: "ברפיז", type: "reps" },
    { en: "Mountain Climbers", he: "מטפסי הרים", type: "reps" },
    { en: "Hollow Body Hold", he: "אחזקת גוף חלול", type: "hold" },
    { en: "Jump Squats", he: "קפיצות סקוואט", type: "reps" },
    { en: "Plank", he: "פלאנק", type: "hold" },
    { en: "Dead Hang", he: "תלייה", type: "hold" },
  ],
};

/* Profile → auto targets */
const ACTIVITY = { sedentary: { mult: 1.2 }, light: { mult: 1.375 }, moderate: { mult: 1.55 }, high: { mult: 1.725 }, athlete: { mult: 1.9 } };
const ACT_STR = { sedentary: "actSedentary", light: "actLight", moderate: "actModerate", high: "actHigh", athlete: "actAthlete" };
const ACT_HINT = { sedentary: "actSedentaryH", light: "actLightH", moderate: "actModerateH", high: "actHighH", athlete: "actAthleteH" };

const GOALS = {
  lose:   { dir: -1, protein: 2.2, basePct: 0.18 },
  abs:    { dir: -1, protein: 2.4, basePct: 0.20 },
  flat:   { dir: -1, protein: 2.0, basePct: 0.12 },
  recomp: { dir:  0, protein: 2.2, basePct: 0.00 },
  muscle: { dir:  1, protein: 2.0, basePct: 0.10 },
  mass:   { dir:  1, protein: 1.8, basePct: 0.15 },
};
const GOAL_KEYS = ["lose", "abs", "flat", "recomp", "muscle", "mass"];
const GOAL_STR = { lose: "goalLose", abs: "goalAbs", flat: "goalFlat", recomp: "goalRecomp", muscle: "goalMuscle", mass: "goalMass" };
const GOAL_HINT = { lose: "goalLoseH", abs: "goalAbsH", flat: "goalFlatH", recomp: "goalRecompH", muscle: "goalMuscleH", mass: "goalMassH" };

const TIMELINES = { gradual: { intensity: 0.6 }, steady: { intensity: 1.0 }, fast: { intensity: 1.5 } };
const TL_KEYS = ["gradual", "steady", "fast"];
const TL_STR = { gradual: "tlGradual", steady: "tlSteady", fast: "tlFast" };
const TL_HINT = { gradual: "tlGradualH", steady: "tlSteadyH", fast: "tlFastH" };

const DEFAULT_PROFILE = { sex: "male", age: 25, height: 178, weight: 75, activity: "moderate", goal: "recomp", timeline: "steady" };

function computeTargets(p, glassMl = 250) {
  const w = Math.max(0, num(p.weight)), h = Math.max(0, num(p.height)), a = Math.max(0, num(p.age));
  const female = p.sex === "female";
  const bmr = female ? (10 * w + 6.25 * h - 5 * a - 161) : (10 * w + 6.25 * h - 5 * a + 5);
  const act = ACTIVITY[p.activity] || ACTIVITY.moderate;
  const goal = GOALS[p.goal] || GOALS.recomp;
  const tl = TIMELINES[p.timeline] || TIMELINES.steady;
  const tdee = Math.max(0, bmr) * act.mult;
  let pct = goal.basePct * tl.intensity;
  if (goal.dir < 0) pct = Math.min(pct, 0.28);
  if (goal.dir > 0) pct = Math.min(pct, 0.20);
  let calories = tdee * (1 + goal.dir * pct);
  const floor = Math.max(bmr * 1.05, female ? 1200 : 1500);
  if (goal.dir < 0) calories = Math.max(calories, floor);
  calories = Math.round(calories / 10) * 10;
  const protein = Math.round(w * goal.protein);
  const fats = Math.max(Math.round((calories * 0.25) / 9), Math.round(w * 0.6));
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fats * 9) / 4));
  const water = Math.max(6, Math.round((w * 33) / (glassMl || 250)));
  const perWeek = +(((calories - tdee) * 7) / 7700).toFixed(2);
  const deltaPct = Math.round(((calories - tdee) / Math.max(1, tdee)) * 100);
  return { bmr: Math.round(Math.max(0, bmr)), tdee: Math.round(tdee), calories, protein, carbs, fats, water, perWeek, deltaPct, dir: goal.dir };
}

function estimateBurn(workouts, weightKg) {
  const w = weightKg || 75;
  let reps = 0, holdSec = 0;
  (workouts || []).forEach((ex) => (ex.sets || []).forEach((s) => { if (ex.type === "hold") holdSec += num(s.time); else reps += num(s.reps); }));
  const perSec = (8 * 3.5 * w / 200) / 60;
  return Math.round((holdSec * perSec + reps * 3 * perSec) / 5) * 5;
}

/* ------------------------------------ Global CSS ------------------------------------- */
const GLOBAL_CSS = `
  html,body{margin:0;background:#020617;}
  #root{max-width:none !important;width:100% !important;margin:0 !important;padding:0 !important;text-align:start !important;}
  .vital-root *{box-sizing:border-box;}
  .vital-root button{font-family:inherit;}
  .press{transition:transform .12s ease, filter .15s ease;-webkit-tap-highlight-color:transparent;cursor:pointer;border:none;background:none;}
  .press:hover{filter:brightness(1.1);}
  .press:active{transform:scale(0.96);}
  @keyframes vfade{from{opacity:0}to{opacity:1}}
  @keyframes vsheet{from{opacity:0;transform:translateY(24px) scale(0.98)}to{opacity:1;transform:none}}
  @keyframes vfadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
  .vfade-up{animation:vfadeUp .45s cubic-bezier(0.34,1.2,0.4,1) both;}
  @keyframes vwave{from{transform:translateX(0)}to{transform:translateX(-50%)}}
  @keyframes vflash{0%,100%{box-shadow:0 0 0 rgba(16,185,129,0)}50%{box-shadow:0 0 34px rgba(16,185,129,0.55)}}
  @keyframes vspin{to{transform:rotate(360deg)}}
  .vital-scroll::-webkit-scrollbar{width:8px;height:8px}
  .vital-scroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.12);border-radius:8px}
  .vital-scroll::-webkit-scrollbar-track{background:transparent}
  .vital-root input[type=number]::-webkit-inner-spin-button,.vital-root input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
  .vital-root input[type=number]{-moz-appearance:textfield}
  .vital-root input[type=date]::-webkit-calendar-picker-indicator{filter:invert(0.7)}
  .vital-root input::placeholder{color:#475569}
`;

/* ----------------------------------- Primitives -------------------------------------- */
function Card({ children, style, pad = 20, onClick }) {
  return (
    <div onClick={onClick} style={{
      position: "relative", borderRadius: 24, padding: pad, background: C.card,
      border: `1px solid ${C.border}`, backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)",
      boxShadow: "0 1px 0 rgba(255,255,255,0.05) inset, 0 20px 40px -28px rgba(0,0,0,0.9)", ...style,
    }}>{children}</div>
  );
}

function Ring({ size = 200, stroke = 16, progress = 0, from, to, track = "rgba(255,255,255,0.07)", children, dim = false }) {
  const raw = useId();
  const gid = "g" + raw.replace(/[^a-zA-Z0-9]/g, "");
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamp(progress, 0, 1));
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)", display: "block" }}>
        <defs>
          <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={from} /><stop offset="100%" stopColor={to} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={`url(#${gid})`} strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.34,1.2,0.4,1)", filter: dim ? "none" : `drop-shadow(0 0 7px ${from})`, opacity: dim ? 0.85 : 1 }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>{children}</div>
    </div>
  );
}

const L = { uppercase: { textTransform: "uppercase", letterSpacing: "0.06em" } };

function SectionTitle({ icon: Icon, color, children, right }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: 11, background: `${color}1f`, border: `1px solid ${color}44`, color }}>
          <Icon size={17} />
        </span>
        <h2 style={{ fontSize: 16, fontWeight: 800, letterSpacing: "-0.01em", color: C.text, margin: 0 }}>{children}</h2>
      </div>
      {right}
    </div>
  );
}

function Field({ label, children, hint }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 500, ...L.uppercase, color: C.faint }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize: 11, color: C.faint }}>{hint}</span>}
    </label>
  );
}

function TextInput({ value, onChange, placeholder, type = "text", accent = C.emerald, inputMode, autoComplete }) {
  const [focus, setFocus] = useState(false);
  return (
    <input type={type} value={value} placeholder={placeholder} inputMode={inputMode} autoComplete={autoComplete}
      onChange={(e) => onChange(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={{ width: "100%", borderRadius: 12, padding: "10px 14px", fontSize: 14, outline: "none", fontVariantNumeric: "tabular-nums",
        background: C.input, border: `1px solid ${focus ? accent : C.border}`, color: C.text,
        boxShadow: focus ? `0 0 0 3px ${accent}22` : "none", transition: "border-color .15s, box-shadow .15s" }} />
  );
}

function Stepper({ value, onChange, step = 1, min = 0, max = 9999, suffix = "", color = C.emerald, width = 64 }) {
  const btn = { width: 34, height: 34, display: "grid", placeItems: "center", borderRadius: 12, background: C.input, border: `1px solid ${C.border}`, color: C.text };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <button className="press" style={btn} onClick={() => onChange(clamp(value - step, min, max))} aria-label="-"><Minus size={15} /></button>
      <div style={{ display: "grid", placeItems: "center", minWidth: width, height: 34, color, fontSize: 15, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{value}{suffix}</div>
      <button className="press" style={{ ...btn, color }} onClick={() => onChange(clamp(value + step, min, max))} aria-label="+"><Plus size={15} /></button>
    </div>
  );
}

function Chip({ active, onClick, color = C.emerald, children, hint }) {
  return (
    <button onClick={onClick} className="press" style={{
      display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, borderRadius: 12, padding: "10px 12px", textAlign: "start", flex: 1, minWidth: 0,
      background: active ? `${color}1f` : C.input, border: `1px solid ${active ? color : C.border}`, boxShadow: active ? `0 0 0 3px ${color}1a` : "none",
      transition: "border-color .15s, box-shadow .15s, background .15s",
    }}>
      <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.15, color: active ? color : C.text }}>{children}</span>
      {hint && <span style={{ fontSize: 10, lineHeight: 1.15, color: C.faint }}>{hint}</span>}
    </button>
  );
}

function BurnEditor({ value, onChange, estimate, color = C.amber }) {
  const { t } = useApp();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = (v) => { const n = clamp(Math.round(num(v)), 0, 5000); onChange(n); setDraft(String(n)); };
  const btn = { width: 32, height: 34, display: "grid", placeItems: "center", borderRadius: 11, background: C.input, border: `1px solid ${C.border}`, color: C.text };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <button className="press" style={btn} onClick={() => commit(value - 10)} aria-label="-"><Minus size={14} /></button>
      <input type="number" inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        style={{ width: 70, height: 34, borderRadius: 12, textAlign: "center", fontVariantNumeric: "tabular-nums", fontWeight: 700, outline: "none", background: C.input, border: `1px solid ${C.border}`, color, fontSize: 15 }} />
      <button className="press" style={{ ...btn, color }} onClick={() => commit(value + 10)} aria-label="+"><Plus size={14} /></button>
      {estimate != null && estimate > 0 && (
        <button className="press" onClick={() => commit(estimate)} title={t("autoTip", { n: estimate })}
          style={{ display: "flex", alignItems: "center", gap: 4, borderRadius: 12, padding: "0 10px", height: 34, fontSize: 12, fontWeight: 600, color, background: `${color}1f`, border: `1px solid ${color}55` }}>
          <Sparkles size={13} /> {t("auto")}
        </button>
      )}
    </div>
  );
}

function MacroBar({ mkey, value, target }) {
  const { t } = useApp();
  const m = MACRO_STYLE[mkey];
  const letter = mkey === "protein" ? t("abbrP") : mkey === "carbs" ? t("abbrC") : t("abbrF");
  const pct = target > 0 ? clamp(value / target, 0, 1) : 0;
  const over = value > target && target > 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ display: "grid", placeItems: "center", width: 22, height: 22, borderRadius: 8, fontSize: 11, fontWeight: 700, color: m.color, background: `${m.color}22`, border: `1px solid ${m.color}55` }}>{letter}</span>
          <span style={{ fontSize: 14, fontWeight: 500, color: C.sub }}>{t(mkey)}</span>
        </div>
        <div style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: C.text }}>
          {Math.round(value)}<span style={{ color: C.faint }}> / {target}{t("gShort")}</span>
        </div>
      </div>
      <div style={{ position: "relative", height: 10, borderRadius: 999, overflow: "hidden", background: "rgba(255,255,255,0.06)" }}>
        <div style={{ position: "absolute", top: 0, bottom: 0, insetInlineStart: 0, width: `${pct * 100}%`, borderRadius: 999, background: `linear-gradient(90deg, ${m.color}, ${m.color}cc)`, boxShadow: `0 0 12px ${m.glow}`, transition: "width 0.8s cubic-bezier(0.34,1.2,0.4,1)" }} />
      </div>
      <div style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", color: over ? m.color : C.faint }}>
        {over ? t("overG", { n: Math.round(value - target) }) : t("pctOfTarget", { n: Math.round(pct * 100) })}
      </div>
    </div>
  );
}

function Modal({ title, subtitle, onClose, children, maxW = 520 }) {
  const { isDesktop } = useApp();
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: isDesktop ? "center" : "flex-end", justifyContent: "center", padding: isDesktop ? 16 : 0, background: "rgba(2,6,23,0.72)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", animation: "vfade .2s ease" }}>
      <div onClick={(e) => e.stopPropagation()} className="vital-scroll" style={{
        width: "100%", maxWidth: maxW, maxHeight: "92vh", overflow: "hidden", display: "flex", flexDirection: "column",
        borderRadius: isDesktop ? 24 : "24px 24px 0 0", background: "linear-gradient(180deg, #0c1424, #070d18)", border: `1px solid ${C.borderStrong}`,
        boxShadow: "0 30px 80px -20px rgba(0,0,0,0.95)", animation: "vsheet .28s cubic-bezier(0.34,1.2,0.4,1)",
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", padding: "20px 20px 16px", borderBottom: `1px solid ${C.border}` }}>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em", color: C.text, margin: 0 }}>{title}</h3>
            {subtitle && <p style={{ fontSize: 12, marginTop: 2, color: C.faint, margin: "2px 0 0" }}>{subtitle}</p>}
          </div>
          <button className="press" onClick={onClose} style={{ display: "grid", placeItems: "center", width: 36, height: 36, borderRadius: 11, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}><X size={18} /></button>
        </div>
        <div className="vital-scroll" style={{ padding: 20, overflowY: "auto" }}>{children}</div>
      </div>
    </div>
  );
}

function LangToggle({ full }) {
  const { lang, setLang, t } = useApp();
  if (full) {
    return (
      <button className="press" onClick={() => setLang(lang === "he" ? "en" : "he")}
        style={{ display: "flex", alignItems: "center", gap: 12, borderRadius: 12, padding: "12px 14px", fontSize: 14, fontWeight: 600, color: C.sub, border: `1px solid ${C.border}`, background: C.input, width: "100%" }}>
        <Globe size={19} /> {t("language")}
        <span style={{ marginInlineStart: "auto", fontSize: 12, fontWeight: 700, color: C.aqua2 }}>{lang === "he" ? "EN" : "עב"}</span>
      </button>
    );
  }
  return (
    <button className="press" onClick={() => setLang(lang === "he" ? "en" : "he")} aria-label="language"
      style={{ display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: 12, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}>
      <span style={{ fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{lang === "he" ? "EN" : "עב"}</span>
    </button>
  );
}

function WaterColumn({ pct }) {
  const h = clamp(pct, 0, 1) * 100;
  return (
    <div style={{ position: "relative", width: "100%", height: 168, borderRadius: 22, overflow: "hidden", background: "rgba(34,211,238,0.05)", border: `1px solid ${C.border}` }}>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${h}%`, background: "linear-gradient(180deg, rgba(34,211,238,0.78), rgba(34,211,238,0.42))", transition: "height 0.8s cubic-bezier(0.34,1.2,0.4,1)" }}>
        <div style={{ position: "absolute", top: -11, left: 0, width: "200%", height: 16, animation: "vwave 3.6s linear infinite" }}>
          <svg width="100%" height="16" viewBox="0 0 1200 16" preserveAspectRatio="none" style={{ display: "block" }}>
            <path d="M0 8 Q150 0 300 8 T600 8 T900 8 T1200 8 V16 H0 Z" fill="rgba(103,232,249,0.9)" />
          </svg>
        </div>
        <div style={{ position: "absolute", top: -10, left: 0, width: "200%", height: 16, animation: "vwave 5s linear infinite reverse", opacity: 0.5 }}>
          <svg width="100%" height="16" viewBox="0 0 1200 16" preserveAspectRatio="none" style={{ display: "block" }}>
            <path d="M0 8 Q150 0 300 8 T600 8 T900 8 T1200 8 V16 H0 Z" fill="rgba(34,211,238,0.7)" />
          </svg>
        </div>
      </div>
    </div>
  );
}

/* ================================== Rest Timer ====================================== */
function RestTimer() {
  const { t } = useApp();
  const [duration, setDuration] = useState(90);
  const [remaining, setRemaining] = useState(90);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!running) return;
    ref.current = setInterval(() => {
      setRemaining((prev) => { if (prev <= 1) { clearInterval(ref.current); setRunning(false); setDone(true); playAlarm(); return 0; } return prev - 1; });
    }, 1000);
    return () => clearInterval(ref.current);
  }, [running]);
  const presets = [45, 60, 90, 120, 180];
  const setPreset = (s) => { setRunning(false); setDuration(s); setRemaining(s); setDone(false); };
  const toggle = () => { if (running) { setRunning(false); return; } if (remaining === 0) setRemaining(duration); setDone(false); setRunning(true); };
  const reset = () => { setRunning(false); setRemaining(duration); setDone(false); };
  const pct = duration > 0 ? remaining / duration : 0;
  return (
    <Card style={done ? { borderColor: `${C.emerald}88`, animation: "vflash 0.9s ease 2" } : undefined}>
      <SectionTitle icon={Timer} color={C.aqua}>{t("restTimer")}</SectionTitle>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20 }}>
        <div style={{ flexShrink: 0 }}>
          <Ring size={150} stroke={12} progress={pct} from={done ? C.emerald : C.aqua} to={done ? C.emerald2 : C.aqua2} dim={!running && !done}>
            <span style={{ fontSize: 30, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: C.text }}>{mmss(remaining)}</span>
            <span style={{ fontSize: 11, ...L.uppercase, letterSpacing: "0.12em", marginTop: 2, color: done ? C.emerald2 : C.faint }}>{done ? t("restDone") : running ? t("resting") : t("ready")}</span>
          </Ring>
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
            {presets.map((s) => {
              const active = duration === s;
              return (
                <button key={s} className="press" onClick={() => setPreset(s)} style={{ borderRadius: 12, padding: "8px 12px", fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums", background: active ? `${C.aqua}22` : C.input, border: `1px solid ${active ? C.aqua : C.border}`, color: active ? C.aqua2 : C.sub }}>
                  {s < 60 ? `${s}${t("secShort")}` : `${s / 60}${t("minShort")}`}
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button className="press" onClick={toggle} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, padding: "12px", fontSize: 14, fontWeight: 700, background: running ? `${C.amber}22` : `linear-gradient(135deg, ${C.aqua}, ${C.aqua2})`, border: running ? `1px solid ${C.amber}` : "none", color: running ? C.amber : "#04181c", boxShadow: running ? "none" : `0 8px 22px -8px ${C.aqua}` }}>
              {running ? <><Pause size={17} /> {t("pause")}</> : <><Play size={17} /> {remaining === 0 ? t("restart") : t("start")}</>}
            </button>
            <button className="press" onClick={reset} style={{ display: "grid", placeItems: "center", width: 48, height: 48, borderRadius: 12, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}><RotateCcw size={18} /></button>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ============================== Add / Edit modals =================================== */
function Tabs({ options, value, onChange, accent = C.emerald }) {
  return (
    <div style={{ display: "flex", gap: 4, padding: 4, borderRadius: 12, background: C.input, border: `1px solid ${C.border}` }}>
      {options.map(([k, l]) => (
        <button key={k} onClick={() => onChange(k)} style={{ flex: 1, borderRadius: 9, padding: "8px 0", fontSize: 14, fontWeight: 600, cursor: "pointer", border: "none", background: value === k ? accent : "transparent", color: value === k ? "#04140d" : C.sub, transition: "all .15s" }}>{l}</button>
      ))}
    </div>
  );
}

function AddFoodModal({ meal, frequent, onClose, onAdd, onSaveFrequent, onRemoveFrequent }) {
  const { t } = useApp();
  const [tab, setTab] = useState("quick");
  const [form, setForm] = useState({ name: "", calories: "", protein: "", carbs: "", fats: "" });
  const [saveFreq, setSaveFreq] = useState(false);
  const mealName = t(MEAL_STR[meal]);
  const submit = () => {
    if (!form.name.trim()) return;
    const food = { name: form.name.trim(), calories: Math.round(num(form.calories)), protein: Math.round(num(form.protein)), carbs: Math.round(num(form.carbs)), fats: Math.round(num(form.fats)) };
    onAdd(meal, food); if (saveFreq) onSaveFrequent(food); onClose();
  };
  return (
    <Modal title={t("addToMeal", { meal: mealName })} subtitle={t("addFoodSub")} onClose={onClose}>
      <div style={{ marginBottom: 16 }}><Tabs value={tab} onChange={setTab} options={[["quick", t("quickLog")], ["custom", t("customEntry")]]} /></div>
      {tab === "quick" ? (
        <div className="vital-scroll" style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: "52vh", overflowY: "auto", paddingInlineEnd: 4 }}>
          {frequent.length === 0 && <div style={{ textAlign: "center", padding: "32px 0", fontSize: 14, color: C.faint }}>{t("noSavedFoods")}</div>}
          {frequent.map((f) => (
            <div key={f.id} className="press" style={{ display: "flex", alignItems: "center", gap: 12, borderRadius: 12, padding: 12, background: C.input, border: `1px solid ${C.border}` }} onClick={() => { onAdd(meal, { ...f }); onClose(); }}>
              <span style={{ display: "grid", placeItems: "center", width: 38, height: 38, borderRadius: 10, flexShrink: 0, background: `${C.emerald}1f`, color: C.emerald2 }}><Plus size={18} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.name}</div>
                <div style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", color: C.faint }}>{f.calories} {t("kcalShort")} · {t("abbrP")} {f.protein} · {t("abbrC")} {f.carbs} · {t("abbrF")} {f.fats}</div>
              </div>
              <button className="press" onClick={(e) => { e.stopPropagation(); onRemoveFrequent(f.id); }} style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: 10, flexShrink: 0, color: C.faint }} aria-label="x"><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Field label={t("foodName")}><TextInput value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder={t("foodNamePh")} /></Field>
          <Field label={t("caloriesKcal")}><TextInput type="number" inputMode="numeric" value={form.calories} onChange={(v) => setForm({ ...form, calories: v })} placeholder="0" /></Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <Field label={t("proteinG")}><TextInput type="number" inputMode="numeric" accent={C.purple} value={form.protein} onChange={(v) => setForm({ ...form, protein: v })} placeholder="0" /></Field>
            <Field label={t("carbsG")}><TextInput type="number" inputMode="numeric" accent={C.amber} value={form.carbs} onChange={(v) => setForm({ ...form, carbs: v })} placeholder="0" /></Field>
            <Field label={t("fatsG")}><TextInput type="number" inputMode="numeric" accent={C.pink} value={form.fats} onChange={(v) => setForm({ ...form, fats: v })} placeholder="0" /></Field>
          </div>
          <button onClick={() => setSaveFreq(!saveFreq)} style={{ display: "flex", alignItems: "center", gap: 10, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
            <span style={{ display: "grid", placeItems: "center", width: 22, height: 22, borderRadius: 6, background: saveFreq ? C.emerald : C.input, border: `1px solid ${saveFreq ? C.emerald : C.border}`, color: "#04140d" }}>{saveFreq && <Check size={15} />}</span>
            <span style={{ fontSize: 14, color: C.sub }}>{t("saveToQuick")}</span>
          </button>
          <button className="press" onClick={submit} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, padding: "12px", fontSize: 14, fontWeight: 700, background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d", boxShadow: `0 8px 22px -8px ${C.emerald}` }}><Plus size={17} /> {t("addToMeal", { meal: mealName })}</button>
        </div>
      )}
    </Modal>
  );
}

function AddExerciseModal({ onClose, onAdd }) {
  const { t, lang } = useApp();
  const [cat, setCat] = useState("Strength");
  const [name, setName] = useState("");
  const [type, setType] = useState("reps");
  const accent = CATEGORY_META[cat].color;
  const pick = (p) => { onAdd({ name: presetName(p, lang), category: cat, type: p.type }); onClose(); };
  const submitCustom = () => { if (!name.trim()) return; onAdd({ name: name.trim(), category: cat, type }); onClose(); };
  return (
    <Modal title={t("addExercise")} subtitle={t("addExerciseSub")} onClose={onClose}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 20 }}>
        {CATEGORY_KEYS.map((k) => {
          const m = CATEGORY_META[k]; const active = cat === k; const Icon = m.Icon;
          return (
            <button key={k} className="press" onClick={() => setCat(k)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, borderRadius: 16, padding: "12px 0", background: active ? `${m.color}1f` : C.input, border: `1px solid ${active ? m.color : C.border}`, color: active ? m.color : C.sub, transition: "all .15s" }}>
              <Icon size={20} /><span style={{ fontSize: 11, fontWeight: 600 }}>{t(CAT_STR[k])}</span>
            </button>
          );
        })}
      </div>
      <div style={{ fontSize: 12, fontWeight: 500, ...L.uppercase, marginBottom: 8, color: C.faint }}>{t("presetsLabel")}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 20 }}>
        {WORKOUT_PRESETS[cat].map((p) => (
          <button key={p.en} className="press" onClick={() => pick(p)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, borderRadius: 12, padding: "10px 12px", textAlign: "start", background: C.input, border: `1px solid ${C.border}` }}>
            <span style={{ fontSize: 14, fontWeight: 500, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{presetName(p, lang)}</span>
            <span style={{ fontSize: 10, fontWeight: 700, ...L.uppercase, flexShrink: 0, padding: "2px 6px", borderRadius: 5, color: p.type === "hold" ? C.aqua2 : accent, background: p.type === "hold" ? `${C.aqua}1a` : `${accent}1a` }}>{p.type === "hold" ? t("holdWord") : t("repsWord")}</span>
          </button>
        ))}
      </div>
      <div style={{ fontSize: 12, fontWeight: 500, ...L.uppercase, marginBottom: 8, color: C.faint }}>{t("customMovement")}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <TextInput value={name} onChange={setName} placeholder={t("movementNamePh")} accent={accent} />
        <Tabs value={type} onChange={setType} accent={accent} options={[["reps", t("repsSets")], ["hold", t("isometricHold")]]} />
        <button className="press" onClick={submitCustom} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, padding: "12px", fontSize: 14, fontWeight: 700, background: `linear-gradient(135deg, ${accent}, ${accent}bb)`, color: "#04140d" }}><Plus size={17} /> {t("addMovement")}</button>
      </div>
    </Modal>
  );
}

/* ============================== Profile / Bodyweight / Auth ========================== */
function ProfileModal({ profile, targets, onClose, onSave }) {
  const { t } = useApp();
  const [p, setP] = useState({ ...DEFAULT_PROFILE, ...profile });
  const [tg, setTg] = useState({ ...targets });
  const setPk = (k) => (v) => setP({ ...p, [k]: v });
  const setTk = (k) => (v) => setTg({ ...tg, [k]: Math.max(0, Math.round(num(v))) });
  const rec = computeTargets(p, tg.glassMl);
  const applyRec = () => setTg({ ...tg, calories: rec.calories, protein: rec.protein, carbs: rec.carbs, fats: rec.fats, water: rec.water });
  const rateWord = rec.dir < 0 ? t("deficitWord") : rec.dir > 0 ? t("surplusWord") : t("maintainWord");
  const lbl = { fontSize: 12, fontWeight: 500, ...L.uppercase, marginTop: 16, marginBottom: 8, color: C.faint };
  const targetRows = [
    ["calories", t("caloriesLabel"), t("kcalShort"), C.emerald],
    ["protein", t("protein"), t("gShort"), C.purple],
    ["carbs", t("carbs"), t("gShort"), C.amber],
    ["fats", t("fats"), t("gShort"), C.pink],
    ["water", t("hydration"), t("glassesLabel"), C.aqua],
    ["glassMl", t("glassSize"), "ml", C.aqua],
  ];
  return (
    <Modal title={t("profileTitle")} subtitle={t("profileSub")} onClose={onClose} maxW={560}>
      <div style={{ marginBottom: 16 }}><LangToggle full /></div>
      <SectionTitle icon={UserIcon} color={C.emerald}>{t("yourStats")}</SectionTitle>
      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
        <Chip active={p.sex === "male"} onClick={() => setP({ ...p, sex: "male" })} color={C.aqua}>{t("male")}</Chip>
        <Chip active={p.sex === "female"} onClick={() => setP({ ...p, sex: "female" })} color={C.pink}>{t("female")}</Chip>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 12 }}>
        <Field label={t("ageYr")}><TextInput type="number" inputMode="numeric" value={p.age} onChange={setPk("age")} /></Field>
        <Field label={t("heightCm")}><TextInput type="number" inputMode="numeric" value={p.height} onChange={setPk("height")} /></Field>
        <Field label={t("weightKgShort")}><TextInput type="number" inputMode="decimal" value={p.weight} onChange={setPk("weight")} /></Field>
      </div>
      <div style={lbl}>{t("activityLevel")}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {Object.keys(ACTIVITY).map((k) => (<Chip key={k} active={p.activity === k} onClick={() => setP({ ...p, activity: k })} color={C.aqua} hint={t(ACT_HINT[k])}>{t(ACT_STR[k])}</Chip>))}
      </div>
      <div style={lbl}>{t("goalLabel")}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
        {GOAL_KEYS.map((k) => (<Chip key={k} active={p.goal === k} onClick={() => setP({ ...p, goal: k })} color={C.emerald} hint={t(GOAL_HINT[k])}>{t(GOAL_STR[k])}</Chip>))}
      </div>
      <div style={lbl}>{t("timeframe")}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
        {TL_KEYS.map((k) => (<Chip key={k} active={p.timeline === k} onClick={() => setP({ ...p, timeline: k })} color={C.purple} hint={t(TL_HINT[k])}>{t(TL_STR[k])}</Chip>))}
      </div>
      <div style={{ borderRadius: 16, padding: 16, marginTop: 16, background: "linear-gradient(135deg, rgba(16,185,129,0.14), rgba(168,85,247,0.08))", border: `1px solid ${C.border}` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: C.emerald2 }}><Sparkles size={16} /><span style={{ fontSize: 12, fontWeight: 700, ...L.uppercase }}>{t("recommended")}</span></div>
          <span style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", color: C.faint }}>BMR {rec.bmr} · TDEE {rec.tdee}</span>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
          <div style={{ fontVariantNumeric: "tabular-nums" }}><span style={{ fontSize: 30, fontWeight: 800, color: C.text }}>{rec.calories}</span><span style={{ fontSize: 14, fontWeight: 600, marginInlineStart: 4, color: C.faint }}>{t("kcalShort")}</span></div>
          <div style={{ display: "flex", gap: 12, fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums", paddingBottom: 4 }}>
            <span style={{ color: C.purple2 }}>{rec.protein}{t("abbrP")}</span><span style={{ color: C.amber }}>{rec.carbs}{t("abbrC")}</span><span style={{ color: C.pink }}>{rec.fats}{t("abbrF")}</span>
          </div>
        </div>
        <div style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", marginTop: 6, color: C.faint }}>
          {rec.dir === 0 ? rateWord : `${rateWord} ${rec.deltaPct > 0 ? "+" : ""}${rec.deltaPct}% · ${t("perWeek", { n: rec.perWeek > 0 ? "+" + rec.perWeek : rec.perWeek })}`}
        </div>
        <button className="press" onClick={applyRec} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, padding: "10px", fontSize: 14, fontWeight: 700, marginTop: 12, background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d" }}><Check size={16} /> {t("useTargets")}</button>
      </div>
      <SectionTitle icon={Target} color={C.purple}>{t("dailyTargets")}</SectionTitle>
      <p style={{ fontSize: 11, marginTop: -6, marginBottom: 8, color: C.faint }}>{t("targetsHint")}</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
        {targetRows.map(([k, label, unit, color]) => (<Field key={k} label={`${label} (${unit})`}><TextInput type="number" inputMode="numeric" accent={color} value={tg[k]} onChange={setTk(k)} /></Field>))}
      </div>
      <button className="press" onClick={() => { onSave(p, tg); onClose(); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, padding: "12px", fontSize: 14, fontWeight: 700, marginTop: 20, background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d", boxShadow: `0 8px 22px -8px ${C.emerald}` }}><Save size={17} /> {t("saveProfileBtn")}</button>
    </Modal>
  );
}

function BodyweightModal({ onClose, onAdd, latest }) {
  const { t } = useApp();
  const [w, setW] = useState(latest ? String(latest) : "");
  const [date, setDate] = useState(todayKey());
  return (
    <Modal title={t("logBodyweight")} subtitle={t("logBodyweightSub")} onClose={onClose} maxW={420}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label={t("weightKg")}><TextInput type="number" inputMode="decimal" value={w} onChange={setW} placeholder={t("weightPh")} /></Field>
        <Field label={t("dateLabel")}>
          <input type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value || todayKey())} style={{ width: "100%", borderRadius: 12, padding: "10px 14px", fontSize: 14, outline: "none", fontVariantNumeric: "tabular-nums", background: C.input, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }} />
        </Field>
        <button className="press" onClick={() => { if (num(w) > 0) { onAdd(num(w), date); onClose(); } }} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, padding: "12px", fontSize: 14, fontWeight: 700, marginTop: 4, background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d" }}><Plus size={17} /> {t("saveEntry")}</button>
      </div>
    </Modal>
  );
}

function AuthModal({ onClose, onAuth, busy, message, cloudAvailable }) {
  const { t } = useApp();
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const fieldWrap = { display: "flex", alignItems: "center", gap: 10, borderRadius: 12, padding: "0 12px", background: C.input, border: `1px solid ${C.border}` };
  const inp = { flex: 1, background: "transparent", border: "none", outline: "none", color: C.text, fontSize: 14, padding: "11px 0" };
  return (
    <Modal title={t("account")} subtitle={t("authSub")} onClose={onClose} maxW={440}>
      {!cloudAvailable && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, borderRadius: 12, padding: 12, marginBottom: 14, fontSize: 12, color: C.amber, background: `${C.amber}14`, border: `1px solid ${C.amber}33` }}>
          <CloudOff size={16} /> {t("cloudOffline")}
        </div>
      )}
      <div style={{ marginBottom: 16 }}><Tabs value={mode} onChange={setMode} options={[["signin", t("signIn")], ["signup", t("signUp")]]} /></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={fieldWrap}><Mail size={16} color={C.faint} /><input style={inp} type="email" autoComplete="email" placeholder={t("email")} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div style={fieldWrap}><Lock size={16} color={C.faint} /><input style={inp} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder={t("password")} value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        {mode === "signup" && <span style={{ fontSize: 11, color: C.faint }}>{t("passwordHint")}</span>}
        {message && <div style={{ fontSize: 12, color: message.type === "error" ? C.rose : C.emerald2 }}>{message.text}</div>}
        <button className="press" disabled={busy || !cloudAvailable} onClick={() => onAuth(mode, email.trim(), pw)}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, padding: "12px", fontSize: 14, fontWeight: 700, marginTop: 4, opacity: busy || !cloudAvailable ? 0.6 : 1, background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d", boxShadow: `0 8px 22px -8px ${C.emerald}` }}>
          {busy ? <Loader2 size={17} style={{ animation: "vspin 1s linear infinite" }} /> : <LogIn size={17} />} {mode === "signup" ? t("createAccount") : t("signIn")}
        </button>
        <button onClick={() => setMode(mode === "signup" ? "signin" : "signup")} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, color: C.aqua2, marginTop: 2 }}>{mode === "signup" ? t("haveAccount") : t("noAccount")}</button>
      </div>
    </Modal>
  );
}

/* ================================== Dashboard ======================================= */
function Dashboard({ day, targets, totals, onWater, onBurned, weightKg }) {
  const { t, isDesktop } = useApp();
  const { consumed, protein, carbs, fats } = totals;
  const burned = day.burned;
  const burnEstimate = estimateBurn(day.workouts, weightKg);
  const budget = targets.calories + burned;
  const remaining = budget - consumed;
  const calPct = budget > 0 ? consumed / budget : 0;
  const over = consumed > budget;
  const waterPct = targets.water > 0 ? day.water / targets.water : 0;
  const waterMl = day.water * targets.glassMl;
  const goalMl = targets.water * targets.glassMl;
  const miniCard = { borderRadius: 16, padding: 14, display: "flex", flexDirection: "column", gap: 8, background: C.input, border: `1px solid ${C.border}` };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isDesktop ? 20 : 16 }}>
      <Card pad={24}>
        <SectionTitle icon={Flame} color={C.emerald}>{t("calorieBudget")}</SectionTitle>
        <div style={{ display: "flex", flexDirection: isDesktop ? "row" : "column", alignItems: "center", gap: isDesktop ? 32 : 24 }}>
          <div style={{ flexShrink: 0 }}>
            <Ring size={216} stroke={18} progress={over ? 1 : calPct} from={over ? C.amber : C.emerald} to={over ? C.rose : C.emerald2}>
              <span style={{ fontSize: 11, ...L.uppercase, letterSpacing: "0.2em", color: C.faint }}>{over ? t("overBy") : t("remaining")}</span>
              <span style={{ fontSize: 48, fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.03em", lineHeight: 1, marginTop: 4, color: over ? C.amber : C.text }}>{Math.abs(remaining)}</span>
              <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums", marginTop: 6, color: C.faint }}>{t("ofKcal", { n: budget })}</span>
            </Ring>
          </div>
          <div style={{ flex: 1, width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            {[
              { label: t("consumed"), value: consumed, color: C.emerald2, Icon: UtensilsCrossed },
              { label: t("burned"), value: burned, color: C.amber, Icon: Flame },
              { label: over ? t("over") : t("left"), value: Math.abs(remaining), color: over ? C.rose : C.aqua2, Icon: Target },
            ].map((s) => (
              <div key={s.label} style={miniCard}>
                <s.Icon size={17} style={{ color: s.color }} />
                <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums", lineHeight: 1, color: C.text }}>{s.value}</div>
                <div style={{ fontSize: 11, ...L.uppercase, color: C.faint }}>{s.label}</div>
              </div>
            ))}
            <div style={{ gridColumn: "1 / -1", borderRadius: 16, padding: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, background: C.input, border: `1px solid ${C.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <Flame size={16} style={{ color: C.amber, flexShrink: 0 }} />
                <span style={{ fontSize: 14, fontWeight: 500, color: C.sub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t("activeBurn")}</span>
              </div>
              <BurnEditor value={burned} onChange={onBurned} estimate={burnEstimate} color={C.amber} />
            </div>
          </div>
        </div>
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr", gap: isDesktop ? 20 : 16 }}>
        <Card>
          <SectionTitle icon={Gauge} color={C.purple}>{t("macroBreakdown")}</SectionTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 4 }}>
            <MacroBar mkey="protein" value={protein} target={targets.protein} />
            <MacroBar mkey="carbs" value={carbs} target={targets.carbs} />
            <MacroBar mkey="fats" value={fats} target={targets.fats} />
          </div>
        </Card>
        <Card>
          <SectionTitle icon={Droplets} color={C.aqua} right={<span style={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: C.aqua2 }}>{Math.round(waterPct * 100)}%</span>} />
          <div style={{ display: "flex", gap: 16 }}>
            <div style={{ width: 96, flexShrink: 0 }}><WaterColumn pct={waterPct} /></div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                <span style={{ fontSize: 36, fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.03em", color: C.text }}>{day.water}</span>
                <span style={{ fontSize: 18, fontWeight: 600, color: C.faint }}>/ {targets.water}</span>
              </div>
              <div style={{ fontSize: 12, fontVariantNumeric: "tabular-nums", marginBottom: 12, color: C.faint }}>{t("litersOf", { a: (waterMl / 1000).toFixed(2), b: (goalMl / 1000).toFixed(1) })}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <button className="press" onClick={() => onWater(-1)} style={{ display: "grid", placeItems: "center", width: 42, height: 42, borderRadius: 12, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}><Minus size={18} /></button>
                <button className="press" onClick={() => onWater(1)} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, padding: "10px", fontSize: 14, fontWeight: 700, background: `linear-gradient(135deg, ${C.aqua}, ${C.aqua2})`, color: "#04181c", boxShadow: `0 8px 20px -8px ${C.aqua}` }}><Droplet size={16} /> {t("glass")}</button>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {[2, 3, 5].map((n) => (<button key={n} className="press" onClick={() => onWater(n)} style={{ flex: 1, borderRadius: 9, padding: "6px 0", fontSize: 12, fontWeight: 600, fontVariantNumeric: "tabular-nums", background: `${C.aqua}14`, border: `1px solid ${C.aqua}33`, color: C.aqua2 }}>+{n}</button>))}
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ================================ Workout Log ======================================= */
function ExerciseCard({ ex, onAddSet, onRemoveSet, onRemove }) {
  const { t } = useApp();
  const meta = CATEGORY_META[ex.category] || CATEGORY_META.Strength;
  const [reps, setReps] = useState(8);
  const [weight, setWeight] = useState(0);
  const [hold, setHold] = useState(30);
  const Icon = meta.Icon;
  const holdLabel = (s) => (s >= 60 ? `${Math.floor(s / 60)}${t("minShort")} ${s % 60 ? `${s % 60}${t("secShort")}` : ""}`.trim() : `${s}${t("secShort")}`);
  return (
    <Card pad={16}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <span style={{ display: "grid", placeItems: "center", width: 36, height: 36, borderRadius: 11, flexShrink: 0, background: `${meta.color}1f`, border: `1px solid ${meta.color}44`, color: meta.color }}><Icon size={18} /></span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ex.name}</div>
            <div style={{ fontSize: 11, ...L.uppercase, color: C.faint }}>{t(CAT_STR[ex.category] || "catStrength")} · {ex.type === "hold" ? t("isometric") : t("repsWord")}</div>
          </div>
        </div>
        <button className="press" onClick={() => onRemove(ex.id)} style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: 10, flexShrink: 0, color: C.faint }}><Trash2 size={16} /></button>
      </div>
      {ex.sets.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          {ex.sets.map((s, i) => (
            <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 8, borderRadius: 12, paddingInlineStart: 12, paddingInlineEnd: 6, paddingTop: 6, paddingBottom: 6, background: C.input, border: `1px solid ${C.border}` }}>
              <span style={{ display: "grid", placeItems: "center", width: 18, height: 18, borderRadius: 6, fontSize: 10, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: meta.color, background: `${meta.color}1a` }}>{i + 1}</span>
              <span style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: C.text }}>{ex.type === "hold" ? holdLabel(s.time) : (<>{s.reps} {t("repsWord")}{s.weight ? <span style={{ color: meta.color }}> +{s.weight}{t("kgShort")}</span> : null}</>)}</span>
              <button className="press" onClick={() => onRemoveSet(ex.id, s.id)} style={{ display: "grid", placeItems: "center", width: 22, height: 22, borderRadius: 6, color: C.faint }}><X size={13} /></button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 12, paddingTop: 12, borderTop: `1px solid ${C.border}` }}>
        {ex.type === "hold" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 11, ...L.uppercase, color: C.faint }}>{t("holdSec")}</span>
            <Stepper value={hold} onChange={setHold} step={5} min={1} max={1800} color={C.aqua2} suffix={t("secShort")} width={56} />
          </div>
        ) : (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, ...L.uppercase, color: C.faint }}>{t("repsWord")}</span>
              <Stepper value={reps} onChange={setReps} step={1} min={1} max={100} color={meta.color} width={44} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, ...L.uppercase, color: C.faint }}>{t("addedKg")}</span>
              <Stepper value={weight} onChange={setWeight} step={2.5} min={0} max={200} color={meta.color} suffix={t("kgShort")} width={56} />
            </div>
          </>
        )}
        <button className="press" onClick={() => ex.type === "hold" ? onAddSet(ex.id, { time: hold }) : onAddSet(ex.id, { reps, weight })} style={{ marginInlineStart: "auto", display: "flex", alignItems: "center", gap: 6, borderRadius: 12, padding: "10px 16px", fontSize: 14, fontWeight: 700, background: `${meta.color}22`, border: `1px solid ${meta.color}55`, color: meta.color }}><Plus size={16} /> {t("setWord")}</button>
      </div>
    </Card>
  );
}

function WorkoutLog({ day, onAddSet, onRemoveSet, onRemoveExercise, onOpenAdd }) {
  const { t, isDesktop } = useApp();
  const totalSets = sum(day.workouts, (w) => w.sets.length);
  const byCat = day.workouts.reduce((a, w) => { a[w.category] = (a[w.category] || 0) + 1; return a; }, {});
  const stats = [
    { label: t("exercises"), value: day.workouts.length, color: C.emerald2 },
    { label: t("totalSets"), value: totalSets, color: C.purple2 },
    { label: t("catStrength"), value: byCat.Strength || 0, color: C.emerald },
    { label: t("catSkills"), value: byCat.Skills || 0, color: C.purple },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isDesktop ? 20 : 16 }}>
      <RestTimer />
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <SectionTitle icon={Dumbbell} color={C.emerald}>{t("todaysSession")}</SectionTitle>
          <button className="press" onClick={onOpenAdd} style={{ display: "flex", alignItems: "center", gap: 6, borderRadius: 12, padding: "8px 14px", fontSize: 14, fontWeight: 700, marginTop: -8, background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d", boxShadow: `0 8px 20px -8px ${C.emerald}` }}><Plus size={16} /> {t("exercise")}</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "1fr 1fr 1fr 1fr" : "1fr 1fr", gap: 12, marginTop: 4 }}>
          {stats.map((s) => (
            <div key={s.label} style={{ borderRadius: 16, padding: 14, background: C.input, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums", lineHeight: 1, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 11, ...L.uppercase, marginTop: 6, color: C.faint }}>{s.label}</div>
            </div>
          ))}
        </div>
      </Card>
      {day.workouts.length === 0 ? (
        <Card pad={40}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 12 }}>
            <span style={{ display: "grid", placeItems: "center", width: 56, height: 56, borderRadius: 16, background: `${C.emerald}14`, border: `1px solid ${C.emerald}33`, color: C.emerald }}><Dumbbell size={26} /></span>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{t("noMovements")}</div>
              <div style={{ fontSize: 14, marginTop: 4, color: C.faint }}>{t("noMovementsSub")}</div>
            </div>
            <button className="press" onClick={onOpenAdd} style={{ display: "flex", alignItems: "center", gap: 8, borderRadius: 12, padding: "10px 20px", fontSize: 14, fontWeight: 700, marginTop: 4, background: `${C.emerald}22`, border: `1px solid ${C.emerald}55`, color: C.emerald }}><Plus size={16} /> {t("addFirstExercise")}</button>
          </div>
        </Card>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {day.workouts.map((ex, i) => (<div key={ex.id} className="vfade-up" style={{ animationDelay: `${i * 40}ms` }}><ExerciseCard ex={ex} onAddSet={onAddSet} onRemoveSet={onRemoveSet} onRemove={onRemoveExercise} /></div>))}
        </div>
      )}
    </div>
  );
}

/* ================================== Nutrition ======================================= */
function MealSection({ mkey, items, onAdd, onRemove }) {
  const { t } = useApp();
  const meta = MEAL_META[mkey];
  const Icon = meta.Icon;
  const cals = Math.round(sum(items, (f) => f.calories));
  return (
    <Card pad={16}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 11, background: `${meta.color}1f`, border: `1px solid ${meta.color}44`, color: meta.color }}><Icon size={17} /></span>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{t(MEAL_STR[mkey])}</div>
            <div style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", color: C.faint }}>{cals} {t("kcalShort")} · {items.length}</div>
          </div>
        </div>
        <button className="press" onClick={() => onAdd(mkey)} style={{ display: "grid", placeItems: "center", width: 36, height: 36, borderRadius: 11, background: `${meta.color}1a`, border: `1px solid ${meta.color}44`, color: meta.color }}><Plus size={18} /></button>
      </div>
      {items.length === 0 ? (
        <div style={{ fontSize: 14, padding: "8px 0", color: C.faint }}>{t("nothingLogged")}</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {items.map((f) => (
            <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 12, borderRadius: 12, padding: "8px 12px", background: C.input, border: `1px solid ${C.border}` }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.name}</div>
                <div style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", color: C.faint }}><span style={{ color: C.purple2 }}>{t("abbrP")} {f.protein}</span> · <span style={{ color: C.amber }}>{t("abbrC")} {f.carbs}</span> · <span style={{ color: C.pink }}>{t("abbrF")} {f.fats}</span></div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: "tabular-nums", flexShrink: 0, color: meta.color }}>{f.calories}</div>
              <button className="press" onClick={() => onRemove(mkey, f.id)} style={{ display: "grid", placeItems: "center", width: 28, height: 28, borderRadius: 8, flexShrink: 0, color: C.faint }}><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Nutrition({ day, targets, totals, onAdd, onRemove }) {
  const { t, isDesktop } = useApp();
  const { consumed, protein, carbs, fats } = totals;
  const stat = (val, tgt, color, label) => (
    <div style={{ borderRadius: 16, padding: 14, flex: 1, background: C.input, border: `1px solid ${C.border}` }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
        <span style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums", color }}>{Math.round(val)}</span>
        <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums", color: C.faint }}>/{tgt}</span>
      </div>
      <div style={{ fontSize: 11, ...L.uppercase, marginTop: 4, color: C.faint }}>{label}</div>
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isDesktop ? 20 : 16 }}>
      <Card>
        <SectionTitle icon={UtensilsCrossed} color={C.emerald}>{t("dailySummary")}</SectionTitle>
        <div style={{ display: "flex", gap: 12 }}>
          {stat(consumed, targets.calories, C.emerald2, t("kcalShort"))}
          {stat(protein, targets.protein, C.purple2, t("protein"))}
          {stat(carbs, targets.carbs, C.amber, t("carbs"))}
          {stat(fats, targets.fats, C.pink, t("fats"))}
        </div>
      </Card>
      <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr", gap: isDesktop ? 20 : 16 }}>
        {MEAL_KEYS.map((mkey, i) => (<div key={mkey} className="vfade-up" style={{ animationDelay: `${i * 50}ms` }}><MealSection mkey={mkey} items={day.meals[mkey]} onAdd={onAdd} onRemove={onRemove} /></div>))}
      </div>
    </div>
  );
}

/* ================================== Analytics ======================================= */
function ConsistencyGrid({ dailyData }) {
  const { t, lang } = useApp();
  const cells = [];
  let cursor = todayKey();
  for (let i = 0; i < 35; i++) {
    const d = dailyData[cursor];
    const workouts = d?.workouts?.length || 0;
    const meals = d ? sum(Object.values(d.meals), (arr) => arr.length) : 0;
    cells.push({ key: cursor, workouts, meals });
    cursor = addDays(cursor, -1);
  }
  cells.reverse();
  const shade = (cl) => {
    if (cl.workouts >= 3) return { bg: C.emerald, glow: `0 0 8px ${C.emerald}aa` };
    if (cl.workouts === 2) return { bg: C.emerald2, glow: "none" };
    if (cl.workouts === 1) return { bg: "rgba(16,185,129,0.55)", glow: "none" };
    if (cl.meals > 0) return { bg: "rgba(16,185,129,0.2)", glow: "none" };
    return { bg: "rgba(255,255,255,0.05)", glow: "none" };
  };
  return (
    <div>
      <div style={{ display: "grid", gap: 6, gridTemplateColumns: "repeat(7, 1fr)" }}>
        {cells.map((cl) => {
          const s = shade(cl); const today = isToday(cl.key);
          return (<div key={cl.key} title={`${fmtLong(cl.key, lang)} · ${t("workoutsN", { n: cl.workouts })}`} style={{ paddingBottom: "100%", position: "relative", borderRadius: 8, background: s.bg, boxShadow: s.glow, border: today ? `1.5px solid ${C.aqua2}` : "1px solid transparent" }} />);
        })}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, marginTop: 12 }}>
        <span style={{ fontSize: 11, color: C.faint }}>{t("less")}</span>
        {["rgba(255,255,255,0.05)", "rgba(16,185,129,0.2)", "rgba(16,185,129,0.55)", C.emerald2, C.emerald].map((c, i) => (<span key={i} style={{ width: 12, height: 12, borderRadius: 4, background: c }} />))}
        <span style={{ fontSize: 11, color: C.faint }}>{t("more")}</span>
      </div>
    </div>
  );
}

function WeightChart({ data }) {
  const { t } = useApp();
  if (data.length === 0) return <div style={{ fontSize: 14, padding: "40px 0", textAlign: "center", color: C.faint }}>{t("noBodyweight")}</div>;
  const W = 600, H = 180, padX = 14, padY = 24;
  const weights = data.map((d) => d.weight);
  let min = Math.min(...weights), max = Math.max(...weights);
  if (min === max) { min -= 1; max += 1; }
  const range = max - min, n = data.length;
  const x = (i) => padX + (n === 1 ? (W - padX * 2) / 2 : (i / (n - 1)) * (W - padX * 2));
  const y = (w) => padY + (1 - (w - min) / range) * (H - padY * 2);
  const pts = data.map((d, i) => [x(i), y(d.weight)]);
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${H - padY} L${pts[0][0].toFixed(1)} ${H - padY} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="none" style={{ display: "block", height: 180 }}>
      <defs>
        <linearGradient id="vwfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.emerald} stopOpacity="0.35" /><stop offset="100%" stopColor={C.emerald} stopOpacity="0" /></linearGradient>
        <linearGradient id="vwline" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={C.emerald} /><stop offset="100%" stopColor={C.emerald2} /></linearGradient>
      </defs>
      <path d={area} fill="url(#vwfill)" />
      <path d={line} fill="none" stroke="url(#vwline)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => (<circle key={i} cx={p[0]} cy={p[1]} r={n > 20 ? 2 : 3.5} fill={C.bg} stroke={C.emerald2} strokeWidth="2" />))}
    </svg>
  );
}

function Analytics({ dailyData, bodyweight, onOpenWeight, onRemoveWeight }) {
  const { t, lang, isDesktop } = useApp();
  const stats = useMemo(() => {
    const activeKeys = Object.keys(dailyData).filter((k) => (dailyData[k]?.workouts?.length || 0) > 0).sort();
    const activeSet = new Set(activeKeys);
    let streak = 0, cur = todayKey();
    if (!activeSet.has(cur)) cur = addDays(cur, -1);
    while (activeSet.has(cur)) { streak++; cur = addDays(cur, -1); }
    let best = 0, run = 0, prev = null;
    activeKeys.forEach((k) => { if (prev && addDays(prev, 1) === k) run++; else run = 1; best = Math.max(best, run); prev = k; });
    let weekWorkouts = 0, weekSets = 0, calDays = [], waterTot = 0, waterDays = 0;
    for (let i = 0; i < 7; i++) {
      const k = addDays(todayKey(), -i); const d = dailyData[k]; if (!d) continue;
      weekWorkouts += d.workouts.length; weekSets += sum(d.workouts, (w) => w.sets.length);
      const cals = sum(Object.values(d.meals), (arr) => sum(arr, (f) => f.calories));
      if (cals > 0) calDays.push(cals);
      if (d.water > 0) { waterTot += d.water; waterDays++; }
    }
    const avgCals = calDays.length ? Math.round(sum(calDays) / calDays.length) : 0;
    const avgWater = waterDays ? (waterTot / waterDays).toFixed(1) : "0";
    return { streak, best, weekWorkouts, weekSets, avgCals, avgWater };
  }, [dailyData]);
  const bw = bodyweight;
  const latest = bw.length ? bw[bw.length - 1].weight : null;
  const change = bw.length > 1 ? +(bw[bw.length - 1].weight - bw[0].weight).toFixed(1) : 0;
  const dayWord = lang === "he" ? (stats.streak === 1 ? "יום" : "ימים") : (stats.streak === 1 ? "day" : "days");
  const weekStats = [
    { label: t("workouts7d"), value: stats.weekWorkouts, color: C.emerald2, Icon: Dumbbell },
    { label: t("sets7d"), value: stats.weekSets, color: C.purple2, Icon: Activity },
    { label: t("avgKcal"), value: stats.avgCals, color: C.amber, Icon: Flame },
    { label: t("avgWater"), value: stats.avgWater, color: C.aqua2, Icon: Droplet },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isDesktop ? 20 : 16 }}>
      <Card pad={24} style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.12), rgba(168,85,247,0.08))" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ display: "grid", placeItems: "center", width: 64, height: 64, borderRadius: 16, flexShrink: 0, background: `${C.emerald}22`, border: `1px solid ${C.emerald}55`, color: C.emerald2, boxShadow: stats.streak > 0 ? `0 0 24px ${C.emerald}55` : "none" }}><Flame size={30} /></span>
            <div>
              <div style={{ fontSize: 11, ...L.uppercase, letterSpacing: "0.2em", color: C.faint }}>{t("currentStreak")}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 48, fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.03em", color: C.text }}>{stats.streak}</span>
                <span style={{ fontSize: 16, fontWeight: 600, color: C.sub }}>{dayWord}</span>
              </div>
            </div>
          </div>
          <div style={{ borderRadius: 16, padding: "12px 20px", textAlign: "center", background: C.input, border: `1px solid ${C.border}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "center", color: C.purple2 }}><Award size={16} /><span style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{stats.best}</span></div>
            <div style={{ fontSize: 11, ...L.uppercase, marginTop: 2, color: C.faint }}>{t("best")}</div>
          </div>
        </div>
      </Card>
      <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "1fr 1fr 1fr 1fr" : "1fr 1fr", gap: isDesktop ? 16 : 12 }}>
        {weekStats.map((s, i) => (
          <Card key={i} pad={16}>
            <s.Icon size={18} style={{ color: s.color }} />
            <div style={{ fontSize: 28, fontWeight: 700, fontVariantNumeric: "tabular-nums", marginTop: 8, lineHeight: 1, color: C.text }}>{s.value}</div>
            <div style={{ fontSize: 11, ...L.uppercase, marginTop: 6, color: C.faint }}>{s.label}</div>
          </Card>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr", gap: isDesktop ? 20 : 16 }}>
        <Card>
          <SectionTitle icon={Calendar} color={C.emerald}>{t("consistency5w")}</SectionTitle>
          <ConsistencyGrid dailyData={dailyData} />
        </Card>
        <Card>
          <SectionTitle icon={Scale} color={C.emerald} right={<button className="press" onClick={onOpenWeight} style={{ display: "flex", alignItems: "center", gap: 6, borderRadius: 9, padding: "6px 12px", fontSize: 12, fontWeight: 700, marginTop: -8, background: `${C.emerald}1a`, border: `1px solid ${C.emerald}44`, color: C.emerald2 }}><Plus size={14} /> {t("logWord")}</button>} />
          <div style={{ display: "flex", alignItems: "flex-end", gap: 16, marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 28, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: C.text }}>{latest != null ? latest : "—"}<span style={{ fontSize: 16, color: C.faint }}> {t("kgShort")}</span></div>
              <div style={{ fontSize: 11, ...L.uppercase, color: C.faint }}>{t("latest")}</div>
            </div>
            {bw.length > 1 && (
              <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums", marginBottom: 4, color: change > 0 ? C.amber : change < 0 ? C.emerald2 : C.faint }}>
                {change > 0 ? <TrendingUp size={16} /> : change < 0 ? <TrendingDown size={16} /> : null}{change > 0 ? "+" : ""}{change} {t("kgTotal")}
              </div>
            )}
          </div>
          <WeightChart data={bw} />
          {bw.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
              {bw.slice(-6).reverse().map((e) => (
                <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 6, borderRadius: 8, paddingInlineStart: 10, paddingInlineEnd: 4, paddingTop: 4, paddingBottom: 4, background: C.input, border: `1px solid ${C.border}` }}>
                  <span style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", color: C.sub }}>{fmtShort(e.date, lang)}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: C.emerald2 }}>{e.weight}</span>
                  <button className="press" onClick={() => onRemoveWeight(e.id)} style={{ display: "grid", placeItems: "center", width: 18, height: 18, borderRadius: 4, color: C.faint }}><X size={11} /></button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ================================== Navigation ====================================== */
const TABS = [
  { id: "dashboard", strKey: "navHub", Icon: LayoutDashboard },
  { id: "workout", strKey: "navTrain", Icon: Dumbbell },
  { id: "nutrition", strKey: "navFuel", Icon: UtensilsCrossed },
  { id: "analytics", strKey: "navStats", Icon: BarChart3 },
];

function NavButton({ tab, active, onClick, vertical }) {
  const { t } = useApp();
  const { Icon, strKey } = tab;
  const label = t(strKey);
  if (vertical) {
    return (
      <button className="press" onClick={onClick} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, borderRadius: 12, padding: "12px 14px", fontSize: 14, fontWeight: 600, background: active ? `${C.emerald}1a` : "transparent", border: `1px solid ${active ? `${C.emerald}44` : "transparent"}`, color: active ? C.emerald2 : C.sub, transition: "all .18s" }}>
        <Icon size={20} />{label}
        {active && <span style={{ marginInlineStart: "auto", width: 6, height: 6, borderRadius: 999, background: C.emerald2, boxShadow: `0 0 8px ${C.emerald}` }} />}
      </button>
    );
  }
  return (
    <button className="press" onClick={onClick} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "10px 0", position: "relative" }}>
      <div style={{ display: "grid", placeItems: "center", width: 44, height: 32, borderRadius: 12, background: active ? `${C.emerald}22` : "transparent", color: active ? C.emerald2 : C.faint }}><Icon size={21} /></div>
      <span style={{ fontSize: 10, fontWeight: 600, color: active ? C.emerald2 : C.faint }}>{label}</span>
    </button>
  );
}

/* ==================================== Root App ====================================== */
function useIsDesktop() {
  const [d, setD] = useState(() => (typeof window !== "undefined" ? window.innerWidth >= 768 : true));
  useEffect(() => {
    const on = () => setD(window.innerWidth >= 768);
    window.addEventListener("resize", on); on();
    return () => window.removeEventListener("resize", on);
  }, []);
  return d;
}

function Logo({ size = 36 }) {
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.28, display: "grid", placeItems: "center", background: `linear-gradient(135deg, ${C.emerald}, ${C.aqua})`, color: "#04140d", fontWeight: 900, fontSize: size * 0.5, boxShadow: `0 8px 20px -8px ${C.emerald}`, flexShrink: 0 }}>V</div>
  );
}

export default function HealthTracker() {
  const isDesktop = useIsDesktop();
  const [lang, setLang] = useState(() => storage.get("vital.lang", "he"));
  const dir = lang === "he" ? "rtl" : "ltr";
  const t = useCallback((k, p) => interp((STR[lang] && STR[lang][k]) != null ? STR[lang][k] : (STR.en[k] != null ? STR.en[k] : k), p), [lang]);

  const [targets, setTargets] = useState(() => storage.get("vital.targets", DEFAULT_TARGETS));
  const [profile, setProfile] = useState(() => storage.get("vital.profile", null));
  const [dailyData, setDailyData] = useState(() => storage.get("vital.daily", {}));
  const [frequent, setFrequent] = useState(() => storage.get("vital.frequent", DEFAULT_FREQUENT(storage.get("vital.lang", "he"))));
  const [bodyweight, setBodyweight] = useState(() => storage.get("vital.bodyweight", []));

  const [tab, setTab] = useState("dashboard");
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [foodModal, setFoodModal] = useState(null);
  const [exerciseModal, setExerciseModal] = useState(false);
  const [settingsModal, setSettingsModal] = useState(() => storage.get("vital.profile", null) === null);
  const [weightModal, setWeightModal] = useState(false);
  const [authModal, setAuthModal] = useState(false);

  const [user, setUser] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState(null);
  const [cloudAvailable, setCloudAvailable] = useState(false);
  const [syncState, setSyncState] = useState("idle");
  const sbRef = useRef(null);
  const readyRef = useRef(false);
  const syncTimer = useRef(null);
  const currentUserIdRef = useRef(null);

  useEffect(() => storage.set("vital.lang", lang), [lang]);
  useEffect(() => storage.set("vital.targets", targets), [targets]);
  useEffect(() => { if (profile) storage.set("vital.profile", profile); }, [profile]);
  useEffect(() => storage.set("vital.daily", dailyData), [dailyData]);
  useEffect(() => storage.set("vital.frequent", frequent), [frequent]);
  useEffect(() => storage.set("vital.bodyweight", bodyweight), [bodyweight]);

  const buildState = useCallback(() => ({ targets, profile, daily: dailyData, frequent, bodyweight, lang }), [targets, profile, dailyData, frequent, bodyweight, lang]);
  const buildStateRef = useRef(buildState);
  useEffect(() => { buildStateRef.current = buildState; }, [buildState]);

  const applyState = useCallback((s) => {
    if (!s) return;
    if (s.targets) setTargets(s.targets);
    if (s.profile) setProfile(s.profile);
    if (s.daily) setDailyData(s.daily);
    if (s.frequent) setFrequent(s.frequent);
    if (s.bodyweight) setBodyweight(s.bodyweight);
    if (s.lang && (s.lang === "he" || s.lang === "en")) setLang((cur) => cur || s.lang);
  }, []);

  // Supabase init + auth lifecycle (runs once)
  useEffect(() => {
    let active = true, unsub = null;
    (async () => {
      const sb = await getSupabase();
      if (!active) return;
      if (!sb) { setCloudAvailable(false); return; }
      sbRef.current = sb;
      setCloudAvailable(true);
      const pull = async (u) => {
        readyRef.current = false;
        setUser(u);
        setSyncState("syncing");
        try {
          const { data } = await sb.from(SB_TABLE).select("data").eq("user_id", u.id).maybeSingle();
          const remote = data && data.data ? data.data : null;
          const merged = mergeState(buildStateRef.current(), remote);
          applyState(merged);
          await sb.from(SB_TABLE).upsert({ user_id: u.id, data: merged, updated_at: new Date().toISOString() });
        } catch (e) {}
        readyRef.current = true;
        setSyncState("synced");
      };
      const { data: listener } = sb.auth.onAuthStateChange((event, session) => {
        const u = session && session.user ? session.user : null;
        if (u && currentUserIdRef.current !== u.id) { currentUserIdRef.current = u.id; pull(u); }
        else if (!u) { currentUserIdRef.current = null; setUser(null); readyRef.current = false; setSyncState("idle"); }
      });
      unsub = () => { try { listener.subscription.unsubscribe(); } catch (e) {} };
    })();
    return () => { active = false; if (unsub) unsub(); };
  }, []);

  // Debounced full-state push whenever anything changes (only after initial merge)
  useEffect(() => {
    if (!user || !sbRef.current || !readyRef.current) return;
    setSyncState("syncing");
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(async () => {
      try {
        await sbRef.current.from(SB_TABLE).upsert({ user_id: user.id, data: buildStateRef.current(), updated_at: new Date().toISOString() });
        setSyncState("synced");
      } catch (e) { setSyncState("idle"); }
    }, 800);
    return () => clearTimeout(syncTimer.current);
  }, [targets, profile, dailyData, frequent, bodyweight, lang, user]);

  const handleAuth = async (mode, email, password) => {
    const sb = sbRef.current;
    if (!sb) return;
    if (!email || !password) { setAuthMsg({ type: "error", text: t("email") + " / " + t("password") }); return; }
    setAuthBusy(true); setAuthMsg(null);
    try {
      if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) throw error;
        if (data && data.user && !data.session) setAuthMsg({ type: "info", text: t("checkEmail") });
        else setAuthModal(false);
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setAuthModal(false);
      }
    } catch (e) { setAuthMsg({ type: "error", text: e && e.message ? e.message : "Error" }); }
    setAuthBusy(false);
  };
  const handleSignOut = async () => { try { await sbRef.current && sbRef.current.auth.signOut(); } catch (e) {} };

  /* ---------- data handlers ---------- */
  const day = dailyData[selectedDate] || emptyDay();
  const ensureDay = (prev) => (prev[selectedDate] ? prev[selectedDate] : emptyDay());
  const addFood = (meal, food) => setDailyData((prev) => { const d = ensureDay(prev); return { ...prev, [selectedDate]: { ...d, meals: { ...d.meals, [meal]: [...d.meals[meal], { ...food, id: uid() }] } } }; });
  const removeFood = (meal, id) => setDailyData((prev) => { const d = prev[selectedDate]; if (!d) return prev; return { ...prev, [selectedDate]: { ...d, meals: { ...d.meals, [meal]: d.meals[meal].filter((f) => f.id !== id) } } }; });
  const addWater = (n) => setDailyData((prev) => { const d = ensureDay(prev); return { ...prev, [selectedDate]: { ...d, water: Math.max(0, d.water + n) } }; });
  const setBurned = (v) => setDailyData((prev) => { const d = ensureDay(prev); return { ...prev, [selectedDate]: { ...d, burned: Math.max(0, Math.round(v)) } }; });
  const addExercise = (ex) => setDailyData((prev) => { const d = ensureDay(prev); return { ...prev, [selectedDate]: { ...d, workouts: [...d.workouts, { ...ex, id: uid(), sets: [] }] } }; });
  const removeExercise = (id) => setDailyData((prev) => { const d = prev[selectedDate]; if (!d) return prev; return { ...prev, [selectedDate]: { ...d, workouts: d.workouts.filter((w) => w.id !== id) } }; });
  const addSet = (exId, set) => setDailyData((prev) => { const d = prev[selectedDate]; if (!d) return prev; return { ...prev, [selectedDate]: { ...d, workouts: d.workouts.map((w) => (w.id === exId ? { ...w, sets: [...w.sets, { ...set, id: uid() }] } : w)) } }; });
  const removeSet = (exId, setId) => setDailyData((prev) => { const d = prev[selectedDate]; if (!d) return prev; return { ...prev, [selectedDate]: { ...d, workouts: d.workouts.map((w) => (w.id === exId ? { ...w, sets: w.sets.filter((s) => s.id !== setId) } : w)) } }; });
  const saveFrequent = (food) => setFrequent((prev) => [{ ...food, id: uid() }, ...prev].slice(0, 40));
  const removeFrequent = (id) => setFrequent((prev) => prev.filter((f) => f.id !== id));
  const addWeight = (w, date) => setBodyweight((prev) => [...prev.filter((e) => e.date !== date), { id: uid(), date, weight: w }].sort((a, b) => (a.date < b.date ? -1 : 1)));
  const removeWeight = (id) => setBodyweight((prev) => prev.filter((e) => e.id !== id));
  const saveProfile = (p, tg) => { setProfile(p); setTargets(tg); if (bodyweight.length === 0 && num(p.weight) > 0) setBodyweight([{ id: uid(), date: todayKey(), weight: num(p.weight) }]); };
  const latestWeight = bodyweight.length ? bodyweight[bodyweight.length - 1].weight : (profile ? num(profile.weight, 75) : 75);

  const totals = useMemo(() => {
    const all = [...day.meals.breakfast, ...day.meals.lunch, ...day.meals.dinner, ...day.meals.snacks];
    return { consumed: Math.round(sum(all, (f) => f.calories)), protein: Math.round(sum(all, (f) => f.protein)), carbs: Math.round(sum(all, (f) => f.carbs)), fats: Math.round(sum(all, (f) => f.fats)) };
  }, [day]);

  const headerStreak = useMemo(() => {
    const activeSet = new Set(Object.keys(dailyData).filter((k) => (dailyData[k]?.workouts?.length || 0) > 0));
    let streak = 0, cur = todayKey();
    if (!activeSet.has(cur)) cur = addDays(cur, -1);
    while (activeSet.has(cur)) { streak++; cur = addDays(cur, -1); }
    return streak;
  }, [dailyData]);

  const headerKey = { dashboard: "headerDashboard", workout: "headerWorkout", nutrition: "headerNutrition", analytics: "headerAnalytics" }[tab];
  const dayWordHeader = lang === "he" ? (headerStreak === 1 ? "יום רצף" : "ימי רצף") : (headerStreak === 1 ? "day streak" : "day streak");

  const arrow = { display: "grid", placeItems: "center", width: 38, height: 38, borderRadius: 11, background: C.input, border: `1px solid ${C.border}`, color: C.sub };
  const datePill = { minWidth: 132, height: 38, padding: "0 14px", borderRadius: 11, background: C.input, border: `1px solid ${C.border}`, color: C.text, fontSize: 13, fontWeight: 600, fontVariantNumeric: "tabular-nums", display: "grid", placeItems: "center" };

  const DateNav = () => (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <button className="press" style={arrow} onClick={() => setSelectedDate(addDays(selectedDate, -1))} aria-label="prev"><ChevronLeft size={18} /></button>
      <button className="press" style={datePill} onClick={() => setSelectedDate(todayKey())} title={t("jumpToday")}>{isToday(selectedDate) ? t("today") : fmtLong(selectedDate, lang)}</button>
      <button className="press" style={{ ...arrow, opacity: isToday(selectedDate) ? 0.4 : 1 }} disabled={isToday(selectedDate)} onClick={() => setSelectedDate(addDays(selectedDate, 1))} aria-label="next"><ChevronRight size={18} /></button>
    </div>
  );

  const SyncPill = () => {
    const txt = syncState === "syncing" ? t("syncing") : user ? t("synced") : t("localOnly");
    const col = syncState === "syncing" ? C.amber : user ? C.emerald2 : C.faint;
    const Icon = syncState === "syncing" ? Loader2 : user ? Cloud : CloudOff;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: col }}>
        <Icon size={13} style={syncState === "syncing" ? { animation: "vspin 1s linear infinite" } : undefined} /> {txt}
      </div>
    );
  };

  const views = (
    <>
      {tab === "dashboard" && <Dashboard day={day} targets={targets} totals={totals} onWater={addWater} onBurned={setBurned} weightKg={latestWeight} />}
      {tab === "workout" && <WorkoutLog day={day} onAddSet={addSet} onRemoveSet={removeSet} onRemoveExercise={removeExercise} onOpenAdd={() => setExerciseModal(true)} />}
      {tab === "nutrition" && <Nutrition day={day} targets={targets} totals={totals} onAdd={(m) => setFoodModal(m)} onRemove={removeFood} />}
      {tab === "analytics" && <Analytics dailyData={dailyData} bodyweight={bodyweight} onOpenWeight={() => setWeightModal(true)} onRemoveWeight={removeWeight} />}
    </>
  );

  const rootStyle = {
    minHeight: "100vh", color: C.text,
    background: `radial-gradient(1200px 600px at 80% -10%, rgba(16,185,129,0.10), transparent 60%), radial-gradient(900px 500px at -10% 8%, rgba(168,85,247,0.10), transparent 55%), ${C.bg}`,
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", "Noto Sans Hebrew", Arial, sans-serif',
  };

  return (
    <AppCtx.Provider value={{ lang, dir, isDesktop, t, setLang }}>
      <div className="vital-root" dir={dir} lang={lang} style={rootStyle}>
        <style>{GLOBAL_CSS}</style>

        {isDesktop ? (
          <>
            {/* Sidebar */}
            <aside className="vital-scroll" style={{ position: "fixed", top: 0, bottom: 0, insetInlineStart: 0, width: 252, display: "flex", flexDirection: "column", padding: 18, gap: 14, overflowY: "auto", background: "rgba(2,6,23,0.6)", borderInlineEnd: `1px solid ${C.border}`, backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", zIndex: 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <Logo size={38} />
                <div>
                  <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: "0.04em", color: C.text }}>VITAL</div>
                  <div style={{ fontSize: 11, ...L.uppercase, color: C.faint }}>{t("tagline")}</div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                {TABS.map((tb) => (<NavButton key={tb.id} tab={tb} active={tab === tb.id} onClick={() => setTab(tb.id)} vertical />))}
              </div>
              <div style={{ borderRadius: 16, padding: 16, background: "linear-gradient(135deg, rgba(16,185,129,0.12), rgba(168,85,247,0.06))", border: `1px solid ${C.border}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, color: C.emerald2 }}><Flame size={16} /><span style={{ fontSize: 11, fontWeight: 700, ...L.uppercase }}>{t("streakLabel")}</span></div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                  <span style={{ fontSize: 32, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: C.text }}>{headerStreak}</span>
                  <span style={{ fontSize: 13, color: C.sub }}>{dayWordHeader}</span>
                </div>
              </div>
              <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                <button className="press" onClick={() => setSettingsModal(true)} style={{ display: "flex", alignItems: "center", gap: 10, borderRadius: 12, padding: "12px 14px", fontSize: 14, fontWeight: 600, color: C.sub, border: `1px solid ${C.border}`, background: C.input }}>
                  <UserIcon size={18} /> {t("profileGoals")}
                </button>
                <LangToggle full />
                {user ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, borderRadius: 12, padding: "10px 12px", border: `1px solid ${C.border}`, background: C.input }}>
                    <Cloud size={18} color={C.emerald2} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: C.sub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</span>
                    <button className="press" onClick={handleSignOut} aria-label="sign out" style={{ display: "grid", placeItems: "center", width: 28, height: 28, borderRadius: 8, color: C.faint }}><LogOut size={16} /></button>
                  </div>
                ) : (
                  <button className="press" onClick={() => setAuthModal(true)} style={{ display: "flex", alignItems: "center", gap: 10, borderRadius: 12, padding: "12px 14px", fontSize: 14, fontWeight: 600, color: C.aqua2, border: `1px solid ${C.aqua}44`, background: `${C.aqua}14` }}>
                    <LogIn size={18} /> {t("signIn")}
                  </button>
                )}
                <SyncPill />
              </div>
            </aside>

            {/* Main */}
            <main style={{ paddingInlineStart: 252 }}>
              <div style={{ maxWidth: 1180, margin: "0 auto", padding: "28px 32px 48px" }}>
                <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
                  <h1 style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.02em", color: C.text, margin: 0 }}>{t(headerKey)}</h1>
                  <DateNav />
                </div>
                {views}
              </div>
            </main>
          </>
        ) : (
          <>
            {/* Mobile header */}
            <header style={{ position: "sticky", top: 0, zIndex: 20, padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10, background: "rgba(2,6,23,0.82)", borderBottom: `1px solid ${C.border}`, backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Logo size={34} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: "0.04em", color: C.text }}>VITAL</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: C.emerald2 }}><Flame size={12} /> {headerStreak} {dayWordHeader}</div>
                </div>
                <button className="press" onClick={() => (user ? (window.confirm(t("signOut") + "?") && handleSignOut()) : setAuthModal(true))} aria-label="account" style={{ display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: 12, background: C.input, border: `1px solid ${user ? `${C.emerald}44` : C.border}` }}>
                  {user ? <Cloud size={18} color={C.emerald2} /> : <CloudOff size={18} color={C.sub} />}
                </button>
                <LangToggle />
                <button className="press" onClick={() => setSettingsModal(true)} aria-label="settings" style={{ display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: 12, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}><Settings size={18} /></button>
              </div>
              <div style={{ display: "flex", justifyContent: "center" }}><DateNav /></div>
            </header>

            <main style={{ padding: "16px 14px 96px" }}>
              <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.01em", color: C.text, margin: "4px 2px 16px" }}>{t(headerKey)}</h1>
              {views}
            </main>

            {/* Bottom nav */}
            <nav style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 20, display: "flex", padding: "4px 8px calc(4px + env(safe-area-inset-bottom))", background: "rgba(2,6,23,0.9)", borderTop: `1px solid ${C.border}`, backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)" }}>
              {TABS.map((tb) => (<NavButton key={tb.id} tab={tb} active={tab === tb.id} onClick={() => setTab(tb.id)} />))}
            </nav>
          </>
        )}

        {/* Modals */}
        {foodModal && <AddFoodModal meal={foodModal} frequent={frequent} onClose={() => setFoodModal(null)} onAdd={addFood} onSaveFrequent={saveFrequent} onRemoveFrequent={removeFrequent} />}
        {exerciseModal && <AddExerciseModal onClose={() => setExerciseModal(false)} onAdd={addExercise} />}
        {settingsModal && <ProfileModal profile={profile} targets={targets} onClose={() => setSettingsModal(false)} onSave={saveProfile} />}
        {weightModal && <BodyweightModal onClose={() => setWeightModal(false)} onAdd={addWeight} latest={latestWeight} />}
        {authModal && <AuthModal onClose={() => { setAuthModal(false); setAuthMsg(null); }} onAuth={handleAuth} busy={authBusy} message={authMsg} cloudAvailable={cloudAvailable} />}
      </div>
    </AppCtx.Provider>
  );
}
