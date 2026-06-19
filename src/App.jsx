import React, { useState, useEffect, useRef, useMemo, useId } from "react";
import {
  LayoutDashboard, Dumbbell, UtensilsCrossed, BarChart3, Flame, Droplet, Droplets,
  Plus, Minus, X, Trash2, Check, Timer, Play, Pause, RotateCcw, ChevronLeft, ChevronRight,
  ChevronDown, Target, Award, Zap, TrendingUp, TrendingDown, Settings, Coffee, Sun, Moon,
  Cookie, Scale, Sparkles, Calendar, Clock, Activity, Save, Gauge, User as UserIcon
} from "lucide-react";

/* =====================================================================================
   VITAL — Health, Calisthenics & Nutrition Tracker
   Single-file React component. Tailwind for layout, inline tokens for the visual system.
   Persistence layer is localStorage with a graceful in-memory fallback for sandboxes.
===================================================================================== */

/* ------------------------------------ Theme tokens ----------------------------------- */
const C = {
  bg: "#020617",
  card: "rgba(255,255,255,0.035)",
  cardHover: "rgba(255,255,255,0.06)",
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

const MACROS = {
  protein: { label: "Protein", color: C.purple, glow: "rgba(168,85,247,0.45)", letter: "P" },
  carbs:   { label: "Carbs",   color: C.amber,  glow: "rgba(245,158,11,0.45)", letter: "C" },
  fats:    { label: "Fats",    color: C.pink,   glow: "rgba(244,114,182,0.45)", letter: "F" },
};

const MEAL_META = {
  breakfast: { label: "Breakfast", Icon: Coffee, color: C.amber },
  lunch:     { label: "Lunch",     Icon: Sun,    color: C.emerald2 },
  dinner:    { label: "Dinner",    Icon: Moon,   color: C.purple2 },
  snacks:    { label: "Snacks",    Icon: Cookie, color: C.aqua2 },
};

const CATEGORY_META = {
  Strength:     { Icon: Dumbbell, color: C.emerald, glow: "rgba(16,185,129,0.4)" },
  Skills:       { Icon: Sparkles, color: C.purple,  glow: "rgba(168,85,247,0.4)" },
  Conditioning: { Icon: Flame,    color: C.amber,   glow: "rgba(245,158,11,0.4)" },
};

/* ------------------------------------ Defaults --------------------------------------- */
const DEFAULT_TARGETS = {
  calories: 2400,
  protein: 180,
  carbs: 240,
  fats: 70,
  water: 8,
  glassMl: 250,
};

/* Personal profile → auto-calculated nutrition targets */
const ACTIVITY = {
  sedentary: { label: "Sedentary", hint: "Desk job, little movement", mult: 1.2 },
  light:     { label: "Light",     hint: "1–3 sessions / week",        mult: 1.375 },
  moderate:  { label: "Moderate",  hint: "3–5 sessions / week",        mult: 1.55 },
  high:      { label: "High",      hint: "6–7 sessions / week",        mult: 1.725 },
  athlete:   { label: "Athlete",   hint: "Hard daily / 2× a day",      mult: 1.9 },
};
const GOALS = {
  cut:      { label: "Lose fat",  hint: "−20% deficit",   factor: 0.8, protein: 2.2 },
  maintain: { label: "Maintain",  hint: "Recomposition",  factor: 1.0, protein: 2.0 },
  lean:     { label: "Lean bulk", hint: "+10% surplus",   factor: 1.1, protein: 2.0 },
};
const DEFAULT_PROFILE = { sex: "male", age: 25, height: 178, weight: 75, activity: "moderate", goal: "maintain" };

// Mifflin–St Jeor BMR → TDEE → goal-adjusted calories + macro split
function computeTargets(p, glassMl = 250) {
  const w = Math.max(0, num(p.weight)), h = Math.max(0, num(p.height)), a = Math.max(0, num(p.age));
  const bmr = (p.sex === "female")
    ? 10 * w + 6.25 * h - 5 * a - 161
    : 10 * w + 6.25 * h - 5 * a + 5;
  const act = ACTIVITY[p.activity] || ACTIVITY.moderate;
  const goal = GOALS[p.goal] || GOALS.maintain;
  const tdee = Math.max(0, bmr) * act.mult;
  const calories = Math.max(0, Math.round((tdee * goal.factor) / 10) * 10);
  const protein = Math.round(w * goal.protein);
  const fats = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fats * 9) / 4));
  const water = Math.max(6, Math.round((w * 33) / (glassMl || 250))); // ~33 ml per kg
  return { bmr: Math.round(Math.max(0, bmr)), tdee: Math.round(tdee), calories, protein, carbs, fats, water };
}

// Rough calorie burn from a calisthenics session (vigorous ≈ 8 MET)
function estimateBurn(workouts, weightKg) {
  const w = weightKg || 75;
  let reps = 0, holdSec = 0;
  (workouts || []).forEach((ex) =>
    (ex.sets || []).forEach((s) => {
      if (ex.type === "hold") holdSec += num(s.time);
      else reps += num(s.reps);
    })
  );
  const perSec = (8 * 3.5 * w / 200) / 60; // kcal/sec at this bodyweight
  const kcal = holdSec * perSec + reps * 3 * perSec; // treat each rep ≈ 3s of work
  return Math.round(kcal / 5) * 5;
}

const DEFAULT_FREQUENT = [
  { id: "f1", name: "Chicken Breast · 150g", calories: 248, protein: 46, carbs: 0, fats: 5 },
  { id: "f2", name: "White Rice · 1 cup", calories: 205, protein: 4, carbs: 45, fats: 0 },
  { id: "f3", name: "Whole Eggs · 2", calories: 156, protein: 13, carbs: 1, fats: 11 },
  { id: "f4", name: "Banana", calories: 105, protein: 1, carbs: 27, fats: 0 },
  { id: "f5", name: "Greek Yogurt · 170g", calories: 100, protein: 17, carbs: 6, fats: 0 },
  { id: "f6", name: "Whey Scoop", calories: 120, protein: 24, carbs: 3, fats: 1 },
  { id: "f7", name: "Oats · 50g", calories: 190, protein: 7, carbs: 33, fats: 3 },
  { id: "f8", name: "Almonds · 28g", calories: 164, protein: 6, carbs: 6, fats: 14 },
];

const WORKOUT_PRESETS = {
  Strength: [
    { name: "Weighted Pull-ups", type: "reps" },
    { name: "Weighted Dips", type: "reps" },
    { name: "Pistol Squats", type: "reps" },
    { name: "Archer Push-ups", type: "reps" },
    { name: "Muscle-ups", type: "reps" },
    { name: "Nordic Curls", type: "reps" },
  ],
  Skills: [
    { name: "Handstand Hold", type: "hold" },
    { name: "L-Sit", type: "hold" },
    { name: "Planche Lean", type: "hold" },
    { name: "Tuck Front Lever", type: "hold" },
    { name: "Tuck Planche", type: "hold" },
    { name: "Back Lever", type: "hold" },
  ],
  Conditioning: [
    { name: "Burpees", type: "reps" },
    { name: "Mountain Climbers", type: "reps" },
    { name: "Hollow Body Hold", type: "hold" },
    { name: "Jump Squats", type: "reps" },
    { name: "Plank", type: "hold" },
    { name: "Dead Hang", type: "hold" },
  ],
};

/* ------------------------------------ Helpers ---------------------------------------- */
const pad = (n) => String(n).padStart(2, "0");
const dateToKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => dateToKey(new Date());
const keyToDate = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = keyToDate(k); d.setDate(d.getDate() + n); return dateToKey(d); };
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sum = (arr, f) => arr.reduce((a, x) => a + (f ? f(x) : x), 0);
const isToday = (k) => k === todayKey();
const fmtLong = (k) =>
  keyToDate(k).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const num = (v, fallback = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};
