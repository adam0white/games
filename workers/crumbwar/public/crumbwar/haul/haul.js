import { connectHaul } from "./transport.js";
import { HZ, WALK_PER_TICK } from "./sim.js";
import { decision } from "./decision.js";
const $ = (id) => document.getElementById(id);
const text = {
  en: {
    your: "YOUR COLONY",
    rival: "RIVAL",
    ready: "READY TO HAUL",
    connecting: "CONNECTING",
    connected: "MATCH LIVE",
    lost: "CONNECTION LOST",
    waiting: "WAITING FOR RIVAL",
    orders: "YOUR ORDERS",
    prompt: "Send a crew",
    instruction:
      "Sugar: +1 per trip. Times assume current grips stay unchanged.",
    crew: ["CREW ONE", "CREW TWO"],
    states: {
      ready: "READY",
      approach: "ON THE WAY",
      grip: "PULLING",
      out: "TO SUGAR",
      back: "CARRYING SUGAR",
      home: "HOME",
    },
    pull: "Pull cracker",
    sugar: "Sugar trip",
    value: "THE CRACKER IS WORTH 12",
    tie: "BOTH CREWS HOLDING",
    left: "YOUR ANTS ARE PULLING",
    right: "RIVAL ANTS ARE PULLING",
    title: "One cracker.<br>Your twenty ants.",
    copy: "Pull the cracker home for 12, or collect 1 sugar per trip. Most food at the horn wins. The first round lasts 45 seconds. Rematches are shorter.",
    play: "Find a rival",
    foot: "Send another order for each sugar trip.",
    end: "THE PICNIC IS OVER",
    win: "You win.",
    lose: "Rival wins.",
    draw: "A tie.",
    rematch: "Rematch",
    again: "Waiting for rival…",
    retry: "Reconnect",
    points: "food",
    bot: "RIVAL · BOT",
    human: "RIVAL · PLAYER",
    notice:
      "The game lab records play, links it to other lab play on this device, and keeps it for 180 days. Turn recording off with the switch below.",
    record: "Record this play for the game lab",
    updated: "UPDATE REQUIRED",
    update: "Reload game",
    loading: "Loading recording notice…",
    grooves: "Cracker grooves",
    on: "On",
    off: "Off",
    arrival: "Reach ~",
    bankFirst: "Bank first",
    hornFirst: "Horn first",
    bank: "Home ~",
    stalled: "Stalled",
    spent: "Cracker delivered",
    lostGrain: "Changing order drops the grain",
    sent: "Order sent",
    accepted: "Order accepted",
    ownHome: "← YOUR HOME",
    enemyHome: "RIVAL HOME →",
    winnerDeposit: "Lead-changing delivery",
    shortSugarNext: "Next table: a shorter sugar trip.",
    shortHaulNext: "Next table: sugar is farther from home.",
    nearestGrain: "At the horn, your nearest returning grain was this far from home",
  },
  tr: {
    your: "SENİN KOLONİN",
    rival: "RAKİP",
    ready: "HAZIR",
    connecting: "BAĞLANIYOR",
    connected: "OYUN BAŞLADI",
    lost: "BAĞLANTI KESİLDİ",
    waiting: "RAKİP BEKLENİYOR",
    orders: "EMİRLERİN",
    prompt: "Bir ekip gönder",
    instruction:
      "Şeker: sefer başına +1. Süreler çekişin değişmediğini varsayar.",
    crew: ["BİRİNCİ EKİP", "İKİNCİ EKİP"],
    states: {
      ready: "HAZIR",
      approach: "YOLDA",
      grip: "ÇEKİYOR",
      out: "ŞEKERE GİDİYOR",
      back: "ŞEKER TAŞIYOR",
      home: "YUVADA",
    },
    pull: "Krakeri çek",
    sugar: "Şeker topla",
    value: "KRAKER 12 PUAN",
    tie: "İKİ EKİP DE ÇEKİYOR",
    left: "KARINCALARIN ÇEKİYOR",
    right: "RAKİP ÇEKİYOR",
    title: "Bir kraker.<br>Senin yirmi karıncan.",
    copy: "Krakeri yuvaya çek: 12 puan. Şeker seferi: +1 puan. Süre dolduğunda en çok yiyeceği toplayan kazanır. İlk tur 45 saniye sürer. Sonraki turlar daha kısa.",
    play: "Rakip bul",
    foot: "Her şeker seferi için yeni bir emir ver.",
    end: "PİKNİK BİTTİ",
    win: "Kazandın.",
    lose: "Rakip kazandı.",
    draw: "Berabere.",
    rematch: "Tekrar oyna",
    again: "Rakip bekleniyor…",
    retry: "Yeniden bağlan",
    points: "yiyecek",
    bot: "RAKİP · BOT",
    human: "RAKİP · OYUNCU",
    notice:
      "Oyun laboratuvarı oyunu kaydeder, bu cihazdaki diğer laboratuvar oyunlarına bağlar ve 180 gün saklar. Aşağıdaki düğmeden kaydı kapatabilirsin.",
    record: "Bu oyunu laboratuvar için kaydet",
    updated: "GÜNCELLEME GEREKLİ",
    update: "Oyunu yenile",
    loading: "Kayıt bildirimi yükleniyor…",
    grooves: "Kraker izleri",
    on: "Açık",
    off: "Kapalı",
    arrival: "Krakere ~",
    bankFirst: "Önce teslim",
    hornFirst: "Önce süre biter",
    bank: "Yuvaya ~",
    stalled: "Dengede",
    spent: "Kraker teslim edildi",
    lostGrain: "Emir değişirse şeker düşer",
    sent: "Emir gönderildi",
    accepted: "Emir alındı",
    ownHome: "← SENİN YUVAN",
    enemyHome: "RAKİP YUVASI →",
    winnerDeposit: "Liderliği değiştiren teslimat",
    shortSugarNext: "Sonraki turda şeker daha yakın.",
    shortHaulNext: "Sonraki turda şeker yuvadan daha uzakta.",
    nearestGrain: "Süre dolduğunda dönüşteki en yakın şekerinin yuvaya varış süresi",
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
  pendingRematch = false,
  acknowledgements = [null, null],
  visualPoses = [[], []],
  lastFrameTime = null;
const t = () => text[lang];
function translate() {
  const w = t();
  document.documentElement.lang = lang;
  document.title = lang === "tr" ? "Crumbwar · Çekiş" : "Crumbwar · Haul";
  document.querySelector(".brand b").textContent =
    lang === "tr" ? " / ÇEKİŞ" : " / HAUL";
  $("welcome").querySelector(".eyebrow").textContent =
    lang === "tr" ? "CRUMBWAR / ÇEKİŞ" : "CRUMBWAR / HAUL";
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
  document.querySelector(".arena-label.left").textContent = w.ownHome;
  document.querySelector(".arena-label.right").textContent = w.enemyHome;
  settingsDraw?.();
  $("language").textContent = lang === "en" ? "TR" : "EN";
  $("language").setAttribute(
    "aria-label",
    lang === "en" ? "Türkçeye geç" : "Switch to English",
  );
  $("your-label").textContent = w.your;
  $("rival-label").textContent = humans[1 - seat] ? w.human : w.bot;
  $("command-label").textContent = w.orders;
  $("prompt").textContent = w.prompt;
  $("instruction").textContent = w.instruction;
  for (let i = 0; i < 2; i++) {
    $("crew-" + i + "-label").textContent = w.crew[i];
    $("crew-" + i + "-pull").querySelector("b").textContent = w.pull;
    $("crew-" + i + "-sugar").querySelector("b").textContent = w.sugar;
  }
  $("welcome-title").innerHTML = w.title;
  $("welcome-copy").textContent = w.copy;
  $("play").innerHTML =
    (!kitReady
      ? w.loading
      : status === "updated"
        ? w.update
        : status === "lost"
          ? w.retry
          : w.play) + " <span>→</span>";
  $("welcome-foot").textContent = w.foot;
  $("end-kicker").textContent = w.end;
  $("rematch").innerHTML = w.rematch + " <span>→</span>";
  const notice = $("lab").querySelector(".lab-notice span");
  if (notice) notice.textContent = w.notice;
  const toggle = $("lab").querySelector("label span");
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
// The page remains usable under wrangler dev, where /kit/ is absent. Wait for
// both imports so Play cannot race the privacy notice on the live site.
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
      const r = labModule.value.lab("crumbwar", { lang: () => lang }),
        box = $("lab"),
        p = r.notice(box);
      if (p) {
        const span = document.createElement("span"),
          link = p.querySelector("a");
        p.replaceChildren(span, " ", ...(link ? [link] : []));
      }
      const toggle = r.toggle(box);
      if (toggle?.lastChild?.nodeType === 3) {
        const span = document.createElement("span");
        toggle.lastChild.replaceWith(span);
      }
      record = r;
    }
    if (settingsModule.status === "fulfilled") {
      setting = settingsModule.value.settings(
        "crumbwar-haul",
        {
          grooves: { values: ["on", "off"], def: "on" },
        },
        { rec: record },
      );
      showGrooves = setting.get("grooves") === "on";
      settingsDraw = setting.panel($("settings"), {
        label: () => t().grooves,
        name: (_, value) => t()[value],
        onChange: (_, value) => { showGrooves = value === "on"; },
      });
    }
    clearTimeout(fallback);
    enablePlay();
  },
);
function beginRecord(resume = false) {
  if (!armed || !record || run || !state || state.result || document.hidden)
    return;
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
    ...(setting?.snapshot() || { grooves: "on" }),
    resumed: resume ? 1 : 0,
  });
  run = true;
  if (resume)
    record.event("resume", {
      tick: state.tick,
      score: state.banks[seat],
      rivalScore: state.banks[1 - seat],
    });
  if (pendingRematch) {
    record.event("rematch", { tick: state.tick });
    pendingRematch = false;
  }
}
function endRecord(outcome) {
  if (!run) return;
  run = false;
  record?.end(outcome, {
    mode: "haul",
    orders: accepted - recordFromOrder,
    score: state?.banks?.[seat] ?? 0,
    opponentScore: state?.banks?.[1 - seat] ?? 0,
  });
}
function onState(next, s, h, reassigned) {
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
    $("rematch-status").textContent = "";
    gapTick = null;
    acknowledgements = [null, null];
    seenRound = next.round;
    accepted = 0;
    firstBank = false;
    grooveMin = grooveMax = next.cracker.x;
    visualPoses = [[], []];
    lastFrameTime = null;
    displayX = next.cracker?.x || 0;
    beginRecord();
  } else if (run && gapTick !== null) {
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
  if (e.type === "order" && e.seat === seat) {
    accepted++;
    document.body.dataset.accepted = String(accepted);
    acknowledgements[e.crew] = { until: performance.now() + 1800, job: e.job };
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
  if (s === "lost" || s === "updated") {
    endRecord("lost-connection");
    $("end").hidden = true;
    $("welcome").hidden = false;
    translate();
  }
  if (s === "waiting") $("rematch-status").textContent = t().again;
  update();
}
function start() {
  if (!kitReady) return;
  if (status === "updated") {
    location.reload();
    return;
  }
  const notice = $("lab").querySelector(".lab-notice");
  const bounds = notice?.getBoundingClientRect();
  const card = $("welcome").querySelector(".card").getBoundingClientRect();
  armed = Boolean(record && bounds && bounds.height > 0 && bounds.top >= Math.max(0, card.top)
    && bounds.bottom <= Math.min(innerHeight, card.bottom));
  pendingRematch = false;
  gapTick = null;
  state = null;
  seenRound = null;
  accepted = 0;
  firstBank = false;
  document.body.dataset.accepted = "0";
  document.body.dataset.firstBank = "false";
  document.body.dataset.result = "";
  $("welcome").hidden = true;
  $("end").hidden = true;
  connection?.close();
  connection = connectHaul({ onState, onStatus, onEvent });
  status = "connecting";
  update();
}
$("play").onclick = start;
for (const b of document.querySelectorAll("[data-order]"))
  b.onclick = () => {
    if (!connection || status === "lost" || status === "updated") return;
    const sent = connection.order(Number(b.dataset.crew), b.dataset.order);
    if (sent) $("crew-" + b.dataset.crew + "-state").textContent = t().sent;
    b.classList.add("sent");
    setTimeout(() => b.classList.remove("sent"), 250);
  };
$("rematch").onclick = () => {
  if (connection?.again()) pendingRematch = true;
  $("rematch-status").textContent = t().again;
};
addEventListener("pagehide", () => endRecord("left"));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) endRecord("left");
  else beginRecord(true);
});
function update() {
  const w = t();
  $("status").textContent = w[status] || w.ready;
  for (const b of document.querySelectorAll("[data-order]"))
    b.disabled = !connection || Boolean(state?.result) || status === "lost" || status === "updated";
  if (!state) {
    $("callout").textContent = w.value;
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
  for (let i = 0; i < 2; i++) {
    const crew = state.crews?.[seat]?.[i];
    $("crew-" + i + "-state").textContent =
      "10 " +
      (lang === "tr" ? "KARINCA" : "ANTS") +
      " · " +
      (acknowledgements[i]?.until > performance.now()
        ? w.accepted +
          ": " +
          (acknowledgements[i].job === "haul" ? w.pull : w.sugar)
        : w.states[crew?.phase] || w.states.ready);
    const d = decision(state, seat, i);
    const arrival =
      d.arrivalOutcome === "arrival"
        ? `${w.arrival}${d.arrival}s`
        : d.arrivalOutcome === "bank"
          ? w.bankFirst
          : w.hornFirst;
    $("crew-" + i + "-eta").textContent = d.spent
      ? w.spent
      : `${arrival}${d.losesGrain ? " · " + w.lostGrain : ""}`;
    $("crew-" + i + "-pull").disabled ||= d.spent;
    for (const job of ["haul", "sugar"]) {
      const button = $("crew-" + i + "-" + (job === "haul" ? "pull" : "sugar"));
      button.setAttribute("aria-pressed", String(crew.job === job));
      button.disabled ||= crew.job === job;
    }
  }
  const g = state.grips || [0, 0];
  const d = decision(state, seat, 0);
  const direction =
    d.force > 0 ? w.ownHome : d.force < 0 ? w.enemyHome : w.stalled;
  const eta =
    d.bankOutcome === "bank" ? ` · ${w.bank}${d.bank}s` : ` · ${w.hornFirst}`;
  $("callout").textContent = d.spent ? w.spent :
    g[0] + g[1] === 0 ? w.value : `${g[seat]} : ${g[1 - seat]} · ${direction}${eta}`;
  const rival = state.crews[1 - seat];
  const names = rival.map((c) =>
    c.job === "haul" ? w.pull : c.job === "sugar" ? w.sugar : w.states.ready,
  );
  $("rival-orders").textContent = `${w.rival}: ${names.join(" / ")}`;
  if (state.result) {
    $("result").textContent =
      state.result.winner === null
        ? w.draw
        : state.result.winner === seat
          ? w.win
          : w.lose;
    $("end-score").textContent = `${w.your} ${own} – ${other} ${w.rival}`;
    drawHeap($("heap-own"), state.deliveries?.[seat]);
    drawHeap($("heap-rival"), state.deliveries?.[1 - seat]);
    $("heap-own-score").textContent = own;
    $("heap-rival-score").textContent = other;
    const returning = state.crews[seat].filter(c => c.phase === "back");
    const home = seat ? 1 : -1;
    const distance = Math.min(...returning.map(c => Math.hypot(home - c.x, c.y)));
    const seconds = Math.ceil(distance / WALK_PER_TICK) / HZ;
    const nextTable = state.layout === "short-haul" ? w.shortSugarNext : w.shortHaulNext;
    $("next-table").textContent = Number.isFinite(seconds)
      ? `${w.nearestGrain}: ~${seconds.toFixed(1)} s. ${nextTable}` : nextTable;
    $("end-detail").textContent = state.decisive
      ? `${w.winnerDeposit}: ${state.decisive.seat === seat ? w.your : w.rival} · ${state.decisive.kind === "cracker" ? w.pull : w.sugar} +${state.decisive.value}`
      : "";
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
function ant(x, y, size, color, angle, phase, slip) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = "#38281e";
  ctx.lineWidth = Math.max(0.8, size * 0.12);
  const stride = Math.sin(phase) * size * 0.35;
  for (const side of [-1, 1])
    for (let j = -1; j <= 1; j++) {
      ctx.beginPath();
      ctx.moveTo(j * size * 0.3, side * size * 0.18);
      ctx.lineTo(
        j * size * 0.35 + (slip ? stride : -stride) * side,
        side * size * 0.65,
      );
      ctx.lineTo(j * size * 0.65 + stride * side, side * size * 0.85);
      ctx.stroke();
    }
  ctx.fillStyle = "#473329";
  ctx.beginPath();
  ctx.ellipse(-size * 0.44, 0, size * 0.44, size * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(size * 0.08, 0, size * 0.38, size * 0.27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#38281e";
  ctx.beginPath();
  ctx.arc(size * 0.5, 0, size * 0.23, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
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
  // Woven gingham: narrow threads, translucent broad stripes and low afternoon light.
  ctx.fillStyle = "#d7c1a0";
  ctx.fillRect(0, 0, w, h);
  const unit = Math.max(56, w / 9);
  for (let x = -unit; x < w + unit; x += unit * 2) {
    ctx.fillStyle = "#bd6b57";
    ctx.globalAlpha = 0.24;
    ctx.fillRect(x, 0, unit, h);
  }
  for (let y = -unit; y < h + unit; y += unit * 2) {
    ctx.fillStyle = "#bd6b57";
    ctx.globalAlpha = 0.24;
    ctx.fillRect(0, y, w, unit);
  }
  ctx.globalAlpha = 0.065;
  ctx.strokeStyle = "#fff9e7";
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 4) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const scale = Math.min(w / 2.6, h / 1.55),
    cx = w / 2,
    cy = h * 0.48,
    flip = seat === 1 ? -1 : 1,
    X = (x) => cx + x * scale * flip,
    Y = (y) => cy + y * scale;
  const s = state || {
    tick: 0,
    cracker: { x: -0.25, dir: 0, owner: null },
    sugar: [
      { x: -0.55, y: 0.55 },
      { x: 0.55, y: 0.55 },
    ],
    crews: [
      [
        { x: -1, y: 0, phase: "ready" },
        { x: -1, y: 0, phase: "ready" },
      ],
      [
        { x: 1, y: 0, phase: "ready" },
        { x: 1, y: 0, phase: "ready" },
      ],
    ],
    grips: [0, 0],
    banks: [0, 0],
  };
  // Footpaths and nests remain visible behind the crews.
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
    ctx.fillStyle = "#48332844";
    ctx.beginPath();
    ctx.ellipse(nx + 5, ny + 9, scale * 0.16, scale * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = side === seat ? "#53694a" : "#925949";
    ctx.beginPath();
    ctx.ellipse(nx, ny, scale * 0.15, scale * 0.105, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#322a20";
    ctx.beginPath();
    ctx.ellipse(nx, ny + 1, scale * 0.085, scale * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4,
        r = (j % 3) * 4;
      ctx.fillStyle = j % 2 ? "#fff8e8" : "#e7dfce";
      ctx.fillRect(sx + Math.cos(a) * r, sy + Math.sin(a) * r, 4, 4);
    }
  }
  const target = s.cracker?.x ?? 0;
  displayX += (target - displayX) * smoothing;
  const px = X(displayX),
    py = Y(0),
    cw = Math.min(scale * 0.53, 145),
    ch = cw * 0.66;
  if (state) {
    grooveMin = Math.min(grooveMin, target);
    grooveMax = Math.max(grooveMax, target);
  }
  ctx.strokeStyle = "#805f4c77";
  ctx.lineWidth = 2;
  if (showGrooves && state) for (const offset of [-ch * 0.22, ch * 0.23]) {
    ctx.beginPath();
    ctx.moveTo(X(grooveMin), py + offset + ch * 0.47);
    ctx.lineTo(X(grooveMax), py + offset + ch * 0.47);
    ctx.stroke();
  }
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
      const size = Math.max(3, scale * 0.026),
        spacing = size * 2.35;
      const baseX = X(pose.x),
        baseY = Y(pose.y) + (ci ? 1 : -1) * spacing * 1.15;
      for (let a = 0; a < 10; a++) {
        const row = Math.floor(a / 5),
          col = a % 5;
        let ax = baseX + (col - 2) * spacing;
        let ay = baseY + (row - 0.5) * spacing;
        if (isGrip) {
          // Two files face the rim. The front mandibles touch it as the load moves.
          ax = px + homeDir * (cw / 2 + size * 0.5 + col * size * 1.28);
          ay = py + (ci ? 1 : -1) * ch * 0.23 + (row - 0.5) * size * 1.5;
        }
        ant(
          ax,
          ay,
          size,
          side === seat ? "#adc67a" : "#d78169",
          pose.angle,
          (walking || slipping ? pose.gait : 0) +
            (walking || slipping ? a * 0.7 : 0),
          slipping,
        );
      }
    }
  }
  if (s.cracker?.owner === null) {
    const desired = (s.cracker.dir || 0) * flip * 0.09;
    tilt += (desired - tilt) * 0.12;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(tilt);
    ctx.fillStyle = "#4a342e55";
    ctx.beginPath();
    ctx.ellipse(8, ch * 0.55, cw * 0.61, ch * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    roundRect(-cw / 2, -ch / 2 + ch * 0.18, cw, ch, ch * 0.09, "#a9693c");
    roundRect(-cw / 2, -ch / 2, cw, ch * 0.82, ch * 0.08, "#e4b970");
    ctx.fillStyle = "#c18b50";
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 5; col++) {
        ctx.beginPath();
        ctx.arc(
          -cw * 0.36 + col * cw * 0.18,
          -ch * 0.33 + row * ch * 0.19,
          Math.max(1, cw * 0.018),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    ctx.strokeStyle = "#f8dda2";
    ctx.lineWidth = 2;
    ctx.strokeRect(-cw * 0.43, -ch * 0.36, cw * 0.86, ch * 0.55);
    ctx.restore();
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
