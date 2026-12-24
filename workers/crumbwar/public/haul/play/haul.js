import { HAUL_VERSION, MAX_REMATCHES, rematchesUsedUp } from "./wire.js";
import { tables as lobbyWords } from "../lobby-words.js";
import { isBudgetReason } from "../../crumbwar/shared/version.js";
import { connectHaul } from "./transport.js";
import { connectPractice } from "./practice-transport.js";
import { pullForce } from "./decision.js";
import { ANTS, SPENDS, HZ, FRAME_EVERY, CRACKER_VALUE, sugarValue, canSpend } from "./rules.js";
import { rememberBotTipChange, takeBotTipChange, takeHomeChange, takePlayNotice } from "./entry.js";
import { carryArena } from "../carry.js";

const homeReady = import("/kit/home.js").catch(() => null);
const params = new URLSearchParams(location.search);
const agent = params.get("labRunSource") === "agent" || navigator.webdriver === true;
const isPlayPage = location.pathname === "/haul/play/";
if (isPlayPage) await carryArena();
const queuedPractice = isPlayPage && params.has("queued");
const entryMode = queuedPractice ? "practice" : params.get("mode");
const $ = (id) => document.getElementById(id);
const text = {
  en: {
    your: "YOU",
    ready: "READY TO HAUL",
    connecting: "CONNECTING",
    connected: "MATCH LIVE",
    final: "FINAL",
    lost: "CONNECTION LOST",
    addressLimit: "TOO MANY GAMES",
    addressLimitHelp: "Too many games open from this connection. Close one and try again.",
    waiting: "WAITING FOR OPPONENT",
    shares: (sugar, pull) => `Sugar ${sugar} · Pull ${pull}`,
    rivalShare: (name, pull) => `${name} · Pull ${pull}`,
    slide: "Slide right to send pullers.", atRope: n => `${n} on the rope`,
    slidePast: (name, n) => `${name} is pulling. Slide past ${n}.`,
    fullRope: name => `${name} is pulling with all twenty.`,
    ropePeaks: (name, theirs, yours) => `Most on the rope: ${name} ${theirs}, you ${yours}.`,
    seenPeaks: (name, theirs, yours) => `Most you saw on the rope: ${name} ${theirs}, you ${yours}.`,
    movedAt: (name, s) => `At ${s}s the cracker moved toward ${name}.`,
    sendMore: (name, s) => `Send more than ${name} ${s ? `before ${s}s` : "before the cracker moves"}.`,
    compareRope: "Compare both rope counts before you move the slider.",
    arrival: s => `Already sent · rope in ~${s}s`, enRoute: "Walking to the rope", tooLate: "Next ant after the horn",
    bankFirst: "Cracker home before next ant",
    sendAnt: (n, s) => `Send ant ${n} → rope in ~${s}s`,
    keepGrip: n => `Keep ant ${n} on the rope`,
    sendLate: n => `Ant ${n} would miss the horn`,
    sendAfterBank: n => `Cracker home before ant ${n} arrives`,
    empty: "Walking to sugar empty-handed",
    dropped: (s, p) => `Drops 1 grain · would score +${p} in ~${s}s`,
    unbankable: "Carries 1 grain · too late to score",
    keepHauling: "Cancels its return to sugar",
    keeps: (s, p) => `Keeps 1 grain · +${p} in ~${s}s`,
    thenDrops: (s, p) => `Next grain dropped (worth +${p} in ~${s}s)`,
    keepsForaging: "Stays on sugar",
    updatingAnt: n => `Ant ${n} · waiting for the new order`,
    rush: "Sprint", grip: "Brace", rushDetail: "Walk speed", gripDetail: "Pull strength",
    needPoints: n => `Needs ${n} points banked`, noWalkers: "No ants walking to the rope", noGrip: "No ants on the rope yet",
    dropping: n => `${n} carrying sugar now · switching can drop the grain`,
    releasing: n => `${n} pulling · switching releases the rope`,
    opening: "Gathering sugar", countdown: s => `Rope opens in ${s}`,
    collecting: "Collecting sugar", pulling: "Pulling home", rivalPulling: name => `${name} pulling`,
    title: "One cracker. Twenty ants.",
    copy: `Each banked grain is 1 point, or 3 in the middle of the round. Slide ants from sugar to the rope. Bring the cracker home for ${CRACKER_VALUE} points. Most points at the horn wins.`,
    play: "Play a person or the Rival bot · unrated", practice: "Learn with Coach · unrated", practiceMatch: "PRACTICE", changeRival: "Change opponent",
    end: "THE PICNIC IS OVER",
    win: "You win.",
    lose: name => `${name} wins.`,
    draw: "A tie.",
    rematch: "Rematch", practiceAgain: "Practice again", retryPractice: "Retry practice", retry: "Retry",
    again: "Waiting for opponent…",
    tableFinished: `This table has finished all ${MAX_REMATCHES} rematches.`, leaveTable: "Leave table",
    human: "Player",
    rules: "Cracker home = 240 points. Most points wins.",
    points: "points",
    notice:
      "The game lab records your play, links it to other lab play on this device, and keeps it for 180 days. Turn recording off in Settings.",
    record: "Record play", settingsLabel: "Settings and recording",
    updated: "UPDATE REQUIRED",
    update: "Reload game",
    loading: "Loading recording notice…",

    on: "On",
    off: "Off",
    bank: "Your nest ~", rivalBank: name => `${name}’s nest ~`,
    stalled: "Stalled",
    spent: "Cracker delivered", forage: "All ants gather sugar. The clock speeds up to the final tally.",
    series: "Series", seriesFinal: "Series final", gamesTied: "draws",
    banked: (own, name) => `${own ? "You" : name} banked the cracker for ${CRACKER_VALUE}.`,
    unbanked: (own, other, name) => own === other ? "Cracker stalled. Both banked the same sugar score." : `Cracker stalled. ${own > other ? "You" : name} won on sugar, ${Math.max(own, other)}–${Math.min(own, other)}.`, sugarFood: "Sugar",
    lifts: (v, s) => `${v}× sugar in ${s}s`, closes: (v, s) => `${v}× sugar · ${s}s left`,
  },
  tr: {
    your: "SEN",
    ready: "HAZIR",
    connecting: "BAĞLANIYOR",
    connected: "OYUN BAŞLADI",
    final: "SONUÇ",
    lost: "BAĞLANTI KESİLDİ",
    addressLimit: "ÇOK FAZLA OYUN AÇIK",
    addressLimitHelp: "Bu bağlantıdan çok fazla oyun açık. Birini kapatıp tekrar dene.",
    waiting: "RAKİP BEKLENİYOR",
    shares: (sugar, pull) => `Şeker ${sugar} · Çekiş ${pull}`,
    rivalShare: (name, pull) => `${name} · Çekiş ${pull}`,
    slide: "İpe göndermek için sağa kaydır.", atRope: n => `İpte ${n} karınca`,
    slidePast: (name, n) => `${name} çekiyor. En az ${n + 1} karınca gönder.`,
    fullRope: name => `${name} yirmi karıncayla çekiyor.`,
    ropePeaks: (name, theirs, yours) => `İpte en çok: ${name} ${theirs}, sen ${yours}.`,
    seenPeaks: (name, theirs, yours) => `Gördüğün en yüksek sayılar: ${name} ${theirs}, sen ${yours}.`,
    movedAt: (name, s) => `${s}. saniyede kraker ${name} tarafına kaymaya başladı.`,
    sendMore: (_, s) => `${s ? `${s}. saniyeden önce` : "Kraker hareket etmeden önce"} rakibinden fazla karınca gönder.`,
    compareRope: "Kaydırıcıyı oynatmadan önce iki tarafın ipteki karınca sayılarını karşılaştır.",
    arrival: s => `Yoldaki karınca ipe ~${s} sn içinde varır`, enRoute: "Karıncalar ipe gidiyor", tooLate: "Sıradaki karınca süreye yetişemez",
    bankFirst: "Sıradaki karınca varmadan kraker yuvada",
    sendAnt: (n, s) => `${n}. karıncayı gönder → ipe ~${s} sn`,
    keepGrip: n => `${n}. karınca ipte kalsın`,
    sendLate: n => `${n}. karınca süreye yetişemez`,
    sendAfterBank: n => `${n}. karınca varmadan kraker yuvada`,
    empty: "Şeker yolundan eli boş ayrılır",
    dropped: (s, p) => `1 şeker düşer · kalsa ~${s} sn sonra +${p} puan`,
    unbankable: "1 şeker taşıyor · puan için süre yetmez",
    keepHauling: "Şekere dönüşü iptal olur",
    keeps: (s, p) => `1 şeker yuvaya varır · ~${s} sn sonra +${p} puan`,
    thenDrops: (s, p) => `Sonraki şeker düşer (~${s} sn sonra +${p} puan ederdi)`,
    keepsForaging: "Şeker toplamaya devam eder",
    updatingAnt: n => `${n}. karınca · yeni emir bekleniyor`,
    rush: "Koş", grip: "Sıkı tut", rushDetail: "İpe gidiş hızı", gripDetail: "Çekiş gücü",
    needPoints: n => `${n} puan biriktirmen gerek`, noWalkers: "İpe yürüyen karınca yok", noGrip: "İpte henüz karınca yok",
    dropping: n => `${n} karınca şu an şeker taşıyor · görev değişince şeker düşebilir`,
    releasing: n => `${n} karınca çekiyor · görev değişince ipi bırakır`,
    opening: "Şeker toplanıyor", countdown: s => `İp ${s} sonra açılır`,
    collecting: "Şeker toplanıyor", pulling: "Yuvana doğru", rivalPulling: name => `${name} çekiyor`,
    title: "Bir kraker. Yirmi karınca.",
    copy: `Yuvadaki her şeker tanesi 1 puan, turun ortasında 3 puan. Kaydırarak ipe karınca gönder. Krakeri yuvaya çekmek ${CRACKER_VALUE} puan. Süre dolunca en çok puanı olan kazanır.`,
    play: "Oyuncuya veya Rival botuna karşı oyna · derecesiz", practice: "Antrenör ile öğren · derecesiz", practiceMatch: "ALIŞTIRMA", changeRival: "Rakibi değiştir",
    end: "PİKNİK BİTTİ",
    win: "Kazandın.",
    lose: name => `${name} kazandı.`,
    draw: "Berabere.",
    rematch: "Rövanş", practiceAgain: "Tekrar alıştırma yap", retryPractice: "Alıştırmayı yeniden başlat", retry: "Tekrar dene",
    again: "Rakip bekleniyor…",
    tableFinished: `Bu masada ${MAX_REMATCHES} rövanş tamamlandı.`, leaveTable: "Masadan ayrıl",
    human: "Oyuncu",
    rules: "Krakeri yuvaya getirmek 240 puan. En çok puanı alan kazanır.",
    points: "puan",
    notice:
      "Oyun laboratuvarı oyununu kaydeder, bu cihazdaki diğer lab oyunlarıyla ilişkilendirir ve 180 gün saklar. Kaydı Ayarlar’dan kapatabilirsin.",
    record: "Oyunu kaydet", settingsLabel: "Ayarlar ve oyun kaydı",
    updated: "GÜNCELLEME GEREKLİ",
    update: "Oyunu yenile",
    loading: "Kayıt bildirimi yükleniyor…",

    on: "Açık",
    off: "Kapalı",
    bank: "Yuvana ~", rivalBank: name => `${name} yuvasına ~`,
    stalled: "Dengede",
    spent: "Kraker teslim edildi", forage: "Hepsi şeker toplar. Saat son sayıma kadar hızlanır.",
    series: "Seri", seriesFinal: "Seri sonucu", gamesTied: "beraberlik",
    banked: (own, name) => `Krakeri ${own ? "sen taşıdın" : name + " taşıdı"}, ${CRACKER_VALUE} puan.`,
    unbanked: (own, other, name) => own === other ? "Kraker ortada kaldı. Şeker puanları eşit." : `Kraker ortada kaldı. Şeker puanıyla ${own > other ? "sen kazandın" : name + " kazandı"}: ${Math.max(own, other)}–${Math.min(own, other)}.`, sugarFood: "Şeker",
    lifts: (v, s) => `${v}× şekere ${s} sn`, closes: (v, s) => `${v}× şeker · son ${s} sn`,
  },
};
let lang =
  new URL(location.href).searchParams.get("lang") ||
  (() => {
    try {
      return localStorage.getItem("kit:lang");
    } catch {
      return null;
    }
  })() ||
  (navigator.language.startsWith("tr") ? "tr" : "en");
