// @description Orbek for Discord Phoenix: links Discord's Quests and Orbs with the Orbek app on this computer
// @version 0.5.3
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

  const PLUGIN_VERSION = "0.5.3"; // the same number as the Vencord plugin (PLUGIN_VERSION in ../index.tsx)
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
  async function api(method, path, body) {
    const res = method === "GET" ? await phoenix.discord.get(path) : await phoenix.discord.post(path, body || {});
    let json = null;
    try { json = res.json(); } catch (_) {}
    if (!res.ok) {
      const e = new Error((json && json.message) || `HTTP ${res.status}`);
      e.status = res.status; e.body = json;
      throw e;
    }
    return json;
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
  function normalize(raw) {
    const q = camel(raw);
    if (!q || !q.id || !q.config) return null;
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
      const list = (body && body.quests) || (Array.isArray(body) ? body : null);
      if (list) {
        known.clear();
        for (const raw of list) { const q = normalize(raw); if (q) known.set(q.id, q); }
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
  const say = (k, q, msg) => events.push({ k, id: (q && q.id) || "", name: (q && q.name) || "", msg: msg || "" });

  function setProgress(run, id, p) {
    if (p !== run.progress) run.progressAt = Date.now();
    run.progress = p;
    const q = known.get(id);
    if (q && p > q.progress) known.set(id, Object.assign({}, q, { progress: p }));
  }

  async function enroll(q) {
    if (q.enrolledAt) return q;
    const us = camel(await api("POST", `/quests/${q.id}/enroll`, { location: 11, is_targeted: false, metadata_raw: null }) || {});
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
        const res = await api("POST", `/quests/${q.id}/video-progress`, { timestamp: Math.min(q.target, next + Math.random()) });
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

  // a game: the heartbeat Discord's desktop app sends for a running game, about once a minute
  async function runDesktop(q, run, stopped) {
    if (!q.appId) throw new Error("no game id in this quest");
    run.note = "run.phoenixGame";
    for (;;) {
      if (stopped()) return;
      const res = await api("POST", `/quests/${q.id}/heartbeat`, { application_id: q.appId, terminal: false });
      const p = progressOf(q, res);
      if (p) setProgress(run, q.id, p);
      if (p >= q.target || (res && res.completed_at)) {
        try { await api("POST", `/quests/${q.id}/heartbeat`, { application_id: q.appId, terminal: true }); } catch (_) {}
        return;
      }
      for (let i = 0; i < 60 && !stopped(); i++) await sleep(1000);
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
    if (!dmId) throw new Error("a DM is needed (any)");
    const key = `call:${dmId}:1`;
    while (!stopped()) {
      const res = await api("POST", `/quests/${q.id}/heartbeat`, { stream_key: key, terminal: false });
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
      if (!CAN.includes(q0.task)) throw new Error(q0.task === "STREAM_ON_DESKTOP" ? "Discord Phoenix: streams are not supported yet – use the regular Discord for this one" : "this kind of task is not supported");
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
      if (!run.ended) say(stop ? "stop" : "fail", q0, errText(e));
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
          await api("POST", `/quests/${q.id}/claim-reward`, CLAIM_BODY);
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
      if (res.questBar !== false) rewardsNotice();
    } else if (Date.now() - lastOk > 30_000 && (runs.size || queue.length)) {
      stopAll(); // Orbek is gone: nothing is done blind
    }
    pump();
  }
  (async () => {
    await sleep(3000); // Phoenix's API answers once the app made a request of its own
    while (alive) {
      try { await tick(); } catch (e) { warn(errText(e)); }
      await sleep(Date.now() - lastOk > 15_000 ? 8000 : runs.size ? 1000 : 2000);
    }
  })();

  phoenix.onUnload(() => { alive = false; stopAll(); });
  log("Orbek " + PLUGIN_VERSION + " for Phoenix on");
})();
