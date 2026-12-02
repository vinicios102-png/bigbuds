"use strict";
/* =====================================================================
   BIG BUDS — app do time
   ===================================================================== */

/* ------------------------------------------------------------ utilidades */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const safeUrl = u => (typeof u === "string" && /^https:\/\//.test(u)) ? u : "";
const brl = c => ((c || 0) / 100).toLocaleString("pt-BR", {style: "currency", currency: "BRL"});
const nf = (n, d = 0) => Number(n || 0).toLocaleString("pt-BR", {minimumFractionDigits: d, maximumFractionDigits: d});
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => ymd(new Date());
const parseDate = s => s ? new Date(s + "T12:00:00") : null;
const fmtDate = (s, o = {day: "2-digit", month: "short", year: "numeric"}) => s ? parseDate(s).toLocaleDateString("pt-BR", o).replace(/\./g, "") : "Data a definir";
const daysUntil = s => Math.round((parseDate(s) - parseDate(todayStr())) / 86400000);
const plural = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;
const parseMoney = s => {
  s = String(s ?? "").replace(/[R$\s]/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};
const moneyIn = c => c ? (c / 100).toFixed(2).replace(".", ",") : "";
function relTime(iso) {
  if (!iso) return "";
  const d = new Date(iso), diff = (Date.now() - d) / 60000;
  if (isNaN(diff)) return "";
  if (diff < 1) return "agora";
  if (diff < 60) return `há ${Math.round(diff)} min`;
  if (diff < 1440) return `há ${Math.round(diff / 60)} h`;
  if (diff < 2880) return "ontem";
  if (diff < 10080) return `há ${Math.round(diff / 1440)} dias`;
  return d.toLocaleDateString("pt-BR", {day: "2-digit", month: "short"}).replace(".", "");
}

const API = {
  async req(method, url, body) {
    const r = await fetch(url, {method, headers: body ? {"Content-Type": "application/json"} : {}, body: body ? JSON.stringify(body) : undefined});
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { location.href = "/"; throw new Error("Sessão expirada"); }
    if (!r.ok) throw new Error(j.error || "Erro " + r.status);
    return j;
  },
  get: u => API.req("GET", u), post: (u, b) => API.req("POST", u, b || {}),
  put: (u, b) => API.req("PUT", u, b), del: u => API.req("DELETE", u),
};

/* ------------------------------------------------------------ ícones */
const I = (p, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${p}</svg>`;
const IC = {
  painel: I('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  stats: I('<path d="M3 3v18h18"/><path d="M7 15l4-5 4 3 5-7"/>'),
  agenda: I('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  caixa: I('<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.6"/>'),
  news: I('<path d="M4 4h13a2 2 0 0 1 2 2v13a1 1 0 0 0 2 0V8"/><path d="M4 4v15a2 2 0 0 0 2 2h14"/><path d="M8 8h6M8 12h6M8 16h4"/>'),
  membros: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.4 0 4 1.5 4.5 4"/>'),
  config: I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  refresh: I('<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 4v5h-5"/>'),
  pin: I('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  home: I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
  money: I('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>'),
  users: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5c1.7.6 2.7 2.2 3 5.5"/>'),
  trophy: I('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
  clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  target: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  crown: I('<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5L3 8z"/>', 'fill="currentColor"'),
  search: I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  ext: I('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  edit: I('<path d="M4 20h4L19 9l-4-4L4 16v4z"/>'),
  trash: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  cal: I('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M8 14h2M14 14h2M8 17.5h2"/>'),
  list: I('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  left: I('<path d="M15 18l-6-6 6-6"/>'), right: I('<path d="M9 18l6-6-6-6"/>'),
  fire: I('<path d="M12 22c4.4 0 7-3 7-7 0-5-5-6-4-12-3 1.5-6 5-6 8-1-1-1.5-2-1.5-3.5C5.5 9 5 11 5 15c0 4 2.6 7 7 7z"/>'),
  gamepad: I('<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3M15 12h.01M18 13.5h.01"/>'),
  bolt: I('<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>'),
  steam: I('<circle cx="15.5" cy="8.5" r="3.5"/><circle cx="8" cy="16" r="2.5"/><path d="M2 12.5l4.5 2M10.3 15l3-3.4"/>'),
  download: I('<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>'),
  upload: I('<path d="M12 21V9M7 14l5-5 5 5M4 4h16"/>'),
  key: I('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>'),
  folder: I('<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z"/>'),
  sword: I('<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/>'),
};

/* ------------------------------------------------------------ estado */
const S = {
  data: null, config: null, view: "painel", animate: true,
  metric: "kd", cmpA: null, cmpB: null, fundEvent: null,
  agendaMode: "lista", calMonth: null,
  news: null, newsLoading: false, newsFilter: "all", newsQuery: "", newsErr: "",
};
const memberById = id => S.data.members.find(m => m.id === id);
const eventById = id => S.data.events.find(e => e.id === id);

async function mutate(promise, okMsg) {
  const j = await promise;
  S.data = j.data; S.config = j.config;
  render(false);
  if (okMsg) toast(okMsg);
  return j;
}
function toast(msg, bad = false) {
  const t = document.createElement("div");
  t.className = "toast" + (bad ? " bad" : "");
  t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 300); }, bad ? 5200 : 3200);
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type}));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function openExternal(url) {
  if (!safeUrl(url)) return;
  if (S.config && S.config.server) return void window.open(url, "_blank", "noopener");
  API.post("/api/open", {url}).catch(() => window.open(url, "_blank", "noopener"));
}

/* ------------------------------------------------------------ domínio */
const KINDS = [
  {v: "encontro", l: "Encontro / casa"}, {v: "campeonato", l: "Campeonato"},
  {v: "major", l: "Major"}, {v: "online", l: "Online"}, {v: "outro", l: "Outro"},
];
const KIND_PILL = {encontro: "lime", campeonato: "cyan", major: "amber", online: "violet", outro: ""};
const kindLabel = v => (KINDS.find(k => k.v === v) || KINDS[4]).l;
const isPast = e => e.done || (!!(e.end || e.start) && (e.end || e.start) < todayStr());
const byDate = (a, b) => (a.start || "9999").localeCompare(b.start || "9999");
const upcoming = () => S.data.events.filter(e => !isPast(e)).sort(byDate);
const pastEvents = () => S.data.events.filter(isPast).sort((a, b) => (b.start || "0000").localeCompare(a.start || "0000"));
const nextEvent = () => { const up = upcoming(); return up.find(e => e.start) || up[0] || null; };

function metrics(m) {
  const st = m && m.stats; if (!st) return null;
  const g = k => Number(st[k] || 0);
  const kills = g("total_kills"), deaths = g("total_deaths"), mp = g("total_matches_played"), rounds = g("total_rounds_played");
  return {
    kills, deaths, kd: deaths ? kills / deaths : kills,
    hs: kills ? g("total_kills_headshot") / kills * 100 : 0,
    acc: g("total_shots_fired") ? g("total_shots_hit") / g("total_shots_fired") * 100 : 0,
    winrate: mp ? g("total_matches_won") / mp * 100 : 0,
    adr: rounds ? g("total_damage_done") / rounds : 0,
    mvps: g("total_mvps"), matches: mp, wins: g("total_matches_won"), rounds,
    hours: m.playtime ? m.playtime.forever / 60 : g("total_time_played") / 3600,
    hours2w: m.playtime ? m.playtime.two_weeks / 60 : 0,
    planted: g("total_planted_bombs"), defused: g("total_defused_bombs"),
    knife: g("total_kills_knife"), pistol: g("total_wins_pistolround"), money: g("total_money_earned"),
    last: {k: g("last_match_kills"), d: g("last_match_deaths"), mvp: g("last_match_mvps"), dmg: g("last_match_damage")},
  };
}
const METRICS = [
  {k: "kd", l: "K/D", d: 2}, {k: "hs", l: "HS%", d: 1, suf: "%"}, {k: "winrate", l: "Vitórias", d: 1, suf: "%"},
  {k: "adr", l: "ADR", d: 1}, {k: "acc", l: "Precisão", d: 1, suf: "%"}, {k: "mvps", l: "MVPs", d: 0},
  {k: "kills", l: "Abates", d: 0}, {k: "hours", l: "Horas", d: 0}, {k: "hours2w", l: "2 semanas", d: 1, suf: "h"},
];
const RADAR = ["kd", "hs", "winrate", "adr", "acc", "mvps"];
const mdef = k => METRICS.find(x => x.k === k);
const fmtM = (k, v) => { const d = mdef(k); return nf(v, d.d) + (d.suf || ""); };
const NOT_WEAPONS = new Set(["headshot", "enemy_weapon", "enemy_blinded", "knife_fight", "against_zoomed_sniper", "molotov", "taser"]);
function weapons(m) {
  if (!m.stats) return [];
  return Object.entries(m.stats).filter(([k]) => k.startsWith("total_kills_") && !NOT_WEAPONS.has(k.slice(12)))
    .map(([k, v]) => ({w: k.slice(12).toUpperCase(), v})).sort((a, b) => b.v - a.v).slice(0, 8);
}
const ranked = () => S.data.members.map(m => ({m, x: metrics(m)})).filter(r => r.x);

function avatar(m, size = "", withStatus = false) {
  const url = safeUrl(m && m.steam && m.steam.avatar);
  const inner = url ? `<img class="av ${size}" src="${esc(url)}" alt="" referrerpolicy="no-referrer">`
    : `<div class="av ${size}">${esc(((m && m.nick) || "?").slice(0, 2).toUpperCase())}</div>`;
  if (!withStatus || !m.steam) return inner;
  const st = m.steam.game ? "play" : m.steam.state ? "on" : "";
  return `<span class="av-wrap">${inner}<span class="st ${st}"></span></span>`;
}
function statusText(m) {
  const s = m.steam; if (!s) return "";
  if (s.game) return `Jogando ${esc(s.game)}`;
  return s.state ? "Online" : "Offline";
}
function teamAge(founded) {
  if (!founded) return "";
  const f = parseDate(founded), n = new Date();
  let months = (n.getFullYear() - f.getFullYear()) * 12 + n.getMonth() - f.getMonth();
  if (n.getDate() < f.getDate()) months--;
  const y = Math.floor(months / 12), mo = months % 12;
  return [y ? plural(y, "ano", "anos") : "", mo ? plural(mo, "mês", "meses") : ""].filter(Boolean).join(" e ") || "menos de 1 mês";
}
function fundTotals(eventId) {
  let inn = 0, out = 0;
  for (const f of S.data.fund) {
    if (eventId && f.event_id !== eventId) continue;
    if (f.type === "entrada") inn += f.amount; else out += f.amount;
  }
  return {inn, out, bal: inn - out};
}
const participants = e => (e.attendees && e.attendees.length ? e.attendees.map(memberById).filter(Boolean) : S.data.members);

/* ------------------------------------------------------------ componentes gráficos */
function donut(pct, label, sub, size = 170) {
  const r = 70, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return `<div class="donut" style="width:${size}px;height:${size}px"><svg viewBox="0 0 170 170">
    <defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4fae15"/><stop offset="1" stop-color="#9dff3a"/></linearGradient></defs>
    <circle cx="85" cy="85" r="${r}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="14"/>
    <circle class="arc" cx="85" cy="85" r="${r}" fill="none" stroke="url(#dg)" stroke-width="14" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c}" data-offset="${c * (1 - p / 100)}" style="filter:drop-shadow(0 0 6px rgba(157,255,58,.5))"/>
  </svg><div class="c"><b>${label}</b><span>${sub}</span></div></div>`;
}
function sparkline(m) {
  const h = (m.history || []).filter(s => s.deaths > 0);
  if (h.length < 2) return "";
  const vals = h.map(s => s.kills / s.deaths), lo = Math.min(...vals), hi = Math.max(...vals), span = (hi - lo) || .01;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * 200).toFixed(1)},${(30 - (v - lo) / span * 26).toFixed(1)}`).join(" ");
  const up = vals[vals.length - 1] >= vals[0];
  return `<svg class="spark" viewBox="0 0 200 34" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${up ? "var(--lime)" : "var(--red)"}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
function radar(a, b) {
  const all = ranked(), max = {};
  RADAR.forEach(k => max[k] = Math.max(...all.map(r => r.x[k]), 0.0001));
  const N = RADAR.length, cx = 160, cy = 150, R = 110;
  const pt = (i, f) => { const ang = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + Math.cos(ang) * R * f, cy + Math.sin(ang) * R * f]; };
  const poly = x => RADAR.map((k, i) => pt(i, Math.max(.04, x[k] / max[k])).map(n => n.toFixed(1)).join(",")).join(" ");
  let g = "";
  [.25, .5, .75, 1].forEach(f => g += `<polygon points="${RADAR.map((_, i) => pt(i, f).join(",")).join(" ")}" fill="none" stroke="rgba(255,255,255,.07)"/>`);
  RADAR.forEach((k, i) => {
    const [x, y] = pt(i, 1), [lx, ly] = pt(i, 1.18);
    g += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(255,255,255,.07)"/><text x="${lx}" y="${ly + 4}" text-anchor="middle">${mdef(k).l}</text>`;
  });
  return `<svg class="radar" viewBox="0 0 320 300" style="width:100%;max-width:420px">${g}
    ${b ? `<polygon points="${poly(b)}" fill="rgba(56,225,255,.18)" stroke="var(--cyan)" stroke-width="2"/>` : ""}
    ${a ? `<polygon points="${poly(a)}" fill="rgba(157,255,58,.2)" stroke="var(--lime)" stroke-width="2"/>` : ""}</svg>`;
}
const countAttr = (v, fmt) => `data-count="${v}" data-fmt="${fmt}"`;
const fmtCount = (v, fmt) => fmt === "brl" ? brl(v) : fmt.startsWith("d") ? nf(v, +fmt.slice(1)) : nf(v);