if (!text[lang]) lang = "en";
let connection = null,
  state = null,
  seat = 0,
  humans = [],
  status = "ready",
  record = null,
  armed = false,
  captureAttached = false,
  admittedFrame = false,
  rematchAfter = Infinity,
  rematchTimer,
  run = false,
  seenRound = null,
  openRound = null, // a round this page saw in play and has not seen end
  accepted = 0,
  firstBank = false,
  grooveMin = null,
  grooveMax = null,
  tilt = 0,
  displayX = 0,
  setting = null,
  settingsDraw = null,
  kitReady = false,
  showGrooves = true,
  gapTick = null,
  resultCloth = "off",
  pendingRematch = false,
  visualPoses = [[], []],
  lastFrameTime = null;
let leaving = false; // set when the player taps Lobby / Leave duel, before the browser closes the socket
let previousPull = 0, pulseStart = -Infinity, grooveFade = -Infinity;
let previewAntIndex = null, pinnedBot, opponent, activeMode, spendTimer;
let previousBotTips = null, previousHome = null;
let beatenBots = new Set();
let ropeEvents = [], peakGrips, openingPull, openingComplete, firstMove, partialRope, sawRope, lostWithoutFrame = false;

// Both transports deliver a frame's events before its state. Keep sub-frame
// peaks, including grips released on the same tick as a delivery or horn.
function trackRope(next, old) {
  if (!old || old.round !== next.round) {
    peakGrips = [0, 0];
    openingPull = [0, 0];
    openingComplete = null;
    firstMove = [null, null];
    partialRope = next.tick > 0;
    sawRope = false;
  }
  if ((!next.result && next.cracker.owner === null) || ropeEvents.length) sawRope = true;
  const opens = next.difficulty.unlockTick + 1;
  function moved(dir, tick) {
    if (!dir || tick < opens) return;
    openingComplete ??= !partialRope;
    const side = Number(dir > 0);
    firstMove[side] = Math.min(firstMove[side] ?? tick, tick);
  }
  let openingDir = old?.cracker.dir ?? 0;
  for (const e of ropeEvents) {
    if (e.type === "grip") peakGrips[e.seat] = Math.max(peakGrips[e.seat], e.count);
    else if (e.type === "majority") {
      if (e.tick <= opens) openingDir = e.dir;
      moved(e.dir, e.tick);
    }
  }
  // An existing majority starts moving at unlock without a new majority event.
  if (old?.round === next.round && old.tick < opens && opens <= next.tick && next.tick - old.tick <= FRAME_EVERY)
    moved(openingDir, opens);
  moved(next.cracker.dir, next.tick);
  // A recall doesn't erase either side's largest opening order.
  function order(side, pull) {
    openingPull[side] = Math.max(openingPull[side], pull);
  }
  const first = Math.min(firstMove[0] ?? Infinity, firstMove[1] ?? Infinity);
  for (const e of ropeEvents) {
    if (e.type === "slider" && e.tick < first) order(e.seat, e.pull);
  }
  ropeEvents = [];
  if (next.tick < first) {
    for (const side of [0, 1]) order(side, next.pull[side]);
  }
  for (const side of [0, 1]) peakGrips[side] = Math.max(peakGrips[side], next.grips[side]);
}

export function ropeCallout(state, seat, name, lang) {
  if (!state || state.result || state.cracker.owner !== null || state.tick <= state.difficulty.unlockTick) return "";
  const other = 1 - seat;
  const count = state.grips[other];
  if (state.cracker.dir !== 2 * other - 1 || state.grips[seat] > count) return "";
  return count === ANTS ? text[lang].fullRope(name) : text[lang].slidePast(name, count);
}