const mmss = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
const holdLabel = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60 ? `${s % 60}s` : ""}`.trim() : `${s}s`);

const emptyDay = () => ({
  meals: { breakfast: [], lunch: [], dinner: [], snacks: [] },
  water: 0,
  workouts: [],
  burned: 0,
});

const storage = {
  get(key, fallback) {
    try {
      const v = window.localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* sandboxed preview: state lives in memory for the session */
    }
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
      o.connect(g);
      g.connect(ctx.destination);
      o.type = "sine";
      o.frequency.value = i === 2 ? 1244 : 880;
      g.gain.setValueAtTime(0.0001, now + t);
      g.gain.exponentialRampToValueAtTime(0.28, now + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.2);
      o.start(now + t);
      o.stop(now + t + 0.22);
    });
    setTimeout(() => { try { ctx.close(); } catch (e) {} }, 1200);
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([130, 60, 130, 60, 220]); } catch (e) {}
}

/* ============================ Reusable presentational pieces ========================= */

function GlassCard({ children, style, className = "", pad = "p-5", onClick }) {
  return (
    <div
      onClick={onClick}
      className={`relative rounded-3xl ${pad} ${className}`}
      style={{
        background: C.card,
        border: `1px solid ${C.border}`,
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
        boxShadow: "0 1px 0 rgba(255,255,255,0.05) inset, 0 20px 40px -28px rgba(0,0,0,0.9)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Ring({ size = 200, stroke = 16, progress = 0, from, to, track = "rgba(255,255,255,0.07)", children, dim = false }) {
  const raw = useId();
  const gid = "g" + raw.replace(/[^a-zA-Z0-9]/g, "");
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = clamp(progress, 0, 1);
  const offset = c * (1 - p);
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)", display: "block" }}>
        <defs>
          <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={from} />
            <stop offset="100%" stopColor={to} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{
            transition: "stroke-dashoffset 0.9s cubic-bezier(0.34,1.2,0.4,1)",
            filter: dim ? "none" : `drop-shadow(0 0 7px ${from})`,
            opacity: dim ? 0.85 : 1,
          }}
        />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        {children}
      </div>
    </div>
  );
}

function MacroBar({ mkey, value, target }) {
  const m = MACROS[mkey];
  const pct = target > 0 ? clamp(value / target, 0, 1) : 0;
  const over = value > target && target > 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="grid place-items-center rounded-lg text-[11px] font-bold"
            style={{ width: 22, height: 22, color: m.color, background: `${m.color}22`, border: `1px solid ${m.color}55` }}
          >
            {m.letter}
          </span>
          <span className="text-sm font-medium" style={{ color: C.sub }}>{m.label}</span>
        </div>
        <div className="text-sm font-semibold tabnum" style={{ color: C.text }}>
          {Math.round(value)}<span style={{ color: C.faint }}> / {target}g</span>
        </div>
      </div>
      <div className="relative h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
        <div
          className="absolute left-0 top-0 bottom-0 rounded-full"
          style={{
            width: `${pct * 100}%`,
            background: `linear-gradient(90deg, ${m.color}, ${m.color}cc)`,
            boxShadow: `0 0 12px ${m.glow}`,
            transition: "width 0.8s cubic-bezier(0.34,1.2,0.4,1)",
          }}
        />
      </div>
      <div className="text-[11px] tabnum" style={{ color: over ? m.color : C.faint }}>
        {over ? `+${Math.round(value - target)}g over` : `${Math.round(pct * 100)}% of target`}
      </div>
    </div>
  );
}

function Stepper({ value, onChange, step = 1, min = 0, max = 9999, suffix = "", color = C.emerald, width = 64 }) {
  const btn = {
    width: 34, height: 34, display: "grid", placeItems: "center",
    borderRadius: 12, background: C.input, border: `1px solid ${C.border}`, color: C.text,
  };
  return (
    <div className="flex items-center gap-1.5">
      <button
        className="press"
        style={btn}
        onClick={() => onChange(clamp(value - step, min, max))}
        aria-label="decrease"
      >
        <Minus size={15} />
      </button>
      <div
        className="grid place-items-center tabnum font-semibold"
        style={{ minWidth: width, height: 34, color, fontSize: 15 }}
      >
        {value}{suffix}
      </div>
      <button
        className="press"
        style={{ ...btn, color }}
        onClick={() => onChange(clamp(value + step, min, max))}
        aria-label="increase"
      >
        <Plus size={15} />
      </button>
    </div>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-wider" style={{ color: C.faint }}>{label}</span>
      {children}
      {hint && <span className="text-[11px]" style={{ color: C.faint }}>{hint}</span>}
    </label>
  );
}

function Chip({ active, onClick, color = C.emerald, children, hint }) {
  return (
    <button
      onClick={onClick}
      className="press flex flex-col items-start gap-0.5 rounded-xl px-3 py-2.5 text-left"
      style={{
        background: active ? `${color}1f` : C.input,
        border: `1px solid ${active ? color : C.border}`,
        boxShadow: active ? `0 0 0 3px ${color}1a` : "none",
        transition: "border-color .15s, box-shadow .15s, background .15s",
        flex: 1,
        minWidth: 0,
      }}
    >
      <span className="text-sm font-semibold leading-tight" style={{ color: active ? color : C.text }}>{children}</span>
      {hint && <span className="text-[10px] leading-tight" style={{ color: C.faint }}>{hint}</span>}
    </button>
  );
}

function BurnEditor({ value, onChange, estimate, color = C.amber }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = (v) => {
    const n = clamp(Math.round(num(v)), 0, 5000);
    onChange(n);
    setDraft(String(n));
  };
  const btn = { width: 32, height: 34, display: "grid", placeItems: "center", borderRadius: 11, background: C.input, border: `1px solid ${C.border}`, color: C.text };
  return (
    <div className="flex items-center gap-1.5">
      <button className="press" style={btn} onClick={() => commit(value - 10)} aria-label="decrease burn"><Minus size={14} /></button>
      <input
        type="number" inputMode="numeric" value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className="rounded-xl text-center tabnum font-bold outline-none"
        style={{ width: 70, height: 34, background: C.input, border: `1px solid ${C.border}`, color, fontSize: 15 }}
      />
      <button className="press" style={{ ...btn, color }} onClick={() => commit(value + 10)} aria-label="increase burn"><Plus size={14} /></button>
      {estimate != null && estimate > 0 && (
        <button
          onClick={() => commit(estimate)}
          title={`Estimate from today's workout (~${estimate} kcal)`}
          className="press flex items-center gap-1 rounded-xl px-2.5 font-semibold"
          style={{ height: 34, fontSize: 12, color, background: `${color}1f`, border: `1px solid ${color}55` }}
        >
          <Sparkles size={13} /> Auto
        </button>
      )}
    </div>
  );
}

function TextInput({ value, onChange, placeholder, type = "text", accent = C.emerald, ...rest }) {
  const [focus, setFocus] = useState(false);
  return (
    <input
      {...rest}
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none tabnum"
      style={{
        background: C.input,
        border: `1px solid ${focus ? accent : C.border}`,
        color: C.text,
        boxShadow: focus ? `0 0 0 3px ${accent}22` : "none",
        transition: "border-color .15s, box-shadow .15s",
      }}
    />
  );
}

