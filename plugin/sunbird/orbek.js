// @description Orbek for Discord Phoenix: links Discord's Quests and Orbs with the Orbek app on this computer
// @version 0.7.6
// @author Sówka (Yasaiek)
// @permissions discord http gateway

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
//              pause. When Discord wants a captcha, the Quests page opens: you claim that reward there and solve
//              Discord's own captcha, Orbek waits, sees the reward come and claims the rest by itself. A plugin
//              can neither press Discord's buttons nor show or solve a captcha here. With that setting off, or
//              when Discord refuses, the Quests page opens and you click there.
//   quest bar  Discord's quest card above your account is hidden while Orbek's popup takes its place ("gateway" is
//              for this): see hideBar
// Requests go through Phoenix's own HTTP client with its session; the account's token never reaches this code.
// Discord forbids this kind of automation – it may take rewards away or block the account.

(function () {
  "use strict";

  const PLUGIN_VERSION = "0.7.6"; // the same number as the Vencord plugin (PLUGIN_VERSION in ../index.tsx)
  const CDN = "https://cdn.discordapp.com/";
  const VIDEO = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE"];
  const TASK_ORDER = ["WATCH_VIDEO", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY", "WATCH_VIDEO_ON_MOBILE"];
  // what Phoenix can do by itself (Orbek's automat only gets these)
  const CAN = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE", "PLAY_ON_DESKTOP", "PLAY_ACTIVITY"];

  const log = (...a) => phoenix.log.info("[Orbek]", ...a);
  const warn = (...a) => phoenix.log.warn("[Orbek]", ...a);
  const errText = (e) => (e && (e.message || (e.body && e.body.message))) || String(e);
  const sleep = (ms) => phoenix.sleep(Math.max(0, Math.min(ms, 3_600_000)));

  // ---- the plugin's own texts, in Orbek's language ----
  const TEXT = {
    en: { wait: "Rewards to claim: {n}", more: "+{n} more", soon: "{q} – lost in {t}", min: "{n} min", hour: "{n} h", claim: "Claim all", claim1: "Claim", later: "Later", busy: "Claiming rewards: {i} of {n}", got: "Rewards claimed: {n}", hand: "Click “Claim reward” on the Quests page", cap: "Captcha: reward {i} of {n}", capDo: "Click “Claim reward” at “{q}” and solve the captcha.", capAway: "“{q}”: go to Discord when you have a moment, Orbek waits and does not interrupt your game.", capPress: "“{q}”: if Discord shows a captcha, solve it.", capRest: "Orbek will claim the rest by itself.", page: "Quests page", skip: "Skip", stop: "Stop", off: "Orbek is not running" },
    pl: { wait: "Nagrody do odebrania: {n}", more: "i jeszcze {n}", soon: "{q} – przepada za {t}", min: "{n} min", hour: "{n} h", claim: "Odbierz wszystko", claim1: "Odbierz", later: "Później", busy: "Odbieram nagrody: {i} z {n}", got: "Odebrane nagrody: {n}", hand: "Kliknij „Odbierz nagrodę” na stronie zadań", cap: "Captcha: nagroda {i} z {n}", capDo: "Kliknij „Odbierz nagrodę” przy „{q}” i rozwiąż captchę.", capAway: "„{q}”: przejdź do Discorda, kiedy chcesz. Orbek czeka i nie przerywa Ci gry.", capPress: "„{q}”: jeśli Discord pokaże captchę, rozwiąż ją.", capRest: "Resztę Orbek odbierze sam.", page: "Strona zadań", skip: "Pomiń", stop: "Zatrzymaj", off: "Orbek nie jest włączony" },
    de: { wait: "Abholbereite Belohnungen: {n}", more: "+{n} weitere", soon: "{q} – verfällt in {t}", min: "{n} Min.", hour: "{n} h", claim: "Alle abholen", claim1: "Abholen", later: "Später", busy: "Belohnungen werden abgeholt: {i} von {n}", got: "Abgeholte Belohnungen: {n}", hand: "Klicke auf der Quest-Seite auf „Belohnung abholen“", cap: "Captcha: Belohnung {i} von {n}", capDo: "Klicke bei „{q}“ auf „Belohnung abholen“ und löse das Captcha.", capAway: "„{q}“: Wechsle zu Discord, wann du magst. Orbek wartet und unterbricht dein Spiel nicht.", capPress: "„{q}“: Wenn Discord ein Captcha zeigt, löse es.", capRest: "Den Rest holt Orbek selbst ab.", page: "Quest-Seite", skip: "Überspringen", stop: "Stopp", off: "Orbek läuft nicht" },
    es: { wait: "Recompensas por reclamar: {n}", more: "y {n} más", soon: "{q} – se pierde en {t}", min: "{n} min", hour: "{n} h", claim: "Reclamar todo", claim1: "Reclamar", later: "Más tarde", busy: "Reclamando recompensas: {i} de {n}", got: "Recompensas reclamadas: {n}", hand: "Pulsa “Reclamar recompensa” en la página de misiones", cap: "Captcha: recompensa {i} de {n}", capDo: "Pulsa “Reclamar recompensa” en “{q}” y resuelve el captcha.", capAway: "“{q}”: pasa a Discord cuando quieras. Orbek espera y no interrumpe tu juego.", capPress: "“{q}”: si Discord muestra un captcha, resuélvelo.", capRest: "Orbek reclamará el resto solo.", page: "Misiones", skip: "Omitir", stop: "Detener", off: "Orbek no está abierto" },
    fr: { wait: "Récompenses à récupérer : {n}", more: "et {n} de plus", soon: "{q} – perdue dans {t}", min: "{n} min", hour: "{n} h", claim: "Tout récupérer", claim1: "Récupérer", later: "Plus tard", busy: "Récupération : {i} sur {n}", got: "Récompenses récupérées : {n}", hand: "Clique sur « Récupérer la récompense » sur la page des quêtes", cap: "Captcha : récompense {i} sur {n}", capDo: "Clique sur « Récupérer la récompense » pour « {q} » et résous le captcha.", capAway: "« {q} » : va sur Discord quand tu veux. Orbek attend et n’interrompt pas ton jeu.", capPress: "« {q} » : si Discord affiche un captcha, résous-le.", capRest: "Orbek récupérera le reste tout seul.", page: "Page des quêtes", skip: "Passer", stop: "Arrêter", off: "Orbek n'est pas lancé" },
    it: { wait: "Ricompense da riscattare: {n}", more: "e altre {n}", soon: "{q} – scade tra {t}", min: "{n} min", hour: "{n} h", claim: "Riscatta tutto", claim1: "Riscatta", later: "Più tardi", busy: "Riscatto ricompense: {i} di {n}", got: "Ricompense riscattate: {n}", hand: "Clicca “Riscatta ricompensa” nella pagina delle missioni", cap: "Captcha: ricompensa {i} di {n}", capDo: "Clicca “Riscatta ricompensa” su “{q}” e risolvi il captcha.", capAway: "“{q}”: passa a Discord quando vuoi. Orbek aspetta e non interrompe il gioco.", capPress: "“{q}”: se Discord mostra un captcha, risolvilo.", capRest: "Al resto pensa Orbek.", page: "Missioni", skip: "Salta", stop: "Ferma", off: "Orbek non è aperto" },
    ja: { wait: "受け取れる報酬: {n}件", more: "ほか{n}件", soon: "{q} – あと{t}で失効", min: "{n}分", hour: "{n}時間", claim: "すべて受け取る", claim1: "受け取る", later: "あとで", busy: "報酬を受け取り中: {i}/{n}", got: "受け取った報酬: {n}件", hand: "クエストページで「報酬を受け取る」を押してください", cap: "CAPTCHA: 報酬 {i}/{n}", capDo: "「{q}」の「報酬を受け取る」を押して、CAPTCHAを解いてください。", capAway: "「{q}」: 都合のよいときに Discord を開いてください。Orbek はゲームを中断せずに待ちます。", capPress: "「{q}」: Discord に CAPTCHA が出たら解いてください。", capRest: "残りはOrbekが自動で受け取ります。", page: "クエストページ", skip: "スキップ", stop: "停止", off: "Orbekが起動していません" },
    pt_BR: { wait: "Recompensas para resgatar: {n}", more: "e mais {n}", soon: "{q} – expira em {t}", min: "{n} min", hour: "{n} h", claim: "Resgatar tudo", claim1: "Resgatar", later: "Depois", busy: "Resgatando recompensas: {i} de {n}", got: "Recompensas resgatadas: {n}", hand: "Clique em “Resgatar recompensa” na página de missões", cap: "Captcha: recompensa {i} de {n}", capDo: "Clique em “Resgatar recompensa” em “{q}” e resolva o captcha.", capAway: "“{q}”: vá ao Discord quando quiser. O Orbek espera e não interrompe seu jogo.", capPress: "“{q}”: se o Discord mostrar um captcha, resolva.", capRest: "O Orbek resgata o resto sozinho.", page: "Missões", skip: "Pular", stop: "Parar", off: "O Orbek não está aberto" },
    ru: { wait: "Наград можно забрать: {n}", more: "и ещё {n}", soon: "{q} – пропадёт через {t}", min: "{n} мин", hour: "{n} ч", claim: "Забрать всё", claim1: "Забрать", later: "Позже", busy: "Забираю награды: {i} из {n}", got: "Получено наград: {n}", hand: "Нажми «Получить награду» на странице заданий", cap: "Капча: награда {i} из {n}", capDo: "Нажми «Получить награду» у «{q}» и реши капчу.", capAway: "«{q}»: перейди в Discord, когда захочешь. Orbek ждёт и не прерывает игру.", capPress: "«{q}»: если Discord покажет капчу, реши её.", capRest: "Остальные Orbek заберёт сам.", page: "Задания", skip: "Пропустить", stop: "Стоп", off: "Orbek не запущен" },
    tr: { wait: "Alınacak ödül: {n}", more: "ve {n} tane daha", soon: "{q} – {t} içinde kaybolur", min: "{n} dk", hour: "{n} sa", claim: "Hepsini al", claim1: "Al", later: "Sonra", busy: "Ödüller alınıyor: {i}/{n}", got: "Alınan ödül: {n}", hand: "Görevler sayfasında “Ödülü al”a tıkla", cap: "Captcha: ödül {i}/{n}", capDo: "“{q}” için “Ödülü al”a tıkla ve captcha'yı çöz.", capAway: "“{q}”: Hazır olunca Discord’a geç. Orbek bekler, oyununu bölmez.", capPress: "“{q}”: Discord captcha gösterirse çöz.", capRest: "Kalanları Orbek kendisi alır.", page: "Görevler", skip: "Atla", stop: "Durdur", off: "Orbek açık değil" },
    uk: { wait: "Нагород можна забрати: {n}", more: "і ще {n}", soon: "{q} – пропаде через {t}", min: "{n} хв", hour: "{n} год", claim: "Забрати все", claim1: "Забрати", later: "Пізніше", busy: "Забираю нагороди: {i} з {n}", got: "Отримано нагород: {n}", hand: "Натисни «Отримати нагороду» на сторінці завдань", cap: "Капча: нагорода {i} з {n}", capDo: "Натисни «Отримати нагороду» біля «{q}» і розв'яжи капчу.", capAway: "«{q}»: перейди в Discord, коли захочеш. Orbek чекає й не перериває гру.", capPress: "«{q}»: якщо Discord покаже капчу, розв’яжи її.", capRest: "Решту Orbek забере сам.", page: "Завдання", skip: "Пропустити", stop: "Стоп", off: "Orbek не запущено" },
    zh_CN: { wait: "待领取奖励：{n}", more: "还有 {n} 个", soon: "{q} – {t}后过期", min: "{n} 分钟", hour: "{n} 小时", claim: "全部领取", claim1: "领取", later: "稍后", busy: "正在领取奖励：{i}/{n}", got: "已领取奖励：{n}", hand: "在任务页面点击“领取奖励”", cap: "验证码：奖励 {i}/{n}", capDo: "点击“{q}”的“领取奖励”并完成验证码。", capAway: "“{q}”：有空时切换到 Discord 即可。Orbek 会等待，不会打断游戏。", capPress: "“{q}”：如果 Discord 显示验证码，请完成它。", capRest: "其余奖励由 Orbek 自动领取。", page: "任务页面", skip: "跳过", stop: "停止", off: "Orbek 未运行" },
  };
  let lang = String(phoenix.storage.get("lang") || "en");
  const t = (key, args) => (TEXT[lang] || TEXT.en)[key].replace(/\{(\w+)\}/g, (_, k) => String((args || {})[k]));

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
  // claiming through the API (see the top): one by one with a pause, since many claims in a row bring a captcha.
  // At a captcha the round waits for the person: that reward is claimed on the Quests page, and once it comes (seen in
  // Discord's own reply, its event or its list) the round goes on. Nothing is sent to Discord while it waits.
  let autoClick = phoenix.storage.get("autoClick") !== false, claiming = false, claimAt = 0, claimOf = 0;
  const HAND_WAIT = 10 * 60_000; // nobody there: the round ends, the rewards stay in the popup
  let hand = null; // the reward being waited for: { q, rest, hidden, skip, stop, state }
  // Orbek.exe presses "Claim reward" on the Quests page for the reward in `hand` and closes the reward window after it (it
  // says so in its replies; state: "pressed", or "missing" when it did not find the button)
  let presses = false;
  // Phoenix (or Orbek) is the window being used now. In a game nothing is opened or pressed, since that would bring Discord
  // over the game: the reward waits until the person comes back. An Orbek that does not say, or is gone: as if it were.
  let frontNow = true;
  const front = () => frontNow || Date.now() - lastOk > 15_000;
  const claimedNow = new Set(); // claimed since the plugin started, by Orbek or by hand
  const isClaimed = (id) => claimedNow.has(id) || !!(known.get(id) || {}).claimedAt;
  function markClaimed(id) {
    const q = known.get(id);
    if (claimedNow.has(id)) return;
    claimedNow.add(id);
    if (!q || q.claimedAt) return;
    known.set(id, Object.assign({}, q, { claimedAt: Date.now() }));
    say("claimed", q);
  }
  // a quest status of Discord's that says the reward is out
  function noteClaim(v) {
    for (const u of [v, v && v.user_status, v && v.quest_user_status]) if (u && u.quest_id && u.claimed_at) markClaimed(String(u.quest_id));
  }
  const CLAIM_BODY = { platform: 0, location: 11, is_targeted: false, metadata_raw: null, metadata_sealed: null, traffic_metadata_raw: null, traffic_metadata_sealed: null };
  // the reward came → "ok"; another one of the round came (the captcha was solved there) → "other"; skip | stop | late
  async function waitHand(q, list, wait) {
    const left = () => list.filter((x) => !isClaimed(x.id)).length, before = left();
    const h = hand = { q, rest: before > 1, hidden: false, skip: false, stop: false, state: "", away: !front() };
    let until = Date.now() + (wait || HAND_WAIT), opened = false;
    try {
      popShut(); // drawn anew, also when it was closed
      for (;;) {
        h.away = !front();
        if (h.away) until = Date.now() + (wait || HAND_WAIT); // the time runs while Discord is used
        else if (!opened) { opened = true; openQuests(); }
        popup();
        await sleep(400);
        if (!alive || h.stop) return "stop";
        if (isClaimed(q.id)) return "ok";
        if (left() < before) return "other";
        if (h.skip || (q.expiresAt && q.expiresAt <= Date.now())) return "skip";
        if (Date.now() > until) return "late";
      }
    } finally { hand = null; if (popNote) popShut(); popup(); }
  }
  async function claimAll(ids) {
    if (claiming) { if (hand) { hand.hidden = false; hand.since = 0; popup(); if (front()) openQuests(); } return; }
    const now = Date.now();
    const list = (ids && ids.length ? ids : [...known.keys()]).map((id) => known.get(id))
      .filter((q) => q && q.completedAt && !isClaimed(q.id) && !(q.expiresAt && q.expiresAt <= now));
    if (!list.length) { say("claimNone"); return; }
    if (!autoClick) { claimHint(list.length); return; }
    claiming = true; claimOf = list.length;
    let failed = 0, sent = false, away = [], byHand = false;
    const asked = new Set(); // a captcha in the log once per reward
    try {
      for (let i = 0; i < list.length && alive;) {
        const q = list[i];
        claimAt = i + 1; popup();
        if (sent) await sleep(byHand ? 1000 + Math.random() * 500 : 3000 + Math.random() * 1500);
        byHand = false;
        if (!alive) break;
        if (isClaimed(q.id)) { i++; continue; } // by hand in the meantime
        sent = true;
        try {
          await api("POST", `/quests/${q.id}/claim-reward`, Object.assign({}, CLAIM_BODY, claimExtra.get(q.id) || {}));
          markClaimed(q.id);
          i++;
        } catch (e) {
          const b = e.body || {};
          if (b.captcha_sitekey || b.captcha_key || b.captcha_service) {
            if (!asked.has(q.id)) { asked.add(q.id); say("claimHand", q); }
            byHand = true;
            const how = await waitHand(q, list);
            if (how === "other") continue; // this one again, after the usual pause
            if (how === "stop") { away.push(...list.slice(i)); break; }
            if (how === "late") break;
            if (how === "skip") { say("claimSkip", q); away.push(q); }
            i++;
            continue;
          }
          if (presses && e.status !== 429) { // Discord refused it this way: its own button often works
            const how = await waitHand(q, list, 3 * 60_000);
            if (how === "other") continue;
            if (how === "stop") { away.push(...list.slice(i)); break; }
            if (how === "skip") { say("claimSkip", q); away.push(q); }
            if (how !== "late") { i++; continue; }
          }
          say("claimFail", q, errText(e));
          failed++; i++;
          if (e.status === 429) await sleep(Math.min(60, Number(b.retry_after) || 5) * 1000);
        }
      }
    } finally {
      claiming = false;
      away = away.filter((q) => !isClaimed(q.id));
      if (away.length) putAway(away);
      popup();
    }
    const got = list.filter((q) => isClaimed(q.id)).length;
    if (got) { try { phoenix.ui.toast(`Orbek: ${t("got", { n: got })}`); } catch (_) {} }
    if (got) lastLoad = Date.now() - refreshMs + 3000; // Discord's list (and Orbs) again in a moment
    if (failed) claimHint(failed);
    else if (got === list.length) say("claimAllDone");
  }

  let toldClaim = 0;
  function claimHint(n) {
    if (Date.now() - toldClaim < 5000) return;
    toldClaim = Date.now();
    try {
      phoenix.ui.notify({ title: n > 1 ? `Orbek · ${t("wait", { n })}` : "Orbek", body: t("hand"), durationMs: 8000, onPress: openQuests });
    } catch (_) { try { phoenix.ui.toast(`Orbek: ${t("hand")}`); } catch (__) {} }
    if (front()) openQuests();
  }

  // ---- Orbek's own popup: rewards waiting to be claimed (instead of Discord's quest card) ----
  // The same rules as in the Vencord plugin (claimToast in ../index.tsx): new / every / min / exp.
  let barSwap = phoenix.storage.get("questBar") !== false; // Orbek's setting, kept for the next start of Discord
  let pop = { new: true, every: 0, min: 0, exp: true, expHours: 24 };
  const popPut = new Set(); // what the popup was put away with: quest ids, and "exp:<id>" for ending ones
  let popLaterAt = 0, popPanel = null, popSig = "", popNote = null;
  const popAt = () => { const p = phoenix.storage.get("popAt"); return p && isFinite(p.x) && isFinite(p.y) ? p : { x: 99999, y: 92 }; }; // the right edge: Sunbird keeps a panel inside the window
  function popShut() {
    const p = popPanel, n = popNote;
    popPanel = null; popNote = null; popSig = ""; popAtMs = 0;
    try { if (p) p.close(); } catch (_) {}
    try { if (n) n(); } catch (_) {}
  }
  function leftText(ms) {
    const h = Math.floor(ms / 3_600_000);
    return h >= 1 ? t("hour", { n: h }) : t("min", { n: Math.max(1, Math.round(ms / 60_000)) });
  }
  // "Later" for these: the popup leaves them alone until its rules bring it back
  function putAway(list) {
    const now = Date.now();
    for (const q of list) { popPut.add(q.id); if (q.expiresAt && q.expiresAt - now <= pop.expHours * 3_600_000) popPut.add("exp:" + q.id); }
    popLaterAt = now;
    popShut();
  }
  // The popup goes away by itself (as "Later"): after 20 s of Discord being used, or 2 minutes in all
  const POP_SHOW = 20_000, POP_MAX = 120_000;
  let popSeen = 0, popAtMs = 0, popTick = 0;
  function popOld(now) {
    if (!popPanel && !popNote) { popAtMs = 0; return false; }
    if (!popAtMs) { popAtMs = popTick = now; popSeen = 0; }
    if (front()) popSeen += now - popTick;
    popTick = now;
    return popSeen > POP_SHOW || now - popAtMs > POP_MAX;
  }
  function popup() {
    const now = Date.now();
    if (alive && hand) { // a captcha: said also when the popup is off, the round waits for it (✕ hides it, the wait goes on)
      const h = hand;
      if (h.state === "pressed" && !h.hidden) { // the captcha itself is on the screen: this one has said its part
        if (!h.since) h.since = now;
        if (now - h.since > POP_SHOW) { h.hidden = true; popShut(); }
      }
      if (h.hidden) return;
      popDraw("hand" + h.q.id + h.state + h.away, `🧩 ${t("cap", { i: claimAt, n: claimOf })}`, [
        { type: "text", text: t(h.state === "pressed" ? "capPress" : h.away ? "capAway" : "capDo", { q: h.q.name }) + (h.rest ? "\n" + t("capRest") : "") },
        { type: "buttons", buttons: [
          { label: t("page"), primary: true, onPress: openQuests },
          { label: t("skip"), onPress: () => { h.skip = true; } },
          { label: t("stop"), onPress: () => { h.stop = true; } },
        ] },
      ], [], () => { h.hidden = true; });
      return;
    }
    const list = [...known.values()].filter((q) => q.completedAt && !isClaimed(q.id) && !(q.expiresAt && q.expiresAt <= now));
    if (!alive || !barSwap || (!claiming && !list.length)) { popShut(); return; }
    if (claiming) { // a round started here, in Orbek or in its tray: only an open popup follows it
      if (popPanel) popDraw("busy" + claimAt, `🎁 ${t("busy", { i: claimAt, n: claimOf })}`, [{ type: "text", text: list.slice(0, 3).map((q) => q.name).join("\n") }], []);
      return;
    }
    const soon = list.filter((q) => q.expiresAt && q.expiresAt - now <= pop.expHours * 3_600_000).sort((a, b) => a.expiresAt - b.expiresAt);
    if (!popPanel && !popNote) {
      const urgent = pop.exp && soon.some((q) => !popPut.has("exp:" + q.id));
      const enough = list.length >= Math.max(1, pop.min);
      const fresh = pop.new && list.some((q) => !popPut.has(q.id));
      const due = pop.every > 0 && now - popLaterAt >= pop.every * 60_000;
      if (!urgent && !(enough && (fresh || due))) return;
    }
    if (popOld(now)) { putAway(list); return; }
    const orbsSum = list.reduce((a, q) => a + q.rewards.reduce((b, r) => b + (r.orbs || 0), 0), 0);
    const lines = list.slice(0, 3).map((q) => {
      const r = q.rewards[0] || {}, what = r.orbs ? `${r.orbs} Orbs` : r.name || "";
      return what ? `${q.name} · ${what}` : q.name;
    });
    if (list.length > 3) lines.push(t("more", { n: list.length - 3 }));
    const sections = [{ type: "text", text: lines.join("\n") }];
    if (pop.exp && soon.length) sections.push({ type: "text", text: `⏳ ${t("soon", { q: soon[0].name, t: leftText(soon[0].expiresAt - now) })}${soon.length > 1 ? ` (+${soon.length - 1})` : ""}` });
    const later = () => putAway(list);
    sections.push({ type: "buttons", buttons: [
      { label: t(list.length > 1 ? "claim" : "claim1"), primary: true, onPress: () => { if (!autoClick) later(); claimAll(list.map((q) => q.id)).catch((e) => warn("claim:", errText(e))); } },
      { label: t("later"), onPress: later },
    ] });
    popDraw(list.map((q) => q.id).join() + JSON.stringify(sections), `🎁 ${t("wait", { n: list.length })}`, sections, orbsSum ? [{ type: "badge", text: `+${orbsSum} Orbs` }] : [], later);
  }
  function popDraw(sig, title, sections, header, later) {
    sig = title + sig;
    if (sig === popSig) return;
    popSig = sig;
    popLater = later || (() => {});
    try {
      if (popPanel) {
        if (popPanel.update({ title, sections })) { popPanel.setHeader(header); return; }
        popPanel = null;
      }
      if (typeof phoenix.ui.showFloatingPanel !== "function") throw new Error("no floating panels");
      const at = popAt();
      popPanel = phoenix.ui.showFloatingPanel({
        title, sections, header, x: at.x, y: at.y, width: 340, maxHeight: "fit", minimizable: false, closable: true,
        onClose: () => { popPanel = null; popSig = ""; popLater(); },
        onMove: (x, y) => { phoenix.storage.set("popAt", { x, y }); },
      });
    } catch (e) { // an older Sunbird: its notice in the corner, as before
      popPanel = null;
      if (popNote) return;
      warn("no popup on this build:", errText(e));
      try { popNote = phoenix.ui.notify({ title: `Orbek · ${title}`, body: sections[0].text.split("\n")[0], durationMs: 0, onPress: () => { popLater(); openQuests(); } }) || (() => {}); } catch (_) { popNote = () => {}; }
    }
  }
  let popLater = () => {};

  // ---- Discord's quest card above your account ----
  // Discord leaves the card out for a quest whose user_status says it was dismissed there (dismissed_quest_content,
  // bit 1 = the quest bar), also when the quest is done and its reward waits. That bit is set in what Discord reads
  // here, on this computer only: nothing is sent, the Quests page and the account stay as they are. The card Discord
  // picks as an ad (/quests/decision for the account panel, placement 1) gets "nothing to show".
  const QUEST_BAR = 2;
  function dismissBar(v, depth) {
    if (!v || typeof v !== "object" || depth > 4) return false;
    if (Array.isArray(v)) { let any = false; for (const x of v) if (dismissBar(x, depth + 1)) any = true; return any; }
    if (typeof v.dismissed_quest_content === "number" || ("quest_id" in v && "enrolled_at" in v)) {
      if (v.dismissed_quest_content & QUEST_BAR) return false;
      v.dismissed_quest_content |= QUEST_BAR;
      return true;
    }
    let any = false;
    for (const k of ["quests", "quest", "user_status", "quest_user_status"]) if (dismissBar(v[k], depth + 1)) any = true;
    return any;
  }
  // a reply of Discord's quest API for the client: the changed one, or nothing when there is nothing to change
  function hideBar(path, data) {
    if (!barSwap || !data || typeof data !== "object") return undefined;
    if (/^\/quests\/decision\b/.test(path) && /[?&]placement=1(&|$)/.test(path)) {
      let any = false;
      for (const k of ["quest", "creative"]) if (data[k]) { data[k] = null; any = true; }
      return any ? { body: data } : undefined;
    }
    return dismissBar(data, 0) ? { body: data } : undefined;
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
  // Always the same game, also after a break or a restart (Orbek remembers it): Discord counts every new one for Game Variety
  let liveGame = null, liveBusy = false, timeGame = "";
  async function liveTick() {
    if (!liveGame) {
      if (liveBusy) return; // the game list is still coming
      liveBusy = true;
      let pool;
      try { pool = await badgeGames(); } finally { liveBusy = false; }
      if (!badgeGo || !badgeTime || badgeVariety > 0) return;
      const g = catalogue.find((x) => x.id === timeGame) || pool[Math.floor(Math.random() * pool.length)] || catalogue[0], now = Date.now();
      if (!g) throw new Error("no game to show");
      timeGame = g.id;
      liveGame = Object.assign({}, g, { session: uuid(), lastBeat: now, counted: now, since: now });
      await science([launchEvent(g, now), beatEvent(g, liveGame.session, 0, true, false, now)]);
      return;
    }
    const g = liveGame, now = Date.now();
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
    if (cmd && cmd.timeGame) timeGame = String(cmd.timeGame);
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
  let badgeSent = []; // the games in the last report: said again when it did not arrive, or Orbek would ask for more than the goal
  function badgeReport() {
    const r = { state: badgeState, game: liveGame ? liveGame.name : "", gameId: liveGame ? liveGame.id : "", since: liveGame ? liveGame.since : 0, err: badgeErr, newGames: badgeNewGames, timeMs: badgeTimeMs, discord: "" };
    badgeSent = badgeNewGames; badgeNewGames = []; badgeTimeMs = 0;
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

  const started = Date.now();
  let alive = true, lastOk = 0;
  async function tick() {
    if (!lastLoad || Date.now() - lastLoad > refreshMs) loadSoon(); // never waited for
    const body = JSON.stringify({
      v: 1, plugin: PLUGIN_VERSION, client: "phoenix",
      user, quests: [...known.values()], loaded, err: loadErr, orbs,
      runs: [...runs.values()].map((r) => ({ id: r.id, progress: r.progress, progressAt: r.progressAt, note: r.note, since: r.since })),
      queue: [...queue], events: events.splice(0), desktop: true,
      enrollBlockedUntil: enrollBlockedUntil > Date.now() ? enrollBlockedUntil : 0,
      badge: badgeReport(), hand: hand && autoClick ? { id: hand.q.id, name: hand.q.name } : undefined,
      unseen: [...unreadable].filter(([id]) => !known.has(id)).map(([id, name]) => ({ id, name })),
    });
    const raw = await sync(body);
    if (!raw) badgeNewGames = badgeSent.concat(badgeNewGames);
    if (raw) {
      lastOk = Date.now();
      const res = JSON.parse(raw);
      autoAllowed = !!res.auto;
      presses = !!res.hand; frontNow = res.front !== false;
      if (hand && res.hand && res.hand.id === hand.q.id) hand.state = String(res.hand.state || "");
      if (Number(res.refresh) >= 1) refreshMs = Number(res.refresh) * 60_000;
      if (res.pop) pop = { new: res.pop.new !== false, every: Math.max(0, Number(res.pop.every) || 0), min: Math.max(0, Number(res.pop.min) || 0), exp: res.pop.exp !== false, expHours: Math.max(1, Number(res.pop.expHours) || 24) };
      if (res.lang && res.lang !== lang) { lang = String(res.lang); phoenix.storage.set("lang", lang); panelSig = ""; }
      if ((res.questBar !== false) !== barSwap) { barSwap = !barSwap; phoenix.storage.set("questBar", barSwap); } // the card itself follows at Discord's next read of the quests
      maxParallel = Math.max(0, Number(res.parallel == null ? 1 : res.parallel));
      if ((res.autoClick !== false) !== autoClick) { autoClick = !autoClick; phoenix.storage.set("autoClick", autoClick); }
      if (!autoAllowed && (runs.size || queue.length)) stopAll();
      for (const c of res.cmds || []) doCmd(c).catch((e) => warn(c.op, errText(e))); // a slow one must not hold up "Stop"
      badgeStep(res.badges).catch((e) => warn("badges", errText(e)));
    } else if (Date.now() - lastOk > 30_000) {
      if (runs.size || queue.length) stopAll(); // Orbek is gone: nothing is done blind
      if (badgeGo) { badgeGo = false; stopLive(); }
    }
    pump();
    if (lastOk || Date.now() - started > 30_000) popup(); // with Orbek's settings; also when Orbek is not running
  }
  (async () => {
    await sleep(3000); // Phoenix's API answers once the app made a request of its own
    while (alive) {
      try { await tick(); } catch (e) { warn(errText(e)); }
      try { paintPanel(); } catch (_) {} // QuickJS has no setInterval: the panel follows this loop
      await sleep(Date.now() - lastOk > 15_000 ? 8000 : hand ? 400 : runs.size ? 1000 : 2000);
    }
  })();

  // Discord's own quest requests: the list (its Quests page) is taken in as it comes, no extra request; and the
  // replies the quest card is drawn from go on without it (hideBar)
  try {
    phoenix.discord.onResponse({ pathPrefix: "/quests/" }, (res) => {
      try {
        if (res.status < 200 || res.status >= 300) return undefined;
        const data = res.json();
        if (String(res.method).toUpperCase() === "GET" && /^\/quests\/@me(\?|$)/.test(res.path)) {
          noteEnrollBlock(data);
          const list = (data && data.quests) || (Array.isArray(data) ? data : null);
          if (list) {
            for (const q of readAll(list)) { const old = known.get(q.id); if (!old || !runs.has(q.id)) known.set(q.id, q); }
            loaded = true;
          }
        }
        const c = /^\/quests\/(\d+)\/claim-reward(\?|$)/.exec(res.path); // a reward claimed by hand
        if (c && data && !(Array.isArray(data.errors) && data.errors.length)) markClaimed(c[1]);
        else noteClaim(data);
        return hideBar(res.path, data);
      } catch (e) { warn("quests (Discord's):", errText(e)); return undefined; }
    });
  } catch (e) { warn("no response hook on this build:", errText(e)); }
  // progress and claims also come by themselves, without a request
  try {
    const sig = phoenix.gateway && phoenix.gateway.questsUserStatusUpdate;
    if (sig) phoenix.hook(sig, { before: (p) => { try { noteClaim(p); } catch (_) {} return barSwap && dismissBar(p, 0) ? p : undefined; } });
    else warn("no quest events on this build");
  } catch (e) { warn("quest events:", errText(e)); }

  // ---- in Phoenix itself: a button to open Orbek, and while quests run a panel above your account ----
  async function openOrbek() {
    const b = bridge();
    if (!b.key) { try { phoenix.ui.toast(t("off")); } catch (_) {} return; }
    try { await phoenix.fetch(`http://127.0.0.1:${b.port}/api/show`, { method: "POST", headers: { "X-Orbek-Key": b.key } }); }
    catch (_) { try { phoenix.ui.toast(t("off")); } catch (__) {} }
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
        subtitle: [orbsN ? `${orbsN} Orbs` : (q.rewards[0] && q.rewards[0].name) || "", more ? t("more", { n: more }) : ""].filter(Boolean).join("  ·  "),
        progress: { value: q.target ? Math.min(1, r.progress / q.target) : 0, start: timed ? clock(r.progress) : String(r.progress), end: timed ? clock(q.target) : String(q.target) },
        buttons: [{ label: "Orbek", onPress: () => { openOrbek(); } }, { label: t("stop"), onPress: () => { stopAll(); paintPanel(); } }],
      };
      if (panel) panel.update(p); else panel = phoenix.ui.addUserPanel(p);
    } catch (e) { warn("no panel on this build:", errText(e)); panel = null; }
  }

  phoenix.onUnload(() => { alive = false; popShut(); stopAll(); badgeGo = false; stopLive(); try { panel && panel(); } catch (_) {} try { headerBtn && headerBtn(); } catch (_) {} });
  log("Orbek " + PLUGIN_VERSION + " for Phoenix on");
})();