/* ------------------------------------------------------------ casca */
const NAV = [
  ["painel", "Painel", "geral"], ["stats", "Estatísticas", "geral"], ["news", "Notícias", "geral"],
  ["agenda", "Agenda", "time"], ["caixa", "Fundo de caixa", "time"], ["membros", "Membros", "time"],
  ["config", "Configurações", "sistema"],
];
const TITLES = {
  painel: ["Painel", "Visão geral do time"], stats: ["Estatísticas", "Números do CS de cada jogador via Steam"],
  news: ["Notícias", "O que está rolando no cenário — Draft5 e HLTV"], agenda: ["Agenda", "Encontros, campeonatos e a nossa história"],
  caixa: ["Fundo de caixa", "A vaquinha das viagens do Big Buds"], membros: ["Membros", "O elenco e os perfis Steam"],
  config: ["Configurações", "Time, Steam e dados compartilhados"],
};

function renderSide() {
  const d = S.data, t = d.team;
  const online = d.members.filter(m => m.steam && (m.steam.state || m.steam.game));
  let groups = "", last = "";
  for (const [k, l, g] of NAV) {
    if (g !== last) { groups += `<div class="nav-label">${{geral: "Geral", time: "Time", sistema: "Sistema"}[g]}</div>`; last = g; }
    const badge = k === "agenda" && upcoming().length ? `<span class="badge">${upcoming().length}</span>` : "";
    groups += `<button class="nav-btn ${S.view === k ? "active" : ""}" data-action="go" data-v="${k}">${IC[k]}${l}${badge}</button>`;
  }
  $("#side").innerHTML = `
    <div class="brand"><img src="/logo.png" alt=""><div><b>${esc(t.name.toUpperCase())}</b><small>Counter-Strike · desde ${t.founded ? parseDate(t.founded).getFullYear() : ""}</small></div></div>
    ${groups}
    <div class="side-foot">
      <div class="online-title"><span style="width:7px;height:7px;border-radius:50%;background:${online.length ? "var(--lime)" : "#555"};box-shadow:${online.length ? "0 0 8px var(--lime)" : "none"}"></span>Online agora · ${online.length}</div>
      ${online.slice(0, 5).map(m => `<div class="online-row">${avatar(m, "xs", true)}<span class="ellipsis">${esc(m.nick)}</span><small>${m.steam.game ? esc(m.steam.game) : "online"}</small></div>`).join("") || `<div class="xs dim">Ninguém online (dados da última atualização)</div>`}
      <div class="side-meta">${plural(d.members.length, "membro", "membros")} · RJ · SP · PR · RS<br>Ctrl+K para atalhos</div>
    </div>`;
}
function renderTop() {
  const [t, sub] = TITLES[S.view];
  const ne = nextEvent();
  const dd = ne && ne.start ? daysUntil(ne.start) : null;
  $("#top").innerHTML = `
    <div><h1>${t}</h1><div class="crumb">${sub}</div></div>
    <div class="spacer"></div>
    ${ne ? `<div class="chip-top click" data-action="go" data-v="agenda" title="${esc(ne.title)}">${IC.fire.replace("<svg", '<svg style="width:15px;height:15px;color:var(--amber)"')}Próximo encontro <b>${dd === null ? "a definir" : dd <= 0 ? "é hoje!" : "em " + plural(dd, "dia", "dias")}</b></div>` : ""}
    <div class="chip-top">Caixa <b>${brl(fundTotals().bal)}</b></div>
    <div class="chip-top click" data-action="palette">${IC.search.replace("<svg", '<svg style="width:15px;height:15px"')}Buscar <kbd>Ctrl</kbd><kbd>K</kbd></div>
    <div class="chip-top"><b id="clock">--:--</b></div>`;
  tickClock();
}
function render(animate = true) {
  S.animate = animate;
  renderSide(); renderTop();
  const v = $("#view");
  v.innerHTML = `<div class="${animate ? "view-in" : ""}">${VIEWS[S.view]()}</div>`;
  afterRender(v, animate);
}
function afterRender(root, animate) {
  // contadores
  $$("[data-count]", root).forEach(el => {
    const to = Number(el.dataset.count), fmt = el.dataset.fmt;
    if (!animate || !to) { el.textContent = fmtCount(to, fmt); return; }
    const t0 = performance.now(), dur = 1100;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmtCount(fmt === "int" ? Math.round(to * e) : to * e, fmt);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  // barras e donuts
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $$("[data-w]", root).forEach(el => el.style.width = el.dataset.w + "%");
    $$("circle[data-offset]", root).forEach(el => el.style.strokeDashoffset = el.dataset.offset);
  }));
  $$("img[data-hide-err]", root).forEach(img => img.addEventListener("error", () => img.style.visibility = "hidden", {once: true}));
  tickCountdown();
}

/* ------------------------------------------------------------ telas */
const VIEWS = {};