function lossTip(id, layout) {
  if (!id || (id !== "practice" && !beatenBots.has(id)) || setting?.get("botTips") === "off") return "";
  const key = "cue-" + id + (id === "rival" && layout === "short-sugar" ? "-short-sugar" : state?.lesson === 2 ? "-2" : "");
  return lobbyWords[lang][key] ?? lobbyWords[lang]["cue-" + id] ?? "";
}
async function loadBeatenBots(known) {
  try {
    const res = await fetch('/haul/api/arena/status', { headers: { 'X-Haul-Bot-Terms': '1' },
      credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) return;
    const status = await res.json();
    if (known !== beatenBots) return;
    for (const bot of status?.bots ?? []) if (bot.beaten) known.add(bot.id);
    update();
  } catch { /* Helpers stay hidden if match history is unavailable. */ }
}
let casualFinished = 0;
try { casualFinished = Math.min(3, Number(localStorage.getItem("haul:finished-casual")) || 0); } catch {}
let arenaFinished = Number(params.get("finished")) || 0;
function botId() {
  if (pinnedBot) return pinnedBot;
  if (humans[1 - seat] || (activeMode !== "practice" && activeMode !== "rival")) return null;
  if (state) return state.mode === "practice" ? "practice" : "rival";
  return activeMode === "practice" ? "practice" : null;
}
function opponentName() {
  return lobbyWords[lang]["name-" + botId()] ?? opponent ?? t().human;
}
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const t = () => text[lang];
function lobbyUrl() {
  const url = new URL(location.href);
  url.pathname = "/haul/";
  url.searchParams.delete("mode");
  url.searchParams.delete("queued");
  url.searchParams.delete("finished");
  url.searchParams.set("lang", lang);
  return url;
}
function translate() {
  const w = t();
  document.documentElement.lang = lang;
  document.title = "Haul";
  document
    .querySelector(".scoreboard")
    .setAttribute("aria-label", lang === "tr" ? "Skor" : "Score");
  $("field").setAttribute(
    "aria-label",
    lang === "tr"
      ? "İki karınca kolonisi ve bir krakerin olduğu piknik masası"
      : "Picnic table with two ant colonies and a cracker",
  );
  const privacy = $("lab").querySelector(".lab-notice a");
  if (privacy) privacy.textContent = lang === "tr" ? "Gizlilik" : "Privacy";
  const back = $("back");
  if (!back.dataset.ranked) {
    back.textContent = lang === "tr" ? "‹ Lobi" : "‹ Lobby";
    back.href = lobbyUrl().href;
    back.hidden = queuedPractice;
  }
  $("language").hidden = queuedPractice;
  settingsDraw?.();
  $("language").textContent = lang === "en" ? "TR" : "EN";
  $("language").setAttribute(
    "aria-label",
    lang === "en" ? "Türkçeye geç" : "Switch to English",
  );
  $("your-label").textContent = w.your;
  $("gear").setAttribute("aria-label", w.settingsLabel);
  $("gear").title = w.settingsLabel;
  const retry = status === "lost" || status === "addressLimit";
  const full = isBudgetReason(status);
  $("practice").textContent = retry ? w.retryPractice : w.practice;
  $("play").hidden = entryMode === "practice" && status !== "updated";
  $("change-rival").textContent = w.changeRival;
  $("practice").hidden = !full && (entryMode === "rival" || status === "updated");
  $("welcome-title").textContent = w.title;
  $("welcome-copy").textContent = full ? lobbyWords[lang][status] : status === "addressLimit" ? w.addressLimitHelp : w.copy;
  $("play").innerHTML =
    (!kitReady
      ? w.loading
      : status === "updated"
        ? w.update
        : retry ? w.retry : w.play) + " <span>→</span>";
  $("tile-own").textContent = w.your;
  $("end-kicker").textContent = w.end;
  $("rematch").innerHTML = (queuedPractice ? w.practiceAgain : w.rematch) + " <span>→</span>";
  const notice = $("lab").querySelector(".lab-notice span");
  if (notice) notice.textContent = w.notice;
  const toggle = $("record-option").querySelector("label span");
  if (toggle) toggle.textContent = w.record;
  update();
}
$("language").onclick = () => {
  lang = lang === "en" ? "tr" : "en";
  try {
    localStorage.setItem("kit:lang", lang);
  } catch {}
  const u = new URL(location.href);
  if (u.searchParams.has("lang")) {
    u.searchParams.set("lang", lang);
    history.replaceState(null, "", u);
  }
  translate();
  window.dispatchEvent(new CustomEvent("haul-language", { detail: lang }));
};
// Keep an unavailable recorder from blocking play. Both imports normally finish before Play.
let resolveReady;
export const haulReady = new Promise(resolve => { resolveReady = resolve; });
function enablePlay() {
  resolveReady();
  kitReady = true;
  $("play").disabled = $("practice").disabled = false;
  translate();
}
// The optional site kit can be slow or absent. A player can still start an unrecorded round.
const fallback = setTimeout(enablePlay, 1200);
const loadSettings = Promise.all([import("/kit/settings.js"), import("./options.js")]);
Promise.allSettled([import("/kit/lab.js"), loadSettings]).then(
  ([labModule, settingsModule]) => {
    if (labModule.status === "fulfilled") {
      record = labModule.value.lab("crumbwar", { lang: () => lang });
      mountNotice(false);
      const toggle = record.toggle($("record-option"));
      if (toggle?.lastChild?.nodeType === 3) {
        const span = document.createElement("span");
        toggle.lastChild.replaceWith(span);
      }
    }
    if (settingsModule.status === "fulfilled") {
      const [{ settings }, { haulSettings }] = settingsModule.value;
      setting = haulSettings(settings, {
        event(type, data) {
          // The welcome panel only saves locally. An admitted player's result
          // toggle is an explicit, post-notice, between-runs settings change.
          if (data.name === "botTips" && !admittedFrame) rememberBotTipChange(data.from, data.to);
          if (armed && admittedFrame && state?.result && !document.hidden && record?.on)
            record.event(type, data);
        },
      });
      showGrooves = setting.get("grooves") === "on";
      settingsDraw = setting.panel($("settings"), {
        only: ["botTips", "grooves", "cloth"],
        label: id => lobbyWords[lang][id],
        name: (_, value) => t()[value],
        onChange: (id, value) => {
          if (id === "grooves") showGrooves = value === "on";
        },
      });
    }
    clearTimeout(fallback);
    enablePlay();
  },
);
// The kit enables its global trace when notice() inserts a connected node.
// Build the readable preview detached; connect a kit notice only inside an armed visit.
function mountNotice(capture) {
  const host = $("lab");
  const previous = host.querySelector(".lab-notice");
  const p = record.notice(capture ? host : document.createElement("div"));
  if (!p) return;
  const span = document.createElement("span"), link = p.querySelector("a");
  span.textContent = t().notice;
  p.replaceChildren(span, " ", ...(link ? [link] : []));
  if (previous) previous.replaceWith(p);
  else if (!capture) host.append(p);
  captureAttached = capture;
}
function recordingMode() {
  if (connection?.recordingMode) return connection.recordingMode;
  return state.mode === "practice"
    ? { mode: "haul-practice", rivalMode: "practice", ratingEligible: false, coachLesson: state.lesson ?? 1 }
    : { mode: "haul", rivalMode: "rival" };
}
function beginRecord(resume = false, rematch = false) {
  if (!armed || !admittedFrame || run || !state || state.result || document.hidden) return;
  if (!captureAttached) mountNotice(true);
  const oldTips = previousBotTips, oldHome = previousHome;
  previousHome = null;
  previousBotTips = null;
  if (!record.on) return;
  gapTick = null;
  record.start({
    ...recordingMode(), haulVersion: HAUL_VERSION,
    colony: seat,
    layout: state.layout,
    round: state.round,
    tick: state.tick,
    banks: [...state.banks],
    grips: [...state.grips],
    pull: [...state.pull], effects: state.effects,
    rivalHuman: Boolean(humans[1 - seat]),
    roundStart: state.tick < 10 ? 1 : 0,
    ...(setting?.snapshot() || { grooves: "on", cloth: "off", botTips: "on", home: "climb" }),
    clothActive: Boolean(state.series),
    ...(state.series ? {
      seriesGame: state.series.game, seriesWins: [...state.series.wins], seriesDraws: state.series.draws,
    } : {}),
    resumed: resume ? 1 : 0,
  });
  run = true;
  const currentHome = setting?.get("home") ?? "climb";
  if (oldHome && oldHome !== currentHome) record.event("setting", { name: "home", from: oldHome, to: currentHome, def: "climb" });
  const currentTips = setting?.get("botTips") ?? "on";
  if (oldTips && oldTips !== currentTips) record.event("setting", { name: "botTips", from: oldTips, to: currentTips, def: "on" });
  if (resume)
    record.event("resume", {
      tick: state.tick,
      score: state.banks[seat],
      rivalScore: state.banks[1 - seat],
    });
  if (rematch) record.event("rematch", { tick: state.tick });
}
function endRecord(outcome) {
  if (!run) return;
  run = false;
  record?.end(outcome, {
    ...recordingMode(), haulVersion: HAUL_VERSION,
    score: state?.banks?.[seat] ?? 0,
    opponentScore: state?.banks?.[1 - seat] ?? 0,
  });
}
function onState(next, s, h, reassigned) {
  admittedFrame = true;
  if (run && !record.on) endRecord("left");
  if (reassigned) {
    endRecord("lost-connection");
    pendingRematch = false;
    seenRound = null;
    state = null;
  }
  const old = state;
  trackRope(next, old);
  const rivalWasHuman = humans[1 - seat];
  if (old && old.round !== next.round && run) endRecord("left");
  state = next;
  seat = s;
  humans = h || [];
  document.body.dataset.seat = String(seat);
  document.body.dataset.round = String(next.round ?? 0);
  document.body.dataset.grips = (next.grips || [0, 0]).join(",");
  if (seenRound !== next.round) {
    if (!next.result && !agent) {
      const startedAt = Date.now();
      openRound = next.round;
      homeReady.then(kit => kit?.homePlay?.("haul", startedAt)).catch(() => {});
    }
    if (status === "waiting") status = "connected";
    $("rematch-status").textContent = "";
    gapTick = null;
    resetSlider();
    previousPull = 0;
    pulseStart = grooveFade = -Infinity;
    seenRound = next.round;
    accepted = 0;
    firstBank = false;
    grooveMin = grooveMax = next.cracker.x;
    visualPoses = [[], []];
    lastFrameTime = null;
    displayX = next.cracker?.x || 0;
    beginRecord(false, pendingRematch);
    pendingRematch = false;
  } else if (!run) {
    beginRecord(true);
  } else if (gapTick !== null) {
    record.event("resync", { from: gapTick, tick: next.tick, banks: next.banks, grips: next.grips,
      pull: [...next.pull], effects: next.effects, rivalHuman: Boolean(humans[1 - seat]) });
    gapTick = null;
  } else if (run && rivalWasHuman !== humans[1 - seat]) {
    record.event("rival_change", { tick: next.tick, human: Boolean(humans[1 - seat]) });
  }
  if (
    next.lastBank &&
    (!old?.lastBank ||
      next.lastBank.tick !== old.lastBank.tick ||
      next.lastBank.seat !== old.lastBank.seat)
  ) {
    firstBank = true;
  }
  document.body.dataset.accepted = String(accepted);
  document.body.dataset.firstBank = String(firstBank);
  document.body.dataset.result = next.result
    ? next.result.winner === null
      ? "tie"
      : String(next.result.winner)
    : "";
  if (next.result || next.cracker.owner !== null) resetSlider();
  if (next.result) {
    if (openRound === next.round)
      finishedRound(next.result.winner === null ? "tie" : next.result.winner === seat ? "won" : "lost");
    if (!old?.result || old.round !== next.round) {
      if (isPlayPage && casualFinished < 3) {
        casualFinished++;
        try { localStorage.setItem("haul:finished-casual", String(casualFinished)); } catch {}
      }
      resultCloth = setting?.get("cloth") ?? "off";
      rematchAfter = performance.now() + 800;
      clearTimeout(rematchTimer);
      rematchTimer = setTimeout(updateRematch, 801);
    }
    $("end").hidden = false;
    endRecord(
      next.result.winner === null
        ? "tie"
        : next.result.winner === seat
          ? "won"
          : "lost",
    );
  } else $("end").hidden = true;
  update();
}
// One finished round for the sticker book, casual or ranked. A result read again after a reconnect adds nothing.
function finishedRound(outcome) {
  if (openRound === null) return;
  openRound = null;
  homeReady.then(kit => kit?.homeResult?.("haul", outcome)).catch(() => {});
}
function onEvent(e) {
  if (e.type === "majority" || e.type === "grip" || e.type === "slider") ropeEvents.push(e);
  if (e.type === "majority" && e.dir) {
    if (previousPull && e.dir !== previousPull && !reducedMotion.matches) {
      pulseStart = performance.now();
      navigator.vibrate?.(30);
    }
    previousPull = e.dir;
  }
  if (e.type === "bank" && e.kind === "cracker") grooveFade = performance.now();
  if ((e.type === "slider" || e.type === "spend") && e.seat === seat) {
    if (e.type === "spend") {
      $("score-cost").textContent = "−" + e.cost;
      clearTimeout(spendTimer);
      spendTimer = setTimeout(() => { $("score-cost").textContent = ""; }, 1000);
    }
    accepted++;
    document.body.dataset.accepted = String(accepted);
  }
  if (e.type === "bank") {
    firstBank = true;
    document.body.dataset.firstBank = "true";
  }
  if (
    run &&
    ["slider", "spend", "grip", "majority", "bank", "horn"].includes(e.type)
  ) {
    const data = { tick: e.tick };
    for (const k of ["seat", "pull", "cost", "count", "value", "dir", "winner"])
      if (typeof e[k] === "number") data[k] = e[k];
    if (e.grips) data.grips = e.grips;
    if (e.banks) data.banks = e.banks;
    if (e.effect) data.effect = e.effect;
    if (e.kind) data.kind = e.kind === "cracker" ? 1 : 2;
    record?.event(e.type, data);
  }
}
function onStatus(s) {
  if (s === "connecting" && state && !state.result && state.cracker.owner === null) partialRope = true;
  if (run && !leaving && s === "connecting" && gapTick === null) {
    gapTick = state.tick;
    record.event("connection_gap", { tick: gapTick });
  }
  status = s;
  if (s !== "waiting") {
    resetSlider();
    admittedFrame = false;
    pendingRematch = false;
    $("rematch-status").textContent = "";
  }
  // Keep a delivered score visible when the server closes the table at the horn.
  if (s === "lost" || s === "updated" || s === "addressLimit" || (isBudgetReason(s) && !state?.result)) {
    endRecord("lost-connection");
    armed = false;
    if (captureAttached) mountNotice(false);
    state = null;
    clearTimeout(rematchTimer);
    $("end").hidden = true;
    $("welcome").hidden = false;
    translate();
  }
  if (s === "waiting") {
    pendingRematch = true;
    $("rematch-status").textContent = t().again;
  }
  update();
}
export function start(mode, duel) {
  if (queuedPractice && mode !== "practice" && status !== "updated") return;
  if (!kitReady) return;
  if (status === "updated") {
    location.reload();
    return;
  }
  endRecord("left");
  const notice = $("lab").querySelector(".lab-notice");
  previousBotTips = takeBotTipChange();
  previousHome = takeHomeChange();
  activeMode = mode;
  lostWithoutFrame = false;
  humans = [];
  pinnedBot = duel?.botId ?? (mode === "practice" ? "practice" : null);
  beatenBots = new Set();
  if (duel?.beaten && pinnedBot) beatenBots.add(pinnedBot);
  if (!duel?.connect && mode !== "practice") void loadBeatenBots(beatenBots);
  opponent = duel?.opponent;
  arenaFinished = duel?.finishedGames ?? arenaFinished;
  const bounds = notice?.getBoundingClientRect();
  const card = $("welcome").querySelector(".card").getBoundingClientRect();
  armed = duel ? Boolean(record && duel.noticeSeen) : Boolean(record && bounds && bounds.height > 0 && bounds.top >= Math.max(0, card.top)
    && bounds.bottom <= Math.min(innerHeight, card.bottom));
  // The kit records only once one of its notices has been laid out on this page (lab-7rr), and the capture notice
  // used to go onto the welcome card after this hides it, so no Haul round was recorded. An armed visit is one where
  // the player had the notice in view: on this card, or in the lobby (duel.noticeSeen, a lobby match or a link from
  // it). Lay the capture notice out here, before the card is hidden, in the same task.
  if (armed && record && !captureAttached) {
    const welcome = $("welcome"), was = welcome.hidden;
    welcome.hidden = false;
    try { mountNotice(true); } finally { welcome.hidden = was; }
  }
  pendingRematch = false;
  admittedFrame = false;
  gapTick = null;
  state = null;
  seenRound = null;
  accepted = 0;
  firstBank = false;
  document.body.dataset.accepted = "0";
  document.body.dataset.firstBank = "false";
  document.body.dataset.result = "";
  $("preferences").hidden = true;
  $("gear").setAttribute("aria-expanded", "false");
  $("welcome").hidden = true;
  $("end").hidden = true;
  connection?.close();
  const connect = duel?.connect ?? (mode === "practice" ? connectPractice : connectHaul);
  connection = connect({ mode, onState, onStatus, onEvent });
  status = "connecting";
  update();
}
export function finishDuel(outcome) {
  if (outcome === "won") finishedRound("won"); // the rival gave up, so no last frame may come
  lostWithoutFrame = outcome === "lost" && !state?.result;
  endRecord(outcome);
  armed = admittedFrame = false;
  status = outcome === "lost-connection" ? "lost" : "final";
  if (captureAttached) mountNotice(false);
  connection?.close();
  update();
}
$("gear").onclick = () => {
  const panel = $("preferences");
  panel.hidden = !panel.hidden;
  $("gear").setAttribute("aria-expanded", String(!panel.hidden));
  if (!panel.hidden) settingsDraw?.();
};
$("play").onclick = () => start("rival");
$("practice").onclick = () => start("practice");
if (isPlayPage && (entryMode === "practice" || entryMode === "rival")) {
  const noticeSeen = takePlayNotice(entryMode);
  haulReady.then(() => start(entryMode, { noticeSeen }));
} else if (isPlayPage && (entryMode !== null || new URLSearchParams(location.hash.slice(1)).has("invite"))) {
  location.replace(lobbyUrl().href);
} else if (isPlayPage) {
  $("welcome").hidden = false;
}
// A thumb can generate many input events per frame. Keep its latest whole-ant
// target, send at most four times a second, and include the final released value.
const slider = $("allocation");
let sampleTimer, stagedPull = null, lastSample = -Infinity, sentPull = null;
function resetSlider() {
  clearTimeout(sampleTimer);
  sampleTimer = null;
  stagedPull = sentPull = null;
  lastSample = -Infinity;
}
function showShare(pull) {
  const label = t().shares(ANTS - pull, pull);
  $("allocation-label").textContent = label;
  slider.setAttribute("aria-valuetext", label);
}
function switchCost(pull) {
  const ants = state.crews[seat];
  const assigned = ants.filter(ant => ant.job === "haul").length;
  if (pull > assigned) {
    const carrying = ants.slice(assigned, pull).filter(ant => ant.phase === "back").length;
    return carrying ? t().dropping(carrying) : "";
  }
  const attached = ants.slice(pull, assigned).filter(ant => ant.phase === "grip").length;
  return attached ? t().releasing(attached) : "";
}
function sendSample() {
  sampleTimer = null;
  const pull = stagedPull;
  stagedPull = null;
  if (!admittedFrame || slider.disabled || pull === null || pull === (sentPull ?? state.pull[seat])) return;
  if (connection?.allocate(pull)) {
    sentPull = pull;
    lastSample = performance.now();
  }
}
function sampleSlider() {
  if (!admittedFrame || slider.disabled) return;
  stagedPull = Number(slider.value);
  showShare(stagedPull);
  const cost = switchCost(stagedPull);
  $("allocation-help").textContent = cost || (stagedPull ? t().enRoute : t().slide);
  showPreview(stagedPull);
  const wait = lastSample + 250 - performance.now();
  if (wait <= 0) sendSample();
  else if (!sampleTimer) sampleTimer = setTimeout(sendSample, wait);
}
slider.addEventListener("input", sampleSlider);
slider.addEventListener("change", sampleSlider);
for (const effect of ["rush", "grip"]) {
  $(effect).onclick = () => {
    // An unavailable spend stays pressable (aria-disabled) so the press shows why instead of doing nothing.
    if (!admittedFrame || $(effect).disabled) return;
    if ($(effect).getAttribute("aria-disabled") === "true") {
      $(effect).classList.remove("refused");
      void $(effect).offsetWidth;
      $(effect).classList.add("refused");
    } else connection?.spend(effect);
  };
}
// Why a live spend can't be bought now, in the order a player can fix it. Mirrors canSpend in rules.js.
function spendReason(effect, w) {
  if (state.banks[seat] < SPENDS[effect].cost) return w.needPoints(SPENDS[effect].cost);
  if (effect === "rush" && state.pull[seat] <= state.grips[seat]) return w.noWalkers;
  if (effect === "grip" && state.grips[seat] <= 0) return w.noGrip;
  return "";
}
function updateRematch() {
  const finished = Boolean(state?.result && !connection?.recordingMode && (rematchesUsedUp(state.round) || isBudgetReason(status)));
  if (!$("back").dataset.ranked) {
    const exit = $("more-games");
    exit.hidden = queuedPractice && !finished;
    const label = finished ? t().leaveTable : lang === "tr" ? "Diğer oyunlar" : "More games";
    if (exit.textContent !== label) {
      exit.textContent = label;
      exit.href = finished ? lobbyUrl().href : "/";
      exit.target = finished && queuedPractice ? "_top" : "_self";
    }
    $("rematch").hidden = finished;
  }
  // A timer can fire a millisecond before its time on performance.now()'s clock. The one timer set 801 ms after a result
  // then found the 800 ms guard still closed, and nothing asked again: Rematch stayed disabled for good (seen as a test
  // that failed about one run in ten, 2026-12-15). While the guard is closed, ask again just after it opens.
  const early = rematchAfter - performance.now();
  if (early > 0 && Number.isFinite(early) && state?.result && !finished) { clearTimeout(rematchTimer); rematchTimer = setTimeout(updateRematch, early + 2); }
  $("rematch").disabled = finished || !admittedFrame || !state?.result || status !== "connected"
    || pendingRematch || early > 0;
  if (finished) $("rematch-status").textContent = isBudgetReason(status) ? lobbyWords[lang][status] : t().tableFinished;
  $("change-rival").hidden = finished || queuedPractice || state?.mode !== "practice";
  $("change-rival").disabled = $("change-rival").hidden || $("rematch").disabled;
  const cloth = $("cloth-vote");
  cloth.hidden = finished || queuedPractice || !setting;
  cloth.disabled = cloth.hidden || $("rematch").disabled;
  if (setting && state?.result) {
    cloth.textContent = `${lobbyWords[lang].cloth} · ${t()[resultCloth]}`;
    cloth.setAttribute("aria-pressed", String(resultCloth === "on"));
  }
}
$("change-rival").onclick = () => {
  updateRematch();
  if ($("change-rival").disabled || state?.mode !== "practice") return;
  connection.close();
  location.assign(lobbyUrl().href);
};
$("cloth-vote").onclick = () => {
  updateRematch();
  if ($("cloth-vote").disabled) return;
  resultCloth = setting.set("cloth", resultCloth === "on" ? "off" : "on");
  updateRematch();
};
$("rematch").onclick = () => {
  updateRematch();
  if (!$("rematch").disabled && connection?.again?.(!queuedPractice && resultCloth === "on")) pendingRematch = true;
  updateRematch();
};
addEventListener("pagehide", () => endRecord("left"));
// Some browsers (Firefox for Android) close the socket as soon as a navigation starts, 20-60 ms
// before pagehide. End the run on the tap itself so a deliberate leave is not logged as a connection gap.
function leaveTable() { leaving = true; endRecord("left"); }
$("back").addEventListener("click", leaveTable);
$("more-games").addEventListener("click", leaveTable);
addEventListener("pageshow", e => { if (e.persisted) leaving = false; });
addEventListener("storage", e => {
  // The later value may already be in storage while the earlier off event is queued.
  const switchedOff = e.newValue === "1"
    && (e.key === "hf-lab-recording-off" || e.key === "hf-lab-events-off:crumbwar");
  if (record && (switchedOff || (captureAttached && !record.on))) {
    if (captureAttached) mountNotice(false);
    if (run) endRecord("left");
    else {
      // start consumes the kit's between-run input buffer. With the notice
      // detached, end discards that input even if storage already says On.
      record.start();
      record.end("left");
    }
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) endRecord("left");
  // A visible tab starts again on its next live frame.
});
function allocationHelp(target) {
  const w = t();
  if (target !== state.pull[seat]) return switchCost(target) || w.enRoute;
  if (!target) return w.slide;
  const arrival = state.sentAnt[seat];
  if (arrival.ropeTicks === 0) return w.atRope(target);
  if (arrival.ropeTicks !== null) return w.arrival(Math.ceil(arrival.ropeTicks / HZ));
  return arrival.blockedBy === "bank" ? w.bankFirst : w.tooLate;
}

function showPreview(target) {
  const available = target !== null && target < ANTS;
  const pending = available && target !== state.pull[seat];
  const next = available && !pending ? state.nextAnt[seat] : null;
  previewAntIndex = pending ? target : next?.index ?? null;
  const w = t();
  let rope = "", load = "";
  if (pending) rope = w.updatingAnt(target + 1);
  else if (next) {
    const n = next.index + 1;
    if (next.ropeTicks === 0) rope = w.keepGrip(n);
    else if (next.ropeTicks !== null) rope = w.sendAnt(n, Math.ceil(next.ropeTicks / HZ));
    else rope = next.blockedBy === "bank" ? w.sendAfterBank(n) : w.sendLate(n);
    if (next.load === "grain") load = next.deliveryTicks === null
      ? w.unbankable : w.dropped(Math.ceil(next.deliveryTicks / HZ), next.points);
    if (next.load === "empty") load = w.empty;
    if (next.load === "hauling") load = w.keepHauling;
    if (next.load === "none") load = w.keepsForaging;
    if (next.keptGrain) {
      const kept = next.keptGrain;
      load = kept.deliveryTicks === null ? w.unbankable : w.keeps(Math.ceil(kept.deliveryTicks / HZ), kept.points);
      if (next.load === "grain") load += " · " + (next.deliveryTicks === null ? w.unbankable
        : w.thenDrops(Math.ceil(next.deliveryTicks / HZ), next.points));
    }
  }
  $("allocation-preview").textContent = rope;
  $("allocation-load").textContent = load;
}
function update() {
  updateRematch();
  const w = t();
  $("status").textContent = state?.result && (status === "connected" || isBudgetReason(status)) ? w.final : (w[status] || w.ready);
  if (state?.mode === "practice" && status === "connected" && !state.result) $("status").textContent = w.practiceMatch;
  if (state?.series) $("status").textContent += ` · ${state.series.game}/5`;
  const name = opponentName(), id = botId();
  $("rules-strip").hidden = casualFinished + arenaFinished >= 3 || Boolean(state?.result) || (state?.tick ?? 0) > 6 * HZ;
  $("rules-strip").textContent = w.rules;
  const habit = beatenBots.has(id) || id === "practice" ? "line-" + id + (state?.lesson === 2 ? "-2" : "") : "hiddenHabit";
  const note = lostWithoutFrame ? lossTip(id, state?.layout) : id && !state?.result && lobbyWords[lang][habit];
  $("bot-note").hidden = !note;
  $("bot-note").dataset.lossTip = String(lostWithoutFrame && Boolean(note));
  $("bot-note").textContent = note ? name + " · " + note : "";
  $("rival-label").textContent = $("tile-rival").textContent = name;
  const live = admittedFrame && status === "connected" && state && !state.result && state.cracker.owner === null;
  const prompt = live ? ropeCallout(state, seat, name, lang) : "";
  if ($("rope-callout").textContent !== prompt) $("rope-callout").textContent = prompt;
  slider.disabled = !live;
  for (const effect of ["rush", "grip"]) {
    const spec = SPENDS[effect];
    const remaining = Math.max(0, (state?.effects[seat][effect] || 0) - (state?.tick || 0));
    const active = Boolean(live && remaining);
    const reason = live && !active && !canSpend(state, seat, effect) ? spendReason(effect, w) : "";
    $(effect).disabled = !live || active;
    $(effect).setAttribute("aria-disabled", String(Boolean(reason)));
    $(effect).classList.toggle("active", active);
    $(effect + "-label").textContent = active ? `${w[effect]} · ${Math.ceil(remaining / HZ)}${lang === "tr" ? " sn" : "s"}` : `${w[effect]} · −${spec.cost} ${w.points}`;
    const percent = Math.round((spec.multiplier - 1) * 100);
    const boost = effect === "rush" ? `${spec.multiplier}×` : lang === "tr" ? `+%${percent}` : `+${percent}%`;
    $(effect + "-detail").textContent = reason || `${w[effect + "Detail"]} ${boost} · ${spec.ticks / HZ}${lang === "tr" ? " sn" : "s"}`;
  }
  if (!state) {
    showShare(0);
    slider.value = "0";
    $("rival-allocation").textContent = w.rivalShare(name, 0);
    $("rival-marker").style.left = "0%";
    $("allocation-help").textContent = w.slide;
    showPreview(null);
    $("callout").textContent = w.opening;
    $("instruction").textContent = "";
    $("your-score").textContent = $("their-score").textContent = "0";
    $("timer").textContent = "0:45";
    $("track-cracker").style.left = "50%";
    return;
  }
  const own = state.banks?.[seat] ?? 0,
    other = state.banks?.[1 - seat] ?? 0;
  $("your-score").textContent = own;
  $("their-score").textContent = other;
  $("timer").textContent =
    "0:" +
    String(Math.max(0, Math.ceil((state.difficulty.roundTicks - state.tick) / HZ))).padStart(2, "0");
  // Keep the thumb under the finger through a frame acknowledging an older
  // sample. After a dropped command, the authoritative target wins again.
  if (sentPull === state.pull[seat] || performance.now() - lastSample > 850) sentPull = null;
  const target = stagedPull ?? sentPull ?? state.pull[seat];
  slider.value = String(target);
  showShare(target);
  $("rival-marker").style.left = `${100 * state.pull[1 - seat] / ANTS}%`;
  $("rival-allocation").textContent = w.rivalShare(name, state.pull[1 - seat]);
  $("allocation-help").textContent = live ? allocationHelp(target) : "";
  showPreview(live ? target : null);
  const { unlockTick, sugarStart, sugarEnd } = state.difficulty;
  const secondsTo = tick => Math.ceil((tick - state.tick) / HZ);
  const bonus = sugarValue(state, sugarStart);
  const seconds = n => lang === "tr" ? `${n} sn` : `${n}s`;
  let hint = "";
  if (state.tick >= unlockTick && state.tick < sugarStart) hint = w.lifts(bonus, secondsTo(sugarStart));
  else if (state.tick >= sugarStart && state.tick < sugarEnd) hint = w.closes(bonus, secondsTo(sugarEnd));
  if (state.cracker.owner !== null) hint = w.forage;
  const rivalEffects = Object.keys(SPENDS).filter(effect => live && state.effects[1 - seat][effect] > state.tick);
  $("instruction").textContent = rivalEffects.length
    ? `${name} · ${rivalEffects.map(effect => w[effect] + " " + seconds(secondsTo(state.effects[1 - seat][effect]))).join(" · ")}`
    : hint;
  let callout = w.collecting;
  if (state.cracker.owner !== null) callout = w.spent;
  else if (state.tick < unlockTick) callout = w.countdown(seconds(secondsTo(unlockTick)));
  else if (state.grips.some(Boolean)) {
    const dir = state.cracker.dir * (seat ? 1 : -1);
    const bank = state.cracker.bankTicks;
    if (bank !== null && !state.grips.every(n => n > 0)) {
      // A temporary brace can reverse the lead and expire before delivery.
      const atBank = pullForce(state, state.tick + bank) * (seat ? 1 : -1);
      callout = `${atBank > 0 ? w.bank : w.rivalBank(name)}${seconds(Math.ceil(bank / HZ))}`;
    } else callout = dir === 0 ? w.stalled : dir > 0 ? w.pulling : w.rivalPulling(name);
  }
  $("callout").textContent = callout;
  const toRival = (seat === 0 ? 1 : -1) * state.cracker.x;
  $("track-cracker").style.left = `${50 + toRival * 50}%`;
  if (state.result) {
    $("end-kicker").textContent = state.mode === "practice" ? w.practiceMatch : w.end;
    $("result").textContent =
      state.result.winner === null
        ? w.draw
        : state.result.winner === seat
          ? w.win
          : w.lose(name);
    for (const [id, side] of [["heap-own", seat], ["heap-rival", 1 - seat]]) {
      const sugar = state.banks[side] - (state.cracker.owner === side ? CRACKER_VALUE : 0);
      $(id).textContent = `${w.sugarFood} ${sugar}`;
    }
    $("heap-own-score").textContent = own;
    $("heap-rival-score").textContent = other;
    const series = state.series;
    $("series-score").textContent = series
      ? `${series.finished ? w.seriesFinal : w.series} · ${series.wins[seat]} – ${series.wins[1 - seat]}${series.draws ? " · " + series.draws + " " + w.gamesTied : ""}`
      : "";
    const owner = state.cracker.owner;
    $("end-detail").textContent = owner === null ? w.unbanked(own, other, name) : w.banked(owner === seat, name);
    const otherSeat = 1 - seat;
    const lost = state.result.winner === otherSeat;
    const tick = firstMove[otherSeat];
    const underCrewed = owner === otherSeat && openingComplete && tick !== null && tick < (firstMove[seat] ?? Infinity)
      && openingPull[seat] < openingPull[otherSeat] && openingPull[otherSeat] < ANTS;
    $("loss-line").textContent = lost ? [
      sawRope ? (partialRope ? w.seenPeaks : w.ropePeaks)(name, peakGrips[otherSeat], peakGrips[seat]) : "",
      tick === null || partialRope ? "" : w.movedAt(name, Math.floor(tick / HZ)),
      // More ants just before the rope opens is too late against the second lesson; its own tip names the time.
      underCrewed && !state.lesson ? w.sendMore(name, id === "practice" && Math.floor(state.difficulty.unlockTick / HZ)) : "",
    ].filter(Boolean).join(" ") : "";
    // Only the match inside this page has a second lesson; a table's Coach keeps to the first.
    const next = activeMode === "practice" && !state.lesson && state.result.winner === seat;
    $("loss-tip").textContent = lost ? (!id && !underCrewed ? w.compareRope : lossTip(id, state.layout))
      : next ? `${name} · ${lobbyWords[lang].nextLesson}` : "";
  }
}
translate();
const canvas = $("field"),
  ctx = canvas.getContext("2d");
function roundRect(x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
function ant(x, y, size, color, angle, phase, slip, gripping = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#4c362944";
  ctx.beginPath();
  ctx.ellipse(size * .05, size * .24, size * .93, size * .37, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#443126";
  ctx.lineWidth = Math.max(.75, size * .095);
  const stride = Math.sin(phase) * size * 0.35;
  for (const side of [-1, 1])
    for (let j = -1; j <= 1; j++) {
      ctx.beginPath();
      ctx.moveTo(j * size * 0.3, side * size * 0.18);
      ctx.lineTo(
        j * size * 0.49 + (slip ? stride : -stride) * side * .5,
        side * size * 0.49,
      );
      ctx.lineTo(j * size * .78 + stride * side, side * size * .73);
      ctx.stroke();
    }
  ctx.fillStyle = "#473329";
  ctx.beginPath();
  ctx.ellipse(-size * .56, 0, size * .49, size * .35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(-size * .62, -size * .08, size * .32, size * .17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(size * 0.08, 0, size * 0.38, size * 0.27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#38281e";
  ctx.beginPath();
  ctx.arc(size * 0.5, 0, size * 0.23, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(.7, size * .075);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(size * .59, side * size * .1);
    ctx.lineTo(size * .85, side * size * .38);
    ctx.lineTo(size * 1.03, side * size * .34);
    ctx.stroke();
  }
  if (gripping) {
    ctx.lineWidth = Math.max(1, size * .12);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(size * .65, side * size * .12);
      ctx.lineTo(size * .84, side * size * .19);
      ctx.lineTo(size * .98, side * size * .07);
      ctx.stroke();
    }
  }
  ctx.restore();
}
function drawCracker(x, y, cw, ch, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#4a342e55";
  ctx.beginPath();
  ctx.ellipse(6, ch * .42, cw * .54, ch * .19, 0, 0, Math.PI * 2);
  ctx.fill();
  roundRect(-cw / 2, -ch * .36, cw, ch * .85, ch * .09, "#986139");
  roundRect(-cw / 2, -ch * .42, cw, ch * .87, ch * .09, "#c99052");
  roundRect(-cw / 2, -ch / 2, cw, ch * .86, ch * .09, "#e4b970");
  for (let i = 0; i < 23; i++) {
    const x = cw * (-.44 + .88 * i / 22);
    ctx.fillStyle = i % 3 ? "#efca89" : "#cb954f";
    ctx.fillRect(x, -ch * .49, cw * .018, ch * .036);
    ctx.fillStyle = i % 4 ? "#b98048" : "#f1c580";
    ctx.fillRect(x, ch * .37, cw * .022, ch * .04);
  }
  // Fine toasted specks and deep docking holes give the face scale as the camera moves.
  for (let i = 1; i < 55; i++) {
    const x = (((i * i * 13 + i * 7) % 97) / 97 - .5) * cw * .93;
    const y = (((i * 23) % 61) / 61 - .5) * ch * .77 - ch * .06;
    ctx.fillStyle = i % 3 ? "#f4d49b" : "#c99458";
    ctx.fillRect(x, y, Math.max(1, cw * .011), Math.max(1, cw * .007));
  }
  for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) {
    const x = (col - 2) * cw * .174 + (row % 2) * cw * .032;
    const y = (row - 1) * ch * .218 - ch * .06;
    ctx.fillStyle = "#f9dda4";
    ctx.beginPath();
    ctx.ellipse(x, y + cw * .009, cw * .022, cw * .017, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#9f693f";
    ctx.beginPath();
    ctx.ellipse(x, y, cw * .021, cw * .015, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Alternate attached ants above and below the rope, spreading jaws over the rim.
function gripPose(index, count, outward, cw, ch, size, tilt, seed, strain) {
  const vertical = index % 2 ? 1 : -1;
  const top = -.50 * ch, bottom = .36 * ch, mid = (top + bottom) / 2;
  const radius = ch * .09;
  const side = (bottom - top) / 2 - radius;
  const arc = radius * Math.PI / 2;
  const quarter = side + arc + cw / 2 - radius;
  const jitter = Math.sin(seed * 11.7) * Math.min(3, quarter * .022);
  const slot = (Math.floor(index / 2) + .5) / Math.max(3, Math.ceil(count / 2));
  const d = slot * quarter + jitter;
  let x = cw / 2, y = d, normal = 0;
  if (d > side) {
    normal = Math.min(Math.PI / 2, (d - side) / radius);
    x -= radius * (1 - Math.cos(normal)) + Math.max(0, d - side - arc);
    y = side + radius * Math.sin(normal);
  }
  const rimX = outward * x, rimY = mid + vertical * y;
  const facing = Math.atan2(-vertical * Math.sin(normal), -outward * Math.cos(normal));
  // Top and bottom rows lean toward their own nest while their jaws stay planted.
  const lean = -vertical * outward * Math.sin(normal) * .67;
  const heading = facing + tilt + lean + (.16 * Math.sin(seed * 7.1) + strain * .045);
  const nose = size * .94;
  return {
    x: rimX * Math.cos(tilt) - rimY * Math.sin(tilt) - nose * Math.cos(heading),
    y: rimX * Math.sin(tilt) + rimY * Math.cos(tilt) - nose * Math.sin(heading),
    heading,
  };
}

function drawRope(x, y, cw, ch, tilt, own, rival, pulse) {
  // The two eyelets sit inside the near edge of the face. All rope marks end there.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const half = cw * .34, height = ch * .19;
  const knot = (rival - own) / ANTS * half * .76;
  roundRect(-half, height - 4, half + knot + 2, 8, 4, "#476037");
  roundRect(knot, height - 4, half - knot, 8, 4, "#934736");
  ctx.strokeStyle = "#e9d49f";
  ctx.lineWidth = 1.5;
  for (let p = -half + 5; p < half - 4; p += 6) {
    ctx.beginPath();
    ctx.moveTo(p - 1.5, height + 2.5);
    ctx.lineTo(p + 1.5, height - 2.5);
    ctx.stroke();
  }
  roundRect(knot - 3, height - 6, 6, 12, 2, pulse ? "#fff8dc" : "#f7dea3");
  ctx.font = "bold 13px system-ui";
  ctx.textAlign = "center";
  for (const [end, count, color] of [[-half, own, "#344a2b"], [half, rival, "#773b30"]]) {
    ctx.beginPath();
    ctx.arc(end, height, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#b98748";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(end, height, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = "#fff4d6";
    ctx.fillText(String(count), end, height + 4.5);
  }
  ctx.restore();
}

function sugarCube(x, y, size) {
  ctx.fillStyle = "#9d7958";
  ctx.fillRect(x + 1, y + 2, size, size);
  ctx.fillStyle = "#dfcba9";
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#fff5d9";
  ctx.fillRect(x, y, size * .83, size * .72);
}

function fieldLabel(label, x, y, color) {
  ctx.font = "bold 11px system-ui";
  ctx.textAlign = "center";
  const width = ctx.measureText(label).width + 12;
  roundRect(x - width / 2, y - 10, width, 17, 6, color);
  ctx.fillStyle = "#fff5dd";
  ctx.fillText(label, x, y + 2);
}

// The preview shows a ten-ant pull and ten sugar runners on each side.
const preview = {
  tick: 0, cracker: { x: 0, dir: 0, owner: null }, grips: [10, 10],
  sugar: [{ x: -.55, y: .55 }, { x: .55, y: .55 }],
  crews: [-1, 1].map(side => Array.from({ length: ANTS }, (_, i) =>
    i < 10 ? { x: 0, y: 0, phase: "grip", job: "haul" } :
    { x: side * (.29 + (i - 10) * .023), y: .28, phase: "out", job: "sugar" })),
};

function draw(now) {
  const elapsed =
    lastFrameTime === null ? 0 : Math.min(0.1, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  const smoothing = 1 - Math.exp(-elapsed * 10);
  const box = canvas.getBoundingClientRect(),
    dpr = Math.min(devicePixelRatio || 1, 2),
    w = box.width,
    h = box.height;
  if (!w || !h) {
    requestAnimationFrame(draw);
    return;
  }
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const s = state || preview;
  const target = s.cracker.x;
  displayX += (target - displayX) * (reducedMotion.matches || !state || s.result ? 1 : smoothing);
  // Keep the entire race on the cloth. Reserve room beyond each nest for a
  // cracker arriving at its lip, including the ants attached to its far rim.
  // The view scales with the window: a larger window shows a larger cracker and longer rope.
  const cw = Math.min(214, w * .27, h * .62), ch = cw * .66;
  const size = Math.max(9.5, cw * .072);
  const scale = Math.max(1, Math.min(560, (w - cw) / 2 - 2 * size - 5));
  const flip = seat === 1 ? -1 : 1;
  const focus = s.result ? target : 0;
  const X = x => w / 2 + (x - focus) * scale * flip;
  // Use portrait height for the sugar routes. Both layouts use the same
  // projection, so the short trip remains visibly shorter.
  const labelClearance = size * 5 + 14; // Outermost runner, its ring and the label above its baseline.
  const depth = Math.min(scale * 2.4, h * .74, h >= 160 ? (h * .64 - labelClearance - 9) / .63 : h);
  const Y = y => h * .36 + y * depth;
  const px = X(displayX), py = Y(0);
  const desired = (s.cracker.dir || 0) * flip * .085;
  tilt += (desired - tilt) * (reducedMotion.matches ? 1 : smoothing);
  // Woven gingham: narrow threads, translucent broad stripes and low afternoon light.
  ctx.fillStyle = "#d7c1a0";
  ctx.fillRect(0, 0, w, h);
  const unit = scale * 0.36;
  const stripeX = ((X(0) % (2 * unit)) + 2 * unit) % (2 * unit);
  const stripeY = Y(0) % (2 * unit);
  for (let x = stripeX - 2 * unit; x < w + unit; x += unit * 2) {
    ctx.fillStyle = "#bd6b57";
    ctx.globalAlpha = 0.24;
    ctx.fillRect(x, 0, unit, h);
  }
  for (let y = stripeY - 2 * unit; y < h + unit; y += unit * 2) {
    ctx.fillStyle = "#bd6b57";
    ctx.globalAlpha = 0.24;
    ctx.fillRect(0, y, w, unit);
  }
  ctx.globalAlpha = 0.065;
  ctx.strokeStyle = "#fff9e7";
  ctx.lineWidth = 1;
  for (let x = stripeX % 4; x < w; x += 4) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = stripeY % 4; y < h; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // A series keeps the worn threads from its previous games. Short, irregular
  // stitches distinguish the old drag path from the fresh rails under the cracker.
  if (showGrooves && s.series) {
    const [from, to] = s.series.groove;
    ctx.save();
    ctx.strokeStyle = "#8b6f5260";
    ctx.lineWidth = Math.max(1, scale * .008);
    for (let i = Math.ceil(from * 45); i < Math.floor(to * 45); i++) {
      const jitter = Math.sin(i * 8.3);
      const x = i / 45, y = .055 + .024 * Math.sin(i * 7);
      ctx.beginPath();
      ctx.moveTo(X(x), Y(y));
      ctx.lineTo(X(x + .015), Y(y + .012 * jitter));
      ctx.stroke();
    }
    ctx.restore();
  }
  for (let side = 0; side < 2; side++) {
    const nx = X(side ? 1 : -1),
      ny = Y(0),
      sugar = s.sugar?.[side] || { x: side ? 0.6 : -0.6, y: 0.5 },
      sx = X(sugar.x),
      sy = Y(sugar.y);
    ctx.save();
    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = side === seat ? "#5a744b88" : "#a0564788";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.restore();
    const mouth = s.deliveries?.[side].cracker ? .21 : .15;
    ctx.fillStyle = "#48332844";
    ctx.beginPath();
    ctx.ellipse(nx + 5, ny + 9, scale * (mouth + .01), scale * .10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = side === seat ? "#53694a" : "#925949";
    ctx.beginPath();
    ctx.ellipse(nx, ny, scale * mouth, scale * .105, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#322a20";
    ctx.beginPath();
    ctx.ellipse(nx, ny + 1, scale * mouth * .79, scale * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    const delivered = s.deliveries?.[side];
    if (delivered) {
      const grain = Math.max(7, scale * .023);
      for (let j = 0; j < Math.min(delivered.sugar, 24); j++) {
        const row = Math.floor(j / 6);
        const gx = nx + ((j % 6) - 2.5 + .35 * (row % 2)) * grain;
        const gy = ny - scale * .095 - row * grain * .74;
        sugarCube(gx, gy, grain);
      }
      if (delivered.cracker) {
        drawCracker(nx, ny - ch * .20, cw * .76, ch * .76, side === seat ? -.16 : .16);
        // The front lip covers the lower edge where the cracker enters the nest.
        ctx.fillStyle = side === seat ? "#53694a" : "#925949";
        ctx.beginPath();
        ctx.moveTo(nx - scale * mouth, ny);
        ctx.bezierCurveTo(nx - scale * mouth, ny + scale * .14, nx + scale * mouth, ny + scale * .14, nx + scale * mouth, ny);
        ctx.bezierCurveTo(nx + scale * mouth * .6, ny + scale * .058, nx - scale * mouth * .56, ny + scale * .077, nx - scale * mouth, ny);
        ctx.fill();
      }
    }
    for (let j = 0; j < 11; j++) {
      const angle = j * 2.4, r = Math.sqrt(j) * scale * .010;
      sugarCube(sx + Math.cos(angle) * r, sy + Math.sin(angle) * r, Math.max(6, scale * .020));
    }
  }
  if (state) {
    grooveMin = Math.min(grooveMin, target);
    grooveMax = Math.max(grooveMax, target);
  }
  const grooveOpacity = s.cracker.owner === null ? 1 : Math.max(0, 1 - (now - grooveFade) / 600);
  if (showGrooves && state && !s.result && grooveOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = grooveOpacity;
    ctx.strokeStyle = "#805f4c77";
    ctx.lineWidth = 2;
    for (const offset of [-0.21, 0.26]) {
      ctx.beginPath();
      ctx.moveTo(X(grooveMin), py + ch * offset);
      ctx.lineTo(X(grooveMax), py + ch * offset);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Name the two ends of the sugar trip on the board where the ants walk.
  // A rotated phone has only a thin strip of field above the controls.
  if (!s.result && h >= 160) {
    for (const side of [0, 1]) {
      const own = side === seat;
      const home = lang === "tr" ? (own ? "Yuvan" : "Rakibin yuvası") : (own ? "Your nest" : "Other nest");
      const color = own ? "#354530" : "#603d30";
      const sugar = s.sugar[side];
      const margin = Math.max(ch * .54 + size * 2, size * 4.5);
      fieldLabel(home, X(side * 2 - 1), Math.max(12, py - margin - 9), color);
      fieldLabel(t().sugarFood, X(sugar.x), Math.min(h - 9, Y(sugar.y) + labelClearance), color);
    }
  }
  if (s.cracker.owner === null) drawCracker(px, py, cw, ch, tilt);
  // Each simulated ant gets one body. Paint the marked body last so another
  // runner cannot cover its load when the colony leaves the pile together.
  let markedAnt;
  for (let side = 0; side < 2; side++) {
    let gripIndex = 0;
    for (const [ci, c] of s.crews[side].entries()) {
      const isGrip = c.phase === "grip";
      const homeDir = (side === 0 ? -1 : 1) * flip;
      const targetX = isGrip ? displayX : c.x;
      let pose = visualPoses[side][ci];
      if (!pose)
        pose = visualPoses[side][ci] = {
          x: targetX,
          y: c.y,
          angle: homeDir < 0 ? Math.PI : 0,
          gait: 0,
        };
      const beforeX = pose.x,
        beforeY = pose.y;
      pose.x += (targetX - pose.x) * smoothing;
      pose.y += ((isGrip ? 0 : c.y) - pose.y) * smoothing;
      const dx = (pose.x - beforeX) * flip,
        dy = pose.y - beforeY;
      const distance = Math.hypot(dx, dy);
      const walking = c.phase !== "ready" && distance > 0.00005;
      if (walking) {
        if (!isGrip) pose.angle = Math.atan2(dy * depth, dx * scale);
        pose.gait += distance * 85;
      }
      const slipping =
        isGrip && s.grips[0] > 0 && s.grips[1] > 0 && s.cracker.dir === 0;
      if (slipping) pose.gait += elapsed * 12;
      if (isGrip) pose.angle = homeDir < 0 ? 0 : Math.PI;
      const centerX = X(pose.x), centerY = Y(pose.y);
      const seed = 1 + ci + ANTS * side;
      let ax, ay, heading;
      if (isGrip) {
        const grip = gripPose(gripIndex++, s.grips[side], homeDir, cw, ch, size, tilt, seed, Math.sin(pose.gait + seed));
        ax = px + grip.x;
        ay = py + grip.y;
        heading = grip.heading;
      } else {
        const scatter = seed * 2.39996;
        // Keep each runner in its lane on both legs. Turning around at a
        // sugar pile changes the heading, not the location of its body.
        const r = Math.sqrt(ci + .6) * size * .91;
        heading = pose.angle + Math.sin(seed * 7.1) * .20;
        ax = centerX + Math.cos(scatter) * r;
        ay = centerY + Math.sin(scatter) * r * .78;
      }
      const body = [ax, ay, size, side === seat ? "#adc67a" : "#d78169", heading,
        walking || slipping ? pose.gait + ci * .7 : 0, slipping, isGrip];
      if (state && side === seat && ci === previewAntIndex) {
        markedAnt = { body, carrying: c.phase === "back" };
      } else {
        ant(...body);
        if (c.phase === "back") carriedSugar(ax, ay, heading, size);
      }
    }
  }
  if (markedAnt) {
    const [x, y, , , heading] = markedAnt.body;
    ant(...markedAnt.body);
    if (markedAnt.carrying) carriedSugar(x, y, heading, size);
  }
  if (!s.result && s.cracker.owner === null) {
    drawRope(px, py, cw, ch, tilt, s.grips[seat], s.grips[1 - seat], now - pulseStart < 200);
  }
  if (markedAnt) {
    const [x, y] = markedAnt.body;
    ctx.beginPath();
    ctx.arc(x, y, size * 1.58, 0, Math.PI * 2);
    ctx.strokeStyle = "#342b21";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = "#fff3aa";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  requestAnimationFrame(draw);
}
function carriedSugar(x, y, heading, size) {
  const grain = size * .83;
  const left = x + Math.cos(heading) * size * .88 - grain / 2;
  const top = y + Math.sin(heading) * size * .88 - grain / 2;
  ctx.fillStyle = "#5b4933";
  ctx.fillRect(left - 1, top - 1, grain + 2, grain + 3);
  sugarCube(left, top, grain);
}
requestAnimationFrame(draw);
