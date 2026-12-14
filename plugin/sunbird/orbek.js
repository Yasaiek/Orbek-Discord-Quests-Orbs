// @description Orbek for Discord Phoenix: links Discord's Quests and Orbs with the Orbek app on this computer
// @version 0.6.3
// @author Sówka (Yasaiek)
// @permissions discord http

// Orbek for Sunbird (Discord Phoenix). The Vencord plugin lives in ../index.tsx; this is its Phoenix version and
// talks to Orbek.exe the same way (POST 127.0.0.1:<port>/bridge/sync with the quest list, Orbek answers with what
// the user clicked). Orbek.exe writes the port and key into this plugin's storage (sunbird\storage\orbek.json),
// because a Phoenix plugin cannot read files.
//
// What Phoenix allows a plugin (no DOM, no Discord stores to patch – only Discord's API and a few UI pieces):
//   video      POST /quests/<id>/video-progress, as in Vencord
//   activity   POST /quests/<id>/heartbeat with a DM's stream key, as in Vencord
//   game       POST /quests/<id>/heartbeat with the game's application id, about once a minute – the request
//              Discord's desktop app sends while it sees the game running (Vencord makes Discord see a game
//              instead; Phoenix has no game list to add one to)
//   stream     not on Phoenix yet: there is no stream to point the quest at
//   claim      with Orbek's "click Claim reward by itself" on: POST /quests/<id>/claim-reward, one at a time with a
//              pause. When Discord wants a captcha (a plugin cannot solve it) or refuses, the Quests page opens and
//              you click there; with that setting off, always so.
// Requests go through Phoenix's own HTTP client with its session; the account's token never reaches this code.
// Discord forbids this kind of automation – it may take rewards away or block the account.