VIEWS.painel = () => {
  const d = S.data, ne = nextEvent(), tot = fundTotals();
  const goalEv = upcoming().find(e => e.goal > 0);
  const rk = ranked();
  const hours = rk.reduce((s, r) => s + r.x.hours, 0);
  const cd = ne && ne.start ? `<div class="cd" data-countdown="${esc(ne.start)}T00:00:00">
      <div><b data-u="d">0</b><span>dias</span></div><div><b data-u="h">00</b><span>horas</span></div><div><b data-u="m">00</b><span>min</span></div><div><b data-u="s">00</b><span>seg</span></div></div>`
    : `<div class="cd"><div style="min-width:180px"><b style="font-size:20px">A definir</b><span>data do encontro</span></div></div>`;

  // pódio K/D
  const top = rk.slice().sort((a, b) => b.x.kd - a.x.kd).slice(0, 3);
  const podium = top.length ? `<div class="podium">${[1, 0, 2].map(i => top[i] ? `<div class="pod p${i + 1}">
      <div class="crown">${i === 0 ? IC.crown : ""}</div>${avatar(top[i].m, i === 0 ? "lg" : "")}
      <b class="n">${esc(top[i].m.nick)}</b><div class="v">${nf(top[i].x.kd, 2)}</div><div class="block">${i + 1}</div></div>` : "<div></div>").join("")}</div>`
    : `<div class="empty">${IC.trophy}<div>O pódio aparece quando os perfis Steam forem atualizados.</div><button class="btn sm mt" data-action="go" data-v="membros">Cadastrar perfis</button></div>`;

  // caixa
  let fund;
  if (goalEv) {
    const t = fundTotals(goalEv.id), pct = t.inn / goalEv.goal * 100;
    fund = `<div class="row" style="gap:22px;align-items:center">${donut(pct, nf(Math.min(pct, 999)) + "%", "da meta")}
      <div class="grow"><div class="xs dim" style="text-transform:uppercase;letter-spacing:1px;font-weight:600">Meta da viagem</div>
      <div style="font-family:var(--display);font-size:17px;font-weight:600;margin:2px 0 10px">${esc(goalEv.title)}</div>
      <div class="kpi"><div><div class="val lime" ${countAttr(t.inn, "brl")}>${brl(t.inn)}</div><div class="hint">de ${brl(goalEv.goal)} · faltam ${brl(Math.max(0, goalEv.goal - t.inn))}</div></div></div>
      <button class="btn primary sm mt" data-action="new-fund" data-type="entrada">${IC.plus}Contribuir</button></div></div>`;
  } else {
    fund = `<div class="kpi"><div><div class="lbl">Saldo</div><div class="val" ${countAttr(tot.bal, "brl")}>${brl(tot.bal)}</div><div class="hint">Defina a meta da próxima viagem na Agenda.</div></div></div>`;
  }

  // jogos e notícias
  ensureNews();
  const news = S.news ? S.news.items.slice(0, 5) : null;
  const matches = S.news ? S.news.matches.slice(0, 4) : null;

  const tl = pastEvents().reverse().concat(upcoming());
  return `<div class="stagger">
  <section class="hero">
    <img class="hero-logo" src="/logo.png" alt="Big Buds">
    <div style="position:relative;z-index:1">
      <h1>${esc(d.team.name.toUpperCase())}</h1>
      <div class="tag">Juntos há <b>${esc(teamAge(d.team.founded))}</b> · ${plural(d.members.length, "membro", "membros")} · ${plural(pastEvents().length, "encontro", "encontros")} na conta</div>
      <div class="cities"><span>Rio de Janeiro</span><span>São Paulo</span><span>Paraná</span><span>Porto Alegre</span></div>
    </div>
    <div class="hero-right">
      <div class="lbl">${ne ? "Contagem para o próximo encontro" : "Próximo encontro"}</div>
      <div class="ev">${ne ? esc(ne.title) : "Nenhum evento marcado"}</div>
      ${cd}
      <div class="hero-actions">${ne ? "" : `<button class="btn primary" data-action="new-event">${IC.plus}Marcar encontro</button>`}
        <button class="btn" data-action="refresh-all">${IC.refresh}Atualizar stats</button></div>
    </div>
  </section>

  <div class="grid g4 mt">
    <div class="card hover kpi"><div class="ico">${IC.users}</div><div><div class="lbl">Elenco</div><div class="val" ${countAttr(d.members.length, "int")}>${d.members.length}</div><div class="hint">jogadores</div></div></div>
    <div class="card hover kpi"><div class="ico cyan">${IC.pin}</div><div><div class="lbl">Encontros</div><div class="val" ${countAttr(pastEvents().length, "int")}>${pastEvents().length}</div><div class="hint">${upcoming().length} por vir</div></div></div>
    <div class="card hover kpi"><div class="ico amber">${IC.money}</div><div><div class="lbl">Caixa</div><div class="val" ${countAttr(tot.bal, "brl")}>${brl(tot.bal)}</div><div class="hint">${brl(tot.inn)} arrecadado</div></div></div>
    <div class="card hover kpi"><div class="ico violet">${IC.clock}</div><div><div class="lbl">Horas de CS</div><div class="val" ${countAttr(Math.round(hours), "int")}>${nf(hours)}</div><div class="hint">somando o time</div></div></div>
  </div>

  <div class="grid g3 mt">
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.trophy}</span>Pódio K/D</h2><button class="btn ghost sm" data-action="go" data-v="stats">Ver ranking</button></div>${podium}</div>
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.caixa}</span>Fundo da viagem</h2><button class="btn ghost sm" data-action="go" data-v="caixa">Abrir</button></div>${fund}</div>
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.gamepad}</span>Próximos jogos</h2><span class="xs dim">Draft5</span></div>
      ${matches === null ? skelRows(4, 62) : matches.length ? `<div class="grid" style="gap:8px">${matches.map(matchRow).join("")}</div>` : `<div class="empty">Sem jogos agora.</div>`}</div>
  </div>

  <div class="split mt">
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.news}</span>Últimas do cenário</h2><button class="btn ghost sm" data-action="go" data-v="news">Todas as notícias</button></div>
      ${news === null ? skelRows(5, 70) : news.length ? news.map(newsRow).join("") : `<div class="empty">Não consegui carregar as notícias.</div>`}</div>
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.users}</span>Elenco</h2><button class="btn ghost sm" data-action="go" data-v="membros">Gerenciar</button></div>
      ${d.members.map(m => { const x = metrics(m); return `<div class="row" style="padding:7px 0">${avatar(m, "sm", true)}<div class="grow who"><div><b>${esc(m.nick)}</b><small>${esc(m.city || "")}</small></div></div>
        <span class="num" style="font-family:var(--display);font-weight:700">${x ? nf(x.kd, 2) : "—"}</span><span class="xs dim">K/D</span></div>`; }).join("")}</div>
  </div>

  <div class="card mt"><div class="card-h"><h2><span class="ic">${IC.pin}</span>Nossa história</h2><span class="xs dim">${plural(tl.length, "evento", "eventos")}</span></div>
    <div class="tl">${tl.map(e => `<div class="tl-item ${isPast(e) ? "" : "future"}" data-action="edit-event" data-id="${e.id}" style="cursor:pointer">
      <div class="yr">${e.start ? e.start.slice(0, 4) : "????"}</div><b>${esc(e.title)}</b><div class="xs muted">${esc(fmtDate(e.start))}${e.city ? " · " + esc(e.city) : ""}</div>
      <div class="mt" style="margin-top:8px"><span class="pill ${KIND_PILL[e.kind]}">${esc(kindLabel(e.kind))}</span> ${isPast(e) ? "" : '<span class="pill lime">próximo</span>'}</div></div>`).join("") || `<div class="empty grow">Sem eventos.</div>`}</div></div>
  </div>`;
};

