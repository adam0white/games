import { connectHaul } from "./transport.js";
import { HZ, CRACKER_VALUE, sugarValue } from "./sim.js";
import { decision } from "./decision.js";
const $ = (id) => document.getElementById(id);
const text = {
  en: {
    your: "YOU",
    rival: "RIVAL",
    ready: "READY TO HAUL",
    connecting: "CONNECTING",
    connected: "MATCH LIVE",
    final: "FINAL",
    lost: "CONNECTION LOST",
    waiting: "WAITING FOR RIVAL",
    instruction:
      "Sugar crews repeat until you switch.",
    crew: ["CREW ONE", "CREW TWO"],
    states: {
      ready: "READY",
      approach: "ON THE WAY",
      grip: "PULLING",
      out: "TO SUGAR",
      back: "CARRYING SUGAR",
      home: "RETURNING",
    },
    pull: "Pull",
    sugar: "Sugar trip",
    value: "THE CRACKER IS WORTH 12",
    title: "One cracker. Twenty ants.",
    copy: "Pull it home for 12, or send a crew for sugar. Most food at the horn wins.",
    play: "Find a rival",
    end: "THE PICNIC IS OVER",
    win: "You win.",
    lose: "Rival wins.",
    draw: "A tie.",
    rematch: "Rematch",
    again: "Waiting for rival…",
    retry: "Reconnect",
    bot: "BOT",
    human: "RIVAL",
    notice:
      "Lab records device-linked play for 180 days.",
    record: "Record play", settingsLabel: "Settings and recording",
    updated: "UPDATE REQUIRED",
    update: "Reload game",
    loading: "Loading recording notice…",
    grooves: "Cracker grooves",
    cloth: "Same cloth · best of 5",
    on: "On",
    off: "Off",
    arrival: "Reach ~",
    hornFirst: "Horn first",
    bank: "Your nest ~", rivalBank: "Rival nest ~",
    stalled: "Stalled",
    spent: "Cracker delivered",
    lostGrain: "Changing order drops the grain",
    sent: "Order sent",
    accepted: "Order accepted",
    series: "Series", seriesFinal: "Series final", gamesTied: "draws",
    banked: ["You banked the cracker for", "Rival banked the cracker for"],
    unbanked: "Neither side brought the cracker home.", sugarFood: "Sugar",
    locked: "Pull starts in", lifts: "Sugar bonus in", closes: "Bonus ends in",
    tooLate: "Too late",
  },
  tr: {
    your: "SEN",
    rival: "RAKİP",
    ready: "HAZIR",
    connecting: "BAĞLANIYOR",
    connected: "OYUN BAŞLADI",
    final: "SONUÇ",
    lost: "BAĞLANTI KESİLDİ",
    waiting: "RAKİP BEKLENİYOR",
    instruction:
      "Emri değiştirene kadar şeker taşınır.",
    crew: ["BİRİNCİ EKİP", "İKİNCİ EKİP"],
    states: {
      ready: "HAZIR",
      approach: "YOLDA",
      grip: "ÇEKİYOR",
      out: "ŞEKERE GİDİYOR",
      back: "ŞEKER TAŞIYOR",
      home: "DÖNÜYOR",
    },
    pull: "Çek",
    sugar: "Şeker topla",
    value: "KRAKER 12 PUAN",
    title: "Bir kraker. Yirmi karınca.",
    copy: "Krakeri yuvaya çekip 12 puan al ya da şekere ekip gönder. Süre dolunca en çok yiyeceği olan kazanır.",
    play: "Rakip bul",
    end: "PİKNİK BİTTİ",
    win: "Kazandın.",
    lose: "Rakip kazandı.",
    draw: "Berabere.",
    rematch: "Rövanş",
    again: "Rakip bekleniyor…",
    retry: "Yeniden bağlan",
    bot: "BOT",
    human: "RAKİP",
    notice:
      "Cihaza bağlı oyun kayıtları 180 gün saklanır.",
    record: "Oyunu kaydet", settingsLabel: "Ayarlar ve oyun kaydı",
    updated: "GÜNCELLEME GEREKLİ",
    update: "Oyunu yenile",
    loading: "Kayıt bildirimi yükleniyor…",
    grooves: "Kraker izleri",
    cloth: "Aynı örtü · 5 maç",
    on: "Açık",
    off: "Kapalı",
    arrival: "Krakere ~",
    hornFirst: "Önce süre biter",
    bank: "Yuvana ~", rivalBank: "Rakip yuvaya ~",
    stalled: "Dengede",
    spent: "Kraker teslim edildi",
    lostGrain: "Emir değişirse şeker düşer",
    sent: "Emir gönderildi",
    accepted: "Emir alındı",
    series: "Seri", seriesFinal: "Seri sonucu", gamesTied: "beraberlik",
    banked: ["Krakeri sen taşıdın", "Krakeri rakip taşıdı"],
    unbanked: "Kraker iki yuvaya da ulaşamadı.", sugarFood: "Şeker",
    locked: "Çekişe", lifts: "Şeker bonusuna", closes: "Bonusun bitişine",
    tooLate: "Yetişemez",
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
  recordFromOrder = 0,
  gapTick = null,
  resultCloth = "off",
  pendingRematch = false,
  visualPoses = [[], []],
  lastFrameTime = null;
let previousPull = 0, pulseStart = -Infinity, grooveFade = -Infinity;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const t = () => text[lang];
function translate() {
  const w = t();
  document.documentElement.lang = lang;
  document.title = lang === "tr" ? "Crumbwar · Çekiş" : "Crumbwar · Haul";
  document.querySelector(".brand b").textContent =
    lang === "tr" ? " / ÇEKİŞ" : " / HAUL";
  document
    .querySelector(".scoreboard")
    .setAttribute("aria-label", lang === "tr" ? "Skor" : "Score");
  $("field").setAttribute(
    "aria-label",
    lang === "tr"
      ? "İki karınca kolonisi ve bir krakerin olduğu piknik masası"
      : "Picnic table with two ant colonies and a cracker",
  );
  const modes = $("modes").querySelectorAll("a");
  const modeNames =
    lang === "tr"
      ? ["Klasik", "Ziyafet", "Hücum"]
      : ["Classic", "Feast", "Rush"];
  modes.forEach((a, i) => {
    a.textContent = modeNames[i];
  });
  const privacy = $("lab").querySelector(".lab-notice a");
  if (privacy) privacy.textContent = lang === "tr" ? "Gizlilik" : "Privacy";
  $("back").textContent = "‹ Crumbwar";
  settingsDraw?.();
  $("language").textContent = lang === "en" ? "TR" : "EN";
  $("language").setAttribute(
    "aria-label",
    lang === "en" ? "Türkçeye geç" : "Switch to English",
  );
  $("your-label").textContent = w.your;
  $("rival-label").textContent = humans[1 - seat] ? w.human : w.bot;
  $("gear").setAttribute("aria-label", w.settingsLabel);
  $("gear").title = w.settingsLabel;
  $("instruction").textContent = w.instruction;
  for (let i = 0; i < 2; i++) {
    $("crew-" + i + "-label").textContent = w.crew[i];
    $("crew-" + i + "-pull").querySelector("b").textContent = w.pull;
    $("crew-" + i + "-sugar").querySelector("b").textContent = w.sugar;
  }
  $("welcome-title").textContent = w.title;
  $("welcome-copy").textContent = w.copy;
  $("play").innerHTML =
    (!kitReady
      ? w.loading
      : status === "updated"
        ? w.update
        : status === "lost"
          ? w.retry
          : w.play) + " <span>→</span>";
  $("tile-own").textContent = w.your;
  $("tile-rival").textContent = w.rival;
  $("end-kicker").textContent = w.end;
  $("rematch").innerHTML = w.rematch + " <span>→</span>";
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
  setLinks();
  translate();
};
function setLinks() {
  for (const a of document.querySelectorAll('a[href^="/crumbwar/"]')) {
    const u = new URL(a.href);
    for (const [k, v] of new URL(location.href).searchParams)
      u.searchParams.set(k, v);
    if (new URL(location.href).searchParams.has("lang"))
      u.searchParams.set("lang", lang);
    a.href = u.pathname + u.search;
  }
}
setLinks();
// Keep an unavailable recorder from blocking play. Both imports normally finish before Play.
function enablePlay() {
  kitReady = true;
  $("play").disabled = false;
  translate();
}
// The optional site kit can be slow or absent. A player can still start an unrecorded round.
const fallback = setTimeout(enablePlay, 1200);
Promise.allSettled([import("/kit/lab.js"), import("/kit/settings.js")]).then(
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
      setting = settingsModule.value.settings(
        "crumbwar-haul",
        {
          grooves: { values: ["on", "off"], def: "on" },
          cloth: { values: ["off", "on"], def: "off" },
        },
        { rec: { event(type, data) {
          // The welcome panel only saves locally. An admitted player's result
          // toggle is an explicit, post-notice, between-runs settings change.
          if (armed && admittedFrame && state?.result && !document.hidden && record?.on)
            record.event(type, data);
        } } },
      );
      showGrooves = setting.get("grooves") === "on";
      settingsDraw = setting.panel($("settings"), {
        label: id => t()[id],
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
function beginRecord(resume = false, rematch = false) {
  if (!armed || !admittedFrame || run || !state || state.result || document.hidden) return;
  if (!captureAttached) mountNotice(true);
  if (!record.on) return;
  gapTick = null;
  recordFromOrder = accepted;
  record.start({
    mode: "haul",
    colony: seat,
    layout: state.layout,
    round: state.round,
    tick: state.tick,
    banks: [...state.banks],
    grips: [...state.grips],
    jobs: state.crews.flat().map(c => c.job),
    rivalHuman: Boolean(humans[1 - seat]),
    roundStart: state.tick < 10 ? 1 : 0,
    ...(setting?.snapshot() || { grooves: "on", cloth: "off" }),
    clothActive: Boolean(state.series),
    ...(state.series ? {
      seriesGame: state.series.game, seriesWins: [...state.series.wins], seriesDraws: state.series.draws,
    } : {}),
    resumed: resume ? 1 : 0,
  });
  run = true;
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
    mode: "haul",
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
  const rivalWasHuman = humans[1 - seat];
  if (old && old.round !== next.round && run) endRecord("left");
  state = next;
  seat = s;
  humans = h || [];
  document.body.dataset.seat = String(seat);
  document.body.dataset.round = String(next.round ?? 0);
  document.body.dataset.grips = (next.grips || [0, 0]).join(",");
  if (seenRound !== next.round) {
    if (status === "waiting") status = "connected";
    $("rematch-status").textContent = "";
    gapTick = null;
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
      jobs: next.crews.flat().map(c => c.job), rivalHuman: Boolean(humans[1 - seat]) });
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
  if (next.result) {
    if (!old?.result || old.round !== next.round) {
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
function onEvent(e) {
  if (e.type === "majority" && e.dir) {
    if (previousPull && e.dir !== previousPull && !reducedMotion.matches) {
      pulseStart = performance.now();
      navigator.vibrate?.(30);
    }
    previousPull = e.dir;
  }
  if (e.type === "bank" && e.kind === "cracker") grooveFade = performance.now();
  if (e.type === "order" && e.seat === seat) {
    accepted++;
    document.body.dataset.accepted = String(accepted);
    $("crew-" + e.crew + "-state").textContent = t().accepted;
  }
  if (e.type === "bank") {
    firstBank = true;
    document.body.dataset.firstBank = "true";
  }
  if (
    run &&
    ["order", "pickup", "grip", "majority", "bank", "horn"].includes(e.type)
  ) {
    const data = { tick: e.tick };
    for (const k of ["seat", "crew", "value", "dir", "winner"])
      if (typeof e[k] === "number") data[k] = e[k];
    if (e.grips) data.grips = e.grips;
    if (e.banks) data.banks = e.banks;
    if (e.previous) data.previous = e.previous;
    if (e.job) data.job = e.job === "haul" ? 1 : 2;
    if (e.kind) data.kind = e.kind === "cracker" ? 1 : 2;
    if (typeof e.attached === "boolean") data.attached = Number(e.attached);
    record?.event(e.type, data);
  }
}
function onStatus(s) {
  if (run && s === "connecting" && gapTick === null) {
    gapTick = state.tick;
    record.event("connection_gap", { tick: gapTick });
  }
  status = s;
  if (s !== "waiting") {
    admittedFrame = false;
    pendingRematch = false;
    $("rematch-status").textContent = "";
  }
  if (s === "lost" || s === "updated") {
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
function start() {
  if (!kitReady) return;
  if (status === "updated") {
    location.reload();
    return;
  }
  endRecord("left");
  const notice = $("lab").querySelector(".lab-notice");
  const bounds = notice?.getBoundingClientRect();
  const card = $("welcome").querySelector(".card").getBoundingClientRect();
  armed = Boolean(record && bounds && bounds.height > 0 && bounds.top >= Math.max(0, card.top)
    && bounds.bottom <= Math.min(innerHeight, card.bottom));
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
  connection = connectHaul({ onState, onStatus, onEvent });
  status = "connecting";
  update();
}
$("gear").onclick = () => {
  const panel = $("preferences");
  panel.hidden = !panel.hidden;
  $("gear").setAttribute("aria-expanded", String(!panel.hidden));
  if (!panel.hidden) settingsDraw?.();
};
$("play").onclick = start;
for (const b of document.querySelectorAll("[data-order]"))
  b.onclick = () => {
    if (!connection || status === "lost" || status === "updated") return;
    const sent = connection.order(Number(b.dataset.crew), b.dataset.order);
    if (sent) $("crew-" + b.dataset.crew + "-state").textContent = t().sent;
    b.classList.add("sent");
    setTimeout(() => b.classList.remove("sent"), 250);
  };
function updateRematch() {
  $("rematch").disabled = !admittedFrame || !state?.result || status !== "connected"
    || pendingRematch || performance.now() < rematchAfter;
  const cloth = $("cloth-vote");
  cloth.hidden = !setting;
  cloth.disabled = !setting || $("rematch").disabled;
  if (setting && state?.result) {
    cloth.textContent = `${t().cloth} · ${t()[resultCloth]}`;
    cloth.setAttribute("aria-pressed", String(resultCloth === "on"));
  }
}
$("cloth-vote").onclick = () => {
  updateRematch();
  if ($("cloth-vote").disabled) return;
  resultCloth = setting.set("cloth", resultCloth === "on" ? "off" : "on");
  updateRematch();
};
$("rematch").onclick = () => {
  updateRematch();
  if (!$("rematch").disabled && connection?.again(resultCloth === "on")) pendingRematch = true;
  updateRematch();
};
addEventListener("pagehide", () => endRecord("left"));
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
function update() {
  updateRematch();
  const w = t();
  $("status").textContent = state?.result && status === "connected" ? w.final : (w[status] || w.ready);
  if (state?.series) $("status").textContent += ` · ${state.series.game}/5`;
  for (const b of document.querySelectorAll("[data-order]"))
    b.disabled = !connection || Boolean(state?.result) || status === "lost" || status === "updated";
  if (!state) {
    $("callout").textContent = w.value;
    $("your-score").textContent = $("their-score").textContent = "0";
    $("rival-label").textContent = w.rival;
    $("timer").textContent = "0:45";
    $("track-cracker").style.left = "50%";
    return;
  }
  const own = state.banks?.[seat] ?? 0,
    other = state.banks?.[1 - seat] ?? 0;
  $("your-score").textContent = own;
  $("their-score").textContent = other;
  $("rival-label").textContent = humans[1 - seat] ? w.human : w.bot;
  $("timer").textContent =
    "0:" +
    String(Math.max(0, Math.ceil((state.difficulty.roundTicks - state.tick) / HZ))).padStart(2, "0");
  const choices = state.crews[seat].map((_, index) => decision(state, seat, index));
  for (let i = 0; i < 2; i++) {
    const crew = state.crews[seat][i];
    $("crew-" + i + "-state").textContent = w.states[crew.phase];
    const d = choices[i];
    let eta;
    if (state.result || crew.phase === "grip" || d.spent) eta = "";
    else if (d.arrivalOutcome === "bank") eta = w.tooLate;
    else if (d.arrivalOutcome === "horn") eta = w.hornFirst;
    else eta = `${w.arrival}${d.arrival}s`;
    $("crew-" + i + "-eta").textContent = d.losesGrain && !d.spent
      ? `${eta} · ${w.lostGrain}` : eta;
    $("crew-" + i + "-sugar").querySelector("b").textContent = `${w.sugarFood} +${sugarValue(state)} ↻`;
    $("crew-" + i + "-pull").disabled ||= d.spent;
    for (const job of ["haul", "sugar"]) {
      const button = $("crew-" + i + "-" + (job === "haul" ? "pull" : "sugar"));
      button.setAttribute("aria-pressed", String(crew.job === job));
      button.disabled ||= crew.job === job;
    }
  }
  const g = state.grips || [0, 0];
  const d = choices[0];
  const { unlockTick, sugarStart, sugarEnd } = state.difficulty;
  const secondsTo = tick => Math.ceil((tick - state.tick) / HZ);
  let hint = w.instruction;
  const bonus = sugarValue(state, sugarStart);
  if (state.tick < sugarStart) hint = `${w.lifts} ${secondsTo(sugarStart)}s (+${bonus})`;
  else if (state.tick < sugarEnd) hint = `${w.closes} ${secondsTo(sugarEnd)}s (+${bonus})`;
  $("instruction").textContent = hint;
  let callout = w.value;
  if (d.spent) callout = w.spent;
  else if (state.tick < unlockTick) callout = `${w.locked} ${secondsTo(unlockTick)}s`;
  else if (g[0] + g[1] > 0) callout = d.force === 0 ? w.stalled :
    (d.bankOutcome === "bank" ? `${d.force > 0 ? w.bank : w.rivalBank}${d.bank}s` : w.hornFirst);
  $("callout").textContent = callout;
  const toRival = (seat === 0 ? 1 : -1) * state.cracker.x;
  $("track-cracker").style.left = `${50 + toRival * 50}%`;
  if (state.result) {
    $("result").textContent =
      state.result.winner === null
        ? w.draw
        : state.result.winner === seat
          ? w.win
          : w.lose;
    drawHeap($("heap-own"), state.deliveries?.[seat]);
    drawHeap($("heap-rival"), state.deliveries?.[1 - seat]);
    $("heap-own-score").textContent = own;
    $("heap-rival-score").textContent = other;
    const series = state.series;
    $("series-score").textContent = series
      ? `${series.finished ? w.seriesFinal : w.series} · ${series.wins[seat]} – ${series.wins[1 - seat]}${series.draws ? " · " + series.draws + " " + w.gamesTied : ""}`
      : "";
    const owner = state.cracker.owner;
    $("end-detail").textContent = owner === null ? w.unbanked :
      lang === "tr" ? `${w.banked[Number(owner !== seat)]}, ${CRACKER_VALUE} puan.` :
        `${w.banked[Number(owner !== seat)]} ${CRACKER_VALUE}.`;
  }
}
function drawHeap(element, delivery) {
  if (!delivery) return;
  const signature = `${delivery.sugar}:${delivery.cracker}`;
  if (element.dataset.signature === signature) return;
  element.dataset.signature = signature;
  element.replaceChildren();
  for (let i = 0; i < Math.min(delivery.sugar, 30); i++) {
    const grain = document.createElement("i");
    grain.className = "grain";
    element.append(grain);
  }
  for (let i = 0; i < delivery.cracker; i++) {
    const cracker = document.createElement("i");
    cracker.className = "banked-cracker";
    element.append(cracker);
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

// Place each jaw on the rounded rim. Each crew occupies a quarter of its perimeter.
function gripPose(index, crew, crews, outward, cw, ch, size, tilt, seed, strain) {
  const vertical = crews === 1 ? (index < 5 ? -1 : 1) : (crew ? 1 : -1);
  const top = -.50 * ch, bottom = .36 * ch, mid = (top + bottom) / 2;
  const radius = ch * .09;
  const side = (bottom - top) / 2 - radius;
  const arc = radius * Math.PI / 2;
  const quarter = side + arc + cw / 2 - radius;
  const jitter = Math.sin(seed * 11.7) * Math.min(3, quarter * .022);
  // A lone crew straddles the side edge. The second crew spreads both along the corners.
  const slot = crews === 1 ? (index % 5 + .5) * .13 : (index + .5) * .1;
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
  const knot = (rival - own) * half * .23;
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
  for (const [end, crews, color] of [[-half, own, "#344a2b"], [half, rival, "#773b30"]]) {
    ctx.beginPath();
    ctx.arc(end, height, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#b98748";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(end, height, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = "#fff4d6";
    ctx.fillText(String(crews * 10), end, height + 4.5);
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

function edgeChip(w, h, x, y, side, isSugar, offscreenAnts, previous) {
  if (x >= 8 && x <= w - 8 && y >= 8 && y <= h - 8) return;
  const own = side === seat;
  const name = isSugar ? t().sugarFood : lang === "tr" ? "Yuva" : "Nest";
  const arrow = x < 8 ? "‹" : x > w - 8 ? "›" : y < 8 ? "↑" : "↓";
  const count = offscreenAnts ? name + " " + offscreenAnts : name;
  const label = arrow === "‹" ? arrow + " " + count : count + " " + arrow;
  ctx.font = "bold 11px system-ui";
  const icon = offscreenAnts ? 24 : 0;
  const width = ctx.measureText(label).width + 18 + icon;
  const left = Math.min(w - width - 5, Math.max(5, x - width / 2));
  const overlap = previous && left < previous.right + 3 && previous.left < left + width + 3;
  const top = isSugar ? h - 26 - (overlap ? 24 : 0) : 5;
  roundRect(left, top, width, 21, 9, own ? "#354530" : "#603d30");
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff3d9";
  if (icon) {
    ctx.beginPath();
    ctx.arc(left + 14, top + 10.5, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = "#ddc59e";
    ctx.fill();
    ant(left + 14, top + 10, 9.5, own ? "#adc67a" : "#d78169", own ? -.3 : Math.PI + .3, 0, false);
    ctx.fillStyle = "#fff3d9";
  }
  ctx.fillText(label, left + (width + icon) / 2, top + 14);
  return { left, right: left + width };
}

// The welcome illustration shows the same cracker and two ten-ant pulling parties.
const preview = {
  tick: 0, cracker: { x: 0, dir: 0, owner: null }, grips: [1, 1],
  sugar: [{ x: -.55, y: .55 }, { x: .55, y: .55 }],
  crews: [-1, 1].map(side => [
    { x: 0, y: 0, phase: "grip" },
    { x: side * .46, y: .28, phase: "out" },
  ]),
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
  // A result belongs at the winner's nest, even when sugar beat the cracker.
  const focus = s.result ? (s.result.winner ?? s.cracker.owner ?? seat) * 2 - 1 : target;
  displayX += (focus - displayX) * (reducedMotion.matches || s.result || !state ? 1 : smoothing);
  // The command and result sheets change the board height. Only the viewport sets zoom.
  const maxScale = innerHeight <= 430 ? 246 : innerHeight <= 620 && w > innerHeight ? 370 : 464;
  const scale = Math.max(246, Math.min(w * .47 / .53, maxScale));
  const flip = seat === 1 ? -1 : 1;
  const X = x => w / 2 + (x - displayX) * scale * flip;
  const Y = y => h * .47 + y * scale;
  const px = X(displayX), py = Y(0), cw = scale * .53, ch = cw * .66;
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
  if (!s.result && s.cracker.owner === null) drawCracker(px, py, cw, ch, tilt);
  // Ease each crew between snapshots. Walking legs follow distance travelled;
  // only an attached crew in an equal contest slips while standing still.
  for (let side = 0; side < 2; side++) {
    for (let ci = 0; ci < 2; ci++) {
      const c = s.crews?.[side]?.[ci];
      if (!c) continue;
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
        if (!isGrip) pose.angle = Math.atan2(dy, dx);
        pose.gait += distance * 85;
      }
      const slipping =
        isGrip && s.grips[0] > 0 && s.grips[1] > 0 && s.cracker.dir === 0;
      if (slipping) pose.gait += elapsed * 12;
      if (isGrip) pose.angle = homeDir < 0 ? 0 : Math.PI;
      const size = Math.max(9.5, scale * .036);
      const centerX = X(pose.x), centerY = Y(pose.y);
      for (let a = 0; a < 10; a++) {
        const seed = 1 + a + 10 * ci + 20 * side;
        let ax, ay, heading;
        if (isGrip) {
          const grip = gripPose(a, ci, s.grips[side], homeDir, cw, ch, size, tilt, seed, Math.sin(pose.gait + seed));
          ax = px + grip.x;
          ay = py + grip.y;
          heading = grip.heading;
        } else {
          // Broken files on the trail; a loose ring around the nest at rest.
          const scatter = seed * 2.39996;
          const r = Math.sqrt(a + .6) * size;
          const across = Math.cos(scatter) * r + (ci ? 1 : -1) * size * 2.1;
          const along = Math.sin(scatter) * r * 2.1;
          heading = pose.angle + Math.sin(seed * 7.1) * .20;
          ax = centerX + along * Math.cos(pose.angle) - across * Math.sin(pose.angle);
          ay = centerY + along * Math.sin(pose.angle) + across * Math.cos(pose.angle);
        }
        ant(
          ax,
          ay,
          size,
          side === seat ? "#adc67a" : "#d78169",
          heading,
          (walking || slipping ? pose.gait : 0) +
            (walking || slipping ? a * 0.7 : 0),
          slipping, isGrip,
        );
        if (c.phase === "back" && a === 2) {
          roundRect(ax - size * .2, ay - size, size * .9, size * .85, 1, "#fff4d6");
        }
      }
    }
  }
  if (state && !s.result && s.cracker.owner === null && s.grips.some(n => n > 0)) {
    drawRope(px, py, cw, ch, tilt, s.grips[seat], s.grips[1 - seat], now - pulseStart < 200);
  }
  let lastSugarChip;
  for (const side of [0, 1]) {
    const absent = s.crews[side].filter(c =>
      X(c.x) < 0 || X(c.x) > w || Y(c.y) < 0 || Y(c.y) > h);
    const sugarCrews = absent.filter(c => c.job === "sugar");
    edgeChip(w, h, X(side * 2 - 1), py, side, false, (absent.length - sugarCrews.length) * 10);
    let { x, y } = s.sugar[side];
    // When the patch is visible, the arrow follows its off-screen runners instead.
    if (sugarCrews.length && X(x) >= 8 && X(x) <= w - 8 && Y(y) <= h - 8) {
      ({ x, y } = sugarCrews[0]);
    }
    lastSugarChip = edgeChip(w, h, X(x), Y(y), side, true, sugarCrews.length * 10, lastSugarChip);
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