(function () {
  "use strict";

  const PLUGIN_VERSION = "0.6.3"; // the same number as the Vencord plugin (PLUGIN_VERSION in ../index.tsx)
  const CDN = "https://cdn.discordapp.com/";
  const VIDEO = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE"];
  const TASK_ORDER = ["WATCH_VIDEO", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY", "WATCH_VIDEO_ON_MOBILE"];
  // what Phoenix can do by itself (Orbek's automat only gets these)
  const CAN = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE", "PLAY_ON_DESKTOP", "PLAY_ACTIVITY"];

  const log = (...a) => phoenix.log.info("[Orbek]", ...a);
  const warn = (...a) => phoenix.log.warn("[Orbek]", ...a);
  const errText = (e) => (e && (e.message || (e.body && e.body.message))) || String(e);
  const sleep = (ms) => phoenix.sleep(Math.max(0, Math.min(ms, 3_600_000)));

  // ---- Discord's API through Phoenix ----
  // An error with a reason Orbek explains in the panel (why, and what to do): rate | rateLong | enrollLock |
  // enroll | noBeat | noGame | noChannel | unsupported | stream | other. "until": when to try again.
  const oops = (code, msg, until) => Object.assign(new Error(msg), { code, until: until || 0 });
  const codeOf = (e) => (e && e.code) || (e && e.status === 429 ? "rate" : "other");

  // Discord's "rate limited" (429): a short wait is waited out (and ended by Stop), a long lock is not
  async function api(method, path, body, stopped) {
    for (let i = 0; ; i++) {
      const res = method === "GET" ? await phoenix.discord.get(path) : await phoenix.discord.post(path, body || {});
      let json = null;
      try { json = res.json(); } catch (_) {}
      if (res.ok) return json;
      const e = new Error((json && json.message) || `HTTP ${res.status}`);
      e.status = res.status; e.body = json;
      if (res.status !== 429 || (stopped && stopped())) throw e;
      const wait = Number(json && json.retry_after) || 5;
      if (wait > 120 || i >= 5) throw oops(wait > 120 ? "rateLong" : "rate", e.message, Date.now() + Math.max(wait, 60) * 1000);
      const until = Date.now() + wait * 1000 + 500 + Math.random() * 1500;
      while (Date.now() < until && !(stopped && stopped())) await sleep(Math.min(500, until - Date.now()));
    }
  }

  // ---- quests, in the same plain shape the Vencord plugin sends ----
  function camel(v) {
    if (Array.isArray(v)) return v.map(camel);
    if (!v || typeof v !== "object") return v;
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      const key = /^[a-z0-9]+(_[a-z0-9]+)+$/.test(k) ? k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()) : k;
      out[key] = camel(val);
    }
    return out;
  }
  const time = (s) => { const t = s ? new Date(s).getTime() : 0; return isNaN(t) ? 0 : t; };
  function asset(questId, ...cands) {
    const a = cands.find((x) => typeof x === "string" && x && x.toUpperCase() !== "PLACEHOLDER" && !/\.(mp4|webm|mov)(\?|$)/i.test(x));
    if (!a) return "";
    if (/^https?:/.test(a)) return a;
    if (a.startsWith("quests/")) return CDN + a;
    return `${CDN}quests/${questId}/${a}`;
  }
  function video(questId, ...cands) {
    const a = cands.find((x) => typeof x === "string" && /\.(mp4|webm)(\?|$)/i.test(x));
    if (!a) return "";
    if (/^https?:/.test(a)) return a;
    return a.startsWith("quests/") ? CDN + a : `${CDN}quests/${questId}/${a}`;
  }
  // what a claim sends besides the id, as Discord's own Claim does: the reward's platform and the quest's
  // traffic metadata (sent back as Discord gave them)
  const claimExtra = new Map();
  // quests on Discord's list Orbek cannot read: told to Orbek ("unseen"), not silently left out
  const unreadable = new Map();
  function readAll(list) {
    const out = [];
    for (const raw of list || []) {
      let q = null;
      try { q = normalize(raw); } catch (e) { warn("quest not readable", raw && raw.id, errText(e)); }
      if (q) { out.push(q); unreadable.delete(q.id); continue; }
      const id = String((raw && raw.id) || "");
      if (!id) continue;
      if (!unreadable.has(id)) warn("quest not readable", id, Object.keys((raw && raw.config) || raw || {}).join(","));
      const m = (raw && raw.config && raw.config.messages) || {};
      unreadable.set(id, String(m.quest_name || m.questName || m.game_title || m.gameTitle || ""));
    }
    return out;
  }

  function normalize(raw) {
    const q = camel(raw);
    if (!q || !q.id || !q.config) return null;
    const rc = q.config.rewardsConfig || {};
    claimExtra.set(q.id, {
      platform: Array.isArray(rc.platforms) && rc.platforms.length ? rc.platforms[0] : 0,
      traffic_metadata_raw: raw.traffic_metadata_raw == null ? null : raw.traffic_metadata_raw,
      traffic_metadata_sealed: raw.traffic_metadata_sealed == null ? null : raw.traffic_metadata_sealed,
    });
    const c = q.config;
    const tasks = (c.taskConfigV2 && c.taskConfigV2.tasks) || (c.taskConfig && c.taskConfig.tasks) || {};
    const task = TASK_ORDER.find((t) => tasks[t]) || Object.keys(tasks)[0] || "";
    const us = q.userStatus || {};
    let progress = Number((us.progress && us.progress[task] && us.progress[task].value) || 0);
    if (!progress && c.configVersion === 1) progress = Number(us.streamProgressSeconds || 0);
    const tk = tasks[task] || {};
    const target = Number(tk.target || 0);
    const tc = c.taskConfigV2 || c.taskConfig || {};
    const app = (tk.applications && tk.applications[0]) || {};
    const m = c.messages || {}, as = c.assets || {}, ap = c.application || {};
    return {
      id: q.id,
      name: m.questName || m.gameTitle || "Quest",
      game: m.gameTitle || ap.name || "",
      publisher: m.gamePublisher || "",
      appId: ap.id || "",
      task, target, progress,
      configVersion: Number(c.configVersion || 2),
      rewards: ((c.rewardsConfig && c.rewardsConfig.rewards) || []).map((r) => ({
        type: Number(r.type),
        name: (r.messages && (r.messages.name || r.messages.nameWithArticle)) || "",
        orbs: Number(r.orbQuantity || 0),
        img: asset(q.id, r.asset),
        vid: video(q.id, r.assetVideo, r.asset),
        sku: String(r.skuId || ""),
      })),
      hero: asset(q.id, as.hero, as.questBarHero, as.gameTile, as.gameTileDark, as.gameTileLight),
      icon: asset(q.id, as.gameTile, as.gameTileDark, as.gameTileLight, as.logotype, as.logotypeDark, as.logotypeLight)
        || (ap.icon && ap.id ? `${CDN}app-icons/${ap.id}/${ap.icon}.png?size=64` : ""),
      startsAt: time(c.startsAt),
      expiresAt: time(c.expiresAt),
      enrolledAt: time(us.enrolledAt),
      completedAt: time(us.completedAt),
      claimedAt: time(us.claimedAt),
      auto: CAN.includes(task) && target > 0,
      taskTitle: String(tk.title || (tk.messages && tk.messages.title) || ""),
      taskDesc: String(tk.description || (tk.messages && tk.messages.description) || ""),
      actApp: String(tc.developerApplicationId || app.id || ""),
      actName: String(app.name || ap.name || ""),
      actUrl: String(tc.enrollmentUrl || ""),
    };
  }

  const known = new Map();
  let loaded = false, loadErr = "", orbs = null, lastLoad = 0, refreshMs = 10 * 60_000, user = null;

  // one list read at a time, never waited for by the link with Orbek (see the Vencord plugin's loadSoon)
  let loading = null;
  function loadSoon() {
    if (!loading) loading = load().catch(() => {}).finally(() => { loading = null; });
    return loading;
  }

  async function load() {
    lastLoad = Date.now();
    try {
      const body = await api("GET", "/quests/@me");
      noteEnrollBlock(body);
      const list = (body && body.quests) || (Array.isArray(body) ? body : null);
      if (list) {
        known.clear();
        for (const q of readAll(list)) known.set(q.id, q);
        loaded = true; loadErr = "";
      }
    } catch (e) {
      loadErr = errText(e);
      warn("quest list:", loadErr);
      if (known.size) loaded = true;
    }
    try { const b = await api("GET", "/users/@me/virtual-currency/balance"); if (b && typeof b.balance === "number") orbs = b.balance; } catch (_) {}
    if (!user) {
      try {
        const me = await phoenix.discord.me();
        if (me) user = { id: me.id, name: me.global_name || me.username, avatar: me.avatar ? `${CDN}avatars/${me.id}/${me.avatar}.png?size=128` : "" };
      } catch (_) {}
    }
  }

  // ---- the automat ----
  const runs = new Map(); // id → { id, task, progress, progressAt, note, since, stop }
  const queue = [];
  let autoAllowed = false, maxParallel = 1;
  const events = [];
  const say = (k, q, msg, code, until) => events.push({ k, id: (q && q.id) || "", name: (q && q.name) || "", msg: msg || "", code: code || "", until: until || 0 });
  let enrollBlockedUntil = 0; // Discord said "no more accepting for a while": not asked again before this
  // the quest list says itself until when accepting is locked: the exact time, and no accepting before it
  function noteEnrollBlock(body) {
    if (!body || !("quest_enrollment_blocked_until" in body)) return;
    const raw = body.quest_enrollment_blocked_until, until = raw ? Date.parse(raw) : 0;
    if (until > Date.now()) enrollBlockedUntil = Math.max(enrollBlockedUntil, until);
    else if (raw === null && enrollBlockedUntil > Date.now()) enrollBlockedUntil = 0;
  }

  function setProgress(run, id, p) {
    if (p !== run.progress) run.progressAt = Date.now();
    run.progress = p;
    const q = known.get(id);
    if (q && p > q.progress) known.set(id, Object.assign({}, q, { progress: p }));
  }

  async function enroll(q) {
    if (q.enrolledAt) return q;
    if (Date.now() < enrollBlockedUntil) throw oops("enrollLock", "Discord: accepting quests is locked for a while", enrollBlockedUntil);
    let res;
    try {
      res = await api("POST", `/quests/${q.id}/enroll`, { location: 11, is_targeted: false, metadata_raw: null });
    } catch (e) {
      if (e.code === "rate" || e.code === "rateLong") { enrollBlockedUntil = e.until || Date.now() + 600_000; throw oops("enrollLock", e.message, enrollBlockedUntil); }
      throw e.code ? e : oops("enroll", errText(e));
    }
    const us = camel(res || {});
    const out = Object.assign({}, q, { enrolledAt: time(us.enrolledAt) || Date.now() });
    known.set(q.id, out);
    return out;
  }

  // a film: progress in pieces, never ahead of the time since enrolling (+10 s)
  async function runVideo(q, run, stopped) {
    const speed = 7, ahead = 10;
    let done = q.progress, completed = false;
    while (!stopped() && done < q.target) {
      const allowed = Math.floor((Date.now() - q.enrolledAt) / 1000) + ahead;
      const next = done + speed;
      if (allowed - done >= speed) {
        const res = await api("POST", `/quests/${q.id}/video-progress`, { timestamp: Math.min(q.target, next + Math.random()) }, stopped);
        completed = !!(res && res.completed_at);
        done = Math.min(q.target, next);
        setProgress(run, q.id, done);
      }
      await sleep(1000);
    }
    if (!stopped() && !completed) await api("POST", `/quests/${q.id}/video-progress`, { timestamp: q.target });
  }

  const progressOf = (q, res) => {
    const us = camel(res || {});
    if (q.configVersion === 1) return Number(us.streamProgressSeconds || 0);
    return Number((us.progress && us.progress[q.task] && us.progress[q.task].value) || 0);
  };

  // a game: the heartbeat Discord's desktop app sends for a running game, every ~20 s (Discord adds up the time
  // between them). No progress for 8 minutes: Discord does not count it, said so instead of running forever.
  async function runDesktop(q, run, stopped) {
    if (!q.appId) throw oops("noGame", "no game id in this quest");
    run.note = "run.phoenixGame";
    let best = q.progress, movedAt = Date.now();
    for (;;) {
      if (stopped()) return;
      const res = await api("POST", `/quests/${q.id}/heartbeat`, { application_id: q.appId, terminal: false }, stopped);
      const p = progressOf(q, res);
      if (p) setProgress(run, q.id, p);
      if (p > best) { best = p; movedAt = Date.now(); }
      if (p >= q.target || (res && res.completed_at)) {
        try { await api("POST", `/quests/${q.id}/heartbeat`, { application_id: q.appId, terminal: true }); } catch (_) {}
        return;
      }
      if (Date.now() - movedAt > 8 * 60_000) throw oops("noBeat", "Discord counted no time for this game in 8 min");
      const wait = 18 + Math.floor(Math.random() * 6);
      for (let i = 0; i < wait && !stopped(); i++) await sleep(1000);
    }
  }

  // an activity (a game inside Discord): a heartbeat every 20 s with a DM's stream key
  let dmId = "";
  async function runActivity(q, run, stopped) {
    if (!dmId) {
      const list = await api("GET", "/users/@me/channels");
      const dm = (list || []).find((c) => c.type === 1) || (list || [])[0];
      dmId = dm ? dm.id : "";
    }
    if (!dmId) throw oops("noChannel", "a DM is needed (any)");
    const key = `call:${dmId}:1`;
    while (!stopped()) {
      const res = await api("POST", `/quests/${q.id}/heartbeat`, { stream_key: key, terminal: false }, stopped);
      const p = Number((res && res.progress && res.progress.PLAY_ACTIVITY && res.progress.PLAY_ACTIVITY.value) || 0);
      setProgress(run, q.id, p);
      if (p >= q.target) { await api("POST", `/quests/${q.id}/heartbeat`, { stream_key: key, terminal: true }); return; }
      for (let i = 0; i < 20 && !stopped(); i++) await sleep(1000);
    }
  }

  // stopping is at once: the quest leaves the list right away, its last request ends in the background
  const ending = new Set();
  function endRun(run) {
    if (run.ended) return;
    run.ended = true;
    run.stop();
    if (runs.get(run.id) === run) runs.delete(run.id);
    ending.add(run.id);
    say("stop", known.get(run.id) || { id: run.id, name: "" });
  }

  async function runOne(q0) {
    let stop = false;
    const run = { id: q0.id, task: q0.task, progress: q0.progress, progressAt: Date.now(), note: "", since: Date.now(), stop: () => { stop = true; } };
    runs.set(q0.id, run);
    say("start", q0);
    try {
      // what Phoenix cannot do is not accepted on the account either
      if (!CAN.includes(q0.task)) throw q0.task === "STREAM_ON_DESKTOP" ? oops("stream", "Discord Phoenix: streams are not supported yet") : oops("unsupported", "this kind of task is not supported");
      const q = await enroll(q0);
      if (!q0.enrolledAt) await sleep(3000);
      if (VIDEO.includes(q.task)) await runVideo(q, run, () => stop);
      else if (q.task === "PLAY_ON_DESKTOP") await runDesktop(q, run, () => stop);
      else if (q.task === "PLAY_ACTIVITY") await runActivity(q, run, () => stop);
      if (stop) { if (!run.ended) say("stop", q); }
      else {
        known.set(q.id, Object.assign({}, known.get(q.id) || q, { progress: q.target, completedAt: Date.now() }));
        say("done", q);
        lastLoad = Date.now() - refreshMs + 5000; // confirm on Discord's list in a moment
      }
    } catch (e) {
      if (!stop) warn(q0.name, errText(e));
      if (!run.ended) say(stop ? "stop" : "fail", q0, errText(e), stop ? "" : codeOf(e), e && e.until);
    } finally {
      if (runs.get(q0.id) === run) runs.delete(q0.id);
      if (run.ended) ending.delete(q0.id);
      pump();
    }
  }

  // a cap above "Quests at once" ("all" included), and one start every few seconds: more at once only makes
  // Discord rate-limit everything
  const MAX_RUNS = 10, START_GAP = 3000;
  const runLimit = () => Math.min(maxParallel > 0 ? maxParallel : MAX_RUNS, MAX_RUNS);
  let lastStart = 0;
  function pump() {
    if (!autoAllowed) return;
    for (let i = 0; i < queue.length;) {
      if (runs.size + ending.size >= runLimit()) return;
      const q = known.get(queue[i]);
      if (!q || q.completedAt || (q.expiresAt && q.expiresAt <= Date.now()) || runs.has(q.id) || ending.has(q.id)) { queue.splice(i, 1); continue; }
      if (Date.now() - lastStart < START_GAP) return; // the loop comes back every second or two
      lastStart = Date.now();
      queue.splice(i, 1);
      runOne(q);
    }
  }
  function stopAll() { queue.length = 0; for (const r of [...runs.values()]) endRun(r); }

  // ---- the quests page: claims are a person's click ----
  function openQuests() {
    try { phoenix.ui.openUrl && phoenix.ui.openUrl("discord://-/quest-home"); } catch (e) { warn("open quests:", errText(e)); }
  }
  // claiming through the API (see the top): one by one with a pause, since many claims in a row bring a captcha;
  // at the first captcha the rest are left to your click on the Quests page, not tried again and again
  let autoClick = true, claiming = false;
  const CLAIM_BODY = { platform: 0, location: 11, is_targeted: false, metadata_raw: null, metadata_sealed: null, traffic_metadata_raw: null, traffic_metadata_sealed: null };
  async function claimAll(ids) {
    if (claiming) return;
    const now = Date.now();
    const list = (ids && ids.length ? ids : [...known.keys()]).map((id) => known.get(id))
      .filter((q) => q && q.completedAt && !q.claimedAt && !(q.expiresAt && q.expiresAt <= now));
    if (!list.length) { say("claimNone"); return; }
    if (!autoClick) { claimHint(list.length); return; }
    claiming = true;
    let got = 0, hand = 0;
    try {
      for (let i = 0; i < list.length; i++) {
        const q = list[i];
        if (i) await sleep(5000 + Math.random() * 3000);
        try {
          await api("POST", `/quests/${q.id}/claim-reward`, Object.assign({}, CLAIM_BODY, claimExtra.get(q.id) || {}));
          known.set(q.id, Object.assign({}, known.get(q.id) || q, { claimedAt: Date.now() }));
          say("claimed", q);
          got++;
        } catch (e) {
          const b = e.body || {};
          if (b.captcha_sitekey || b.captcha_key || b.captcha_service) {
            for (const r of list.slice(i)) say("claimHand", r); // a captcha: these by your click
            hand += list.length - i;
            break;
          }
          say("claimFail", q, errText(e));
          hand++;
          if (e.status === 429) await sleep(Math.min(60, Number(b.retry_after) || 5) * 1000);
        }
      }
    } finally { claiming = false; }
    if (got) lastLoad = Date.now() - refreshMs + 3000; // Discord's list (and Orbs) again in a moment
    if (hand) claimHint(hand);
    else say("claimAllDone");
  }

  let toldClaim = 0;
  function claimHint(n) {
    if (Date.now() - toldClaim < 5000) return;
    toldClaim = Date.now();
    try {
      phoenix.ui.notify({ title: "Orbek", body: n > 1 ? `${n} rewards to claim – click "Claim reward" on the Quests page` : `Click "Claim reward" on the Quests page`, durationMs: 8000, onPress: openQuests });
    } catch (_) { phoenix.ui.toast("Orbek: Quests page → Claim reward"); }
    openQuests();
  }

  // rewards waiting: a notice when new ones come (Orbek's popup settings: new / min)
  const told = new Set();
  let pop = { new: true, min: 0 }, dismissNote = null;
  function rewardsNotice() {
    const now = Date.now();
    const list = [...known.values()].filter((q) => q.completedAt && !q.claimedAt && !(q.expiresAt && q.expiresAt <= now));
    const fresh = list.filter((q) => !told.has(q.id));
    if (!pop.new || !fresh.length || list.length < Math.max(1, pop.min)) return;
    for (const q of list) told.add(q.id);
    const orbsSum = list.reduce((a, q) => a + q.rewards.reduce((b, r) => b + (r.orbs || 0), 0), 0);
    try {
      if (dismissNote) dismissNote(); // one notice with the current count, not one per reward
      dismissNote = phoenix.ui.notify({ title: "Orbek 🎁", body: `${list.length} reward${list.length > 1 ? "s" : ""} to claim${orbsSum ? ` · +${orbsSum} Orbs` : ""}`, durationMs: 0, onPress: openQuests });
    } catch (_) {}
  }

  async function doCmd(c) {
    const q = c.id ? known.get(c.id) : undefined;
    switch (c.op) {
      case "refresh": await loadSoon(); break;
      case "enroll":
        if (!q) break;
        try { await enroll(q); say("enrolled", q); } catch (e) { say("enrollFail", q, errText(e)); }
        break;
      case "run":
        if (!autoAllowed) break;
        for (const id of c.ids || []) if (!queue.includes(id) && !runs.has(id)) queue.push(id);
        pump();
        break;
      case "stop": { const i = queue.indexOf(c.id); if (i >= 0) queue.splice(i, 1); else if (runs.get(c.id)) endRun(runs.get(c.id)); break; }
      case "stopAll": stopAll(); break;
      case "show": openQuests(); break;
      case "claim": claimAll(c.ids && c.ids.length ? c.ids : c.id ? [c.id] : []); break;
    }
  }

  // ---- badges: Game Variety and Game Time ----
  // The idea and the research are BadgeFarmer's, by rico (aboveproof): https://github.com/aboveproof/BadgeFarmer
  // Discord counts these profile badges from analytics events ("launch_game", "running_game_heartbeat",
  // POST /science with the account's analytics token). Orbek's own code; only while Orbek says "go" (badges on,
  // no quest has anything to do). Phoenix has no game list to show a game in, so Game Time is Orbek's own
  // real-time heartbeats only, and Discord may count events from Phoenix differently than from the regular app.
  let badgeGo = false, badgeVariety = 0, badgeTime = false;
  const badgeDone = new Set();
  let badgeState = "idle", badgeErr = "", badgeNewGames = [], badgeTimeMs = 0;
  let analyticsToken = "", analyticsAt = 0, sciSeq = Math.floor(Math.random() * 5000);
  let catalogue = null, catalogueAt = 0, varietyBusy = false, varietyNext = 0, badgeHoldUntil = 0;
  const hex = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${hex(3)}-${hex(12)}`;
  const clientSession = uuid(), clientLaunch = uuid();
  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function b64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2], n = (a << 16) | ((b || 0) << 8) | (c || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (b === undefined ? "=" : B64[(n >> 6) & 63]) + (c === undefined ? "=" : B64[n & 63]);
    }
    return out;
  }
  // a binary's fingerprint as the desktop app sends one for a detected game: the same for one account and game
  function fingerprint(gameId) {
    let h = 2166136261;
    for (const ch of `${(user && user.id) || ""}:${gameId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const b = [1, 3];
    for (let i = 2; i < 146; i++) { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; b.push(h & 255); }
    return b64(b);
  }
  async function analytics() {
    if (analyticsToken && Date.now() - analyticsAt < 6 * 3600_000) return analyticsToken;
    const me = await api("GET", "/users/@me?with_analytics_token=true");
    const t = me && me.analytics_token;
    if (typeof t !== "string" || !t) throw new Error("Discord gave no analytics token – turn on Privacy → \"Use data to personalize my Discord experience\"");
    analyticsToken = t; analyticsAt = Date.now();
    return t;
  }
  async function science(events) {
    const token = await analytics();
    try { await api("POST", "/science", { token, events }); }
    catch (e) { if (e.status === 401 || e.status === 403) analyticsToken = ""; throw e; }
  }
  const common = (ts) => ({ client_track_timestamp: ts, client_send_timestamp: ts, client_heartbeat_session_id: clientSession, event_sequence_number: ++sciSeq, launch_signature: clientLaunch, client_app_state: "focused" });
  const launchEvent = (g, ts) => ({ type: "launch_game", properties: Object.assign(common(ts), { game: g.name, game_id: g.id, verified: true, elevated: false, is_launcher: false, game_platform: "desktop", detection_method: "verified_game", game_detection_enabled: true, executable_path: g.exe, executable_fingerprint: fingerprint(g.id), activity_status_enabled: true }) });
  const beatEvent = (g, session, ms, initial, final, ts) => ({ type: "running_game_heartbeat", properties: Object.assign(common(ts), { game_id: g.id, game_name: g.name, game_executable: g.exe, game_detection_enabled: true, initial_heartbeat: initial, final_heartbeat: final, game_session_id: session, duration_tracked_ms: Math.max(0, Math.round(ms)) }) });

  async function badgeGames() {
    if (!catalogue || Date.now() - catalogueAt > 12 * 3600_000) {
      const list = await api("GET", "/applications/detectable");
      catalogue = (Array.isArray(list) ? list : []).map((a) => {
        const x = ((a && a.executables) || []).find((e) => e && e.os === "win32" && e.name);
        return { id: String((a && a.id) || ""), name: String((a && a.name) || ""), exe: String((x && x.name) || "").replace(/^>/, "") };
      }).filter((g) => g.id && g.name && g.exe);
      catalogueAt = Date.now();
    }
    return catalogue.filter((g) => !badgeDone.has(g.id));
  }
  async function runVariety(n) {
    varietyBusy = true; badgeState = "variety";
    try {
      const pool = await badgeGames(), pick = [];
      while (pick.length < n && pool.length) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      if (!pick.length) throw new Error("no new games left to report");
      let cursor = Date.now() - (3 + Math.random() * 5) * 60_000;
      const events = [];
      for (const g of pick) {
        const dur = (2 + Math.random() * 4) * 60_000, end = cursor, start = end - dur, s = uuid();
        events.push(launchEvent(g, start), beatEvent(g, s, 0, true, false, start), beatEvent(g, s, dur, false, true, end));
        cursor = start - (1 + Math.random() * 2) * 60_000;
      }
      await science(events);
      for (const g of pick) { badgeDone.add(g.id); badgeNewGames.push(g.id); }
      badgeErr = "";
      varietyNext = Date.now() + 8000 + Math.random() * 7000;
    } catch (e) {
      badgeErr = errText(e); badgeState = "error";
      varietyNext = Date.now() + 10 * 60_000;
    } finally { varietyBusy = false; }
  }
  let liveGame = null;
  async function liveTick() {
    const now = Date.now();
    if (!liveGame) {
      const pool = await badgeGames();
      const g = pool[Math.floor(Math.random() * pool.length)] || (catalogue && catalogue[0]);
      if (!g) throw new Error("no game to show");
      liveGame = Object.assign({}, g, { session: uuid(), lastBeat: now, counted: now, since: now });
      await science([launchEvent(g, now), beatEvent(g, liveGame.session, 0, true, false, now)]);
      return;
    }
    const g = liveGame;
    badgeTimeMs += now - g.counted; g.counted = now;
    if (now - g.lastBeat >= 5 * 60_000) { await science([beatEvent(g, g.session, now - g.lastBeat, false, false, now)]); g.lastBeat = now; }
  }
  function stopLive() {
    if (!liveGame) return;
    const g = liveGame; liveGame = null;
    science([beatEvent(g, g.session, Date.now() - g.lastBeat, false, true, Date.now())]).catch(() => {});
  }
  async function badgeStep(cmd) {
    const wasGo = badgeGo;
    badgeGo = !!(cmd && cmd.go); badgeVariety = Number(cmd && cmd.variety) || 0; badgeTime = !!(cmd && cmd.time);
    for (const id of (cmd && cmd.done) || []) badgeDone.add(String(id));
    if (!badgeGo) { stopLive(); if (wasGo || badgeState !== "idle") badgeState = badgeState === "error" ? "error" : "wait"; return; }
    if (Date.now() < badgeHoldUntil) return;
    try {
      if (badgeVariety > 0) {
        stopLive();
        if (!varietyBusy && Date.now() >= varietyNext) runVariety(badgeVariety);
        return;
      }
      if (badgeTime) { badgeState = "time"; await liveTick(); badgeErr = ""; return; }
      stopLive(); badgeState = "idle";
    } catch (e) {
      badgeErr = errText(e); badgeState = "error"; stopLive();
      badgeHoldUntil = Date.now() + 10 * 60_000;
    }
  }
  function badgeReport() {
    const r = { state: badgeState, game: liveGame ? liveGame.name : "", since: liveGame ? liveGame.since : 0, err: badgeErr, newGames: badgeNewGames, timeMs: badgeTimeMs, discord: "" };
    badgeNewGames = []; badgeTimeMs = 0;
    return r;
  }

  // ---- the link with Orbek.exe ----
  const bridge = () => phoenix.storage.get("bridge") || { port: 47626, key: "" };
  async function sync(body) {
    const b = bridge();
    if (!b.key) return null;
    try {
      const res = await phoenix.fetch(`http://127.0.0.1:${b.port}/bridge/sync`, { method: "POST", headers: { "Content-Type": "application/json", "X-Orbek-Key": b.key }, body });
      return res.ok ? res.text() : null;
    } catch (_) { return null; }
  }

  let alive = true, lastOk = 0;
  async function tick() {
    if (!lastLoad || Date.now() - lastLoad > refreshMs) loadSoon(); // never waited for
    const body = JSON.stringify({
      v: 1, plugin: PLUGIN_VERSION, client: "phoenix",
      user, quests: [...known.values()], loaded, err: loadErr, orbs,
      runs: [...runs.values()].map((r) => ({ id: r.id, progress: r.progress, progressAt: r.progressAt, note: r.note, since: r.since })),
      queue: [...queue], events: events.splice(0), desktop: true,
      enrollBlockedUntil: enrollBlockedUntil > Date.now() ? enrollBlockedUntil : 0,
      badge: badgeReport(),
      unseen: [...unreadable].filter(([id]) => !known.has(id)).map(([id, name]) => ({ id, name })),
    });
    const raw = await sync(body);
    if (raw) {
      lastOk = Date.now();
      const res = JSON.parse(raw);
      autoAllowed = !!res.auto;
      if (Number(res.refresh) >= 1) refreshMs = Number(res.refresh) * 60_000;
      if (res.pop) pop = { new: res.pop.new !== false, min: Math.max(0, Number(res.pop.min) || 0) };
      maxParallel = Math.max(0, Number(res.parallel == null ? 1 : res.parallel));
      autoClick = res.autoClick !== false;
      if (!autoAllowed && (runs.size || queue.length)) stopAll();
      for (const c of res.cmds || []) doCmd(c).catch((e) => warn(c.op, errText(e))); // a slow one must not hold up "Stop"
      badgeStep(res.badges).catch((e) => warn("badges", errText(e)));
      if (res.questBar !== false) rewardsNotice();
    } else if (Date.now() - lastOk > 30_000) {
      if (runs.size || queue.length) stopAll(); // Orbek is gone: nothing is done blind
      if (badgeGo) { badgeGo = false; stopLive(); }
    }
    pump();
  }
  (async () => {
    await sleep(3000); // Phoenix's API answers once the app made a request of its own
    while (alive) {
      try { await tick(); } catch (e) { warn(errText(e)); }
      try { paintPanel(); } catch (_) {} // QuickJS has no setInterval: the panel follows this loop
      await sleep(Date.now() - lastOk > 15_000 ? 8000 : runs.size ? 1000 : 2000);
    }
  })();

  // Discord's own reads of the quest list (its Quests page): taken in as they come, no extra request
  try {
    phoenix.discord.onResponse({ method: "GET", pathPrefix: "/quests/@me" }, (res) => {
      try {
        if (res.status < 200 || res.status >= 300) return;
        const data = res.json();
        noteEnrollBlock(data);
        const list = (data && data.quests) || (Array.isArray(data) ? data : null);
        if (!list) return;
        for (const q of readAll(list)) { const old = known.get(q.id); if (!old || !runs.has(q.id)) known.set(q.id, q); }
        loaded = true;
      } catch (e) { warn("quest list (Discord's):", errText(e)); }
    });
  } catch (e) { warn("no response hook on this build:", errText(e)); }

  // ---- in Phoenix itself: a button to open Orbek, and while quests run a panel above your account ----
  async function openOrbek() {
    const b = bridge();
    if (!b.key) { try { phoenix.ui.toast("Orbek is not running"); } catch (_) {} return; }
    try { await phoenix.fetch(`http://127.0.0.1:${b.port}/api/show`, { method: "POST", headers: { "X-Orbek-Key": b.key } }); }
    catch (_) { try { phoenix.ui.toast("Orbek is not running"); } catch (__) {} }
  }
  let headerBtn = null, panel = null, panelSig = "";
  try { headerBtn = phoenix.ui.addHeaderButton({ icon: "res://ic_mana_quests_missions", label: "Orbek", onPress: () => { openOrbek(); } }); }
  catch (e) { warn("no header button on this build:", errText(e)); }
  const clock = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  function paintPanel() {
    if (!phoenix.ui.addUserPanel) return;
    const list = [...runs.values()];
    const r = list[0], q = r && known.get(r.id);
    const sig = r ? [r.id, Math.floor(r.progress), list.length, queue.length].join("|") : "";
    if (sig === panelSig) return;
    panelSig = sig;
    try {
      if (!r || !q) { if (panel) panel.update(null); return; }
      const timed = q.task !== "ACHIEVEMENT_IN_ACTIVITY", more = list.length - 1 + queue.length;
      const orbsN = q.rewards.reduce((a, x) => a + (x.orbs || 0), 0);
      const p = {
        title: q.name,
        subtitle: [orbsN ? `${orbsN} Orbs` : (q.rewards[0] && q.rewards[0].name) || "", more ? `+${more} more` : ""].filter(Boolean).join("  ·  "),
        progress: { value: q.target ? Math.min(1, r.progress / q.target) : 0, start: timed ? clock(r.progress) : String(r.progress), end: timed ? clock(q.target) : String(q.target) },
        buttons: [{ label: "Orbek", onPress: () => { openOrbek(); } }, { label: "Stop", onPress: () => { stopAll(); paintPanel(); } }],
      };
      if (panel) panel.update(p); else panel = phoenix.ui.addUserPanel(p);
    } catch (e) { warn("no panel on this build:", errText(e)); panel = null; }
  }

  phoenix.onUnload(() => { alive = false; stopAll(); badgeGo = false; stopLive(); try { panel && panel(); } catch (_) {} try { headerBtn && headerBtn(); } catch (_) {} });
  log("Orbek " + PLUGIN_VERSION + " for Phoenix on");
})();