function Modal({ title, subtitle, onClose, children, accent = C.emerald, maxW = 520 }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: "rgba(2,6,23,0.72)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", animation: "fade .2s ease" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-t-3xl sm:rounded-3xl overflow-hidden"
        style={{
          maxWidth: maxW,
          maxHeight: "92vh",
          background: "linear-gradient(180deg, #0c1424, #070d18)",
          border: `1px solid ${C.borderStrong}`,
          boxShadow: "0 30px 80px -20px rgba(0,0,0,0.95)",
          animation: "sheet .28s cubic-bezier(0.34,1.2,0.4,1)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div className="flex items-start justify-between px-5 pt-5 pb-4" style={{ borderBottom: `1px solid ${C.border}` }}>
          <div>
            <h3 className="text-lg font-bold tracking-tight" style={{ color: C.text }}>{title}</h3>
            {subtitle && <p className="text-xs mt-0.5" style={{ color: C.faint }}>{subtitle}</p>}
          </div>
          <button className="press grid place-items-center rounded-xl"
            style={{ width: 36, height: 36, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}
            onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="px-5 py-5 overflow-y-auto" style={{ accentColor: accent }}>{children}</div>
      </div>
    </div>
  );
}

function SectionTitle({ icon: Icon, color, children, right }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-2.5">
        <span className="grid place-items-center rounded-xl" style={{ width: 32, height: 32, background: `${color}1f`, border: `1px solid ${color}44`, color }}>
          <Icon size={17} />
        </span>
        <h2 className="text-base font-bold tracking-tight" style={{ color: C.text }}>{children}</h2>
      </div>
      {right}
    </div>
  );
}

/* ============================ Hydration column (signature) ========================== */
function WaterColumn({ pct }) {
  const h = clamp(pct, 0, 1) * 100;
  return (
    <div
      style={{
        position: "relative", width: "100%", height: 168, borderRadius: 22, overflow: "hidden",
        background: "rgba(34,211,238,0.05)", border: `1px solid ${C.border}`,
      }}
    >
      <div
        style={{
          position: "absolute", left: 0, right: 0, bottom: 0, height: `${h}%`,
          background: "linear-gradient(180deg, rgba(34,211,238,0.78), rgba(34,211,238,0.42))",
          transition: "height 0.8s cubic-bezier(0.34,1.2,0.4,1)",
        }}
      >
        <div style={{ position: "absolute", top: -11, left: 0, width: "200%", height: 16, animation: "wave 3.6s linear infinite" }}>
          <svg width="100%" height="16" viewBox="0 0 1200 16" preserveAspectRatio="none" style={{ display: "block" }}>
            <path d="M0 8 Q150 0 300 8 T600 8 T900 8 T1200 8 V16 H0 Z" fill="rgba(103,232,249,0.9)" />
          </svg>
        </div>
        <div style={{ position: "absolute", top: -10, left: 0, width: "200%", height: 16, animation: "wave 5s linear infinite reverse", opacity: 0.5 }}>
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
  const [duration, setDuration] = useState(90);
  const [remaining, setRemaining] = useState(90);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!running) return;
    ref.current = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(ref.current);
          setRunning(false);
          setDone(true);
          playAlarm();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(ref.current);
  }, [running]);

  const presets = [45, 60, 90, 120, 180];
  const setPreset = (s) => { setRunning(false); setDuration(s); setRemaining(s); setDone(false); };
  const toggle = () => {
    if (running) { setRunning(false); return; }
    if (remaining === 0) setRemaining(duration);
    setDone(false);
    setRunning(true);
  };
  const reset = () => { setRunning(false); setRemaining(duration); setDone(false); };
  const pct = duration > 0 ? remaining / duration : 0;
  const ringColor = done ? C.emerald2 : running ? C.aqua2 : C.sub;

  return (
    <GlassCard style={done ? { borderColor: `${C.emerald}88`, animation: "flash 0.9s ease 2" } : undefined}>
      <SectionTitle icon={Timer} color={C.aqua}>Rest Timer</SectionTitle>
      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="shrink-0">
          <Ring size={150} stroke={12} progress={pct} from={done ? C.emerald : C.aqua} to={done ? C.emerald2 : C.aqua2} dim={!running && !done}>
            <span className="text-3xl font-bold tabnum tracking-tight" style={{ color: C.text }}>{mmss(remaining)}</span>
            <span className="text-[11px] uppercase tracking-widest mt-0.5" style={{ color: done ? C.emerald2 : C.faint }}>
              {done ? "Rest done" : running ? "Resting" : "Ready"}
            </span>
          </Ring>
        </div>
        <div className="flex-1 w-full">
          <div className="flex flex-wrap gap-2 mb-4">
            {presets.map((s) => {
              const active = duration === s;
              return (
                <button
                  key={s}
                  onClick={() => setPreset(s)}
                  className="press rounded-xl px-3 py-2 text-sm font-semibold tabnum"
                  style={{
                    background: active ? `${C.aqua}22` : C.input,
                    border: `1px solid ${active ? C.aqua : C.border}`,
                    color: active ? C.aqua2 : C.sub,
                  }}
                >
                  {s < 60 ? `${s}s` : `${s / 60}m`}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={toggle}
              className="press flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold"
              style={{
                background: running ? `${C.amber}22` : `linear-gradient(135deg, ${C.aqua}, ${C.aqua2})`,
                border: running ? `1px solid ${C.amber}` : "none",
                color: running ? C.amber : "#04181c",
                boxShadow: running ? "none" : `0 8px 22px -8px ${C.aqua}`,
              }}
            >
              {running ? <><Pause size={17} /> Pause</> : <><Play size={17} /> {remaining === 0 ? "Restart" : "Start"}</>}
            </button>
            <button onClick={reset} className="press grid place-items-center rounded-xl"
              style={{ width: 48, height: 48, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}>
              <RotateCcw size={18} />
            </button>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}

/* ============================== Add / Edit modals =================================== */

function AddFoodModal({ meal, frequent, onClose, onAdd, onSaveFrequent, onRemoveFrequent }) {
  const [tab, setTab] = useState("quick");
  const [form, setForm] = useState({ name: "", calories: "", protein: "", carbs: "", fats: "" });
  const [saveFreq, setSaveFreq] = useState(false);
  const meta = MEAL_META[meal];

  const submit = () => {
    if (!form.name.trim()) return;
    const food = {
      name: form.name.trim(),
      calories: Math.round(num(form.calories)),
      protein: Math.round(num(form.protein)),
      carbs: Math.round(num(form.carbs)),
      fats: Math.round(num(form.fats)),
    };
    onAdd(meal, food);
    if (saveFreq) onSaveFrequent(food);
    onClose();
  };

  return (
    <Modal title={`Add to ${meta.label}`} subtitle="Log a frequent item or enter custom macros" accent={C.emerald} onClose={onClose}>
      <div className="flex gap-1 p-1 rounded-xl mb-4" style={{ background: C.input, border: `1px solid ${C.border}` }}>
        {[["quick", "Quick log"], ["custom", "Custom entry"]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className="flex-1 rounded-lg py-2 text-sm font-semibold"
            style={{ background: tab === k ? C.emerald : "transparent", color: tab === k ? "#04140d" : C.sub, transition: "all .15s" }}>
            {l}
          </button>
        ))}
      </div>

      {tab === "quick" ? (
        <div className="flex flex-col gap-2 max-h-[52vh] overflow-y-auto pr-1">
          {frequent.length === 0 && (
            <div className="text-center py-8 text-sm" style={{ color: C.faint }}>
              No saved foods yet. Add custom entries and tick “Save to quick log”.
            </div>
          )}
          {frequent.map((f) => (
            <div key={f.id} className="press flex items-center gap-3 rounded-xl p-3 cursor-pointer group"
              style={{ background: C.input, border: `1px solid ${C.border}` }}
              onClick={() => { onAdd(meal, { ...f }); onClose(); }}>
              <span className="grid place-items-center rounded-lg shrink-0" style={{ width: 38, height: 38, background: `${C.emerald}1f`, color: C.emerald2 }}>
                <Plus size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold truncate" style={{ color: C.text }}>{f.name}</div>
                <div className="text-[11px] tabnum" style={{ color: C.faint }}>
                  {f.calories} kcal · P {f.protein} · C {f.carbs} · F {f.fats}
                </div>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); onRemoveFrequent(f.id); }}
                className="press grid place-items-center rounded-lg shrink-0"
                style={{ width: 32, height: 32, color: C.faint, background: "transparent" }}
                aria-label="remove from quick log"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <Field label="Food name">
            <TextInput value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="e.g. Salmon fillet" />
          </Field>
          <Field label="Calories (kcal)">
            <TextInput type="number" inputMode="numeric" value={form.calories} onChange={(v) => setForm({ ...form, calories: v })} placeholder="0" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Protein (g)">
              <TextInput type="number" inputMode="numeric" accent={C.purple} value={form.protein} onChange={(v) => setForm({ ...form, protein: v })} placeholder="0" />
            </Field>
            <Field label="Carbs (g)">
              <TextInput type="number" inputMode="numeric" accent={C.amber} value={form.carbs} onChange={(v) => setForm({ ...form, carbs: v })} placeholder="0" />
            </Field>
            <Field label="Fats (g)">
              <TextInput type="number" inputMode="numeric" accent={C.pink} value={form.fats} onChange={(v) => setForm({ ...form, fats: v })} placeholder="0" />
            </Field>
          </div>
          <button onClick={() => setSaveFreq(!saveFreq)} className="flex items-center gap-2.5 mt-0.5">
            <span className="grid place-items-center rounded-md" style={{ width: 22, height: 22, background: saveFreq ? C.emerald : C.input, border: `1px solid ${saveFreq ? C.emerald : C.border}`, color: "#04140d" }}>
              {saveFreq && <Check size={15} />}
            </span>
            <span className="text-sm" style={{ color: C.sub }}>Save to quick log</span>
          </button>
          <button onClick={submit}
            className="press flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold mt-1"
            style={{ background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d", boxShadow: `0 8px 22px -8px ${C.emerald}` }}>
            <Plus size={17} /> Add to {meta.label}
          </button>
        </div>
      )}
    </Modal>
  );
}

function AddExerciseModal({ onClose, onAdd }) {
  const [cat, setCat] = useState("Strength");
  const [name, setName] = useState("");
  const [type, setType] = useState("reps");

  const pick = (preset) => { onAdd({ name: preset.name, category: cat, type: preset.type }); onClose(); };
  const submitCustom = () => {
    if (!name.trim()) return;
    onAdd({ name: name.trim(), category: cat, type });
    onClose();
  };

  return (
    <Modal title="Add Exercise" subtitle="Pick a preset or build a custom movement" accent={CATEGORY_META[cat].color} onClose={onClose}>
      <div className="grid grid-cols-3 gap-2 mb-5">
        {Object.entries(CATEGORY_META).map(([k, m]) => {
          const active = cat === k;
          const Icon = m.Icon;
          return (
            <button key={k} onClick={() => setCat(k)}
              className="press flex flex-col items-center gap-1.5 rounded-2xl py-3"
              style={{ background: active ? `${m.color}1f` : C.input, border: `1px solid ${active ? m.color : C.border}`, color: active ? m.color : C.sub, transition: "all .15s" }}>
              <Icon size={20} />
              <span className="text-[11px] font-semibold">{k}</span>
            </button>
          );
        })}
      </div>

      <div className="text-xs font-medium uppercase tracking-wider mb-2" style={{ color: C.faint }}>Presets</div>
      <div className="grid grid-cols-2 gap-2 mb-5">
        {WORKOUT_PRESETS[cat].map((p) => (
          <button key={p.name} onClick={() => pick(p)}
            className="press flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left"
            style={{ background: C.input, border: `1px solid ${C.border}` }}>
            <span className="text-sm font-medium truncate" style={{ color: C.text }}>{p.name}</span>
            <span className="text-[10px] font-bold uppercase shrink-0 px-1.5 py-0.5 rounded"
              style={{ color: p.type === "hold" ? C.aqua2 : CATEGORY_META[cat].color, background: p.type === "hold" ? `${C.aqua}1a` : `${CATEGORY_META[cat].color}1a` }}>
              {p.type === "hold" ? "Hold" : "Reps"}
            </span>
          </button>
        ))}
      </div>

      <div className="text-xs font-medium uppercase tracking-wider mb-2" style={{ color: C.faint }}>Custom movement</div>
      <div className="flex flex-col gap-3">
        <TextInput value={name} onChange={setName} placeholder="Movement name" accent={CATEGORY_META[cat].color} />
        <div className="flex gap-1 p-1 rounded-xl" style={{ background: C.input, border: `1px solid ${C.border}` }}>
          {[["reps", "Reps & Sets"], ["hold", "Isometric Hold"]].map(([k, l]) => (
            <button key={k} onClick={() => setType(k)} className="flex-1 rounded-lg py-2 text-sm font-semibold"
              style={{ background: type === k ? CATEGORY_META[cat].color : "transparent", color: type === k ? "#04140d" : C.sub, transition: "all .15s" }}>
              {l}
            </button>
          ))}
        </div>
        <button onClick={submitCustom} className="press flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold"
          style={{ background: `linear-gradient(135deg, ${CATEGORY_META[cat].color}, ${CATEGORY_META[cat].color}bb)`, color: "#04140d" }}>
          <Plus size={17} /> Add movement
        </button>
      </div>
    </Modal>
  );
}

function ProfileModal({ profile, targets, onClose, onSave }) {
  const [p, setP] = useState({ ...DEFAULT_PROFILE, ...profile });
  const [t, setT] = useState({ ...targets });
  const setPk = (k) => (v) => setP({ ...p, [k]: v });
  const setTk = (k) => (v) => setT({ ...t, [k]: Math.max(0, Math.round(num(v))) });
  const rec = computeTargets(p, t.glassMl);

  const applyRec = () => setT({ ...t, calories: rec.calories, protein: rec.protein, carbs: rec.carbs, fats: rec.fats, water: rec.water });

  const targetRows = [
    ["calories", "Calories", "kcal", C.emerald],
    ["protein", "Protein", "g", C.purple],
    ["carbs", "Carbs", "g", C.amber],
    ["fats", "Fats", "g", C.pink],
    ["water", "Hydration", "glasses", C.aqua],
    ["glassMl", "Glass size", "ml", C.aqua],
  ];

  return (
    <Modal title="Profile & Goals" subtitle="Your stats set your daily nutrition automatically" accent={C.emerald} onClose={onClose} maxW={560}>
      {/* Sex */}
      <SectionTitle icon={UserIcon} color={C.emerald}>Your Stats</SectionTitle>
      <div className="flex gap-2 mt-1">
        <Chip active={p.sex === "male"} onClick={() => setP({ ...p, sex: "male" })} color={C.aqua}>Male</Chip>
        <Chip active={p.sex === "female"} onClick={() => setP({ ...p, sex: "female" })} color={C.pink}>Female</Chip>
      </div>

      <div className="grid grid-cols-3 gap-3 mt-3">
        <Field label="Age (yr)"><TextInput type="number" inputMode="numeric" value={p.age} onChange={setPk("age")} accent={C.emerald} /></Field>
        <Field label="Height (cm)"><TextInput type="number" inputMode="numeric" value={p.height} onChange={setPk("height")} accent={C.emerald} /></Field>
        <Field label="Weight (kg)"><TextInput type="number" inputMode="decimal" value={p.weight} onChange={setPk("weight")} accent={C.emerald} /></Field>
      </div>

      {/* Activity */}
      <div className="text-xs font-medium uppercase tracking-wider mt-4 mb-2" style={{ color: C.faint }}>Activity level</div>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(ACTIVITY).map(([k, v]) => (
          <Chip key={k} active={p.activity === k} onClick={() => setP({ ...p, activity: k })} color={C.aqua} hint={v.hint}>{v.label}</Chip>
        ))}
      </div>

      {/* Goal */}
      <div className="text-xs font-medium uppercase tracking-wider mt-4 mb-2" style={{ color: C.faint }}>Goal</div>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(GOALS).map(([k, v]) => (
          <Chip key={k} active={p.goal === k} onClick={() => setP({ ...p, goal: k })} color={C.emerald} hint={v.hint}>{v.label}</Chip>
        ))}
      </div>

      {/* Recommendation */}
      <div className="rounded-2xl p-4 mt-4" style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.14), rgba(168,85,247,0.08))", border: `1px solid ${C.border}` }}>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2" style={{ color: C.emerald2 }}>
            <Sparkles size={16} /><span className="text-xs font-bold uppercase tracking-wider">Recommended for you</span>
          </div>
          <span className="text-[11px] tabnum" style={{ color: C.faint }}>BMR {rec.bmr} · TDEE {rec.tdee} kcal</span>
        </div>
        <div className="flex items-end gap-3 mt-2 flex-wrap">
          <div className="tabnum"><span className="text-3xl font-extrabold" style={{ color: C.text }}>{rec.calories}</span><span className="text-sm font-semibold ml-1" style={{ color: C.faint }}>kcal</span></div>
          <div className="flex gap-3 text-sm font-semibold tabnum pb-1">
            <span style={{ color: C.purple2 }}>{rec.protein}P</span>
            <span style={{ color: C.amber }}>{rec.carbs}C</span>
            <span style={{ color: C.pink }}>{rec.fats}F</span>
          </div>
        </div>
        <button onClick={applyRec}
          className="press w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold mt-3"
          style={{ background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d" }}>
          <Check size={16} /> Use these targets
        </button>
      </div>

      {/* Editable targets */}
      <SectionTitle icon={Target} color={C.purple}>Daily Targets</SectionTitle>
      <p className="text-[11px] -mt-1 mb-2" style={{ color: C.faint }}>Fine-tune anything below — these are what the app tracks against.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {targetRows.map(([k, label, unit, color]) => (
          <Field key={k} label={`${label} (${unit})`}>
            <TextInput type="number" inputMode="numeric" accent={color} value={t[k]} onChange={setTk(k)} />
          </Field>
        ))}
      </div>

      <button onClick={() => { onSave(p, t); onClose(); }}
        className="press w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold mt-5"
        style={{ background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d", boxShadow: `0 8px 22px -8px ${C.emerald}` }}>
        <Save size={17} /> Save profile & targets
      </button>
    </Modal>
  );
}

function BodyweightModal({ onClose, onAdd, latest }) {
  const [w, setW] = useState(latest ? String(latest) : "");
  const [date, setDate] = useState(todayKey());
  return (
    <Modal title="Log Bodyweight" subtitle="Track the trend over time" accent={C.emerald} onClose={onClose} maxW={420}>
      <div className="flex flex-col gap-3.5">
        <Field label="Weight (kg)">
          <TextInput type="number" inputMode="decimal" value={w} onChange={setW} placeholder="e.g. 74.5" />
        </Field>
        <Field label="Date">
          <input type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value || todayKey())}
            className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none tabnum"
            style={{ background: C.input, border: `1px solid ${C.border}`, color: C.text, colorScheme: "dark" }} />
        </Field>
        <button onClick={() => { if (num(w) > 0) { onAdd(num(w), date); onClose(); } }}
          className="press flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold mt-1"
          style={{ background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d" }}>
          <Plus size={17} /> Save entry
        </button>
      </div>
    </Modal>
  );
}

/* ================================== Dashboard ======================================= */
function Dashboard({ day, targets, totals, onWater, onBurned, onQuickWater, weightKg }) {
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

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {/* Calorie hub */}
      <GlassCard pad="p-6">
        <SectionTitle icon={Flame} color={C.emerald}>Calorie Budget</SectionTitle>
        <div className="flex flex-col lg:flex-row items-center gap-6 lg:gap-8">
          <div className="shrink-0">
            <Ring size={216} stroke={18} progress={over ? 1 : calPct} from={over ? C.amber : C.emerald} to={over ? C.rose : C.emerald2}>
              <span className="text-[11px] uppercase tracking-[0.2em]" style={{ color: C.faint }}>{over ? "Over by" : "Remaining"}</span>
              <span className="text-5xl font-extrabold tabnum tracking-tighter leading-none mt-1" style={{ color: over ? C.amber : C.text }}>
                {Math.abs(remaining)}
              </span>
              <span className="text-xs tabnum mt-1.5" style={{ color: C.faint }}>of {budget} kcal</span>
            </Ring>
          </div>
          <div className="flex-1 w-full grid grid-cols-3 gap-3">
            {[
              { label: "Consumed", value: consumed, color: C.emerald2, Icon: UtensilsCrossed },
              { label: "Burned", value: burned, color: C.amber, Icon: Flame },
              { label: over ? "Over" : "Left", value: Math.abs(remaining), color: over ? C.rose : C.aqua2, Icon: Target },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl p-3.5 flex flex-col gap-2" style={{ background: C.input, border: `1px solid ${C.border}` }}>
                <s.Icon size={17} style={{ color: s.color }} />
                <div className="text-2xl font-bold tabnum tracking-tight leading-none" style={{ color: C.text }}>{s.value}</div>
                <div className="text-[11px] uppercase tracking-wider" style={{ color: C.faint }}>{s.label}</div>
              </div>
            ))}
            <div className="col-span-3 rounded-2xl p-3.5 flex items-center justify-between gap-2" style={{ background: C.input, border: `1px solid ${C.border}` }}>
              <div className="flex items-center gap-2 min-w-0">
                <Flame size={16} style={{ color: C.amber }} className="shrink-0" />
                <span className="text-sm font-medium truncate" style={{ color: C.sub }}>Active burn</span>
              </div>
              <BurnEditor value={burned} onChange={onBurned} estimate={burnEstimate} color={C.amber} />
            </div>
          </div>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
        {/* Macros */}
        <GlassCard>
          <SectionTitle icon={Gauge} color={C.purple}>Macro Breakdown</SectionTitle>
          <div className="flex flex-col gap-4 mt-1">
            <MacroBar mkey="protein" value={protein} target={targets.protein} />
            <MacroBar mkey="carbs" value={carbs} target={targets.carbs} />
            <MacroBar mkey="fats" value={fats} target={targets.fats} />
          </div>
        </GlassCard>

        {/* Hydration */}
        <GlassCard>
          <SectionTitle icon={Droplets} color={C.aqua}
            right={<span className="text-sm font-bold tabnum" style={{ color: C.aqua2 }}>{Math.round(waterPct * 100)}%</span>} />
          <div className="flex gap-4">
            <div style={{ width: 96 }} className="shrink-0">
              <WaterColumn pct={waterPct} />
            </div>
            <div className="flex-1 flex flex-col">
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-extrabold tabnum tracking-tighter" style={{ color: C.text }}>{day.water}</span>
                <span className="text-lg font-semibold" style={{ color: C.faint }}>/ {targets.water}</span>
              </div>
              <div className="text-xs tabnum mb-3" style={{ color: C.faint }}>
                {(waterMl / 1000).toFixed(2)}L of {(goalMl / 1000).toFixed(1)}L
              </div>
              <div className="flex items-center gap-2 mb-2.5">
                <button onClick={() => onWater(-1)} className="press grid place-items-center rounded-xl"
                  style={{ width: 42, height: 42, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}>
                  <Minus size={18} />
                </button>
                <button onClick={() => onWater(1)}
                  className="press flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold"
                  style={{ background: `linear-gradient(135deg, ${C.aqua}, ${C.aqua2})`, color: "#04181c", boxShadow: `0 8px 20px -8px ${C.aqua}` }}>
                  <Droplet size={16} /> Glass
                </button>
              </div>
              <div className="flex gap-1.5">
                {[2, 3, 5].map((n) => (
                  <button key={n} onClick={() => onWater(n)}
                    className="press flex-1 rounded-lg py-1.5 text-xs font-semibold tabnum"
                    style={{ background: `${C.aqua}14`, border: `1px solid ${C.aqua}33`, color: C.aqua2 }}>
                    +{n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}

/* ================================ Workout Log ======================================= */
function ExerciseCard({ ex, onAddSet, onRemoveSet, onRemove }) {
  const meta = CATEGORY_META[ex.category] || CATEGORY_META.Strength;
  const [reps, setReps] = useState(8);
  const [weight, setWeight] = useState(0);
  const [hold, setHold] = useState(30);
  const Icon = meta.Icon;

  return (
    <GlassCard pad="p-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="grid place-items-center rounded-xl shrink-0" style={{ width: 36, height: 36, background: `${meta.color}1f`, border: `1px solid ${meta.color}44`, color: meta.color }}>
            <Icon size={18} />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-bold truncate" style={{ color: C.text }}>{ex.name}</div>
            <div className="text-[11px] uppercase tracking-wider" style={{ color: C.faint }}>
              {ex.category} · {ex.type === "hold" ? "Isometric" : "Reps"}
            </div>
          </div>
        </div>
        <button onClick={() => onRemove(ex.id)} className="press grid place-items-center rounded-lg shrink-0"
          style={{ width: 32, height: 32, color: C.faint, background: "transparent" }}>
          <Trash2 size={16} />
        </button>
      </div>

      {ex.sets.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {ex.sets.map((s, i) => (
            <div key={s.id} className="group flex items-center gap-2 rounded-xl pl-3 pr-1.5 py-1.5"
              style={{ background: C.input, border: `1px solid ${C.border}` }}>
              <span className="text-[10px] font-bold tabnum grid place-items-center rounded-md" style={{ width: 18, height: 18, color: meta.color, background: `${meta.color}1a` }}>{i + 1}</span>
              <span className="text-sm font-semibold tabnum" style={{ color: C.text }}>
                {ex.type === "hold" ? holdLabel(s.time) : (<>{s.reps} reps{s.weight ? <span style={{ color: meta.color }}> +{s.weight}kg</span> : null}</>)}
              </span>
              <button onClick={() => onRemoveSet(ex.id, s.id)} className="press grid place-items-center rounded-md"
                style={{ width: 22, height: 22, color: C.faint }}>
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 pt-3" style={{ borderTop: `1px solid ${C.border}` }}>
        {ex.type === "hold" ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] uppercase tracking-wider" style={{ color: C.faint }}>Hold (sec)</span>
            <Stepper value={hold} onChange={setHold} step={5} min={1} max={1800} color={C.aqua2} suffix="s" width={56} />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] uppercase tracking-wider" style={{ color: C.faint }}>Reps</span>
              <Stepper value={reps} onChange={setReps} step={1} min={1} max={100} color={meta.color} width={44} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] uppercase tracking-wider" style={{ color: C.faint }}>Added kg</span>
              <Stepper value={weight} onChange={setWeight} step={2.5} min={0} max={200} color={meta.color} suffix="kg" width={56} />
            </div>
          </>
        )}
        <button
          onClick={() => ex.type === "hold" ? onAddSet(ex.id, { time: hold }) : onAddSet(ex.id, { reps, weight })}
          className="press ml-auto flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold"
          style={{ background: `${meta.color}22`, border: `1px solid ${meta.color}55`, color: meta.color }}>
          <Plus size={16} /> Set
        </button>
      </div>
    </GlassCard>
  );
}

function WorkoutLog({ day, onAddSet, onRemoveSet, onRemoveExercise, onOpenAdd }) {
  const totalSets = sum(day.workouts, (w) => w.sets.length);
  const byCat = day.workouts.reduce((a, w) => { a[w.category] = (a[w.category] || 0) + 1; return a; }, {});

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <RestTimer />

      <GlassCard>
        <div className="flex items-center justify-between">
          <SectionTitle icon={Dumbbell} color={C.emerald}>Today's Session</SectionTitle>
          <button onClick={onOpenAdd} className="press flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold -mt-2"
            style={{ background: `linear-gradient(135deg, ${C.emerald}, ${C.emerald2})`, color: "#04140d", boxShadow: `0 8px 20px -8px ${C.emerald}` }}>
            <Plus size={16} /> Exercise
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-1">
          {[
            { label: "Exercises", value: day.workouts.length, color: C.emerald2 },
            { label: "Total sets", value: totalSets, color: C.purple2 },
            { label: "Strength", value: byCat.Strength || 0, color: C.emerald },
            { label: "Skills", value: byCat.Skills || 0, color: C.purple },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl p-3.5" style={{ background: C.input, border: `1px solid ${C.border}` }}>
              <div className="text-2xl font-bold tabnum tracking-tight leading-none" style={{ color: s.color }}>{s.value}</div>
              <div className="text-[11px] uppercase tracking-wider mt-1.5" style={{ color: C.faint }}>{s.label}</div>
            </div>
          ))}
        </div>
      </GlassCard>

      {day.workouts.length === 0 ? (
        <GlassCard pad="p-10">
          <div className="flex flex-col items-center text-center gap-3">
            <span className="grid place-items-center rounded-2xl" style={{ width: 56, height: 56, background: `${C.emerald}14`, border: `1px solid ${C.emerald}33`, color: C.emerald }}>
              <Dumbbell size={26} />
            </span>
            <div>
              <div className="text-base font-bold" style={{ color: C.text }}>No movements logged</div>
              <div className="text-sm mt-1" style={{ color: C.faint }}>Add an exercise to start tracking sets and holds.</div>
            </div>
            <button onClick={onOpenAdd} className="press flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold mt-1"
              style={{ background: `${C.emerald}22`, border: `1px solid ${C.emerald}55`, color: C.emerald }}>
              <Plus size={16} /> Add first exercise
            </button>
          </div>
        </GlassCard>
      ) : (
        <div className="flex flex-col gap-3">
          {day.workouts.map((ex, i) => (
            <div key={ex.id} className="fade-up" style={{ animationDelay: `${i * 40}ms` }}>
              <ExerciseCard ex={ex} onAddSet={onAddSet} onRemoveSet={onRemoveSet} onRemove={onRemoveExercise} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================================== Nutrition ======================================= */
function MealSection({ mkey, items, onAdd, onRemove }) {
  const meta = MEAL_META[mkey];
  const Icon = meta.Icon;
  const cals = Math.round(sum(items, (f) => f.calories));
  return (
    <GlassCard pad="p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <span className="grid place-items-center rounded-xl" style={{ width: 34, height: 34, background: `${meta.color}1f`, border: `1px solid ${meta.color}44`, color: meta.color }}>
            <Icon size={17} />
          </span>
          <div>
            <div className="text-sm font-bold" style={{ color: C.text }}>{meta.label}</div>
            <div className="text-[11px] tabnum" style={{ color: C.faint }}>{cals} kcal · {items.length} item{items.length === 1 ? "" : "s"}</div>
          </div>
        </div>
        <button onClick={() => onAdd(mkey)} className="press grid place-items-center rounded-xl"
          style={{ width: 36, height: 36, background: `${meta.color}1a`, border: `1px solid ${meta.color}44`, color: meta.color }}>
          <Plus size={18} />
        </button>
      </div>
      {items.length === 0 ? (
        <div className="text-sm py-2" style={{ color: C.faint }}>Nothing logged yet.</div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {items.map((f) => (
            <div key={f.id} className="flex items-center gap-3 rounded-xl px-3 py-2" style={{ background: C.input, border: `1px solid ${C.border}` }}>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate" style={{ color: C.text }}>{f.name}</div>
                <div className="text-[11px] tabnum" style={{ color: C.faint }}>
                  <span style={{ color: C.purple2 }}>P {f.protein}</span> · <span style={{ color: C.amber }}>C {f.carbs}</span> · <span style={{ color: C.pink }}>F {f.fats}</span>
                </div>
              </div>
              <div className="text-sm font-bold tabnum shrink-0" style={{ color: meta.color }}>{f.calories}</div>
              <button onClick={() => onRemove(mkey, f.id)} className="press grid place-items-center rounded-lg shrink-0"
                style={{ width: 28, height: 28, color: C.faint }}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

function Nutrition({ day, targets, totals, onAdd, onRemove }) {
  const { consumed, protein, carbs, fats } = totals;
  const stat = (val, tgt, color, label) => (
    <div className="rounded-2xl p-3.5 flex-1" style={{ background: C.input, border: `1px solid ${C.border}` }}>
      <div className="flex items-baseline gap-1">
        <span className="text-xl font-bold tabnum tracking-tight" style={{ color }}>{Math.round(val)}</span>
        <span className="text-xs tabnum" style={{ color: C.faint }}>/{tgt}</span>
      </div>
      <div className="text-[11px] uppercase tracking-wider mt-1" style={{ color: C.faint }}>{label}</div>
    </div>
  );
  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <GlassCard>
        <SectionTitle icon={UtensilsCrossed} color={C.emerald}>Daily Summary</SectionTitle>
        <div className="flex gap-3">
          {stat(consumed, targets.calories, C.emerald2, "kcal")}
          {stat(protein, targets.protein, C.purple2, "protein")}
          {stat(carbs, targets.carbs, C.amber, "carbs")}
          {stat(fats, targets.fats, C.pink, "fats")}
        </div>
      </GlassCard>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
        {["breakfast", "lunch", "dinner", "snacks"].map((mkey, i) => (
          <div key={mkey} className="fade-up" style={{ animationDelay: `${i * 50}ms` }}>
            <MealSection mkey={mkey} items={day.meals[mkey]} onAdd={onAdd} onRemove={onRemove} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================================== Analytics ======================================= */
function ConsistencyGrid({ dailyData }) {
  const days = 35;
  const cells = [];
  let cursor = todayKey();
  for (let i = 0; i < days; i++) {
    const d = dailyData[cursor];
    const workouts = d?.workouts?.length || 0;
    const meals = d ? sum(Object.values(d.meals), (arr) => arr.length) : 0;
    cells.push({ key: cursor, workouts, meals, active: workouts > 0 || meals > 0 });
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
      <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(7, 1fr)" }}>
        {cells.map((cl) => {
          const s = shade(cl);
          const today = isToday(cl.key);
          return (
            <div key={cl.key} title={`${fmtLong(cl.key)} · ${cl.workouts} workout${cl.workouts === 1 ? "" : "s"}`}
              className="rounded-lg"
              style={{ paddingBottom: "100%", position: "relative", background: s.bg, boxShadow: s.glow, border: today ? `1.5px solid ${C.aqua2}` : "1px solid transparent", transition: "transform .15s" }} />
          );
        })}
      </div>
      <div className="flex items-center justify-end gap-1.5 mt-3">
        <span className="text-[11px]" style={{ color: C.faint }}>Less</span>
        {["rgba(255,255,255,0.05)", "rgba(16,185,129,0.2)", "rgba(16,185,129,0.55)", C.emerald2, C.emerald].map((c, i) => (
          <span key={i} className="rounded" style={{ width: 12, height: 12, background: c }} />
        ))}
        <span className="text-[11px]" style={{ color: C.faint }}>More</span>
      </div>
    </div>
  );
}

function WeightChart({ data }) {
  if (data.length === 0) {
    return <div className="text-sm py-10 text-center" style={{ color: C.faint }}>No bodyweight entries yet. Log your first below.</div>;
  }
  const W = 600, H = 180, padX = 14, padY = 24;
  const weights = data.map((d) => d.weight);
  let min = Math.min(...weights), max = Math.max(...weights);
  if (min === max) { min -= 1; max += 1; }
  const range = max - min;
  const n = data.length;
  const x = (i) => padX + (n === 1 ? (W - padX * 2) / 2 : (i / (n - 1)) * (W - padX * 2));
  const y = (w) => padY + (1 - (w - min) / range) * (H - padY * 2);
  const pts = data.map((d, i) => [x(i), y(d.weight)]);
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${H - padY} L${pts[0][0].toFixed(1)} ${H - padY} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="none" style={{ display: "block", height: 180 }}>
      <defs>
        <linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={C.emerald} stopOpacity="0.35" />
          <stop offset="100%" stopColor={C.emerald} stopOpacity="0" />
        </linearGradient>
        <linearGradient id="wline" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={C.emerald} />
          <stop offset="100%" stopColor={C.emerald2} />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#wfill)" />
      <path d={line} fill="none" stroke="url(#wline)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={n > 20 ? 2 : 3.5} fill={C.bg} stroke={C.emerald2} strokeWidth="2" />
      ))}
    </svg>
  );
}

function Analytics({ dailyData, bodyweight, onOpenWeight, onRemoveWeight }) {
  const stats = useMemo(() => {
    const activeKeys = Object.keys(dailyData).filter((k) => (dailyData[k]?.workouts?.length || 0) > 0).sort();
    const activeSet = new Set(activeKeys);
    let streak = 0, cur = todayKey();
    if (!activeSet.has(cur)) cur = addDays(cur, -1);
    while (activeSet.has(cur)) { streak++; cur = addDays(cur, -1); }
    let best = 0, run = 0, prev = null;
    activeKeys.forEach((k) => {
      if (prev && addDays(prev, 1) === k) run++; else run = 1;
      best = Math.max(best, run); prev = k;
    });
    let weekWorkouts = 0, weekSets = 0, calDays = [], waterTot = 0, waterDays = 0;
    for (let i = 0; i < 7; i++) {
      const k = addDays(todayKey(), -i);
      const d = dailyData[k];
      if (!d) continue;
      weekWorkouts += d.workouts.length;
      weekSets += sum(d.workouts, (w) => w.sets.length);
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

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {/* Streak hero */}
      <GlassCard pad="p-6" style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.12), rgba(168,85,247,0.08))" }}>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <span className="grid place-items-center rounded-2xl shrink-0"
              style={{ width: 64, height: 64, background: `${C.emerald}22`, border: `1px solid ${C.emerald}55`, color: C.emerald2, boxShadow: stats.streak > 0 ? `0 0 24px ${C.emerald}55` : "none" }}>
              <Flame size={30} />
            </span>
            <div>
              <div className="text-[11px] uppercase tracking-[0.2em]" style={{ color: C.faint }}>Current streak</div>
              <div className="flex items-baseline gap-2">
                <span className="text-5xl font-extrabold tabnum tracking-tighter" style={{ color: C.text }}>{stats.streak}</span>
                <span className="text-base font-semibold" style={{ color: C.sub }}>day{stats.streak === 1 ? "" : "s"}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl px-5 py-3 text-center" style={{ background: C.input, border: `1px solid ${C.border}` }}>
              <div className="flex items-center gap-1.5 justify-center" style={{ color: C.purple2 }}>
                <Award size={16} /><span className="text-2xl font-bold tabnum">{stats.best}</span>
              </div>
              <div className="text-[11px] uppercase tracking-wider mt-0.5" style={{ color: C.faint }}>Best</div>
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Week stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        {[
          { label: "Workouts / 7d", value: stats.weekWorkouts, color: C.emerald2, Icon: Dumbbell },
          { label: "Sets / 7d", value: stats.weekSets, color: C.purple2, Icon: Activity },
          { label: "Avg kcal", value: stats.avgCals, color: C.amber, Icon: Flame },
          { label: "Avg water", value: stats.avgWater, color: C.aqua2, Icon: Droplet },
        ].map((s, i) => (
          <GlassCard key={i} pad="p-4">
            <s.Icon size={18} style={{ color: s.color }} />
            <div className="text-3xl font-bold tabnum tracking-tight mt-2 leading-none" style={{ color: C.text }}>{s.value}</div>
            <div className="text-[11px] uppercase tracking-wider mt-1.5" style={{ color: C.faint }}>{s.label}</div>
          </GlassCard>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
        {/* Consistency */}
        <GlassCard>
          <SectionTitle icon={Calendar} color={C.emerald}>Consistency · 5 weeks</SectionTitle>
          <ConsistencyGrid dailyData={dailyData} />
        </GlassCard>

        {/* Bodyweight */}
        <GlassCard>
          <SectionTitle icon={Scale} color={C.emerald}
            right={
              <button onClick={onOpenWeight} className="press flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold -mt-2"
                style={{ background: `${C.emerald}1a`, border: `1px solid ${C.emerald}44`, color: C.emerald2 }}>
                <Plus size={14} /> Log
              </button>
            } />
          <div className="flex items-end gap-4 mb-3">
            <div>
              <div className="text-3xl font-bold tabnum tracking-tight" style={{ color: C.text }}>{latest != null ? latest : "—"}<span className="text-base" style={{ color: C.faint }}> kg</span></div>
              <div className="text-[11px] uppercase tracking-wider" style={{ color: C.faint }}>Latest</div>
            </div>
            {bw.length > 1 && (
              <div className="flex items-center gap-1 text-sm font-semibold tabnum mb-1"
                style={{ color: change > 0 ? C.amber : change < 0 ? C.emerald2 : C.faint }}>
                {change > 0 ? <TrendingUp size={16} /> : change < 0 ? <TrendingDown size={16} /> : null}
                {change > 0 ? "+" : ""}{change} kg total
              </div>
            )}
          </div>
          <WeightChart data={bw} />
          {bw.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {bw.slice(-6).reverse().map((e) => (
                <div key={e.id} className="flex items-center gap-1.5 rounded-lg pl-2.5 pr-1 py-1" style={{ background: C.input, border: `1px solid ${C.border}` }}>
                  <span className="text-[11px] tabnum" style={{ color: C.sub }}>{keyToDate(e.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                  <span className="text-[11px] font-bold tabnum" style={{ color: C.emerald2 }}>{e.weight}</span>
                  <button onClick={() => onRemoveWeight(e.id)} className="press grid place-items-center rounded" style={{ width: 18, height: 18, color: C.faint }}>
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}

/* ================================== Navigation ====================================== */
const TABS = [
  { id: "dashboard", label: "Hub", Icon: LayoutDashboard },
  { id: "workout", label: "Train", Icon: Dumbbell },
  { id: "nutrition", label: "Fuel", Icon: UtensilsCrossed },
  { id: "analytics", label: "Stats", Icon: BarChart3 },
];

function NavButton({ tab, active, onClick, vertical }) {
  const { Icon, label } = tab;
  if (vertical) {
    return (
      <button onClick={onClick} className="press w-full flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold"
        style={{
          background: active ? `${C.emerald}1a` : "transparent",
          border: `1px solid ${active ? `${C.emerald}44` : "transparent"}`,
          color: active ? C.emerald2 : C.sub,
          transition: "all .18s",
        }}>
        <Icon size={20} />
        {label}
        {active && <span className="ml-auto rounded-full" style={{ width: 6, height: 6, background: C.emerald2, boxShadow: `0 0 8px ${C.emerald}` }} />}
      </button>
    );
  }
  return (
    <button onClick={onClick} className="press flex-1 flex flex-col items-center gap-1 py-2.5 relative">
      <div className="grid place-items-center rounded-xl transition-all" style={{ width: 44, height: 32, background: active ? `${C.emerald}22` : "transparent", color: active ? C.emerald2 : C.faint }}>
        <Icon size={21} />
      </div>
      <span className="text-[10px] font-semibold" style={{ color: active ? C.emerald2 : C.faint }}>{label}</span>
    </button>
  );
}

/* ==================================== App =========================================== */
export default function HealthTracker() {
  const [targets, setTargets] = useState(() => storage.get("vital.targets", DEFAULT_TARGETS));
  const [profile, setProfile] = useState(() => storage.get("vital.profile", null));
  const [dailyData, setDailyData] = useState(() => storage.get("vital.daily", {}));
  const [frequent, setFrequent] = useState(() => storage.get("vital.frequent", DEFAULT_FREQUENT));
  const [bodyweight, setBodyweight] = useState(() => storage.get("vital.bodyweight", []));

  const [tab, setTab] = useState("dashboard");
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [foodModal, setFoodModal] = useState(null); // meal key
  const [exerciseModal, setExerciseModal] = useState(false);
  const [settingsModal, setSettingsModal] = useState(() => storage.get("vital.profile", null) === null); // first run → onboard
  const [weightModal, setWeightModal] = useState(false);

  useEffect(() => storage.set("vital.targets", targets), [targets]);
  useEffect(() => { if (profile) storage.set("vital.profile", profile); }, [profile]);
  useEffect(() => storage.set("vital.daily", dailyData), [dailyData]);
  useEffect(() => storage.set("vital.frequent", frequent), [frequent]);
  useEffect(() => storage.set("vital.bodyweight", bodyweight), [bodyweight]);

  const day = dailyData[selectedDate] || emptyDay();

  const totals = useMemo(() => {
    const foods = [...day.meals.breakfast, ...day.meals.lunch, ...day.meals.dinner, ...day.meals.snacks];
    return {
      consumed: Math.round(sum(foods, (f) => f.calories)),
      protein: sum(foods, (f) => f.protein),
      carbs: sum(foods, (f) => f.carbs),
      fats: sum(foods, (f) => f.fats),
    };
  }, [day]);

  const updateDay = (updater) =>
    setDailyData((prev) => {
      const base = prev[selectedDate] || emptyDay();
      return { ...prev, [selectedDate]: updater(base) };
    });

  // Food
  const addFood = (meal, food) =>
    updateDay((d) => ({ ...d, meals: { ...d.meals, [meal]: [...d.meals[meal], { ...food, id: uid() }] } }));
  const removeFood = (meal, id) =>
    updateDay((d) => ({ ...d, meals: { ...d.meals, [meal]: d.meals[meal].filter((f) => f.id !== id) } }));
  const saveFrequent = (food) => setFrequent((prev) => [{ ...food, id: uid() }, ...prev].slice(0, 40));
  const removeFrequent = (id) => setFrequent((prev) => prev.filter((f) => f.id !== id));

  // Water / burn
  const addWater = (n) => updateDay((d) => ({ ...d, water: clamp(d.water + n, 0, 60) }));
  const setBurned = (n) => updateDay((d) => ({ ...d, burned: clamp(Math.round(n), 0, 5000) }));

  // Workouts
  const addExercise = (ex) =>
    updateDay((d) => ({ ...d, workouts: [...d.workouts, { id: uid(), name: ex.name, category: ex.category, type: ex.type, sets: [] }] }));
  const removeExercise = (id) => updateDay((d) => ({ ...d, workouts: d.workouts.filter((w) => w.id !== id) }));
  const addSet = (exId, set) =>
    updateDay((d) => ({ ...d, workouts: d.workouts.map((w) => w.id === exId ? { ...w, sets: [...w.sets, { id: uid(), ...set }] } : w) }));
  const removeSet = (exId, setId) =>
    updateDay((d) => ({ ...d, workouts: d.workouts.map((w) => w.id === exId ? { ...w, sets: w.sets.filter((s) => s.id !== setId) } : w) }));

  // Bodyweight
  const addWeight = (w, date = todayKey()) =>
    setBodyweight((prev) => [...prev.filter((e) => e.date !== date), { id: uid(), date, weight: +w }].sort((a, b) => (a.date < b.date ? -1 : 1)));
  const removeWeight = (id) => setBodyweight((prev) => prev.filter((e) => e.id !== id));

  // Latest known bodyweight (for burn estimate + profile seed)
  const latestWeight = bodyweight.length ? bodyweight[bodyweight.length - 1].weight : (profile ? num(profile.weight, 75) : 75);

  const saveProfile = (p, t) => {
    setProfile(p);
    setTargets(t);
    if (!bodyweight.length && num(p.weight) > 0) addWeight(num(p.weight)); // seed the weight chart
  };

  const headerStreak = useMemo(() => {
    const set = new Set(Object.keys(dailyData).filter((k) => (dailyData[k]?.workouts?.length || 0) > 0));
    let s = 0, cur = todayKey();
    if (!set.has(cur)) cur = addDays(cur, -1);
    while (set.has(cur)) { s++; cur = addDays(cur, -1); }
    return s;
  }, [dailyData]);

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}>
      <style>{`
        .tabnum { font-variant-numeric: tabular-nums; font-feature-settings: "tnum"; }
        .press { transition: transform .12s ease, filter .15s ease; -webkit-tap-highlight-color: transparent; cursor: pointer; }
        .press:hover { filter: brightness(1.08); }
        .press:active { transform: scale(0.94); }
        @keyframes fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes sheet { from { opacity: 0; transform: translateY(24px) scale(0.98) } to { opacity: 1; transform: none } }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
        .fade-up { animation: fadeUp .45s cubic-bezier(0.34,1.2,0.4,1) both; }
        @keyframes wave { from { transform: translateX(0) } to { transform: translateX(-50%) } }
        @keyframes flash { 0%,100% { box-shadow: 0 0 0 rgba(16,185,129,0) } 50% { box-shadow: 0 0 34px rgba(16,185,129,0.55) } }
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        input[type="date"]::-webkit-calendar-picker-indicator { filter: invert(0.7); }
      `}</style>

      {/* Ambient glows */}
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0,
        background: `radial-gradient(620px circle at 12% 0%, rgba(16,185,129,0.10), transparent 55%),
                     radial-gradient(560px circle at 92% 8%, rgba(168,85,247,0.10), transparent 55%),
                     radial-gradient(640px circle at 50% 105%, rgba(34,211,238,0.07), transparent 55%)` }} />

      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 flex-col z-20 px-4 py-6"
        style={{ background: "rgba(7,13,24,0.7)", backdropFilter: "blur(20px)", borderRight: `1px solid ${C.border}` }}>
        <div className="flex items-center gap-3 px-1.5 mb-8">
          <span className="grid place-items-center rounded-2xl" style={{ width: 42, height: 42, background: `linear-gradient(135deg, ${C.emerald}, ${C.aqua})`, boxShadow: `0 8px 20px -8px ${C.emerald}` }}>
            <Activity size={22} color="#04140d" />
          </span>
          <div>
            <div className="text-lg font-extrabold tracking-tight leading-none" style={{ color: C.text }}>VITAL</div>
            <div className="text-[10px] uppercase tracking-[0.18em]" style={{ color: C.faint }}>Health OS</div>
          </div>
        </div>
        <nav className="flex flex-col gap-1.5">
          {TABS.map((t) => <NavButton key={t.id} tab={t} active={tab === t.id} onClick={() => setTab(t.id)} vertical />)}
        </nav>
        <div className="mt-auto flex flex-col gap-2">
          <div className="rounded-2xl p-4" style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.14), rgba(168,85,247,0.08))", border: `1px solid ${C.border}` }}>
            <div className="flex items-center gap-2 mb-1" style={{ color: C.emerald2 }}>
              <Flame size={16} /><span className="text-xs uppercase tracking-wider font-semibold">Streak</span>
            </div>
            <div className="text-3xl font-extrabold tabnum tracking-tight" style={{ color: C.text }}>{headerStreak}<span className="text-sm font-semibold" style={{ color: C.faint }}> days</span></div>
          </div>
          <button onClick={() => setSettingsModal(true)} className="press flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold"
            style={{ color: C.sub, border: `1px solid ${C.border}`, background: C.input }}>
            <UserIcon size={19} /> Profile & Goals
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="relative z-10 md:pl-64">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-10">
          {/* Header */}
          <header className="flex items-center justify-between mb-5 gap-3">
            <div className="flex items-center gap-3 md:hidden">
              <span className="grid place-items-center rounded-2xl" style={{ width: 40, height: 40, background: `linear-gradient(135deg, ${C.emerald}, ${C.aqua})` }}>
                <Activity size={21} color="#04140d" />
              </span>
              <div>
                <div className="text-lg font-extrabold tracking-tight leading-none" style={{ color: C.text }}>VITAL</div>
                <div className="flex items-center gap-1 text-[11px]" style={{ color: C.emerald2 }}>
                  <Flame size={11} /> {headerStreak} day streak
                </div>
              </div>
            </div>

            <div className="hidden md:block">
              <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: C.text }}>
                {TABS.find((t) => t.id === tab)?.label === "Hub" ? "Dashboard" :
                 tab === "workout" ? "Calisthenics & Strength" :
                 tab === "nutrition" ? "Nutrition Vault" : "Analytics & Streaks"}
              </h1>
              <p className="text-sm" style={{ color: C.faint }}>{isToday(selectedDate) ? "Today" : ""} {fmtLong(selectedDate)}</p>
            </div>

            {/* Date nav */}
            <div className="flex items-center gap-1.5">
              <button onClick={() => setSelectedDate((d) => addDays(d, -1))} className="press grid place-items-center rounded-xl"
                style={{ width: 40, height: 40, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}>
                <ChevronLeft size={19} />
              </button>
              <div className="px-3 h-10 flex flex-col items-center justify-center rounded-xl min-w-[112px]"
                style={{ background: C.input, border: `1px solid ${C.border}` }}>
                <span className="text-sm font-bold tabnum leading-none" style={{ color: C.text }}>
                  {isToday(selectedDate) ? "Today" : keyToDate(selectedDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
                {!isToday(selectedDate) && (
                  <button onClick={() => setSelectedDate(todayKey())} className="text-[10px] font-semibold mt-0.5" style={{ color: C.aqua2 }}>
                    Jump to today
                  </button>
                )}
              </div>
              <button onClick={() => setSelectedDate((d) => (isToday(d) ? d : addDays(d, 1)))} disabled={isToday(selectedDate)}
                className="press grid place-items-center rounded-xl"
                style={{ width: 40, height: 40, background: C.input, border: `1px solid ${C.border}`, color: isToday(selectedDate) ? C.faint : C.sub, opacity: isToday(selectedDate) ? 0.4 : 1 }}>
                <ChevronRight size={19} />
              </button>
              <button onClick={() => setSettingsModal(true)} className="press md:hidden grid place-items-center rounded-xl"
                style={{ width: 40, height: 40, background: C.input, border: `1px solid ${C.border}`, color: C.sub }}>
                <Settings size={18} />
              </button>
            </div>
          </header>

          {/* Views */}
          <div key={tab} className="fade-up">
            {tab === "dashboard" && (
              <Dashboard day={day} targets={targets} totals={totals} onWater={addWater} onBurned={setBurned} weightKg={latestWeight} />
            )}
            {tab === "workout" && (
              <WorkoutLog day={day} onAddSet={addSet} onRemoveSet={removeSet} onRemoveExercise={removeExercise} onOpenAdd={() => setExerciseModal(true)} />
            )}
            {tab === "nutrition" && (
              <Nutrition day={day} targets={targets} totals={totals} onAdd={(m) => setFoodModal(m)} onRemove={removeFood} />
            )}
            {tab === "analytics" && (
              <Analytics dailyData={dailyData} bodyweight={bodyweight} onOpenWeight={() => setWeightModal(true)} onRemoveWeight={removeWeight} />
            )}
          </div>
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 px-3 pb-3 pt-1.5"
        style={{ background: "linear-gradient(180deg, rgba(2,6,23,0), rgba(2,6,23,0.9) 40%)" }}>
        <div className="flex items-stretch rounded-2xl px-1"
          style={{ background: "rgba(10,17,30,0.9)", backdropFilter: "blur(20px)", border: `1px solid ${C.borderStrong}`, boxShadow: "0 -8px 30px -12px rgba(0,0,0,0.8)" }}>
          {TABS.map((t) => <NavButton key={t.id} tab={t} active={tab === t.id} onClick={() => setTab(t.id)} />)}
        </div>
      </nav>

      {/* Modals */}
      {foodModal && (
        <AddFoodModal meal={foodModal} frequent={frequent} onClose={() => setFoodModal(null)}
          onAdd={addFood} onSaveFrequent={saveFrequent} onRemoveFrequent={removeFrequent} />
      )}
      {exerciseModal && <AddExerciseModal onClose={() => setExerciseModal(false)} onAdd={addExercise} />}
      {settingsModal && <ProfileModal profile={profile} targets={targets} onClose={() => setSettingsModal(false)} onSave={saveProfile} />}
      {weightModal && (
        <BodyweightModal onClose={() => setWeightModal(false)} onAdd={addWeight}
          latest={bodyweight.length ? bodyweight[bodyweight.length - 1].weight : null} />
      )}
    </div>
  );
}