VIEWS.stats = () => {
  const d = S.data, k = S.metric, rk = ranked().sort((a, b) => b.x[k] - a.x[k]);
  const max = Math.max(...rk.map(r => r.x[k]), .0001);
  const lastUp = d.members.map(m => m.updated_at).filter(Boolean).sort().pop();
  if (!S.cmpA || !memberById(S.cmpA)) S.cmpA = rk[0] ? rk[0].m.id : null;
  if (!S.cmpB || !memberById(S.cmpB) || S.cmpB === S.cmpA) S.cmpB = rk[1] ? rk[1].m.id : null;
  const A = memberById(S.cmpA), B = memberById(S.cmpB), xa = metrics(A), xb = metrics(B);
  const opts = sel => rk.map(r => `<option value="${r.m.id}" ${r.m.id === sel ? "selected" : ""}>${esc(r.m.nick)}</option>`).join("");
  const top3 = rk.slice(0, 3);
  const podium = top3.length ? `<div class="podium">${[1, 0, 2].map(i => top3[i] ? `<div class="pod p${i + 1}"><div class="crown">${i === 0 ? IC.crown : ""}</div>${avatar(top3[i].m, i === 0 ? "lg" : "")}<b class="n">${esc(top3[i].m.nick)}</b><div class="v">${fmtM(k, top3[i].x[k])}</div><div class="block">${i + 1}</div></div>` : "<div></div>").join("")}</div>` : "";

  return `
  <div class="page-head"><div class="seg">${METRICS.map(x => `<button class="${x.k === k ? "on lime" : ""}" data-action="metric" data-v="${x.k}">${x.l}</button>`).join("")}</div>
    <div class="row"><span class="xs dim">${lastUp ? "Atualizado " + esc(relTime(lastUp)) : "Nunca atualizado"}</span><button class="btn primary" data-action="refresh-all">${IC.refresh}Atualizar todos</button></div></div>
  ${!S.config.has_key ? `<div class="note warn" style="margin-bottom:18px">Para puxar os números, cadastre a <b>Steam Web API Key</b> em <a href="#" data-action="go" data-v="config">Configurações</a>. Só uma pessoa do time precisa atualizar: os dados ficam salvos no arquivo compartilhado.</div>` : ""}
  ${rk.length ? `
  <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.3fr)">
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.trophy}</span>Top 3 · ${mdef(k).l}</h2></div>${podium}</div>
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.stats}</span>Ranking · ${mdef(k).l}</h2></div>
      <div class="rank-list">${rk.map((r, i) => `<div class="rank"><div class="pos">${i + 1}</div><div class="who">${avatar(r.m, "xs")}<b>${esc(r.m.nick)}</b></div>
        <div class="track"><i data-w="${Math.max(2, r.x[k] / max * 100)}"></i></div><div class="v">${fmtM(k, r.x[k])}</div></div>`).join("")}</div></div>
  </div>
  ${rk.length > 1 ? `<div class="card mt"><div class="card-h"><h2><span class="ic">${IC.sword}</span>Comparador 1x1</h2>
      <div class="row"><select data-action="cmp" data-v="a" style="border-color:rgba(157,255,58,.5)">${opts(S.cmpA)}</select><span class="dim">vs</span><select data-action="cmp" data-v="b" style="border-color:rgba(56,225,255,.5)">${opts(S.cmpB)}</select></div></div>
    <div class="grid g2" style="align-items:center"><div style="display:grid;place-items:center">${radar(xa, xb)}</div>
      <table class="h2h"><tbody><tr><td><div class="who" style="justify-content:flex-end"><b class="lime">${esc(A.nick)}</b>${avatar(A, "sm")}</div></td><td class="mid">vs</td><td><div class="who">${avatar(B, "sm")}<b class="cyan">${esc(B.nick)}</b></div></td></tr>
      ${METRICS.map(x => { const va = xa[x.k], vb = xb[x.k]; return `<tr><td class="${va > vb ? "win" : ""}">${fmtM(x.k, va)}</td><td class="mid">${x.l}</td><td class="${vb > va ? "win b" : ""}">${fmtM(x.k, vb)}</td></tr>`; }).join("")}
      </tbody></table></div></div>` : ""}` : `<div class="empty">${IC.stats}<div>Ainda sem estatísticas. Cadastre o link Steam de cada um em <a href="#" data-action="go" data-v="membros">Membros</a> e clique em Atualizar.</div></div>`}

  <h2 class="t mt2" style="margin-bottom:14px"><span class="ic">${IC.users}</span>Jogadores</h2>
  <div class="grid g-auto stagger">${d.members.map(m => playerCard(m, rk.findIndex(r => r.m.id === m.id))).join("")}</div>
  <p class="xs dim mt2">Dados da API oficial da Steam (estatísticas de carreira do Counter-Strike). O perfil e os “Detalhes de jogo” precisam estar públicos. Horas vêm da biblioteca Steam.</p>`;
};
function playerCard(m, pos) {
  const x = metrics(m);
  return `<div class="card hover pcard"><div class="banner"></div>
    <div class="head">${avatar(m, "lg", true)}<div class="who" style="padding-bottom:4px"><div><b style="font-family:var(--display);font-size:17px">${esc(m.nick)}</b><small>${esc(m.steam ? m.steam.personaname : m.name || "")}</small></div></div>
      ${pos >= 0 ? `<div class="rankb">#${pos + 1}</div>` : ""}</div>
    <div class="xs muted" style="margin-top:8px">${esc(m.city || "")}${m.steam ? " · " + statusText(m) : ""}</div>
    ${x ? `<div class="sgrid"><div><span>K/D</span><b>${nf(x.kd, 2)}</b></div><div><span>HS%</span><b>${nf(x.hs, 1)}</b></div><div><span>Win%</span><b>${nf(x.winrate, 1)}</b></div>
      <div><span>ADR</span><b>${nf(x.adr, 1)}</b></div><div><span>MVPs</span><b>${nf(x.mvps)}</b></div><div><span>Horas</span><b>${nf(x.hours)}</b></div></div>${sparkline(m)}`
      : `<p class="small muted" style="margin:14px 0 0">${m.steam_input ? "Clique em Atualizar para puxar os dados." : "Sem perfil Steam cadastrado."}</p>`}
    ${m.error ? `<p class="xs red" style="margin:10px 0 0">${esc(m.error)}</p>` : ""}
    <div class="row wrap" style="margin-top:14px">
      ${x ? `<button class="btn sm" data-action="member-detail" data-id="${m.id}">Detalhes</button>` : ""}
      ${m.steam_input ? `<button class="btn sm ghost" data-action="refresh" data-id="${m.id}">${IC.refresh}Atualizar</button>` : `<button class="btn sm" data-action="edit-member" data-id="${m.id}">${IC.steam}Adicionar Steam</button>`}
      ${m.steam && safeUrl(m.steam.profileurl) ? `<button class="btn sm ghost" data-action="ext" data-url="${esc(m.steam.profileurl)}">${IC.ext}Steam</button>` : ""}
    </div></div>`;
}

VIEWS.news = () => {
  ensureNews();
  const n = S.news;
  const head = `<div class="page-head">
    <div class="seg">${[["all", "Tudo"], ["draft5", "Draft5"], ["hltv", "HLTV"]].map(([k, l]) => `<button class="${S.newsFilter === k ? "on lime" : ""}" data-action="news-filter" data-v="${k}">${l}${n ? ` <span class="dim">${k === "all" ? n.items.length : n.items.filter(i => i.source === k).length}</span>` : ""}</button>`).join("")}</div>
    <div class="row"><div class="search">${IC.search}<input id="news-q" placeholder="Buscar notícia, time, jogador…" value="${esc(S.newsQuery)}"></div>
      <span class="xs dim">${n ? "Atualizado " + esc(relTime(n.updated_at)) : ""}</span>
      <button class="btn" data-action="news-refresh" ${S.newsLoading ? "disabled" : ""}>${S.newsLoading ? '<span class="spin"></span>' : IC.refresh}Atualizar</button></div></div>`;
  if (!n) return head + (S.newsErr ? `<div class="empty">${esc(S.newsErr)}</div>` : `<div class="split"><div class="grid g-auto">${Array(6).fill('<div class="skel" style="height:260px"></div>').join("")}</div><div class="skel" style="height:500px"></div></div>`);
  const q = S.newsQuery.trim().toLowerCase();
  const items = n.items.filter(i => (S.newsFilter === "all" || i.source === S.newsFilter) && (!q || (i.title + " " + i.subtitle).toLowerCase().includes(q)));
  const feat = items.find(i => i.image) || null;
  const rest = items.filter(i => i !== feat);
  return head + `
  ${n.errors && n.errors.length ? `<div class="note warn" style="margin-bottom:16px">Algumas fontes falharam: ${esc(n.errors.join(" · "))}</div>` : ""}
  <div class="split">
    <div>
      ${feat ? `<div class="news-feat" data-action="ext" data-url="${esc(feat.url)}"><img src="${esc(safeUrl(feat.image))}" alt="" referrerpolicy="no-referrer" data-hide-err>
        <div class="ct"><span class="pill ${feat.source === "hltv" ? "hltv" : "d5"}">${feat.source === "hltv" ? "HLTV" : "DRAFT5"}</span> <span class="xs muted">${esc(relTime(feat.date))}</span>
        <h2>${esc(feat.title)}</h2>${feat.subtitle ? `<p>${esc(feat.subtitle)}</p>` : ""}</div></div>` : ""}
      <div class="grid g-auto mt">${rest.slice(0, 90).map(newsCard).join("") || `<div class="empty">Nada encontrado para “${esc(S.newsQuery)}”.</div>`}</div>
    </div>
    <div style="position:sticky;top:0">
      <div class="card"><div class="card-h"><h2><span class="ic">${IC.gamepad}</span>Jogos</h2><span class="xs dim">Draft5</span></div>
        ${n.matches.length ? `<div class="grid" style="gap:8px">${n.matches.slice(0, 12).map(matchRow).join("")}</div>` : `<div class="empty">Sem jogos listados agora.</div>`}</div>
      <p class="xs dim" style="margin-top:12px">Clique numa notícia para abrir no seu navegador. Manchetes do HLTV via Google Notícias. Se o HLTV não abrir, seu provedor pode estar bloqueando o site; mudar o DNS do PC para 1.1.1.1 resolve.</p>
    </div>
  </div>`;
};
function newsCard(i) {
  const src = i.source === "hltv" ? "hltv" : "draft5";
  return `<div class="card hover ncard" data-action="ext" data-url="${esc(i.url)}">
    <div class="img">${safeUrl(i.image) ? `<img src="${esc(i.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hide-err>` : `<div class="ph ${src}">${src === "hltv" ? "HLTV" : "DRAFT5"}</div>`}
      <span class="pill ${src === "hltv" ? "hltv" : "d5"}">${src === "hltv" ? "HLTV" : "DRAFT5"}</span></div>
    <div class="bd"><h3>${esc(i.title)}</h3>${i.subtitle ? `<p>${esc(i.subtitle)}</p>` : ""}<div class="tm">${esc(relTime(i.date)) || "&nbsp;"}</div></div></div>`;
}
function newsRow(i) {
  const src = i.source === "hltv" ? "hltv" : "draft5";
  return `<div class="nrow" data-action="ext" data-url="${esc(i.url)}"><div class="th">${safeUrl(i.image) ? `<img src="${esc(i.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hide-err>` : `<div class="ph ${src}">${src === "hltv" ? "HLTV" : "D5"}</div>`}</div>
    <div class="grow"><b>${esc(i.title)}</b><div class="xs dim" style="margin-top:3px"><span class="pill ${src === "hltv" ? "hltv" : "d5"}" style="font-size:9.5px;padding:0 6px">${src === "hltv" ? "HLTV" : "DRAFT5"}</span> ${esc(relTime(i.date))}</div></div></div>`;
}
function matchRow(m) {
  const d = m.date ? new Date(m.date) : null;
  const today = d && ymd(d) === todayStr();
  const tomorrow = d && ymd(d) === ymd(new Date(Date.now() + 86400000));
  const hasScore = m.teams.some(t => t.score !== "");
  const team = t => `<div class="tm">${safeUrl(t.logo) ? `<img src="${esc(t.logo)}" alt="" referrerpolicy="no-referrer" data-hide-err>` : `<span style="width:18px"></span>`}<span class="ellipsis">${esc(t.name)}</span></div>`;
  return `<div class="match" data-action="ext" data-url="${esc(m.url)}">
    <div class="tour"><span class="ellipsis">${esc(m.tournament)}</span><span>${m.live ? '<span class="live">AO VIVO</span>' : esc(m.format)}</span></div>
    ${team(m.teams[0])}
    <div class="when">${hasScore ? `<span class="sc">${esc(m.teams[0].score)} : ${esc(m.teams[1].score)}</span>` : d ? `${pad(d.getHours())}:${pad(d.getMinutes())}<small>${today ? "hoje" : tomorrow ? "amanhã" : d.toLocaleDateString("pt-BR", {day: "2-digit", month: "2-digit"})}</small>` : ""}</div>
    ${team(m.teams[1])}</div>`;
}
const skelRows = (n, h) => `<div class="grid" style="gap:8px">${Array(n).fill(`<div class="skel" style="height:${h}px"></div>`).join("")}</div>`;
let newsReq = null;
function ensureNews(force = false) {
  const fresh = S.news && Date.now() - S.newsAt < 10 * 60000;
  if ((fresh && !force) || newsReq) return;
  S.newsLoading = true; S.newsErr = "";
  newsReq = API.get("/api/news" + (force ? "?force=1" : ""))
    .then(j => { S.news = j; S.newsAt = Date.now(); if (force) toast(`${j.items.length} notícias carregadas`); })
    .catch(e => { S.newsErr = "Não consegui buscar as notícias: " + e.message; if (force) toast(S.newsErr, true); })
    .finally(() => { S.newsLoading = false; newsReq = null; if (["news", "painel"].includes(S.view)) render(false); });
}

VIEWS.agenda = () => {
  const up = upcoming(), past = pastEvents();
  const head = `<div class="page-head"><div class="seg"><button class="${S.agendaMode === "lista" ? "on lime" : ""}" data-action="agenda-mode" data-v="lista">Lista</button><button class="${S.agendaMode === "cal" ? "on lime" : ""}" data-action="agenda-mode" data-v="cal">Calendário</button></div>
    <button class="btn primary" data-action="new-event">${IC.plus}Novo evento</button></div>`;
  if (S.agendaMode === "cal") return head + calendar();
  return head + `
  <h2 class="t" style="margin-bottom:14px"><span class="ic">${IC.fire}</span>Próximos</h2>
  <div class="grid stagger">${up.map(eventCard).join("") || `<div class="empty">${IC.cal}<div>Nenhum evento futuro. Bora marcar o próximo encontro na casa?</div><button class="btn primary sm mt" data-action="new-event">${IC.plus}Novo evento</button></div>`}</div>
  <h2 class="t" style="margin:34px 0 14px"><span class="ic">${IC.trophy}</span>Já realizados</h2>
  <div class="grid stagger">${past.map(eventCard).join("") || `<div class="empty">Nada por aqui ainda.</div>`}</div>`;
};
function eventCard(e) {
  const past = isPast(e), dd = e.start && !past ? daysUntil(e.start) : null;
  const d = parseDate(e.start), ppl = (e.attendees || []).map(memberById).filter(Boolean);
  let goal = "";
  if (e.goal > 0) {
    const t = fundTotals(e.id), pct = Math.min(100, t.inn / e.goal * 100);
    goal = `<div style="max-width:420px;margin-top:10px"><div class="row between xs" style="margin-bottom:5px"><span class="muted">Caixa ${brl(t.inn)} de ${brl(e.goal)}</span><b class="lime">${nf(pct)}%</b></div><div class="bar-p thin ${pct >= 100 ? "done" : ""}"><i data-w="${pct}"></i></div></div>`;
  }
  return `<div class="card hover evc">
    <div class="dbox ${past ? "past" : ""} ${d ? "" : "tbd"}">${d ? `<b>${pad(d.getDate())}</b><span>${d.toLocaleDateString("pt-BR", {month: "short"}).replace(".", "")} ${String(d.getFullYear()).slice(2)}</span>` : "<b>?</b><span>a definir</span>"}</div>
    <div style="min-width:0"><h3>${esc(e.title)} <span class="pill ${KIND_PILL[e.kind]}">${esc(kindLabel(e.kind))}</span>${dd !== null ? ` <span class="pill lime">${dd <= 0 ? "hoje!" : "em " + plural(dd, "dia", "dias")}</span>` : ""}</h3>
      <div class="meta">${e.start ? `<span>${IC.cal}${esc(fmtDate(e.start))}${e.end && e.end !== e.start ? " → " + esc(fmtDate(e.end)) : ""}</span>` : ""}${e.city ? `<span>${IC.pin}${esc(e.city)}</span>` : ""}${e.place ? `<span>${IC.home}${esc(e.place)}</span>` : ""}${e.budget ? `<span>${IC.money}${brl(e.budget)} estimado</span>` : ""}</div>
      ${ppl.length ? `<div class="row wrap" style="gap:6px">${ppl.map(m => `<span class="row" style="gap:6px;padding:3px 9px 3px 3px;border-radius:99px;background:rgba(255,255,255,.04);border:1px solid var(--line)">${avatar(m, "xs")}<span class="xs">${esc(m.nick)}</span></span>`).join("")}</div>` : ""}
      ${e.notes ? `<div class="small muted" style="white-space:pre-wrap;margin-top:8px">${esc(e.notes)}</div>` : ""}${goal}</div>
    <div class="row" style="flex-direction:column;align-items:stretch;gap:6px">
      <button class="btn sm" data-action="edit-event" data-id="${e.id}">${IC.edit}Editar</button>
      ${e.start ? `<button class="btn sm ghost" data-action="ics" data-id="${e.id}" title="Adicionar ao Google Agenda/Outlook">${IC.download}Agenda</button>` : ""}
      <button class="btn sm ghost danger" data-action="del-event" data-id="${e.id}">${IC.trash}Excluir</button></div></div>`;
}
function calendar() {
  const ne = nextEvent();
  if (!S.calMonth) { const b = ne && ne.start ? parseDate(ne.start) : new Date(); S.calMonth = new Date(b.getFullYear(), b.getMonth(), 1); }
  const m0 = S.calMonth, start = new Date(m0); start.setDate(1 - m0.getDay());
  const days = [];
  for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); days.push(d); }
  const evs = S.data.events.filter(e => e.start);
  const cells = days.map(d => {
    const s = ymd(d), list = evs.filter(e => s >= e.start && s <= (e.end || e.start));
    return `<div class="day ${d.getMonth() !== m0.getMonth() ? "out" : ""} ${s === todayStr() ? "today" : ""}"><span class="dn">${d.getDate()}</span>
      ${list.map(e => `<div class="evt k-${e.kind}" data-action="edit-event" data-id="${e.id}" title="${esc(e.title)}">${esc(e.title)}</div>`).join("")}</div>`;
  }).join("");
  return `<div class="card"><div class="card-h"><h2><span class="ic">${IC.cal}</span>${esc(m0.toLocaleDateString("pt-BR", {month: "long", year: "numeric"}))}</h2>
    <div class="row"><button class="btn sm icon" data-action="cal-nav" data-v="-1">${IC.left}</button><button class="btn sm" data-action="cal-nav" data-v="0">Hoje</button><button class="btn sm icon" data-action="cal-nav" data-v="1">${IC.right}</button></div></div>
    <div class="cal">${["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map(x => `<div class="dow">${x}</div>`).join("")}${cells}</div></div>`;
}

VIEWS.caixa = () => {
  const d = S.data, tot = fundTotals();
  const trips = upcoming();
  if (!trips.find(e => e.id === S.fundEvent)) S.fundEvent = (trips.find(e => e.goal > 0) || trips[0] || {}).id || null;
  const trip = eventById(S.fundEvent);
  let tripHtml = `<div class="empty">${IC.caixa}<div>Crie o próximo encontro na Agenda e defina uma meta para acompanhar a cota de cada um.</div><button class="btn primary sm mt" data-action="new-event">${IC.plus}Novo evento</button></div>`;
  if (trip) {
    const t = fundTotals(trip.id), ppl = participants(trip), quota = ppl.length && trip.goal ? Math.ceil(trip.goal / ppl.length) : 0;
    const pct = trip.goal ? t.inn / trip.goal * 100 : 0;
    const paid = id => d.fund.filter(f => f.type === "entrada" && f.event_id === trip.id && f.member_id === id).reduce((s, f) => s + f.amount, 0);
    tripHtml = `<div class="card-h"><h2><span class="ic">${IC.target}</span>Meta da viagem</h2>
        <select data-action="fund-trip" style="min-width:260px">${trips.map(e => `<option value="${e.id}" ${e.id === trip.id ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select></div>
      <div class="row" style="gap:30px;align-items:center;flex-wrap:wrap">
        ${trip.goal ? donut(pct, nf(Math.min(pct, 999)) + "%", "arrecadado", 190) : ""}
        <div class="grow" style="min-width:280px">
          <div style="font-family:var(--display);font-size:20px;font-weight:600">${esc(trip.title)}</div>
          <div class="muted small" style="margin-bottom:14px">${esc(fmtDate(trip.start))}${trip.city ? " · " + esc(trip.city) : ""} · ${plural(ppl.length, "participante", "participantes")}</div>
          ${trip.goal ? `<div class="grid g3" style="gap:10px">
            <div><div class="xs dim">ARRECADADO</div><div style="font-family:var(--display);font-size:22px;font-weight:700" class="lime" ${countAttr(t.inn, "brl")}>${brl(t.inn)}</div></div>
            <div><div class="xs dim">META</div><div style="font-family:var(--display);font-size:22px;font-weight:700">${brl(trip.goal)}</div></div>
            <div><div class="xs dim">COTA / PESSOA</div><div style="font-family:var(--display);font-size:22px;font-weight:700">${brl(quota)}</div></div></div>`
            : `<div class="note warn">Esta viagem ainda não tem meta. <a href="#" data-action="edit-event" data-id="${trip.id}">Definir meta</a> para calcular a cota de cada um.</div>`}
        </div></div>
      <table class="tb mt2"><thead><tr><th>Jogador</th><th style="width:34%">Progresso</th><th class="r">Pagou</th>${quota ? '<th class="r">Falta</th>' : ""}<th></th><th></th></tr></thead><tbody>
      ${ppl.map(m => { const p = paid(m.id), miss = Math.max(0, quota - p), pp = quota ? Math.min(100, p / quota * 100) : 0; return `<tr>
        <td><div class="who">${avatar(m, "sm")}<b>${esc(m.nick)}</b></div></td>
        <td>${quota ? `<div class="bar-p thin ${pp >= 100 ? "done" : ""}"><i data-w="${pp}"></i></div>` : ""}</td>
        <td class="r">${brl(p)}</td>${quota ? `<td class="r">${brl(miss)}</td>` : ""}
        <td>${quota ? (miss === 0 ? '<span class="pill lime">Quitado</span>' : p > 0 ? '<span class="pill amber">Parcial</span>' : '<span class="pill red">Pendente</span>') : ""}</td>
        <td class="r"><button class="btn sm" data-action="new-fund" data-type="entrada" data-member="${m.id}" data-event="${trip.id}">${IC.plus}Aporte</button></td></tr>`; }).join("")}
      </tbody></table>
      ${trip.attendees && trip.attendees.length ? "" : '<p class="xs dim">Ninguém marcado como participante no evento, então a cota foi dividida entre todos os membros.</p>'}`;
  }
  // ranking de contribuições (todas)
  const byMember = d.members.map(m => ({m, v: d.fund.filter(f => f.type === "entrada" && f.member_id === m.id).reduce((s, f) => s + f.amount, 0)})).sort((a, b) => b.v - a.v);
  const maxC = Math.max(...byMember.map(x => x.v), 1);
  const entries = d.fund.slice().sort((a, b) => (b.date + (b.created_at || "")).localeCompare(a.date + (a.created_at || "")));
  return `
  <div class="page-head"><div class="row"><span class="muted small">${d.team.pix ? `Pix do caixa: <b style="color:var(--text)">${esc(d.team.pix)}</b>${d.team.treasurer ? " · Tesoureiro: " + esc(d.team.treasurer) : ""}` : `<a href="#" data-action="go" data-v="config">Definir tesoureiro e chave Pix</a>`}</span></div>
    <div class="row"><button class="btn" data-action="new-fund" data-type="saida">${IC.upload}Registrar despesa</button><button class="btn primary" data-action="new-fund" data-type="entrada">${IC.plus}Registrar contribuição</button></div></div>
  <div class="grid g4">
    <div class="card hover kpi"><div class="ico">${IC.money}</div><div><div class="lbl">Saldo</div><div class="val ${tot.bal < 0 ? "red" : "lime"}" ${countAttr(tot.bal, "brl")}>${brl(tot.bal)}</div></div></div>
    <div class="card hover kpi"><div class="ico cyan">${IC.download}</div><div><div class="lbl">Arrecadado</div><div class="val" ${countAttr(tot.inn, "brl")}>${brl(tot.inn)}</div></div></div>
    <div class="card hover kpi"><div class="ico amber">${IC.upload}</div><div><div class="lbl">Gasto</div><div class="val" ${countAttr(tot.out, "brl")}>${brl(tot.out)}</div></div></div>
    <div class="card hover kpi"><div class="ico violet">${IC.list}</div><div><div class="lbl">Movimentações</div><div class="val" ${countAttr(d.fund.length, "int")}>${d.fund.length}</div></div></div>
  </div>
  <div class="card mt">${tripHtml}</div>
  <div class="grid mt" style="grid-template-columns:minmax(0,1fr) minmax(0,1.6fr)">
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.trophy}</span>Quem mais contribuiu</h2></div>
      <div class="rank-list">${byMember.map((x, i) => `<div class="rank" style="grid-template-columns:24px 120px 1fr 96px"><div class="pos">${i + 1}</div><div class="who">${avatar(x.m, "xs")}<b>${esc(x.m.nick)}</b></div><div class="track"><i data-w="${x.v / maxC * 100}"></i></div><div class="v" style="font-size:13.5px">${brl(x.v)}</div></div>`).join("")}</div></div>
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.list}</span>Movimentações</h2>${entries.length ? `<button class="btn sm" data-action="csv">${IC.download}Planilha CSV</button>` : ""}</div>
      ${entries.length ? `<table class="tb"><tbody>${entries.slice(0, 60).map(f => { const m = memberById(f.member_id), e = eventById(f.event_id), inn = f.type === "entrada"; return `<tr>
        <td style="width:44px"><div class="kpi"><div class="ico ${inn ? "" : "amber"}" style="width:34px;height:34px;border-radius:10px">${inn ? IC.download : IC.upload}</div></div></td>
        <td><b>${esc(f.desc || (inn ? "Contribuição" : "Despesa"))}</b><div class="xs muted">${esc(m ? m.nick : "—")} · ${esc(e ? e.title : "Caixa geral")} · ${esc(fmtDate(f.date))}</div></td>
        <td class="r" style="font-family:var(--display);font-weight:700;color:${inn ? "var(--lime)" : "var(--red)"}">${inn ? "+" : "−"} ${brl(f.amount)}</td>
        <td class="r" style="width:44px"><button class="btn sm ghost danger icon" data-action="del-fund" data-id="${f.id}" title="Excluir">${IC.trash}</button></td></tr>`; }).join("")}</tbody></table>`
        : `<div class="empty">Nenhuma movimentação ainda.</div>`}</div>
  </div>`;
};

VIEWS.membros = () => `
  <div class="page-head"><p>Cole o link do perfil Steam de cada um. Em cada perfil, deixe <b>Perfil</b> e <b>Detalhes de jogo</b> como <b>Público</b>.</p>
    <button class="btn primary" data-action="new-member">${IC.plus}Adicionar membro</button></div>
  <div class="grid g-auto stagger">
  ${S.data.members.map(m => `<div class="card hover" style="text-align:center;padding-top:26px">
      <div style="display:flex;justify-content:center">${avatar(m, "xl", true)}</div>
      <div style="font-family:var(--display);font-size:20px;font-weight:700;margin-top:12px">${esc(m.nick)}</div>
      <div class="small muted">${esc(m.name || "")}${m.name && m.city ? " · " : ""}${esc(m.city || "")}</div>
      <div style="margin:12px 0">${m.error ? `<span class="pill red" title="${esc(m.error)}">Problema no perfil</span>` : m.stats ? '<span class="pill lime">Steam conectada</span>' : m.steam_input ? '<span class="pill amber">Aguardando atualização</span>' : '<span class="pill">Sem Steam</span>'}</div>
      ${m.error ? `<p class="xs red" style="margin:0 0 10px">${esc(m.error)}</p>` : ""}
      <div class="row" style="justify-content:center"><button class="btn sm" data-action="edit-member" data-id="${m.id}">${IC.edit}Editar</button>
        ${m.steam_input ? `<button class="btn sm ghost" data-action="refresh" data-id="${m.id}">${IC.refresh}</button>` : ""}
        <button class="btn sm ghost danger" data-action="del-member" data-id="${m.id}">${IC.trash}</button></div></div>`).join("")}
    <button class="card hover" data-action="new-member" style="border:1px dashed var(--line2);background:none;cursor:pointer;display:grid;place-items:center;min-height:250px;color:var(--muted)">
      <div><div style="width:64px;height:64px;border-radius:18px;display:grid;place-items:center;margin:0 auto 10px;background:rgba(157,255,58,.1);color:var(--lime)">${IC.plus.replace("<svg", '<svg style="width:28px;height:28px"')}</div>Adicionar jogador</div></button>
  </div>`;

VIEWS.config = () => {
  const t = S.data.team, c = S.config;
  return `<div class="grid g2">
    <form class="card" data-form="team"><div class="card-h"><h2><span class="ic">${IC.users}</span>Time</h2></div><div class="grid" style="gap:12px">
      <div class="frow"><label>Nome do time<input name="name" value="${esc(t.name)}" maxlength="60"></label><label>Fundação<input type="date" name="founded" value="${esc(t.founded)}"></label></div>
      <div class="frow"><label>Tesoureiro<input name="treasurer" value="${esc(t.treasurer)}" placeholder="Quem guarda o dinheiro"></label><label>Chave Pix do caixa<input name="pix" value="${esc(t.pix)}"></label></div>
      <div><button class="btn primary">Salvar</button></div></div></form>
    <form class="card" data-form="steam"><div class="card-h"><h2><span class="ic">${IC.key}</span>Steam Web API Key</h2>${c.has_key ? `<span class="pill lime">configurada ${esc(c.key_hint)}</span>` : '<span class="pill amber">pendente</span>'}</div><div class="grid" style="gap:12px">
      <p class="small muted" style="margin:0">Necessária para puxar estatísticas. Gere grátis em <a href="#" data-action="ext" data-url="https://steamcommunity.com/dev/apikey">steamcommunity.com/dev/apikey</a> (domínio: <i>localhost</i>). Fica salva só neste PC.</p>
      <label>Chave<input name="steam_api_key" type="password" placeholder="${c.has_key ? "Deixe em branco para manter" : "32 caracteres"}" autocomplete="off"></label>
      <div class="row"><button class="btn primary">Salvar chave</button>${c.has_key ? '<button type="button" class="btn ghost danger" data-action="clear-key">Remover</button>' : ""}</div></div></form>
    <form class="card" data-form="datadir"><div class="card-h"><h2><span class="ic">${IC.folder}</span>Dados compartilhados</h2></div><div class="grid" style="gap:12px">
      <p class="small muted" style="margin:0">Para o time inteiro ver a mesma agenda e o mesmo caixa, aponte para uma pasta compartilhada do <b>Google Drive</b> ou <b>OneDrive</b>. Cada membro aponta o app dele para a mesma pasta.</p>
      <label>Pasta dos dados<input name="data_dir" value="${esc(c.data_dir)}"></label>
      <p class="xs dim" style="margin:0">Arquivo: ${esc(c.data_file)}</p>
      <div><button class="btn primary">Usar esta pasta</button></div></div></form>
    <div class="card"><div class="card-h"><h2><span class="ic">${IC.download}</span>Backup</h2></div>
      <p class="small muted">Cópia automática diária na pasta <i>backups</i>. Exportar/importar manualmente:</p>
      <div class="row wrap"><button class="btn" data-action="export">${IC.download}Exportar (.json)</button><label class="btn" style="flex-direction:row;color:var(--text);font-size:14px;letter-spacing:0">${IC.upload}Importar<input type="file" accept=".json,application/json" data-action="import" hidden></label></div></div>
  </div>`;
};

/* ------------------------------------------------------------ modais */
function openModal(title, body, onSubmit, opts = {}) {
  const m = $("#modal");
  m.innerHTML = `<div class="mcard ${opts.wide ? "wide" : ""}"><form id="mform" novalidate>
    <header><h3>${esc(title)}</h3><button type="button" class="x" data-close>×</button></header>
    <div class="mbody">${body}</div>
    ${onSubmit ? `<footer><span class="merr"></span><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn ${opts.danger ? "danger solid" : "primary"}">${opts.submit || "Salvar"}</button></footer>` : ""}
  </form></div>`;
  m.classList.add("open");
  $$("[data-close]", m).forEach(b => b.onclick = closeModal);
  $("#mform").onsubmit = async ev => {
    ev.preventDefault();
    if (!onSubmit) return;
    const btn = $("footer .btn:last-child", m); btn.disabled = true;
    try { await onSubmit(new FormData(ev.target)); closeModal(); }
    catch (err) { $(".merr", m).textContent = err.message; btn.disabled = false; }
  };
  afterRender(m, true);
  const first = $(".mbody input:not([type=hidden]):not([type=radio]):not([type=checkbox]), .mbody textarea", m);
  if (first) first.focus();
}
function closeModal() { const m = $("#modal"); m.classList.remove("open"); m.innerHTML = ""; }
const confirmModal = (msg, fn, label = "Excluir") => openModal("Confirmar", `<p style="margin:0">${msg}</p>`, fn, {submit: label, danger: true});
const needMoney = (v, label) => { const c = parseMoney(v); if (Number.isNaN(c)) throw new Error(`Valor inválido em "${label}". Use por exemplo 150,00`); return c; };

function memberForm(m = {}) {
  openModal(m.id ? "Editar membro" : "Novo membro", `
    <div class="frow"><label>Nick<input name="nick" required maxlength="40" value="${esc(m.nick)}"></label><label>Nome<input name="name" maxlength="80" value="${esc(m.name)}"></label></div>
    <label>Cidade / estado<input name="city" maxlength="80" value="${esc(m.city)}" placeholder="Ex.: Curitiba - PR"></label>
    <label>Perfil Steam (link ou SteamID64)<input name="steam_input" maxlength="200" value="${esc(m.steam_input)}" placeholder="https://steamcommunity.com/id/apelido"></label>`,
    async fd => {
      const p = Object.fromEntries(["nick", "name", "city", "steam_input"].map(k => [k, (fd.get(k) || "").trim()]));
      if (!p.nick) throw new Error("Informe o nick.");
      const j = await mutate(m.id ? API.put("/api/members/" + m.id, p) : API.post("/api/members", p), "Membro salvo");
      const saved = m.id ? memberById(m.id) : j.data.members[j.data.members.length - 1];
      if (saved && saved.steam_input && S.config.has_key && (!m.id || p.steam_input !== m.steam_input)) refreshMember(saved.id);
    });
}
function eventForm(e = {}) {
  const atts = new Set(e.attendees || []);
  openModal(e.id ? "Editar evento" : "Novo evento", `
    <label>Nome do evento<input name="title" required maxlength="120" value="${esc(e.title)}" placeholder="Ex.: Encontro Curitiba 2027"></label>
    <div class="frow"><label>Tipo<select name="kind">${KINDS.map(k => `<option value="${k.v}" ${(e.kind || "encontro") === k.v ? "selected" : ""}>${k.l}</option>`).join("")}</select></label>
      <label>Cidade<input name="city" maxlength="80" value="${esc(e.city)}"></label></div>
    <label>Local / casa alugada<input name="place" maxlength="160" value="${esc(e.place)}" placeholder="Endereço, link do Airbnb…"></label>
    <div class="frow"><label>Início<input type="date" name="start" value="${esc(e.start)}"></label><label>Fim<input type="date" name="end" value="${esc(e.end)}"></label></div>
    <div class="frow"><label>Custo estimado total (R$)<input name="budget" inputmode="decimal" value="${moneyIn(e.budget)}" placeholder="0,00"></label>
      <label>Meta do fundo de caixa (R$)<input name="goal" inputmode="decimal" value="${moneyIn(e.goal)}" placeholder="0,00"></label></div>
    <fieldset><legend>Quem vai</legend><div class="chk-grid">${S.data.members.map(m => `<label><input type="checkbox" name="attendees" value="${m.id}" ${atts.has(m.id) ? "checked" : ""}>${avatar(m, "xs")}${esc(m.nick)}</label>`).join("")}</div></fieldset>
    <label>Observações<textarea name="notes" maxlength="2000">${esc(e.notes)}</textarea></label>
    <label class="check"><input type="checkbox" name="done" ${e.done ? "checked" : ""}> Evento já realizado</label>`,
    async fd => {
      const p = {title: (fd.get("title") || "").trim(), kind: fd.get("kind"), city: fd.get("city"), place: fd.get("place"),
        start: fd.get("start"), end: fd.get("end"), notes: fd.get("notes"), attendees: fd.getAll("attendees"), done: fd.get("done") === "on",
        budget: needMoney(fd.get("budget"), "Custo estimado"), goal: needMoney(fd.get("goal"), "Meta")};
      if (!p.title) throw new Error("Informe o nome do evento.");
      await mutate(e.id ? API.put("/api/events/" + e.id, p) : API.post("/api/events", p), "Evento salvo");
    });
}
function fundForm(type = "entrada", memberId = "", eventId = "") {
  if (!eventId) eventId = S.fundEvent || ((upcoming().find(e => e.goal > 0) || {}).id) || "";
  const trips = S.data.events.slice().sort(byDate);
  openModal(type === "entrada" ? "Registrar contribuição" : "Registrar despesa", `
    <div class="radio-seg"><label><input type="radio" name="type" value="entrada" ${type === "entrada" ? "checked" : ""}>${IC.download.replace("<svg", '<svg style="width:16px"')}Contribuição</label><label><input type="radio" name="type" value="saida" ${type === "saida" ? "checked" : ""}>${IC.upload.replace("<svg", '<svg style="width:16px"')}Despesa</label></div>
    <div class="frow"><label>Valor (R$)<input name="amount" inputmode="decimal" required placeholder="0,00" style="font-size:18px;font-family:var(--display)"></label><label>Data<input type="date" name="date" value="${todayStr()}"></label></div>
    <div class="frow"><label>Quem<select name="member_id"><option value="">—</option>${S.data.members.map(m => `<option value="${m.id}" ${m.id === memberId ? "selected" : ""}>${esc(m.nick)}</option>`).join("")}</select></label>
      <label>Viagem<select name="event_id"><option value="">Caixa geral</option>${trips.map(e => `<option value="${e.id}" ${e.id === eventId ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select></label></div>
    <label>Descrição<input name="desc" maxlength="200" placeholder="Ex.: Pix de março, aluguel da casa, mercado…"></label>`,
    async fd => {
      const amount = needMoney(fd.get("amount"), "Valor");
      if (!amount) throw new Error("Informe um valor maior que zero.");
      const p = {type: fd.get("type"), amount, date: fd.get("date"), member_id: fd.get("member_id"), event_id: fd.get("event_id"), desc: fd.get("desc")};
      if (p.type === "entrada" && !p.member_id) throw new Error("Escolha quem contribuiu.");
      await mutate(API.post("/api/fund", p), p.type === "entrada" ? "Contribuição registrada" : "Despesa registrada");
    });
}
function memberDetail(m) {
  const x = metrics(m), w = weapons(m), wmax = Math.max(...w.map(a => a.v), 1);
  const rows = [["Abates", nf(x.kills)], ["Mortes", nf(x.deaths)], ["K/D", nf(x.kd, 2)], ["HS%", nf(x.hs, 1) + "%"], ["Precisão", nf(x.acc, 1) + "%"],
    ["Partidas", nf(x.matches)], ["Vitórias", `${nf(x.wins)} (${nf(x.winrate, 1)}%)`], ["Rounds", nf(x.rounds)], ["ADR", nf(x.adr, 1)], ["MVPs", nf(x.mvps)],
    ["Bombas plantadas", nf(x.planted)], ["Bombas desarmadas", nf(x.defused)], ["Kills de faca", nf(x.knife)], ["Pistol rounds", nf(x.pistol)],
    ["Horas de CS", nf(x.hours)], ["Horas (2 semanas)", nf(x.hours2w, 1)]];
  const h = (m.history || []).filter(s => s.deaths > 0);
  let chart = `<p class="xs dim">A evolução do K/D aparece depois de atualizar em dias diferentes.</p>`;
  if (h.length >= 2) {
    const vals = h.map(s => s.kills / s.deaths), lo = Math.min(...vals), hi = Math.max(...vals), span = (hi - lo) || .01, W = 420, H = 130;
    const pts = vals.map((v, i) => [12 + i / (vals.length - 1) * (W - 24), H - 14 - (v - lo) / span * (H - 34)]);
    chart = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:140px"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(157,255,58,.35)"/><stop offset="1" stop-color="rgba(157,255,58,0)"/></linearGradient></defs>
      <polygon points="${pts[0][0]},${H} ${pts.map(p => p.join(",")).join(" ")} ${pts[pts.length - 1][0]},${H}" fill="url(#ag)"/>
      <polyline fill="none" stroke="var(--lime)" stroke-width="2.5" stroke-linejoin="round" points="${pts.map(p => p.join(",")).join(" ")}"/>
      ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--lime2)"><title>${esc(fmtDate(h[i].date))}: ${nf(vals[i], 3)}</title></circle>`).join("")}</svg>
      <div class="row between xs dim"><span>${esc(fmtDate(h[0].date))}</span><span>${nf(vals[vals.length - 1], 3)} agora</span></div>`;
  }
  openModal(m.nick, `
    <div class="row" style="gap:16px">${avatar(m, "xl", true)}<div><div style="font-family:var(--display);font-size:26px;font-weight:700">${esc(m.nick)}</div>
      <div class="muted">${esc(m.steam ? m.steam.personaname : "")} · ${esc(m.city)}</div><div class="small muted">${statusText(m)}</div></div>
      <div class="grow"></div><div class="grid g3" style="gap:10px;min-width:330px">
        <div class="card" style="padding:12px;text-align:center"><div class="xs dim">K/D</div><div style="font-family:var(--display);font-size:26px;font-weight:700" class="lime">${nf(x.kd, 2)}</div></div>
        <div class="card" style="padding:12px;text-align:center"><div class="xs dim">HS%</div><div style="font-family:var(--display);font-size:26px;font-weight:700">${nf(x.hs, 1)}</div></div>
        <div class="card" style="padding:12px;text-align:center"><div class="xs dim">ADR</div><div style="font-family:var(--display);font-size:26px;font-weight:700">${nf(x.adr, 1)}</div></div></div></div>
    <div class="grid g2" style="margin-top:6px">
      <div><h2 class="t" style="margin-bottom:10px">Carreira</h2><table class="tb"><tbody>${rows.map(([a, b]) => `<tr><td class="muted">${a}</td><td class="r"><b>${b}</b></td></tr>`).join("")}</tbody></table></div>
      <div><h2 class="t" style="margin-bottom:10px">Armas favoritas</h2>
        <div class="rank-list">${w.map(a => `<div class="rank" style="grid-template-columns:70px 1fr 64px;padding:4px 0"><b class="small">${esc(a.w)}</b><div class="track"><i data-w="${a.v / wmax * 100}"></i></div><div class="v" style="font-size:13px">${nf(a.v)}</div></div>`).join("") || '<span class="muted">—</span>'}</div>
        <h2 class="t mt2" style="margin-bottom:10px">Última partida</h2>
        <div class="sgrid" style="margin:0"><div><span>Kills</span><b>${x.last.k}</b></div><div><span>Mortes</span><b>${x.last.d}</b></div><div><span>Dano</span><b>${nf(x.last.dmg)}</b></div></div>
        <h2 class="t mt2" style="margin-bottom:10px">Evolução do K/D</h2>${chart}</div>
    </div>`, null, {wide: true});
}

/* ------------------------------------------------------------ paleta de comandos (Ctrl+K) */
function paletteItems() {
  return [
    ...NAV.map(([k, l]) => ({icon: IC[k], label: "Ir para " + l, hint: "tela", run: () => go(k)})),
    {icon: IC.plus, label: "Registrar contribuição no caixa", hint: "ação", run: () => fundForm("entrada")},
    {icon: IC.upload, label: "Registrar despesa", hint: "ação", run: () => fundForm("saida")},
    {icon: IC.cal, label: "Novo evento / encontro", hint: "ação", run: () => eventForm()},
    {icon: IC.users, label: "Adicionar membro", hint: "ação", run: () => memberForm()},
    {icon: IC.refresh, label: "Atualizar estatísticas da Steam", hint: "ação", run: () => refreshAll()},
    {icon: IC.news, label: "Atualizar notícias", hint: "ação", run: () => { go("news"); ensureNews(true); }},
    ...S.data.members.map(m => ({icon: IC.steam, label: "Jogador: " + m.nick, hint: "membro", run: () => metrics(m) ? memberDetail(m) : memberForm(m)})),
    ...S.data.events.map(e => ({icon: IC.pin, label: "Evento: " + e.title, hint: fmtDate(e.start), run: () => eventForm(e)})),
  ];
}
function openPalette() {
  const m = $("#modal");
  m.innerHTML = `<div class="mcard palette"><input id="pq" placeholder="Digite um comando, jogador ou evento…" autocomplete="off"><div class="list" id="pl"></div></div>`;
  m.classList.add("open");
  const all = paletteItems();
  let sel = 0, cur = all;
  const draw = () => {
    $("#pl").innerHTML = cur.slice(0, 40).map((it, i) => `<div class="it ${i === sel ? "sel" : ""}" data-i="${i}">${it.icon}<span>${esc(it.label)}</span><small>${esc(it.hint)}</small></div>`).join("") || '<div class="it">Nada encontrado</div>';
  };
  const run = i => { const it = cur[i]; if (!it) return; closeModal(); it.run(); };
  const q = $("#pq");
  q.oninput = () => { const s = q.value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); cur = all.filter(it => it.label.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(s)); sel = 0; draw(); };
  q.onkeydown = e => {
    if (e.key === "ArrowDown") { sel = Math.min(sel + 1, cur.length - 1); draw(); e.preventDefault(); }
    if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
    if (e.key === "Enter") run(sel);
  };
  $("#pl").onclick = e => { const it = e.target.closest("[data-i]"); if (it) run(+it.dataset.i); };
  draw(); q.focus();
}

/* ------------------------------------------------------------ ações */
function go(v) { S.view = v; render(true); $("#view").scrollTop = 0; history.replaceState(null, "", "#" + v); }
async function refreshMember(id, btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Atualizando'; }
  try {
    await mutate(API.post(`/api/members/${id}/refresh`));
    const m = memberById(id);
    toast(m && m.error ? m.error : "Estatísticas atualizadas", !!(m && m.error));
  } catch (e) { toast(e.message, true); if (btn) { btn.disabled = false; btn.innerHTML = IC.refresh + "Atualizar"; } }
}
async function refreshAll(btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Atualizando…'; }
  try {
    await mutate(API.post("/api/refresh-all"));
    const errs = S.data.members.filter(m => m.steam_input && m.error).length;
    toast(errs ? `Atualizado, mas ${plural(errs, "perfil teve", "perfis tiveram")} problema.` : "Estatísticas atualizadas!", !!errs);
  } catch (e) { toast(e.message, true); if (btn) { btn.disabled = false; btn.innerHTML = IC.refresh + "Atualizar"; } }
}
function icsFor(e) {
  const d = s => s.replace(/-/g, ""), x = s => String(s || "").replace(/\\/g, "\\\\").replace(/[,;]/g, m => "\\" + m).replace(/\r?\n/g, "\\n");
  const endD = parseDate(e.end || e.start); endD.setDate(endD.getDate() + 1);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Big Buds//Agenda//PT", "BEGIN:VEVENT", `UID:${e.id}@bigbuds`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${d(e.start)}`, `DTEND;VALUE=DATE:${d(ymd(endD))}`, `SUMMARY:${x("Big Buds: " + e.title)}`,
    `LOCATION:${x([e.place, e.city].filter(Boolean).join(" - "))}`, `DESCRIPTION:${x(e.notes)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}
function fundCsv() {
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["Data", "Tipo", "Quem", "Viagem", "Descrição", "Valor (R$)"].map(q).join(";")];
  for (const f of S.data.fund.slice().sort((a, b) => a.date.localeCompare(b.date))) {
    const m = memberById(f.member_id), e = eventById(f.event_id);
    lines.push([f.date, f.type === "entrada" ? "Entrada" : "Saída", m ? m.nick : "", e ? e.title : "Caixa geral", f.desc,
      ((f.type === "entrada" ? 1 : -1) * f.amount / 100).toFixed(2).replace(".", ",")].map(q).join(";"));
  }
  return "﻿" + lines.join("\r\n");
}

const ACTIONS = {
  "go": a => go(a.dataset.v),
  "palette": () => openPalette(),
  "metric": a => { S.metric = a.dataset.v; render(false); },
  "ext": a => openExternal(a.dataset.url),
  "new-member": () => memberForm(),
  "edit-member": a => memberForm(memberById(a.dataset.id)),
  "del-member": a => { const m = memberById(a.dataset.id); confirmModal(`Remover <b>${esc(m.nick)}</b> do time? As contribuições continuam no histórico do caixa.`, () => mutate(API.del("/api/members/" + m.id), "Membro removido"), "Remover"); },
  "member-detail": a => memberDetail(memberById(a.dataset.id)),
  "refresh": a => refreshMember(a.dataset.id, a),
  "refresh-all": a => refreshAll(a),
  "new-event": () => eventForm(),
  "edit-event": a => { const e = eventById(a.dataset.id); if (e) eventForm(e); },
  "del-event": a => { const e = eventById(a.dataset.id); confirmModal(`Excluir o evento <b>${esc(e.title)}</b>?`, () => mutate(API.del("/api/events/" + e.id), "Evento excluído")); },
  "ics": a => { const e = eventById(a.dataset.id); download(`big-buds-${e.start}.ics`, icsFor(e), "text/calendar"); toast("Arquivo de agenda salvo em Downloads — abra para adicionar ao seu calendário"); },
  "agenda-mode": a => { S.agendaMode = a.dataset.v; render(false); },
  "cal-nav": a => { const v = +a.dataset.v; if (v === 0) { const n = new Date(); S.calMonth = new Date(n.getFullYear(), n.getMonth(), 1); } else S.calMonth = new Date(S.calMonth.getFullYear(), S.calMonth.getMonth() + v, 1); render(false); },
  "new-fund": a => fundForm(a.dataset.type, a.dataset.member || "", a.dataset.event || ""),
  "del-fund": a => confirmModal("Excluir esta movimentação do caixa?", () => mutate(API.del("/api/fund/" + a.dataset.id), "Movimentação excluída")),
  "csv": () => { download(`caixa-big-buds-${todayStr()}.csv`, fundCsv(), "text/csv"); toast("Planilha salva em Downloads"); },
  "export": () => { download(`big-buds-backup-${todayStr()}.json`, JSON.stringify(S.data, null, 2), "application/json"); toast("Backup salvo em Downloads"); },
  "clear-key": () => confirmModal("Remover a Steam Web API Key deste PC?", () => mutate(API.put("/api/config", {steam_api_key: ""}), "Chave removida"), "Remover"),
  "news-filter": a => { S.newsFilter = a.dataset.v; render(false); },
  "news-refresh": () => { ensureNews(true); render(false); },
};
document.addEventListener("click", ev => {
  const a = ev.target.closest("[data-action]");
  if (!a || a.tagName === "SELECT" || a.type === "file") return;
  if (a.tagName === "A") ev.preventDefault();
  const fn = ACTIONS[a.dataset.action];
  if (fn) fn(a, ev);
});
document.addEventListener("change", ev => {
  const a = ev.target.closest("[data-action]"); if (!a) return;
  if (a.dataset.action === "fund-trip") { S.fundEvent = a.value; render(false); }
  if (a.dataset.action === "cmp") { S[a.dataset.v === "a" ? "cmpA" : "cmpB"] = a.value; render(false); }
  if (a.dataset.action === "import" && a.files[0]) {
    a.files[0].text().then(t => {
      let obj; try { obj = JSON.parse(t); } catch { return toast("Arquivo inválido", true); }
      confirmModal("Importar este backup vai <b>substituir</b> todos os dados atuais (membros, agenda e caixa). Continuar?", () => mutate(API.post("/api/import", obj), "Backup importado"), "Importar");
    });
    a.value = "";
  }
});
let qTimer;
document.addEventListener("input", ev => {
  if (ev.target.id !== "news-q") return;
  clearTimeout(qTimer);
  qTimer = setTimeout(() => {
    S.newsQuery = ev.target.value; const pos = ev.target.selectionStart;
    render(false); const q = $("#news-q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); }
  }, 220);
});
document.addEventListener("submit", async ev => {
  const f = ev.target.closest("[data-form]"); if (!f) return;
  ev.preventDefault();
  const fd = new FormData(f), btn = $("button:not([type=button])", f);
  btn.disabled = true;
  try {
    if (f.dataset.form === "team") await mutate(API.put("/api/team", Object.fromEntries(fd)), "Dados do time salvos");
    if (f.dataset.form === "steam") {
      const k = (fd.get("steam_api_key") || "").trim();
      if (!k) { toast("Cole a chave antes de salvar", true); btn.disabled = false; return; }
      await mutate(API.put("/api/config", {steam_api_key: k}), "Chave salva! Agora é só atualizar as estatísticas.");
    }
    if (f.dataset.form === "datadir") await mutate(API.put("/api/config", {data_dir: fd.get("data_dir")}), "Pasta de dados alterada");
  } catch (e) { toast(e.message, true); btn.disabled = false; }
});
$("#modal").addEventListener("mousedown", e => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeModal();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); $("#modal").classList.contains("open") ? closeModal() : openPalette(); }
});

/* ------------------------------------------------------------ relógio e contagem */
function tickClock() { const c = $("#clock"); if (c) { const n = new Date(); c.textContent = `${pad(n.getHours())}:${pad(n.getMinutes())}`; } }
function tickCountdown() {
  $$("[data-countdown]").forEach(el => {
    let s = Math.max(0, Math.floor((new Date(el.dataset.countdown) - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const v = {d: String(d), h: pad(Math.floor(s / 3600)), m: pad(Math.floor(s % 3600 / 60)), s: pad(s % 60)};
    $$("[data-u]", el).forEach(b => { if (b.textContent !== v[b.dataset.u]) b.textContent = v[b.dataset.u]; });
  });
}
setInterval(() => { tickClock(); tickCountdown(); }, 1000);

/* ------------------------------------------------------------ ciclo de vida */
setInterval(() => fetch("/api/ping").catch(() => {}), 5000);
setInterval(async () => {
  if ($("#modal").classList.contains("open") || (document.activeElement && document.activeElement.matches("input,textarea,select"))) return;
  try { const j = await API.get("/api/state"); if (JSON.stringify(j.data) !== JSON.stringify(S.data)) { S.data = j.data; S.config = j.config; render(false); } } catch {}
}, 60000);
setInterval(() => { if (["news", "painel"].includes(S.view)) ensureNews(); }, 10 * 60000);
window.addEventListener("pagehide", () => navigator.sendBeacon("/api/bye"));
window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (VIEWS[h] && h !== S.view && S.data) go(h); });

(async () => {
  const h = location.hash.slice(1); if (VIEWS[h]) S.view = h;
  try { const j = await API.get("/api/state"); S.data = j.data; S.config = j.config; render(true); }
  catch (e) { $("#view").innerHTML = `<div class="empty">Não consegui iniciar: ${esc(e.message)}</div>`; }
})();
