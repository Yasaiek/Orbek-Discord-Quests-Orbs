/*
 * Orbek by Sówka – wtyczka do Discorda dla programu Orbek
 *
 *  Sam plugin nie ma okna. Łączy Discorda z programem Orbek (osobne okno na tym komputerze):
 *    - co kilka sekund wysyła do Orbka listę zadań Discorda (z nagrodami i postępem),
 *    - odbiera to, co klikniesz w Orbku (zapisz się, wykonaj, zatrzymaj, odbierz) i robi to w Discordzie.
 *  Do Discorda idą te same zapytania, które wysyła sam klient przy zadaniach. Token konta nigdzie nie wychodzi.
 *
 *  Automat (udawanie gry / streamu / filmu) działa tylko, gdy włączysz go w ustawieniach Orbka.
 *  Discord tego zabrania – może odebrać nagrody albo zablokować konto.
 *
 *  Vencord Toolbox (prawy górny róg) → „Otwórz Orbka”.
 */

import definePlugin, { PluginNative } from "@utils/types";
import { filters, find, findStore } from "@webpack";
import { ChannelStore, closeAllModals, FluxDispatcher, GuildChannelStore, NavigationRouter, RestAPI, UserStore } from "@webpack/common";

const Native = VencordNative.pluginHelpers.Orbek as PluginNative<typeof import("./native")>;

const PLUGIN_VERSION = "0.7.6";
const TAG = "[Orbek]";

// ---------- zadania ----------

const VIDEO = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE"];
const TASK_ORDER = ["WATCH_VIDEO", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY", "WATCH_VIDEO_ON_MOBILE"];

interface Reward { type: number; name: string; orbs: number; img: string; vid: string; sku: string; deco?: string; }
interface Quest {
    id: string; name: string; game: string; publisher: string; appId: string;
    task: string; target: number; progress: number; configVersion: number;
    rewards: Reward[]; hero: string; icon: string;
    startsAt: number; expiresAt: number; enrolledAt: number; completedAt: number; claimedAt: number;
    auto: boolean;
    // what the task asks, as Discord describes it (for tasks Orbek cannot do: shown on the card)
    taskTitle: string; taskDesc: string; actApp: string; actName: string; actUrl: string;
}

const CDN = "https://cdn.discordapp.com/";

// a picture's address; "PLACEHOLDER" (which Discord puts in some fields) and other non-files are skipped
function asset(questId: string, ...cands: any[]): string {
    const a = cands.find(x => typeof x === "string" && x && x.toUpperCase() !== "PLACEHOLDER" && !/\.(mp4|webm|mov)(\?|$)/i.test(x));
    if (!a) return "";
    if (/^https?:/.test(a)) return a;
    if (a.startsWith("quests/")) return CDN + a;
    return `${CDN}quests/${questId}/${a}`;
}

// API daje snake_case, pamięć Discorda camelCase – wszystko sprowadzamy do camelCase (klucze typu WATCH_VIDEO zostają)
function camel(v: any): any {
    if (Array.isArray(v)) return v.map(camel);
    if (!v || typeof v !== "object" || v instanceof Date) return v;
    const out: any = {};
    for (const [k, val] of Object.entries(v)) {
        const key = /^[a-z0-9]+(_[a-z0-9]+)+$/.test(k) ? k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()) : k;
        out[key] = camel(val);
    }
    return out;
}

const time = (s: any) => {
    const t = s ? new Date(s).getTime() : 0;
    return isNaN(t) ? 0 : t;
};

function normalize(raw: any): Quest | null {
    const q = camel(raw);
    if (!q?.id || !q.config) return null;
    const c = q.config;
    const tasks = c.taskConfigV2?.tasks ?? c.taskConfig?.tasks ?? {};
    const task = TASK_ORDER.find(t => tasks[t]) ?? Object.keys(tasks)[0] ?? "";
    const us = q.userStatus ?? {};
    let progress = Number(us.progress?.[task]?.value ?? 0);
    if (!progress && c.configVersion === 1) progress = Number(us.streamProgressSeconds ?? 0);
    const target = Number(tasks[task]?.target ?? 0);
    const tk = tasks[task] ?? {};
    const tc = c.taskConfigV2 ?? c.taskConfig ?? {};
    const app = tk.applications?.[0] ?? {};
    return {
        id: q.id,
        name: c.messages?.questName ?? c.messages?.gameTitle ?? "Quest",
        game: c.messages?.gameTitle ?? c.application?.name ?? "",
        publisher: c.messages?.gamePublisher ?? "",
        appId: c.application?.id ?? "",
        task, target, progress,
        configVersion: Number(c.configVersion ?? 2),
        rewards: (c.rewardsConfig?.rewards ?? []).map((r: any) => ({
            type: Number(r.type),
            name: r.messages?.name ?? r.messages?.nameWithArticle ?? "",
            orbs: Number(r.orbQuantity ?? 0),
            img: asset(q.id, r.asset),
            vid: video(q.id, r.assetVideo, r.asset),
            sku: String(r.skuId ?? "")
        })),
        hero: asset(q.id, c.assets?.hero, c.assets?.questBarHero, c.assets?.gameTile, c.assets?.gameTileDark, c.assets?.gameTileLight),
        icon: asset(q.id, c.assets?.gameTile, c.assets?.gameTileDark, c.assets?.gameTileLight, c.assets?.logotype, c.assets?.logotypeDark, c.assets?.logotypeLight)
            || (c.application?.icon && c.application?.id ? `${CDN}app-icons/${c.application.id}/${c.application.icon}.png?size=64` : ""),
        startsAt: time(c.startsAt),
        expiresAt: time(c.expiresAt),
        enrolledAt: time(us.enrolledAt),
        completedAt: time(us.completedAt),
        claimedAt: time(us.claimedAt),
        auto: TASK_ORDER.includes(task) && target > 0,
        taskTitle: String(tk.title ?? tk.messages?.title ?? ""),
        taskDesc: String(tk.description ?? tk.messages?.description ?? ""),
        actApp: String(tc.developerApplicationId ?? app.id ?? ""),
        actName: String(app.name ?? c.application?.name ?? ""),
        actUrl: String(tc.enrollmentUrl ?? "")
    };
}

// a film's address (a cosmetic's preview is often only a film)
function video(questId: string, ...cands: any[]): string {
    const a = cands.find(x => typeof x === "string" && /\.(mp4|webm)(\?|$)/i.test(x));
    if (!a) return "";
    if (/^https?:/.test(a)) return a;
    return a.startsWith("quests/") ? CDN + a : `${CDN}quests/${questId}/${a}`;
}

// Avatar decorations given as a reward: the decoration itself, as the Shop shows it on your avatar.
// The quest names only the product (sku); the product lists its items, and an avatar decoration
// (item type 0) has its picture under avatar-decoration-presets. Each product is asked for once.
const decos = new Map<string, string>(); // sku → decoration picture ("" = the product has none)
let decoBusy = false;
async function fetchDecos() {
    if (decoBusy) return;
    decoBusy = true;
    try {
        for (const q of [...known.values()]) for (const r of q.rewards) {
            if (r.type !== 3 || !r.sku || decos.has(r.sku)) continue;
            let pic = "";
            try {
                const res = await RestAPI.get({ url: `/collectibles-products/${r.sku}` });
                const item = (res?.body?.items ?? []).find((i: any) => i?.type === 0 && typeof i.asset === "string" && i.asset);
                if (item) pic = `${CDN}avatar-decoration-presets/${item.asset}.png?size=240&passthrough=true`;
            } catch (e) { console.info(TAG, "collectible", r.sku, errText(e)); }
            decos.set(r.sku, pic);
            await sleep(400);
        }
    } finally { decoBusy = false; }
}
const withDecos = (q: Quest): Quest => q.rewards.some(r => r.sku && decos.get(r.sku))
    ? { ...q, rewards: q.rewards.map(r => (r.sku && decos.get(r.sku) ? { ...r, deco: decos.get(r.sku) } : r)) }
    : q;

const questsStore = () => {
    try { return findStore("QuestsStore") as any; } catch { return null; }
};

// Quests Discord has (on its list or in its own memory, the one its Quests page shows) that Orbek cannot read:
// sent to Orbek as "unseen", so the panel says so instead of the quest silently missing.
const unreadable = new Map<string, string>(); // quest id → its name, as far as it can be read
function readAll(list: any[]): Quest[] {
    const out: Quest[] = [];
    for (const raw of list) {
        let q: Quest | null = null;
        try { q = normalize(raw); } catch (e) { console.warn(TAG, "quest not readable", raw?.id, e); }
        if (q) { out.push(q); unreadable.delete(q.id); continue; }
        const id = String(raw?.id ?? "");
        if (id && !unreadable.has(id)) console.warn(TAG, "quest not readable", id, Object.keys(raw?.config ?? raw ?? {}));
        if (id) unreadable.set(id, String(raw?.config?.messages?.questName ?? raw?.config?.messages?.quest_name ?? raw?.config?.messages?.gameTitle ?? raw?.config?.messages?.game_title ?? ""));
    }
    return out;
}

function fromStore(): Quest[] {
    const m = questsStore()?.quests;
    const list: any[] = m instanceof Map ? [...m.values()] : m ? Object.values(m) : [];
    return readAll(list);
}

const known = new Map<string, Quest>();
let loaded = false, loadErr = "", orbs: number | null = null, lastLoad = 0;

// Obrazki Orbów z samej strony zadań Discorda: duży kafelek nagrody (kolorowy) i mały znaczek (biały).
// Szukamy ich w tym, co Discord ma na ekranie, gdy otwarta jest strona zadań: od napisu z „Orbs” w górę
// drzewa, najbliższy obrazek (img, video albo tło). Kandydatów zapisujemy też do orbDebug – Orbek trzyma
// ich w data/orb-debug.json, żeby dało się sprawdzić, co Discord pokazuje.
let orbTile = "", orbGlyph = "", orbLook = 0, orbDebug: any[] = [], orbDebugSent = "";
const orbTiles: Record<string, string> = {}; // ilość Orbów → kafelek, jaki Discord przy niej pokazuje
function mediaOf(e: Element): string {
    if (e instanceof HTMLImageElement) return e.currentSrc || e.src;
    if (e instanceof HTMLVideoElement) return e.currentSrc || e.src || e.poster || (e.querySelector("source") as HTMLSourceElement | null)?.src || "";
    const m = /url\(["']?([^"')]+)/.exec(getComputedStyle(e).backgroundImage || "");
    return m ? m[1] : "";
}
// kept for reference, not called (see tick)
function findOrbIcon() {
    if (Date.now() - orbLook < (orbTile ? 15000 : 4000)) return;
    orbLook = Date.now();
    if (!/quest/i.test(location.pathname)) return;
    try {
        const cands = new Map<string, { src: string; w: number; h: number; tag: string; lvl: number; txt: string; }>();
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n = 0;
        for (let t = walk.nextNode(); t && n < 400; t = walk.nextNode()) {
            if (!/\bOrbs?\b/i.test(t.nodeValue ?? "")) continue;
            n++;
            let el: Element | null = t.parentElement;
            for (let lvl = 0; el && lvl < 8; lvl++, el = el.parentElement) {
                const media = [el, ...Array.from(el.querySelectorAll("img,video,[style*='background'],[class*='image'],[class*='Image'],[class*='tile'],[class*='Tile'],[class*='icon'],[class*='Icon']"))];
                for (const m of media.slice(0, 60)) {
                    const src = mediaOf(m);
                    if (!src || src.startsWith("data:") || /\/quests\/\d+\/\d+\.(jpg|jpeg)/i.test(src)) continue;
                    const r = m.getBoundingClientRect();
                    if (r.width < 8) continue;
                    const abs = new URL(src, location.href).href;
                    const old = cands.get(abs);
                    if (!old || old.lvl > lvl) cands.set(abs, { src: abs, w: Math.round(r.width), h: Math.round(r.height), tag: m.tagName.toLowerCase(), lvl, txt: (t.nodeValue ?? "").trim().slice(0, 60) });
                }
            }
        }
        const list = [...cands.values()].sort((x, y) => x.lvl - y.lvl || y.w - x.w);
        orbDebug = list.slice(0, 25);
        const big = list.filter(c => c.w >= 36 && c.w <= 200 && Math.abs(c.w - c.h) <= 12 && !/\/avatars\/|\/icons\/|\/app-icons\//.test(c.src));
        const small = list.filter(c => c.w < 36 && /\/assets\//.test(c.src));
        if (big.length) orbTile = big[0].src;
        for (const c of big) {
            const m = /(\d[\d\s.,]*)\s*Orbs?/i.exec(c.txt);
            const n = m ? Number(m[1].replace(/[^\d]/g, "")) : 0;
            if (n > 0 && c.lvl <= 3 && /\/assets\//.test(c.src) && !orbTiles[n]) orbTiles[n] = c.src;
        }
        if (!orbGlyph && small.length) orbGlyph = small[0].src;
    } catch (e) { console.error(TAG, "orb icon", e); }
}

// one list read at a time; the link with Orbek never waits for it (with many quests at once Discord queues its
// requests, and a sync loop waiting for the list did not even get "Stop all" any more)
let loading: Promise<void> | null = null;
function loadSoon() {
    loading ??= load().finally(() => { loading = null; });
    return loading;
}

async function load() {
    lastLoad = Date.now();
    for (const q of fromStore()) known.set(q.id, q);
    try {
        const res = await RestAPI.get({ url: "/quests/@me" });
        noteEnrollBlock(res?.body);
        const list = res?.body?.quests ?? (Array.isArray(res?.body) ? res.body : null);
        if (list) {
            known.clear();
            for (const q of readAll(list)) known.set(q.id, q);
            loaded = true;
            loadErr = "";
        }
    } catch (e: any) {
        loadErr = e?.body?.message ?? e?.message ?? String(e);
        console.warn(TAG, "lista zadań:", e);
        if (known.size) loaded = true;
    }
    try {
        const res = await RestAPI.get({ url: "/users/@me/virtual-currency/balance" });
        if (typeof res?.body?.balance === "number") orbs = res.body.balance;
    } catch { /* saldo Orbów jest tylko dodatkiem */ }
}

// postęp gier liczy sam Discord – dociągamy go z jego pamięci
function mergeLive() {
    for (const q of fromStore()) {
        const old = known.get(q.id);
        if (!old || q.progress > old.progress || (q.completedAt && !old.completedAt) || (q.claimedAt && !old.claimedAt) || (q.enrolledAt && !old.enrolledAt))
            known.set(q.id, q);
    }
}

// ---------- automat ----------

interface Run { id: string; task: string; progress: number; progressAt: number; note: string; since: number; stop: () => void; ended?: boolean; }
const runs = new Map<string, Run>();
const queue: string[] = [];
let autoAllowed = false, maxParallel = 1; // 0 = bez limitu
const events: any[] = [];
const say = (k: string, q?: Quest, msg = "", code = "", until = 0) => events.push({ k, id: q?.id ?? "", name: q?.name ?? "", msg, code, until });
// An error with a reason Orbek explains in the panel (why it did not work and what to do): rate | rateLong |
// enrollLock | enroll | noBeat | noGame | needApp | noChannel | unsupported | other. "until": when to try again.
const oops = (code: string, msg: string, until = 0) => Object.assign(new Error(msg), { code, until });
const codeOf = (e: any) => e?.code ?? (e?.status === 429 ? "rate" : "other");
let enrollBlockedUntil = 0; // Discord said "no more accepting for a while": not asked again before this
// Discord's quest list says itself until when accepting is locked (too many accepted in a short time): the
// exact time, for Orbek's panel, and no accepting is tried before it (a try would only make it longer)
function noteEnrollBlock(body: any) {
    const raw = body?.quest_enrollment_blocked_until ?? body?.questEnrollmentBlockedUntil;
    if (raw === undefined) return;
    const until = time(raw);
    if (until > Date.now()) enrollBlockedUntil = Math.max(enrollBlockedUntil, until);
    else if (raw === null && enrollBlockedUntil > Date.now()) enrollBlockedUntil = 0; // Discord says: not locked
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const isDesktop = () => typeof (window as any).DiscordNative !== "undefined";
const errText = (e: any) => e?.body?.message ?? e?.message ?? String(e);

// Discord's "You are being rate limited" (429): wait as long as it says and send it again, instead of the
// quest failing (it then waited 3 hours for the automat). A few times, then the error goes on as before.
async function api<T>(send: () => Promise<T>, stopped: () => boolean = () => false): Promise<T> {
    for (let i = 0; ; i++) {
        try {
            return await send();
        } catch (e: any) {
            if (e?.status !== 429 || stopped()) throw e;
            const s = Number(e?.body?.retry_after ?? 0);
            // a long lock (minutes or more) is not waited out here: the quest says so and Orbek tries it later
            if (s > 120 || i >= 6) throw oops(s > 120 ? "rateLong" : "rate", errText(e), Date.now() + Math.max(s, 60) * 1000);
            const until = Date.now() + Math.min(60, s > 0 ? s : 2 ** (i + 1)) * 1000 + 500 + Math.random() * 1500;
            while (Date.now() < until && !stopped()) await sleep(Math.min(500, until - Date.now())); // "Stop" ends the wait
            if (stopped()) throw e;
        }
    }
}

async function enroll(q: Quest): Promise<Quest> {
    if (q.enrolledAt) return q;
    if (Date.now() < enrollBlockedUntil) throw oops("enrollLock", "Discord: accepting quests is locked for a while", enrollBlockedUntil);
    let res: any;
    try {
        res = await api(() => RestAPI.post({ url: `/quests/${q.id}/enroll`, body: { location: 11, is_targeted: false, metadata_raw: null } }));
    } catch (e: any) {
        if (e?.code === "rateLong" || e?.code === "rate") { enrollBlockedUntil = e.until || Date.now() + 600_000; throw oops("enrollLock", errText(e), enrollBlockedUntil); }
        throw e?.code ? e : oops("enroll", errText(e));
    }
    const us = camel(res?.body ?? {});
    const out = { ...q, enrolledAt: time(us.enrolledAt) || Date.now() };
    known.set(q.id, out);
    // Discord's own quest list must learn it too: its game-time counting only looks at quests it knows as
    // accepted (otherwise nothing is counted until you open the Quests page, which reloads that list)
    try { FluxDispatcher.dispatch({ type: "QUESTS_ENROLL_SUCCESS", enrolledQuestUserStatus: us, questId: q.id } as any); } catch { }
    discordReload();
    return out;
}

// Discord's own "reload the quests" – what opening the Quests page does
let questActions: any;
function discordReload() {
    try {
        questActions ??= find(filters.byProps("fetchCurrentQuests"), { isIndirect: true });
        questActions?.fetchCurrentQuests?.();
    } catch (e) { console.warn(TAG, "fetchCurrentQuests:", e); }
}

// ---------- odbieranie nagród po kolei ----------
// Orbek nie odbiera nagród sam (Discord odrzuca odbiór, którego nie kliknął człowiek). Zamiast tego prowadzi:
// otwiera stronę zadań, przewija do pierwszej nagrody do odebrania i ją podświetla, a u góry pokazuje pasek
// „Odbierz 1/5”. Gdy klikniesz „Odbierz nagrodę” i Discord ją wyda, przechodzi do następnej.
let refreshMs = 10 * 60_000; // co ile czytać listę zadań od nowa (Orbek to ustawia)
let claimQueue: string[] = [], claimTotal = 0, claimCur = "", claimFindT: any = null;
let claimAll: string[] = [], claimSkipped = new Set<string>(); // the whole session, for the window
let autoClick = true; // kliknij „Odbierz nagrodę” samo (captchę, jeśli Discord ją pokaże, rozwiązuje człowiek)
let barSwap = true; // Discord's quest bar above the activity: hidden, and Orbek's own popup shows rewards to claim
let fastClose = true; // okno nagrody zamyka się od razu, a na końcu wyskakuje podsumowanie pluginu
const clicked = new Set<string>();
const HL = "orbek-claim-hl";
// a claim that failed (Discord's "Something went wrong / Try again") or got no answer at all is tried again by itself
const CLAIM_TRIES = 4; // tries in a row; then the reward goes to the end of the queue once, then it is skipped
const claimTries = new Map<string, number>();
const claimRequeued = new Set<string>();
const claimHuman = new Set<string>(); // a captcha was not solved: this one waits for your click, no auto retry
let claimRetryT: any = 0, claimWatchT: any = 0;
// a pause between claims: many claims in a row make Discord show a captcha almost every time
const CLAIM_GAP = 5000, CLAIM_JITTER = 3000;
let claimLastAt = 0; // when Orbek last clicked a claim (or its retry)
const claimWait = () => Math.max(900, claimLastAt + CLAIM_GAP + Math.random() * CLAIM_JITTER - Date.now());

function claimCss() {
    if (document.getElementById("orbek-claim-css")) return;
    const st = document.createElement("style");
    st.id = "orbek-claim-css";
    st.textContent = `
.orbek-claim-btn { box-shadow: 0 0 0 3px #fff, 0 0 0 6px #a98bff, 0 0 24px #a98bff !important; }
.orbek-claim-btn:focus-visible { outline: none !important; }
.${HL} { outline: 2px solid #a98bff !important; outline-offset: 3px; border-radius: 12px; box-shadow: 0 0 0 6px rgba(150,120,255,.25), 0 0 40px rgba(150,120,255,.45) !important; animation: orbekPulse 1.6s ease-in-out infinite; }
#orbek-sum { position: fixed; inset: 0; z-index: 100000; display: grid; place-items: center; background: rgba(6,6,12,.62); backdrop-filter: blur(6px); animation: osIn .2s ease; font-family: var(--font-primary, sans-serif); }
#orbek-sum.out { opacity: 0; transition: opacity .18s; }
@keyframes osIn { from { opacity: 0; } }
#orbek-sum .os-card { width: min(520px, 92vw); max-height: 84vh; display: flex; flex-direction: column; border-radius: 20px; padding: 22px 22px 16px; color: #eef0ff; background: linear-gradient(180deg, #1d1b33, #14131f); border: 1px solid rgba(169,139,255,.35); box-shadow: 0 30px 80px -20px rgba(110,80,255,.6); animation: osPop .35s cubic-bezier(.2,.9,.3,1.3); }
@keyframes osPop { from { transform: scale(.9) translateY(10px); opacity: 0; } }
#orbek-sum .os-head { display: flex; gap: 14px; align-items: center; margin-bottom: 14px; }
#orbek-sum .os-burst { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; font-size: 28px; background: linear-gradient(135deg, #6c5cff, #b06bff); box-shadow: 0 10px 26px -8px rgba(140,100,255,.9); }
#orbek-sum h2 { margin: 0; font-size: 20px; font-weight: 800; color: #fff; }
#orbek-sum .os-head p { margin: 3px 0 0; color: #b9b6d8; font-size: 14px; }
#orbek-sum .os-head p b { color: #d8c9ff; }
#orbek-sum .os-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
#orbek-sum .os-chip { padding: 3px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 600; color: #e6e1ff; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.1); }
#orbek-sum .os-chip.orb { color: #fff; background: linear-gradient(135deg, #6c5cff, #b06bff); border-color: transparent; box-shadow: 0 6px 16px -8px rgba(140,100,255,.9); }
#orbek-sum .os-kind { font-style: normal; font-weight: 600; font-size: 11px; margin-left: 6px; padding: 1px 7px; border-radius: 999px; color: #c9c2ff; background: rgba(140,120,255,.16); vertical-align: 1px; }
#orbek-sum .os-list { overflow: auto; display: flex; flex-direction: column; gap: 8px; padding-right: 4px; }
#orbek-sum .os-row { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 14px; background: rgba(255,255,255,.045); border: 1px solid rgba(255,255,255,.07); animation: osRow .35s ease backwards; }
@keyframes osRow { from { opacity: 0; transform: translateY(6px); } }
#orbek-sum .os-img { width: 52px; height: 52px; border-radius: 12px; flex-shrink: 0; display: grid; place-items: center; overflow: hidden; background: rgba(0,0,0,.3); font-size: 24px; }
#orbek-sum .os-img img { width: 100%; height: 100%; object-fit: contain; }
#orbek-sum .os-img video { width: 100%; height: 100%; object-fit: cover; }
#orbek-sum .os-img.deco, #orbek-claim .oc-img.deco { position: relative; overflow: visible; background: none; border-radius: 0; cursor: zoom-in; transition: width .2s, height .2s; }
#orbek-sum .os-img.deco { width: 64px; height: 64px; }
#orbek-sum .os-img.deco.big { width: 150px; height: 150px; cursor: zoom-out; }
.os-img.deco img.av, .oc-img.deco img.av { position: absolute; left: 8.5%; top: 8.5%; width: 83%; height: 83%; border-radius: 50%; object-fit: cover; }
.os-img.deco img.dc, .oc-img.deco img.dc { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; pointer-events: none; }
#orbek-sum .os-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
#orbek-sum .os-txt b { font-size: 15px; color: #fff; }
#orbek-sum .os-txt span { font-size: 12.5px; color: #a9a6c8; }
#orbek-sum .os-note { color: #f0c36a !important; }
#orbek-sum .os-code { display: flex; gap: 8px; align-items: center; margin-top: 6px; }
#orbek-sum .os-code code { flex: 1; min-width: 0; overflow-wrap: anywhere; padding: 7px 10px; border-radius: 9px; background: rgba(0,0,0,.4); border: 1px dashed rgba(169,139,255,.5); font: 700 14px/1.3 Consolas, monospace; color: #e7ddff; letter-spacing: .04em; user-select: all; }
#orbek-sum button { all: unset; cursor: pointer; padding: 7px 14px; border-radius: 10px; font-weight: 700; font-size: 13px; color: #fff; background: rgba(255,255,255,.12); }
#orbek-sum button:hover { background: rgba(255,255,255,.2); }
#orbek-sum .os-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; color: #77749a; font-size: 12px; font-weight: 700; }
#orbek-sum .os-ok { background: linear-gradient(135deg, #5865f2, #a35bff); padding: 9px 22px; }
@keyframes orbekPulse { 50% { box-shadow: 0 0 0 10px rgba(150,120,255,.12), 0 0 60px rgba(150,120,255,.6); } }
.orbek-hidebar { display: none !important; }
#orbek-toast { position: fixed; top: 58px; right: 18px; z-index: 998; display: flex; gap: 12px; width: 330px; padding: 14px 14px 12px; border-radius: 16px; color: #eef0ff; font-family: var(--font-primary, sans-serif); background: linear-gradient(160deg, rgba(36,31,66,.97), rgba(20,19,31,.97)); border: 1px solid rgba(169,139,255,.45); box-shadow: 0 18px 50px -14px rgba(0,0,0,.75), 0 0 40px -14px rgba(140,100,255,.7); animation: otIn .4s cubic-bezier(.2,1.3,.4,1); }
#orbek-toast.out { animation: otOut .2s ease forwards; }
@keyframes otIn { from { transform: translateX(30px) scale(.96); opacity: 0; } } @keyframes otOut { to { transform: translateX(30px); opacity: 0; } }
#orbek-toast .ot-ic { width: 42px; height: 42px; border-radius: 13px; flex-shrink: 0; display: grid; place-items: center; font-size: 22px; background: linear-gradient(135deg, #ffd45c, #ff9f2e); box-shadow: 0 0 0 0 rgba(255,190,60,.6); animation: otPulse 1.8s ease-in-out infinite; }
@keyframes otPulse { 50% { box-shadow: 0 0 0 7px rgba(255,190,60,0); } }
#orbek-toast .ot-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
#orbek-toast .ot-tx > b { font-size: 14.5px; font-weight: 800; color: #fff; } #orbek-toast .ot-tx > span { font-size: 12.5px; color: #b9b6d8; } #orbek-toast .ot-tx > span b { color: #d8c9ff; }
#orbek-toast .ot-tx > span.ot-soon { color: #ffb86b; font-weight: 600; }
#orbek-toast .ot-pics { display: flex; margin: 6px 0 4px; } #orbek-toast .ot-pics i { width: 30px; height: 30px; border-radius: 8px; overflow: hidden; display: grid; place-items: center; margin-left: -6px; background: #24223a; box-shadow: 0 0 0 2px #1b1a2b; font-style: normal; font-size: 15px; } #orbek-toast .ot-pics i:first-child { margin-left: 0; } #orbek-toast .ot-pics img { width: 100%; height: 100%; object-fit: cover; }
#orbek-toast .ot-btns { display: flex; gap: 7px; margin-top: 4px; }
#orbek-toast .ot-btns button { all: unset; cursor: pointer; padding: 7px 12px; border-radius: 10px; font-weight: 700; font-size: 13px; color: #e6e1ff; background: rgba(255,255,255,.08); } #orbek-toast .ot-btns button:hover { background: rgba(255,255,255,.16); }
#orbek-toast .ot-btns .ot-go { color: #fff; background: linear-gradient(135deg, #6c5cff, #b06bff); } #orbek-toast .ot-btns .ot-go:hover { filter: brightness(1.12); }
#orbek-toast .ot-x { all: unset; cursor: pointer; align-self: flex-start; width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; font-size: 12px; color: #8f8ab5; } #orbek-toast .ot-x:hover { background: rgba(255,255,255,.1); color: #fff; }
#orbek-claim { position: fixed; inset: 0; z-index: 999; display: grid; place-items: center; pointer-events: none; background: radial-gradient(ellipse at center, rgba(6,6,14,.45), rgba(6,6,14,.15) 70%); animation: osIn .2s ease; font-family: var(--font-primary, sans-serif); }
#orbek-claim .oc-card { pointer-events: auto; width: min(460px, 92vw); max-height: 78vh; display: flex; flex-direction: column; border-radius: 20px; padding: 20px 20px 14px; color: #eef0ff; background: linear-gradient(180deg, rgba(31,28,56,.97), rgba(20,19,31,.97)); border: 1px solid rgba(169,139,255,.35); box-shadow: 0 30px 80px -20px rgba(0,0,0,.8), 0 0 0 1px rgba(255,255,255,.04) inset, 0 0 60px -20px rgba(140,100,255,.6); animation: osPop .35s cubic-bezier(.2,1.4,.4,1); }
#orbek-claim .oc-head { display: flex; align-items: center; gap: 14px; }
#orbek-claim .oc-ic { width: 52px; height: 52px; border-radius: 15px; flex-shrink: 0; display: grid; place-items: center; overflow: hidden; font-size: 26px; background: linear-gradient(135deg, #6c5cff, #b06bff); box-shadow: 0 10px 26px -8px rgba(140,100,255,.9); }
#orbek-claim .oc-ic img { width: 100%; height: 100%; object-fit: cover; }
#orbek-claim .oc-tt { flex: 1; min-width: 0; } #orbek-claim h2 { margin: 0; font-size: 19px; font-weight: 800; color: #fff; }
#orbek-claim .oc-st { margin: 3px 0 0; color: #b9b6d8; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } #orbek-claim .oc-st b { color: #e3d9ff; }
#orbek-claim .oc-n { font-size: 20px; font-weight: 800; color: #d8c9ff; font-variant-numeric: tabular-nums; }
#orbek-claim .oc-bar { height: 8px; border-radius: 99px; margin: 14px 0 12px; background: rgba(255,255,255,.07); overflow: hidden; }
#orbek-claim .oc-bar i { display: block; height: 100%; width: 0; border-radius: inherit; background: linear-gradient(90deg, #6c5cff, #b06bff, #ff7ad9); background-size: 200% 100%; animation: ocFlow 2s linear infinite; transition: width .5s cubic-bezier(.2,.8,.2,1); }
@keyframes ocFlow { to { background-position: -200% 0; } }
#orbek-claim .oc-list { display: flex; flex-direction: column; gap: 6px; overflow: auto; min-height: 0; padding-right: 2px; }
#orbek-claim .oc-row { display: flex; align-items: center; gap: 11px; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.06); transition: background .3s, border-color .3s, opacity .3s; }
#orbek-claim .oc-row.wait { opacity: .55; } #orbek-claim .oc-row.skip { opacity: .45; }
#orbek-claim .oc-row.now { background: rgba(140,110,255,.14); border-color: rgba(169,139,255,.55); }
#orbek-claim .oc-row.ok { background: rgba(60,200,120,.09); border-color: rgba(60,200,120,.3); }
#orbek-claim .oc-img { width: 36px; height: 36px; border-radius: 9px; flex-shrink: 0; overflow: hidden; display: grid; place-items: center; background: rgba(0,0,0,.25); font-size: 18px; } #orbek-claim .oc-img img { width: 100%; height: 100%; object-fit: cover; }
#orbek-claim .oc-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; } #orbek-claim .oc-tx b { font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } #orbek-claim .oc-tx span { font-size: 12px; color: #a9a6c8; }
#orbek-claim .oc-s { font-style: normal; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 13px; color: #8f8ab5; }
#orbek-claim .oc-row.ok .oc-s { color: #fff; background: #3cc878; }
#orbek-claim .oc-row.now .oc-s { border: 2.5px solid rgba(255,255,255,.2); border-top-color: #b79bff; animation: ocSpin .8s linear infinite; }
@keyframes ocSpin { to { transform: rotate(360deg); } }
#orbek-claim .oc-foot { display: flex; align-items: center; gap: 8px; margin-top: 12px; } #orbek-claim .oc-hint { flex: 1; color: #8f8ab5; font-size: 12px; }
#orbek-later { position: fixed; inset: 0; z-index: 100001; display: grid; place-items: center; background: rgba(6,6,12,.55); backdrop-filter: blur(5px); font-family: var(--font-primary, sans-serif); animation: osIn .2s ease; }
#orbek-later .ol-card { width: min(440px, 92vw); padding: 20px 20px 16px; border-radius: 20px; color: #eef0ff; background: linear-gradient(180deg, #2a1d22, #17141d); border: 1px solid rgba(255,170,80,.45); box-shadow: 0 30px 80px -20px rgba(0,0,0,.8), 0 0 50px -20px rgba(255,150,60,.6); animation: osPop .35s cubic-bezier(.2,1.4,.4,1); }
#orbek-later .ol-head { display: flex; align-items: center; gap: 12px; } #orbek-later .ol-head > div { flex: 1; display: flex; flex-direction: column; gap: 2px; }
#orbek-later .ol-ic { width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 24px; background: linear-gradient(135deg, #ffb347, #ff7a3d); }
#orbek-later .ol-head b { font-size: 17px; color: #fff; } #orbek-later .ol-q { font-size: 13px; color: #ffd6a8; }
#orbek-later p { margin: 12px 0; color: #d8d2e6; font-size: 13.5px; line-height: 1.5; }
#orbek-later .ol-time { display: flex; align-items: baseline; gap: 10px; padding: 10px 14px; border-radius: 14px; background: rgba(255,255,255,.05); } #orbek-later .ol-left { font: 800 28px var(--font-display, sans-serif); color: #ffc46b; font-variant-numeric: tabular-nums; } #orbek-later .ol-time span { color: #b9b2c9; font-size: 13px; }
#orbek-later .ol-acts { display: flex; gap: 8px; justify-content: flex-end; margin-top: 14px; flex-wrap: wrap; }
#orbek-later button { all: unset; cursor: pointer; padding: 8px 14px; border-radius: 10px; font-weight: 700; font-size: 13px; color: #fff; background: rgba(255,255,255,.1); } #orbek-later button:hover { background: rgba(255,255,255,.18); }
#orbek-later .ol-again:not([disabled]) { background: linear-gradient(135deg, #5865f2, #a35bff); } #orbek-later button[disabled] { opacity: .45; cursor: default; }
#orbek-later .ol-x { width: 28px; height: 28px; padding: 0; display: grid; place-items: center; background: none; color: #b9b2c9; }
#orbek-claim .oc-foot .oc-reload { color: #fff; background: linear-gradient(135deg, #5865f2, #a35bff); } #orbek-claim .oc-foot button[hidden] { display: none; }
#orbek-claim .oc-foot button { all: unset; cursor: pointer; padding: 7px 13px; border-radius: 10px; font-weight: 700; font-size: 13px; color: #e6e1ff; background: rgba(255,255,255,.08); } #orbek-claim .oc-foot button:hover { background: rgba(255,255,255,.16); }
#orbek-claim-bar { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 99999; display: flex; align-items: center; gap: 12px; padding: 10px 14px 10px 16px; border-radius: 14px; color: #fff; font: 600 14px/1.3 var(--font-primary, sans-serif); background: linear-gradient(135deg, rgba(88,101,242,.95), rgba(163,91,255,.95)); box-shadow: 0 16px 40px -12px rgba(80,60,200,.8), inset 0 1px 0 rgba(255,255,255,.25); }
#orbek-claim-bar b { font-weight: 800; } #orbek-claim-bar span.n { opacity: .8; font-weight: 600; }
#orbek-claim-bar button { all: unset; cursor: pointer; padding: 6px 11px; border-radius: 9px; background: rgba(255,255,255,.16); font-weight: 700; font-size: 13px; }
#orbek-claim-bar button:hover { background: rgba(255,255,255,.28); }`;
    document.head.appendChild(st);
}

// the claiming window, in the middle of Discord: what is being claimed now, how far along, and every reward of
// this round with its state. It lets clicks through around it and stays under Discord's own windows (a captcha
// is solved there), and at the end it turns into the summary.
function claimBar(text: string | null) {
    let win = document.getElementById("orbek-claim");
    if (text == null) { win?.remove(); return; }
    claimCss();
    if (!win) {
        win = document.createElement("div");
        win.id = "orbek-claim";
        win.innerHTML = `<div class="oc-card"><div class="oc-head"><div class="oc-ic"></div><div class="oc-tt"><h2>Odbieram nagrody</h2><p class="oc-st"></p></div><b class="oc-n"></b></div>
          <div class="oc-bar"><i></i></div><div class="oc-list"></div>
          <div class="oc-foot"><span class="oc-hint"></span><button class="oc-reload" hidden>↻ Odśwież Discorda</button><button class="oc-skip">Pomiń</button><button class="oc-end">Zakończ</button></div></div>`;
        win.querySelector(".oc-skip")!.addEventListener("click", () => claimNext(true));
        win.querySelector(".oc-reload")!.addEventListener("click", () => location.reload()); // what Discord itself asks for (Ctrl+R)
        win.querySelector(".oc-end")!.addEventListener("click", () => claimEnd());
        document.body.appendChild(win);
    }
    const q = known.get(claimCur);
    const done = claimAll.filter(id => known.get(id)?.claimedAt || claimGot.some(g => g.id === id)).length;
    win.querySelector(".oc-ic")!.innerHTML = q ? picHtml(q) : "🎁";
    win.querySelector(".oc-st")!.innerHTML = text;
    win.querySelector(".oc-n")!.textContent = `${done}/${claimTotal || claimAll.length}`;
    (win.querySelector(".oc-bar i") as HTMLElement).style.width = `${Math.round(done / Math.max(1, claimAll.length) * 100)}%`;
    win.querySelector(".oc-hint")!.textContent = autoClick ? "Captcha? Rozwiąż ją w Discordzie – Orbek poczeka." : "Enter albo klik „Odbierz nagrodę” = odbierz";
    win.querySelector(".oc-list")!.innerHTML = claimAll.map(id => {
        const x = known.get(id), got = !!(x?.claimedAt || claimGot.some(g => g.id === id));
        const st = got ? "ok" : id === claimCur ? "now" : claimSkipped.has(id) ? "skip" : "wait";
        const r = x?.rewards ?? [], orbs = r.reduce((a, b) => a + (b.orbs || 0), 0);
        const what = orbs ? `+${orbs} ${plural(orbs, "Orb", "Orby", "Orbów")}` : (r[0]?.name || "Nagroda");
        const cos = r.find(z => z.type === 3);
        return `<div class="oc-row ${st}">${cos && x && (decoOf(cos) || cos.vid) ? rewardPic(x, cos, "oc-img") : `<div class="oc-img">${picHtml(x)}</div>`}
          <div class="oc-tx"><b>${esc(x?.name ?? "")}</b><span>${esc(what)}</span></div>
          <i class="oc-s">${st === "ok" ? "✓" : st === "skip" ? "⤼" : st === "now" ? "" : "•"}</i></div>`;
    }).join("");
    picFallback(win);
}

// a quest's picture, with its other pictures to try when one does not load (see picFallback)
function picHtml(q: Quest | undefined, ...first: string[]): string {
    const srcs = [...first, ...(q?.rewards ?? []).map(r => r.img), q?.icon ?? "", q?.hero ?? ""].filter((v, i, a) => v && a.indexOf(v) === i);
    return srcs.length ? `<img src="${esc(srcs[0])}" data-alt="${esc(srcs.slice(1).join(" "))}" alt="">` : "🎁";
}
// a cosmetic as it looks: an avatar decoration on your own avatar (as the Shop shows it), otherwise its film
const decoOf = (r: Reward) => (r.sku && decos.get(r.sku)) || "";
function myAvatar(): string {
    try { return (UserStore.getCurrentUser() as any)?.getAvatarURL?.(undefined, 128) ?? ""; } catch { return ""; }
}
function rewardPic(q: Quest, r: Reward, cls: string): string {
    const deco = r.type === 3 ? decoOf(r) : "";
    if (deco) return `<div class="${cls} deco" title="Podgląd na Twoim awatarze (kliknij)"><img class="av" src="${esc(myAvatar())}" alt=""><img class="dc" src="${esc(deco)}" alt=""></div>`;
    if (r.type === 3 && r.vid && !r.img) return `<div class="${cls}"><video src="${esc(r.vid)}" autoplay muted loop playsinline></video></div>`;
    return `<div class="${cls}">${picHtml(q, r.img)}</div>`;
}

function picFallback(root: Element) {
    root.querySelectorAll("img[data-alt]").forEach(im => {
        if ((im as any).orbekFb) return;
        (im as any).orbekFb = true;
        im.addEventListener("error", () => {
            const rest = (im.getAttribute("data-alt") ?? "").split(" ").filter(Boolean);
            if (rest.length) { im.setAttribute("data-alt", rest.slice(1).join(" ")); (im as HTMLImageElement).src = rest[0]; }
            else im.replaceWith("🎁");
        });
        const i = im as HTMLImageElement;
        if (i.complete && i.naturalWidth === 0 && i.src) i.dispatchEvent(new Event("error")); // failed before the listener came
    });
}

function unhighlight() {
    document.querySelectorAll("." + HL).forEach(e => e.classList.remove(HL));
    document.querySelectorAll(".orbek-claim-btn").forEach(e => e.classList.remove("orbek-claim-btn"));
}

// okienko „Gratulacje” po odebraniu – zamykamy je, żeby od razu była następna nagroda
// the reward window after a claim: closed at once, without its reveal and fade animations
function rewardDialog() {
    return document.querySelector('[class*="layerContainer"] [role="dialog"], [role="dialog"][aria-modal="true"]');
}
function noAnim(ms: number) {
    let st = document.getElementById("orbek-noanim");
    if (!st) {
        st = document.createElement("style");
        st.id = "orbek-noanim";
        st.textContent = `[class*="layerContainer"] *, [class*="layerContainer"], [class*="backdrop"] { animation: none !important; transition: none !important; }`;
        document.head.append(st);
    }
    clearTimeout((noAnim as any).t);
    (noAnim as any).t = setTimeout(() => st?.remove(), ms);
}
function closeRewardModal() {
    noAnim(1500);
    try { closeAllModals(); } catch (e) { console.warn(TAG, "closeAllModals:", e); }
    const layer = rewardDialog();
    if (!layer) return;
    const close = layer.querySelector('button[aria-label]:not([aria-label=""])') as HTMLButtonElement | null;
    const label = (close?.getAttribute("aria-label") ?? "").toLowerCase();
    if (close && /zamknij|close|schließen|fermer|cerrar|chiudi|fechar|закрыть|закрити|kapat|閉じる|关闭/.test(label)) close.click();
    else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true }));
}

// karta zadania na stronie zadań: obrazek z adresu …/quests/<id>/…, w górę do elementu z przyciskiem
function cardAround(start: Element | null): HTMLElement | null {
    let el: HTMLElement | null = start?.parentElement ?? null;
    for (let i = 0; el && i < 12; i++, el = el.parentElement) {
        const r = el.getBoundingClientRect();
        if (el.querySelector("button") && r.width > 250 && r.height > 180) return el;
    }
    return null;
}
function questCard(id: string): HTMLElement | null {
    for (const m of document.querySelectorAll(`img[src*="/quests/${id}/"], video[src*="/quests/${id}/"], source[src*="/quests/${id}/"], [style*="/quests/${id}/"]`)) {
        const c = cardAround(m);
        if (c) return c;
    }
    // not by its pictures (not loaded yet, or another quest's): by the reward's name, which tells apart
    // two quests of one game (e.g. Orbs and a decoration), then by the quest's name if only one card has it
    const q = known.get(id);
    if (!q) return null;
    const names = [...q.rewards.map(r => r.name).filter(n => n && n.length > 3), q.name];
    for (const name of names) {
        const hits = new Set<HTMLElement>();
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let t = walk.nextNode(); t; t = walk.nextNode()) {
            if (!(t.nodeValue ?? "").includes(name) || (t.parentElement?.closest("#orbek-claim, #orbek-toast, #orbek-sum"))) continue;
            const c = cardAround(t.parentElement);
            if (c) hits.add(c);
        }
        if (hits.size === 1) return [...hits][0];
    }
    return null;
}
const CLAIM_RE = /odbierz|claim|receber|reclamar|récupérer|abholen|riscatta|получ|отрим|al$|受け取|领取/i;
function claimButton(card: HTMLElement | null) {
    return card ? [...card.querySelectorAll("button")].find(b => CLAIM_RE.test(b.textContent ?? "")) as HTMLButtonElement | undefined : undefined;
}
// Discord's "Try again" after a failed claim: in its window or on the quest's card
const RETRY_RE = /spróbuj (ponownie|jeszcze raz)|try again|retry|erneut versuchen|réessayer|riprova|reintenta|tentar novamente|tente novamente|tekrar dene|попробовать снова|повторить|спробувати знову|再試行|もう一度|重试|再试/i;
function retryButton(): HTMLElement | null {
    const scopes = [...document.querySelectorAll('[class*="layerContainer"], [role="dialog"]'), questCard(claimCur)];
    for (const s of scopes) {
        if (!s) continue;
        for (const b of s.querySelectorAll('button, [role="button"]')) {
            if (b.closest("#orbek-claim, #orbek-toast, #orbek-sum")) continue;
            if (RETRY_RE.test(b.textContent ?? "") && (b as HTMLElement).offsetParent && !(b as HTMLButtonElement).disabled) return b as HTMLElement;
        }
    }
    return null;
}
function captchaOpen() {
    return !!document.querySelector('iframe[src*="hcaptcha"], iframe[src*="captcha"], iframe[title*="captcha" i]');
}

function claimShow() {
    clearTimeout(claimFindT);
    unhighlight();
    const q = known.get(claimCur);
    const n = claimTotal - claimQueue.length;
    claimBar(`Teraz: <b>${(q?.name ?? "nagroda").replace(/</g, "&lt;")}</b>`); void n;
    let tries = 0;
    const id0 = claimCur;
    const find = () => {
        if (claimCur !== id0) return;
        const card = questCard(claimCur);
        if (card) {
            if (!card.classList.contains(HL)) {
                unhighlight();
                card.classList.add(HL);
                card.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            // zaznaczenie na przycisku odbioru: Enter albo kliknięcie odbiera (to robisz Ty)
            const btn = claimButton(card);
            if (btn) {
                btn.classList.add("orbek-claim-btn");
                setTimeout(() => btn.focus({ preventScroll: true }), 450);
                if (autoClick && !clicked.has(claimCur)) { // jedno kliknięcie na zadanie; dalej (captcha) – Ty
                    clicked.add(claimCur);
                    const id = claimCur;
                    const wait = claimWait();
                    if (wait > 1500) claimBar(`Teraz: <b>${esc(known.get(id)?.name ?? "nagroda")}</b> · ⏳ odbiór za ${Math.ceil(wait / 1000)} s (przerwa, żeby nie było captchy)`);
                    claimFindT = setTimeout(() => {
                        if (claimCur !== id) return;
                        const b = btn.isConnected ? btn : claimButton(questCard(id));
                        if (!b) { clicked.delete(id); claimShow(); return; } // the card was drawn again: find it once more
                        claimLastAt = Date.now();
                        claimBar(`Teraz: <b>${esc(known.get(id)?.name ?? "nagroda")}</b>`);
                        b.click();
                        claimWatch(id);
                    }, wait);
                }
                return;
            }
            // the card is there, its claim button not yet (it renders a moment later): look again
        }
        // no card or no claim button yet: Discord's quest list may not know the quest is done (a video done
        // through the API): have it reloaded, after 3 s and once more after 12 s
        if (tries === 6 || tries === 24) discordReload();
        if (++tries < 40) { claimFindT = setTimeout(find, 500); return; } // strona zadań jeszcze się ładuje
        // not found in 20 s: to the end of the queue once (the others are not held up), then say so instead
        // of a spinner forever (a claim by hand still moves on, see onClaimed)
        if (!claimRequeued.has(id0) && claimQueue.length > 0) {
            claimBar(`⚠️ Nie widzę <b>${esc(known.get(id0)?.name ?? "tej nagrody")}</b> na stronie zadań – wrócę do niej na końcu`);
            claimFindT = setTimeout(() => {
                if (claimCur !== id0) return;
                claimRequeued.add(id0); clicked.delete(id0); claimQueue.push(id0); claimNext();
            }, 2000);
            return;
        }
        claimBar(`⚠️ Nie widzę <b>${esc(known.get(id0)?.name ?? "tej nagrody")}</b> na stronie zadań – odbierz ją sam w Discordzie albo kliknij „Pomiń”`);
    };
    find();
}

// otwiera stronę zadań Discorda i podświetla to zadanie na kilka sekund
function showQuest(id: string) {
    openQuests();
    claimCss();
    let tries = 0;
    const find = () => {
        const card = questCard(id);
        if (card) {
            card.classList.add(HL);
            card.scrollIntoView({ behavior: "smooth", block: "center" });
            setTimeout(() => card.classList.remove(HL), 6000);
            return;
        }
        if (++tries < 40) setTimeout(find, 500);
    };
    setTimeout(find, 700);
}

function claimNext(skip = false) {
    if (skip && claimCur) { say("claimSkip", known.get(claimCur)); claimSkipped.add(claimCur); }
    clearTimeout(claimRetryT); clearTimeout(claimWatchT); claimRetryT = claimWatchT = 0;
    claimCur = "";
    while (claimQueue.length) {
        const id = claimQueue.shift()!;
        const q = known.get(id);
        if (q && q.completedAt && !q.claimedAt) { claimCur = id; break; }
    }
    if (!claimCur) { claimEnd(true); return; }
    claimShow();
}

function claimEnd(done = false) {
    clearTimeout(claimFindT);
    clearTimeout(claimRetryT); clearTimeout(claimWatchT); claimRetryT = claimWatchT = 0;
    unhighlight();
    if (done && claimTotal) say("claimAllDone");
    claimQueue = []; claimCur = ""; claimTotal = 0; claimAll = [];
    claimBar(null);
    const got = claimGot; claimGot = []; // taken now: the list is emptied right below (it used to empty before the summary read it)
    if (got.length && fastClose) setTimeout(() => rewardSummary(got), 300);
}

// ---------- podsumowanie po odebraniu wszystkich nagród ----------
// własne okienko pluginu: co wpadło (obrazki, nazwy, Orby razem), a przy nagrodach z kodem sam kod z „Kopiuj”
type Got = { id: string; code: string };
let claimGot: Got[] = [];
const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// a code in whatever Discord sent with the claim (it is not always there)
function findCode(v: any, depth = 0): string {
    if (!v || depth > 5) return "";
    if (typeof v === "object") {
        for (const [k, x] of Object.entries(v)) {
            if (/^(code|reward_code|rewardCode|key)$/i.test(k) && typeof x === "string" && x.length >= 4) return x;
            const c = findCode(x, depth + 1);
            if (c) return c;
        }
    }
    return "";
}
async function rewardCode(id: string): Promise<string> {
    try {
        const res = await RestAPI.get({ url: `/quests/${id}/reward-code` });
        return findCode(res?.body);
    } catch { return ""; }
}
function copyText(t: string) {
    try { (window as any).DiscordNative?.clipboard?.copy(t); return; } catch { }
    try { navigator.clipboard.writeText(t); } catch { }
}

// claims made by hand in Discord (not through Orbek's "Claim all"): its window is closed at once, so they are
// gathered for a moment and shown in the same summary
let soloGot: Got[] = [], soloT: any = 0;
const KIND: Record<number, string> = { 1: "Kod", 2: "Przedmiot w grze", 3: "Kosmetyk Discorda", 4: "Orby", 5: "Nitro" };
const plural = (n: number, one: string, few: string, many: string) => n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;

async function rewardSummary(got: Got[]) {
    document.getElementById("orbek-sum")?.remove();
    const items: { q: Quest; r: any; code: string; }[] = [];
    let gotOrbs = 0;
    for (const g of got) {
        const q = known.get(g.id);
        if (!q) continue;
        for (const r of q.rewards.length ? q.rewards : [{ type: 0, name: "", orbs: 0, img: "" }]) {
            let code = "";
            if (r.type === 1) code = g.code || await rewardCode(g.id); // 1 = a code to redeem
            gotOrbs += r.orbs || 0;
            items.push({ q, r, code });
        }
    }
    if (!items.length) return;
    // the Orbs now, after the claim (Discord counts them in a moment: asked once more if they look unchanged)
    let total = -1;
    for (let i = 0; i < 3 && gotOrbs; i++) {
        try { const res = await RestAPI.get({ url: "/users/@me/virtual-currency/balance" }); if (typeof res?.body?.balance === "number") total = res.body.balance; } catch { }
        if (total > (orbs ?? -1)) break;
        await sleep(1200);
    }
    if (total >= 0) orbs = total;
    const kinds: Record<string, number> = {};
    for (const { r } of items) if (!r.orbs) { const k = KIND[r.type] ?? "Nagroda"; kinds[k] = (kinds[k] ?? 0) + 1; }
    const chips = [
        gotOrbs ? `<span class="os-chip orb">+${gotOrbs} ${plural(gotOrbs, "Orb", "Orby", "Orbów")}</span>` : "",
        ...Object.entries(kinds).map(([k, n]) => `<span class="os-chip">${n}× ${esc(k)}</span>`)
    ].join("");
    claimCss();
    const box = document.createElement("div");
    box.id = "orbek-sum";
    const rows = items.map(({ q, r, code }, i) => `
        <div class="os-row" style="animation-delay:${i * 70}ms">
          ${rewardPic(q, r, "os-img")}
          <div class="os-txt">
            <b>${r.orbs ? `+${r.orbs} ${plural(r.orbs, "Orb", "Orby", "Orbów")}` : esc(r.name || "Nagroda")} <i class="os-kind">${esc(KIND[r.type] ?? "Nagroda")}</i></b>
            <span>${esc(q.name)}${r.orbs && r.name && !/orb/i.test(r.name) ? " · " + esc(r.name) : ""}</span>
            ${r.type === 1 ? (code
                ? `<div class="os-code"><code>${esc(code)}</code><button data-code="${esc(code)}">Kopiuj</button></div>`
                : `<span class="os-note">Kod jest w Discordzie przy tym zadaniu (Zadania → nagroda).</span>`) : ""}
          </div>
        </div>`).join("");
    box.innerHTML = `
      <div class="os-card">
        <div class="os-head"><div class="os-burst">🎉</div><div><h2>Odebrano ${got.length} ${got.length === 1 ? "nagrodę" : got.length < 5 ? "nagrody" : "nagród"}</h2>
          <div class="os-chips">${chips}</div>
          ${gotOrbs && total >= 0 ? `<p>Masz teraz <b>${total} ${plural(total, "Orb", "Orby", "Orbów")}</b> (było ${Math.max(0, total - gotOrbs)})</p>` : ""}</div></div>
        <div class="os-list">${rows}</div>
        <div class="os-foot"><span>Orbek</span><button class="os-ok">Super!</button></div>
      </div>`;
    const shut = () => { box.classList.add("out"); setTimeout(() => box.remove(), 180); document.removeEventListener("keydown", key, true); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Enter") { e.stopPropagation(); shut(); } };
    box.addEventListener("click", e => {
        const t = e.target as HTMLElement;
        if (t === box || t.classList.contains("os-ok")) shut();
        const d = t.closest?.(".os-img.deco");
        if (d) d.classList.toggle("big");
        const c = t.getAttribute?.("data-code");
        if (c) { copyText(c); t.textContent = "Skopiowano ✓"; setTimeout(() => { t.textContent = "Kopiuj"; }, 1800); }
    });
    document.addEventListener("keydown", key, true);
    document.body.append(box);
    picFallback(box);
}

// ---------- Orbek's own popup: rewards waiting to be claimed (instead of Discord's quest bar) ----------
// When it shows (Orbek's Settings → "Popup with rewards in Discord"; any rule that is on shows it):
//   new   – a reward came that was not there when the popup was put away ("Later")
//   every – again every so many minutes, also after "Later"
//   min   – new / every only from this many waiting rewards
//   exp   – a reward ends within the reminders' time: shown whatever the count, once per reward
let pop = { new: true, every: 0, min: 0, exp: true, expHours: 24 };
const toastPut = new Set<string>(); // what the popup was put away with: quest ids, and "exp:<id>" for ending ones
let toastLaterAt = 0;
// the popup goes away by itself (as "Later"): after 20 s of Discord being used, or 2 minutes in all
let toastSeen = 0, toastSince = 0, toastTick = 0;
function leftText(ms: number) {
    const h = Math.floor(ms / 3_600_000);
    return h >= 1 ? `${h} h` : `${Math.max(1, Math.round(ms / 60_000))} min`;
}
function claimToast() {
    const old = document.getElementById("orbek-toast");
    const now = Date.now();
    const list = [...known.values()].filter(q => q.completedAt && !q.claimedAt && !(q.expiresAt && q.expiresAt <= now));
    const sig = list.map(q => q.id).sort().join(",");
    if (!barSwap || !list.length || claimTotal || document.getElementById("orbek-sum")) { old?.remove(); return; }
    const soon = list.filter(q => q.expiresAt && q.expiresAt - now <= pop.expHours * 3_600_000).sort((a, b) => a.expiresAt - b.expiresAt);
    if (!old) {
        const urgent = pop.exp && soon.some(q => !toastPut.has("exp:" + q.id));
        const enough = list.length >= Math.max(1, pop.min);
        const fresh = pop.new && list.some(q => !toastPut.has(q.id));
        const due = pop.every > 0 && now - toastLaterAt >= pop.every * 60_000;
        if (!urgent && !(enough && (fresh || due))) return;
    }
    const soonTxt = pop.exp && soon.length ? `⏳ ${esc(soon[0].name)} – przepada za ${leftText(soon[0].expiresAt - now)}${soon.length > 1 ? ` (+${soon.length - 1})` : ""}` : "";
    if (!old) { toastSeen = 0; toastSince = toastTick = now; }
    if (document.hasFocus()) toastSeen += now - toastTick;
    toastTick = now;
    if (old && (toastSeen > 20_000 || now - toastSince > 120_000)) { (old.querySelector(".ot-later") as HTMLElement | null)?.click(); return; }
    if (old && old.dataset.sig === sig + soonTxt) return;
    claimCss();
    const box = old ?? document.createElement("div");
    box.id = "orbek-toast"; box.dataset.sig = sig + soonTxt;
    const orbs = list.reduce((a, q) => a + q.rewards.reduce((b, r) => b + (r.orbs || 0), 0), 0);
    const pics = list.slice(0, 4).map(q => `<i title="${esc(q.name)}">${picHtml(q)}</i>`).join("");
    box.innerHTML = `<div class="ot-ic">🎁</div>
      <div class="ot-tx"><b>${list.length} ${plural(list.length, "nagroda czeka", "nagrody czekają", "nagród czeka")} na odebranie</b>
        <span>${list.slice(0, 2).map(q => esc(q.name)).join(" · ")}${list.length > 2 ? ` i ${list.length - 2} więcej` : ""}${orbs ? ` · <b>+${orbs} ${plural(orbs, "Orb", "Orby", "Orbów")}</b>` : ""}</span>
        ${soonTxt ? `<span class="ot-soon">${soonTxt}</span>` : ""}
        <div class="ot-pics">${pics}</div>
        <div class="ot-btns"><button class="ot-go">Odbierz wszystko</button><button class="ot-later">Później</button></div></div>
      <button class="ot-x" title="Zamknij">✕</button>`;
    const later = () => {
        for (const q of list) toastPut.add(q.id);
        for (const q of soon) toastPut.add("exp:" + q.id);
        toastLaterAt = Date.now();
        box.classList.add("out"); setTimeout(() => box.remove(), 200);
    };
    box.querySelector(".ot-go")!.addEventListener("click", () => { box.remove(); claimStart(list.map(q => q.id)); });
    box.querySelector(".ot-later")!.addEventListener("click", later);
    box.querySelector(".ot-x")!.addEventListener("click", later);
    if (!old) document.body.appendChild(box);
    picFallback(box);
}

function claimStart(ids: string[]) {
    const list = ids.filter(id => { const q = known.get(id); return q && q.completedAt && !q.claimedAt; });
    if (!list.length) { say("claimNone"); return; }
    claimQueue = list; claimTotal = list.length; clicked.clear(); claimAll = [...list]; claimSkipped = new Set();
    claimTries.clear(); claimRequeued.clear(); claimHuman.clear(); claimFailSaid.clear(); claimStale.clear();
    openQuests();
    setTimeout(() => claimNext(), 700);
}

// Discord wydał nagrodę (kliknięciem w Discordzie) – następna
// Discord nie wydał nagrody: błąd po jego stronie → Orbek klika „Spróbuj ponownie” (albo „Odbierz nagrodę”) sam,
// kilka razy z coraz dłuższą przerwą; nierozwiązana captcha → czeka na Ciebie (captchy Orbek nie rusza)
// Discord's own words for a failed claim, wherever its event keeps them (for Orbek's log)
const claimFailSaid = new Set<string>(); // one log line per reward and round, not one per retry
function claimErrText(e: any): string {
    const seen = new Set<any>(), out: string[] = [];
    const walk = (v: any, depth: number) => {
        if (!v || typeof v !== "object" || seen.has(v) || depth > 4) return;
        seen.add(v);
        for (const [k, x] of Object.entries(v)) {
            if (typeof x === "string" && /message|error|reason|code/i.test(k) && x && !out.includes(x)) out.push(x);
            else if (typeof x === "number" && /^(code|status)$/i.test(k)) out.push(`${k} ${x}`);
            else walk(x, depth + 1);
        }
    };
    walk(e, 0);
    return out.slice(0, 3).join(" · ").slice(0, 200) || "?";
}
// Discord's "Reward error – refresh Discord before claiming again" (403, code 10008): its own copy of the quest is
// stale (the quest was done through the API). The quest list is reloaded and the claim tried once more; if that
// fails too, the claiming window offers "Refresh Discord" – what Discord asks for – and moves on.
const claimStale = new Set<string>();
// rewards Discord would not give even after a reload: tried again after a wait (Discord gives no time; 10 minutes)
const CLAIM_WAIT = 10 * 60_000;
const claimLater = new Map<string, number>(); // quest → when to try again
let laterT: any = 0;
function claimLaterShow(id: string) {
    const q = known.get(id), until = Date.now() + CLAIM_WAIT;
    claimLater.set(id, until);
    say("claimLater", q ?? ({ id, name: "" } as Quest), "10 min");
    claimSkipped.add(id); // the claiming window marks it put aside, and goes on with the others
    setTimeout(() => { if (claimCur === id) claimNext(); }, 600);
    claimCss();
    document.getElementById("orbek-later")?.remove();
    const w = document.createElement("div");
    w.id = "orbek-later";
    w.innerHTML = `<div class="ol-card"><div class="ol-head"><span class="ol-ic">⏳</span><div><b>Discord nie przyjmuje teraz odbioru</b><span class="ol-q"></span></div><button class="ol-x" title="Zamknij">✕</button></div>
      <p>Zadanie jest ukończone, ale Discord odmawia wydania nagrody nawet po odświeżeniu listy. Zwykle mija to samo – poczekaj i spróbuj ponownie. Nagroda nie przepadnie, dopóki zadanie się nie skończy.</p>
      <div class="ol-time"><b class="ol-left">10:00</b><span>do ponownej próby</span></div>
      <div class="ol-acts"><button class="ol-reload">↻ Odśwież Discorda</button><button class="ol-again" disabled>Odbierz teraz</button><button class="ol-ok">OK</button></div></div>`;
    (w.querySelector(".ol-q") as HTMLElement).textContent = q?.name ?? "";
    const close = () => { clearInterval(laterT); w.remove(); };
    w.querySelector(".ol-x")!.addEventListener("click", close);
    w.querySelector(".ol-ok")!.addEventListener("click", close);
    w.querySelector(".ol-reload")!.addEventListener("click", () => location.reload());
    w.querySelector(".ol-again")!.addEventListener("click", () => { close(); claimLater.delete(id); claimStale.delete(id); claimStart([id]); });
    document.body.appendChild(w);
    clearInterval(laterT);
    const tickLater = () => {
        const left = Math.max(0, until - Date.now()), m = Math.floor(left / 60000), sec = Math.floor(left / 1000) % 60;
        (w.querySelector(".ol-left") as HTMLElement).textContent = `${m}:${String(sec).padStart(2, "0")}`;
        if (!left) {
            clearInterval(laterT);
            (w.querySelector(".ol-time span") as HTMLElement).textContent = "możesz spróbować ponownie";
            (w.querySelector(".ol-again") as HTMLButtonElement).disabled = false;
        }
    };
    tickLater();
    laterT = setInterval(tickLater, 1000);
}
const isStale = (e: any) => { try { const j = JSON.stringify(e); return /10008|"status":403|status 403/.test(j) || /refresh|odśwież/i.test(j); } catch { return false; } };
function onClaimFail(e: any) {
    const id = String(e?.questId ?? "");
    if (id && !claimFailSaid.has(id)) { claimFailSaid.add(id); say("claimFail", known.get(id) ?? ({ id, name: "" } as Quest), claimErrText(e)); }
    if (!id || id !== claimCur) return;
    const name = esc(known.get(id)?.name ?? "");
    if (isStale(e)) {
        clearTimeout(claimWatchT); clearTimeout(claimRetryT); claimRetryT = 0;
        setTimeout(() => { if (rewardDialog()) closeRewardModal(); }, 400);
        if (!claimStale.has(id)) { // once: Discord's quest list again, then the claim
            claimStale.add(id);
            discordReload();
            claimBar(`🔄 <b>${name}</b> – Discord ma nieaktualne dane, odświeżam listę zadań i próbuję jeszcze raz…`);
            claimRetryT = setTimeout(() => {
                claimRetryT = 0;
                if (claimCur !== id) return;
                clicked.delete(id); claimShow();
            }, 4000);
            return;
        }
        // twice refused: Discord does not take this claim now – a window with a countdown, and the round goes on
        claimLaterShow(id);
        return;
    }
    let captcha = false;
    try { captcha = /captcha/i.test(JSON.stringify(e)); } catch { }
    if (captcha || !autoClick) {
        clearTimeout(claimWatchT);
        if (captcha) claimHuman.add(id);
        claimBar(captcha
            ? `🧩 <b>${name}</b> – captcha nie przeszła. Kliknij „Odbierz nagrodę” sam albo „Pomiń”`
            : `⚠️ <b>${name}</b> – nie wyszło, kliknij „Odbierz nagrodę” sam`);
        return;
    }
    claimRetry(id);
}

// no answer from Discord after the click (no success, no error): not left spinning forever
function claimWatch(id: string) {
    clearTimeout(claimWatchT);
    claimWatchT = setTimeout(() => {
        if (claimCur !== id || known.get(id)?.claimedAt || claimHuman.has(id)) return;
        if (captchaOpen()) { claimBar(`🧩 Captcha – rozwiąż ją w Discordzie, Orbek poczeka`); claimWatch(id); return; }
        claimRetry(id);
    }, 20_000);
}

function claimRetry(id: string) {
    if (id !== claimCur || claimRetryT) return; // one retry at a time (Discord may send the error twice)
    clearTimeout(claimWatchT);
    const name = esc(known.get(id)?.name ?? "");
    const n = (claimTries.get(id) ?? 0) + 1;
    claimTries.set(id, n);
    if (n > CLAIM_TRIES) {
        const again = !claimRequeued.has(id) && claimQueue.length > 0;
        claimBar(again
            ? `⚠️ <b>${name}</b> – Discord dalej daje błąd, wrócę do niej na końcu`
            : `⚠️ <b>${name}</b> – nie dało się odebrać, pomijam (odbierzesz ją później)`);
        claimRetryT = setTimeout(() => {
            claimRetryT = 0;
            if (claimCur !== id) return;
            closeRewardModal();
            if (again) { claimRequeued.add(id); claimTries.set(id, 0); claimQueue.push(id); claimNext(); }
            else claimNext(true);
        }, 2500);
        return;
    }
    const wait = Math.max(claimWait(), 2000 * n); // dłużej z każdą próbą, ale nie szybciej niż przerwa między odbiorami
    claimBar(`🔄 <b>${name}</b> – błąd Discorda, próbuję ponownie za ${Math.ceil(wait / 1000)} s (${n}/${CLAIM_TRIES})`);
    claimRetryT = setTimeout(() => {
        claimRetryT = 0;
        if (claimCur !== id || known.get(id)?.claimedAt) return;
        if (captchaOpen()) { claimBar(`🧩 Captcha – rozwiąż ją w Discordzie, Orbek poczeka`); claimWatch(id); return; }
        claimLastAt = Date.now();
        const again = retryButton();
        if (again) { again.click(); claimBar(`Teraz: <b>${name}</b> · ponowna próba ${n}/${CLAIM_TRIES}`); claimWatch(id); return; }
        // no "Try again" to press: Discord's window shut, and the card's claim button once more
        if (rewardDialog()) closeRewardModal();
        setTimeout(() => {
            if (claimCur !== id) return;
            const b = claimButton(questCard(id));
            if (b) { b.click(); claimBar(`Teraz: <b>${name}</b> · ponowna próba ${n}/${CLAIM_TRIES}`); claimWatch(id); }
            else { clicked.delete(id); claimShow(); } // card not found: look for it, it is clicked when found
        }, 400);
    }, wait);
}

function onClaimed(e: any) {
    const id = String(e?.questId ?? "");
    const q = known.get(id);
    if (id && id === claimCur) { clearTimeout(claimRetryT); clearTimeout(claimWatchT); claimRetryT = claimWatchT = 0; }
    if (id && claimTotal && !claimGot.some(g => g.id === id)) claimGot.push({ id, code: findCode(e) }); // for the summary at the end
    else if (id && !claimTotal && fastClose && !soloGot.some(g => g.id === id)) { // claimed by hand: a summary shortly after
        soloGot.push({ id, code: findCode(e) });
        clearTimeout(soloT); soloT = setTimeout(() => { const got = soloGot; soloGot = []; rewardSummary(got); }, 1500);
    }
    if (q) { known.set(id, { ...q, claimedAt: Date.now() }); say("claimed", q); }
    claimQueue = claimQueue.filter(x => x !== id);
    if (fastClose) { // the reward window: closed as soon as it shows up (looked for every 100 ms for 4 s), then the next reward
        let tries = 0, closed = false;
        const shut = () => {
            if (rewardDialog()) { closeRewardModal(); closed = true; }
            if (++tries < 40 && !(closed && !rewardDialog())) setTimeout(shut, 100);
            else if (id && id === claimCur) setTimeout(() => claimNext(), 150);
        };
        shut();
    } else if (id && id === claimCur) { // Discord's own window stays: the next reward once you close it
        let tries = 0, seen = false;
        const wait = () => {
            const open = !!rewardDialog(); seen ||= open;
            if ((seen && !open) || (!seen && ++tries > 40) || tries > 3000) setTimeout(() => claimNext(), 200);
            else { if (seen) tries++; setTimeout(wait, 100); }
        };
        wait();
    }
    lastLoad = 0;
}

function openQuests() {
    try { NavigationRouter.transitionTo("/quest-home"); } catch (e) { console.error(TAG, e); }
    Native.focusDiscord();
}

function setProgress(run: Run, id: string, p: number) {
    if (p !== run.progress) run.progressAt = Date.now();
    run.progress = p;
    const q = known.get(id);
    if (q && p > q.progress) known.set(id, { ...q, progress: p });
}

// film: postęp kawałkami, nie szybciej niż od zapisu do zadania minęło czasu (+10 s)
async function runVideo(q: Quest, run: Run, stopped: () => boolean) {
    const speed = 7, ahead = 10;
    let done = q.progress, completed = false;
    while (!stopped() && done < q.target) {
        const allowed = Math.floor((Date.now() - q.enrolledAt) / 1000) + ahead;
        const next = done + speed;
        if (allowed - done >= speed) {
            const res = await api(() => RestAPI.post({ url: `/quests/${q.id}/video-progress`, body: { timestamp: Math.min(q.target, next + Math.random()) } }), stopped);
            completed = res?.body?.completed_at != null;
            done = Math.min(q.target, next);
            setProgress(run, q.id, done);
        }
        await sleep(1000);
    }
    if (!stopped() && !completed) await api(() => RestAPI.post({ url: `/quests/${q.id}/video-progress`, body: { timestamp: q.target } }), stopped);
}

// Udawane gry: kilka naraz. Discord widzi je wszystkie jako włączone i sam wysyła heartbeaty dla każdej.
const fakes = new Map<string, any>();
let realGames: any = null, realForPid: any = null;

function setFake(questId: string, fake: any | null) {
    const games = findStore("RunningGameStore") as any;
    const old = fakes.get(questId);
    if (fake) fakes.set(questId, fake); else fakes.delete(questId);
    if (fakes.size && !realGames) {
        realGames = games.getRunningGames;
        realForPid = games.getGameForPID;
        // the games really running stay on the list: Discord must not think a game you play has closed
        // (its overlay and game activity would let go of it)
        const real = realGames, realPid = realForPid;
        games.getRunningGames = () => [...(real.call(games) || []), ...fakes.values()];
        games.getGameForPID = (p: number) => [...fakes.values()].find(f => f.pid === p) ?? realPid.call(games, p);
    }
    const all = [...fakes.values()];
    FluxDispatcher.dispatch({ type: "RUNNING_GAMES_CHANGE", removed: old && !fake ? [old] : [], added: fake ? [fake] : [], games: all } as any);
    if (!fakes.size && realGames) {
        games.getRunningGames = realGames;
        games.getGameForPID = realForPid;
        realGames = realForPid = null;
        FluxDispatcher.dispatch({ type: "RUNNING_GAMES_CHANGE", removed: [], added: [], games: games.getRunningGames() } as any);
    }
}

async function runDesktop(q: Quest, run: Run, stopped: () => boolean, stream: boolean) {
    if (!isDesktop()) throw oops("needApp", "tylko w aplikacji Discord na komputerze");
    const streaming = findStore("ApplicationStreamingStore") as any;
    const res = await api(() => RestAPI.get({ url: `/applications/public?application_ids=${q.appId}` }), stopped);
    const app = res?.body?.[0];
    if (!app) throw oops("noGame", "Discord nie zna tej gry");
    const exe = (app.executables?.find((x: any) => x.os === "win32")?.name ?? `${app.name}.exe`).replace(">", "");
    const name = String(app.name).replace(/[\\/:*?"<>|]/g, "");
    // an odd number: Windows process ids are multiples of 4, so this can never be a real program (a game you play)
    const pid = Math.floor(Math.random() * 15000) * 2 + 1001;
    const fake = {
        cmdLine: `C:\\Program Files\\${name}\\${exe}`, exeName: exe, exePath: `c:/program files/${name.toLowerCase()}/${exe}`,
        hidden: false, isLauncher: false, id: q.appId, name: app.name, pid, pidPath: [pid], processName: app.name, start: Date.now()
    };
    const realStream = streaming?.getStreamerActiveStreamMetadata;
    if (stream) {
        run.note = "run.streamHint";
        streaming.getStreamerActiveStreamMetadata = () => ({ id: q.appId, pid, sourceName: null });
    } else {
        setFake(q.id, fake);
    }
    let done = false, beatAt = Date.now(), nudges = 0;
    const onBeat = (data: any) => {
        const qid = data?.questId ?? data?.userStatus?.questId ?? data?.user_status?.quest_id;
        if (qid && qid !== q.id) return;
        beatAt = Date.now(); nudges = 0;
        const us = camel(data?.userStatus ?? data?.user_status ?? {});
        const p = q.configVersion === 1 ? Number(us.streamProgressSeconds ?? 0) : Number(us.progress?.[q.task]?.value ?? 0);
        if (p) setProgress(run, q.id, p);
        if (p >= q.target || us.completedAt) done = true;
    };
    FluxDispatcher.subscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", onBeat);
    try {
        while (!stopped() && !done) {
            await sleep(1000);
            // Discord counts game time with heartbeats about every minute; none for 75 s means it does not
            // count this quest yet: reload its quest list and show the game to it again
            if (Date.now() - beatAt > 75_000) {
                // still nothing after six nudges (about 7.5 minutes): Discord does not count this game, say so
                // instead of running forever
                if (++nudges > 6) throw oops("noBeat", "Discord nie wysłał żadnego heartbeatu dla tej gry od 7 min");
                beatAt = Date.now();
                discordReload();
                if (!stream) { setFake(q.id, null); await sleep(500); setFake(q.id, { ...fake, start: Date.now() }); }
                console.info(TAG, "no heartbeat yet – nudged Discord", q.name);
            }
            const live = known.get(q.id); // Discord może zaktualizować postęp też we własnej pamięci
            if (live && live.progress > run.progress) setProgress(run, q.id, live.progress);
            if (live?.completedAt || run.progress >= q.target) done = true;
        }
    } finally {
        FluxDispatcher.unsubscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", onBeat);
        if (stream) streaming.getStreamerActiveStreamMetadata = realStream;
        else setFake(q.id, null);
    }
}

// aktywność (gra w Discordzie): heartbeat co 20 s
async function runActivity(q: Quest, run: Run, stopped: () => boolean) {
    const dm = ChannelStore.getSortedPrivateChannels()[0]?.id;
    const vc = (Object.values(GuildChannelStore.getAllGuilds()) as any[]).find(g => g?.VOCAL?.length)?.VOCAL[0]?.channel?.id;
    const channelId = dm ?? vc;
    if (!channelId) throw oops("noChannel", "potrzebny jest jakikolwiek kanał (DM albo głosowy)");
    const key = `call:${channelId}:1`;
    while (!stopped()) {
        const res = await api(() => RestAPI.post({ url: `/quests/${q.id}/heartbeat`, body: { stream_key: key, terminal: false } }), stopped);
        const p = Number(res?.body?.progress?.PLAY_ACTIVITY?.value ?? 0);
        setProgress(run, q.id, p);
        if (p >= q.target) {
            await api(() => RestAPI.post({ url: `/quests/${q.id}/heartbeat`, body: { stream_key: key, terminal: true } }));
            return;
        }
        for (let i = 0; i < 20 && !stopped(); i++) await sleep(1000);
    }
}

// Stopping is at once: the quest leaves the list (and Orbek's panel) right away, while its last request to
// Discord, if one is still out, ends in the background (Discord may hold it while it rate-limits).
const ending = new Set<string>(); // stopped, still winding down: not started again until then
function endRun(run: Run) {
    if (run.ended) return;
    run.ended = true;
    run.stop();
    if (runs.get(run.id) === run) runs.delete(run.id);
    ending.add(run.id);
    say("stop", known.get(run.id) ?? ({ id: run.id, name: "" } as Quest));
}

async function runOne(q0: Quest) {
    let stop = false;
    const run: Run = { id: q0.id, task: q0.task, progress: q0.progress, progressAt: Date.now(), note: "", since: Date.now(), stop: () => { stop = true; } };
    runs.set(q0.id, run);
    say("start", q0);
    try {
        const q = await enroll(q0);
        if (!q0.enrolledAt) await sleep(3000);
        if (VIDEO.includes(q.task)) await runVideo(q, run, () => stop);
        else if (q.task === "PLAY_ON_DESKTOP") await runDesktop(q, run, () => stop, false);
        else if (q.task === "STREAM_ON_DESKTOP") await runDesktop(q, run, () => stop, true);
        else if (q.task === "PLAY_ACTIVITY") await runActivity(q, run, () => stop);
        else throw oops("unsupported", "tego rodzaju zadania plugin nie umie wykonać");
        if (stop) {
            if (!run.ended) say("stop", q);
        } else {
            known.set(q.id, { ...(known.get(q.id) ?? q), progress: q.target, completedAt: Date.now() });
            say("done", q);
            // Discord's own quest list must learn it too: a video is done through the API, so its card on the
            // Quests page still says "Watch video" (no "Claim reward" button) until that list is reloaded
            discordReload();
            setTimeout(loadSoon, 5000); // potwierdź na liście Discorda
        }
    } catch (e: any) {
        if (!stop) console.error(TAG, q0.name, e);
        if (!run.ended) say(stop ? "stop" : "fail", q0, errText(e), stop ? "" : codeOf(e), e?.until ?? 0);
    } finally {
        if (runs.get(q0.id) === run) runs.delete(q0.id);
        if (run.ended) ending.delete(q0.id);
        pump();
    }
}

// uruchamia z kolejki tyle zadań naraz, ile pozwala ustawienie (stream zawsze jeden)
// One start every few seconds: 30 quests started in one second made Discord answer "rate limited" to most of them.
const START_GAP = 3000;
// A cap above the "Quests at once" setting ("all" included): more at once only makes Discord rate-limit everything.
const MAX_RUNS = 10;
const runLimit = () => Math.min(maxParallel > 0 ? maxParallel : MAX_RUNS, MAX_RUNS);
let lastStart = 0, pumpT: any = 0;
function pump() {
    clearTimeout(pumpT); pumpT = 0;
    if (!autoAllowed) return;
    for (let i = 0; i < queue.length;) {
        if (runs.size + ending.size >= runLimit()) return;
        const q = known.get(queue[i]);
        if (!q || q.completedAt || (q.expiresAt && q.expiresAt <= Date.now()) || runs.has(q.id) || ending.has(q.id)) {
            queue.splice(i, 1);
            continue;
        }
        if (q.task === "STREAM_ON_DESKTOP" && [...runs.values()].some(r => r.task === "STREAM_ON_DESKTOP")) {
            i++;
            continue;
        }
        const wait = lastStart + START_GAP - Date.now();
        if (wait > 0) { pumpT = setTimeout(pump, wait); return; }
        lastStart = Date.now();
        queue.splice(i, 1);
        runOne(q);
    }
}

function stopAll() {
    queue.length = 0;
    clearTimeout(pumpT); pumpT = 0;
    for (const r of [...runs.values()]) endRun(r);
}

// ---------- odznaki: Game Variety i Game Time ----------
// The idea and the research are BadgeFarmer's, by rico (aboveproof): https://github.com/aboveproof/BadgeFarmer
// Discord counts these profile badges from the desktop app's analytics events "launch_game" and
// "running_game_heartbeat" (POST /science, with the account's analytics token). This is Orbek's own code for it.
// It runs only while Orbek says "go": the badges switched on in its panel and no quest has anything to do.
// Vencord's NoTrack lets these game events through while its "Allow Badge Tracking" is on (the default).
interface BadgeGame { id: string; name: string; exe: string; }
let badgeGo = false, badgeVariety = 0, badgeTime = false;
const badgeDone = new Set<string>();
let badgeState = "idle", badgeErr = "", badgeNewGames: string[] = [], badgeTimeMs = 0, badgeDiscord = "";
let analyticsToken = "", analyticsAt = 0, sciSeq = Math.floor(Math.random() * 5000);
let catalogue: BadgeGame[] | null = null, catalogueAt = 0;
let varietyBusy = false, varietyNext = 0, badgeHoldUntil = 0, discordBadgesAt = 0;

const uuid = () => (crypto as any).randomUUID ? (crypto as any).randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (c ^ Math.random() * 16 >> c / 4).toString(16));
const clientSession = uuid(), clientLaunch = uuid();
function superProp(k: string): string {
    try {
        const m: any = find(filters.byProps("getSuperProperties"), { isIndirect: true });
        const v = m?.getSuperProperties?.()?.[k];
        if (typeof v === "string" && v) return v;
    } catch { }
    return k === "launch_signature" ? clientLaunch : clientSession;
}
// a binary's fingerprint as the desktop app sends one for a detected game: the same for one account and game
function fingerprint(gameId: string): string {
    let h = 2166136261;
    for (const ch of `${UserStore.getCurrentUser()?.id ?? ""}:${gameId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const b = new Uint8Array(146);
    b[0] = 1; b[1] = 3;
    for (let i = 2; i < b.length; i++) { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; b[i] = h & 255; }
    let s = ""; for (const x of b) s += String.fromCharCode(x);
    return btoa(s);
}

async function analytics(): Promise<string> {
    if (analyticsToken && Date.now() - analyticsAt < 6 * 3600_000) return analyticsToken;
    const res = await RestAPI.get({ url: "/users/@me", query: { with_analytics_token: true } } as any);
    const t = res?.body?.analytics_token;
    if (typeof t !== "string" || !t) throw new Error("Discord nie dał tokenu analityki – włącz w Discordzie: Prywatność → „Używaj danych do personalizacji”");
    analyticsToken = t; analyticsAt = Date.now();
    return t;
}
async function science(events: any[]) {
    const token = await analytics();
    try { await RestAPI.post({ url: "/science", body: { token, events } }); }
    catch (e: any) { if (e?.status === 401 || e?.status === 403) analyticsToken = ""; throw e; }
}
const common = (ts: number) => ({ client_track_timestamp: ts, client_send_timestamp: ts, client_heartbeat_session_id: superProp("client_heartbeat_session_id"), event_sequence_number: ++sciSeq, launch_signature: superProp("launch_signature"), client_app_state: "focused" });
const launchEvent = (g: BadgeGame, ts: number) => ({
    type: "launch_game",
    properties: { ...common(ts), game: g.name, game_id: g.id, verified: true, elevated: false, is_launcher: false, game_platform: "desktop", detection_method: "verified_game", game_detection_enabled: true, executable_path: g.exe, executable_fingerprint: fingerprint(g.id), activity_status_enabled: true }
});
const beatEvent = (g: BadgeGame, session: string, ms: number, initial: boolean, final: boolean, ts: number) => ({
    type: "running_game_heartbeat",
    properties: { ...common(ts), game_id: g.id, game_name: g.name, game_executable: g.exe, game_detection_enabled: true, initial_heartbeat: initial, final_heartbeat: final, game_session_id: session, duration_tracked_ms: Math.max(0, Math.round(ms)) }
});

// Windows games Discord can detect, without the ones it has already seen on this PC or Orbek has reported
async function badgeGames(): Promise<BadgeGame[]> {
    if (!catalogue || Date.now() - catalogueAt > 12 * 3600_000) {
        const res = await RestAPI.get({ url: "/applications/detectable" });
        const list: any[] = Array.isArray(res?.body) ? res.body : [];
        catalogue = list.map(a => ({ id: String(a?.id ?? ""), name: String(a?.name ?? ""), exe: String((a?.executables ?? []).find((x: any) => x?.os === "win32" && x?.name)?.name ?? "").replace(/^>/, "") }))
            .filter(g => g.id && g.name && g.exe);
        catalogueAt = Date.now();
    }
    let seen = new Set<string>();
    try { seen = new Set(((findStore("RunningGameStore") as any)?.getGamesSeen?.(true) ?? []).map((g: any) => String(g?.id ?? ""))); } catch { }
    return catalogue.filter(g => !seen.has(g.id) && !badgeDone.has(g.id));
}

// Game Variety: a batch of games reported as played, each a short session of its own in the past (one request)
async function runVariety(n: number) {
    varietyBusy = true; badgeState = "variety";
    try {
        const pool = await badgeGames();
        const pick: BadgeGame[] = [];
        while (pick.length < n && pool.length) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        if (!pick.length) throw new Error("brak nowych gier do zgłoszenia");
        let cursor = Date.now() - (3 + Math.random() * 5) * 60_000;
        const events: any[] = [];
        for (const g of pick) {
            const dur = (2 + Math.random() * 4) * 60_000, end = cursor, start = end - dur, s = uuid();
            events.push(launchEvent(g, start), beatEvent(g, s, 0, true, false, start), beatEvent(g, s, dur, false, true, end));
            cursor = start - (1 + Math.random() * 2) * 60_000;
        }
        await science(events);
        for (const g of pick) { badgeDone.add(g.id); badgeNewGames.push(g.id); }
        badgeErr = "";
        varietyNext = Date.now() + 8000 + Math.random() * 7000; // the next batch a little later
    } catch (e: any) {
        badgeErr = errText(e); badgeState = "error";
        varietyNext = Date.now() + 10 * 60_000;
    } finally { varietyBusy = false; }
}

// Game Time: one game shown as running (Discord sends its own heartbeats for it and shows "Playing"), and every
// 5 minutes Orbek's own heartbeat when Discord's did not come. Counted in real time only.
let liveGame: (BadgeGame & { session: string; since: number; lastBeat: number; nativeAt: number; sentLaunch: boolean; counted: number; }) | null = null;
const onTrack = (e: any) => {
    if (liveGame && e?.event === "running_game_heartbeat" && String(e?.properties?.game_id ?? "") === liveGame.id) liveGame.nativeAt = Date.now();
};
// Always the same game, also after a break or a restart (Orbek remembers it): Discord counts every new one for Game Variety
let timeGame = "", liveBusy = false;
async function startLive() {
    if (liveBusy) return; // the game list is still coming
    liveBusy = true;
    const pool = await badgeGames().catch(() => [] as BadgeGame[]);
    liveBusy = false;
    if (!badgeGo || !badgeTime || badgeVariety > 0) return;
    const g = catalogue?.find(x => x.id === timeGame) ?? pool[Math.floor(Math.random() * pool.length)] ?? catalogue?.[Math.floor(Math.random() * (catalogue?.length ?? 1))];
    if (!g) throw new Error("brak gry do pokazania");
    timeGame = g.id;
    const pid = Math.floor(Math.random() * 15000) * 2 + 1001, name = g.name.replace(/[\\/:*?"<>|]/g, "");
    setFake("orbek-badge", { cmdLine: `C:\\Program Files\\${name}\\${g.exe}`, exeName: g.exe, exePath: `c:/program files/${name.toLowerCase()}/${g.exe}`, hidden: false, isLauncher: false, id: g.id, name: g.name, pid, pidPath: [pid], processName: g.name, start: Date.now() });
    liveGame = { ...g, session: uuid(), since: Date.now(), lastBeat: Date.now(), nativeAt: 0, sentLaunch: false, counted: Date.now() };
    FluxDispatcher.subscribe("TRACK", onTrack);
}
function stopLive() {
    if (!liveGame) return;
    const g = liveGame; liveGame = null;
    try { FluxDispatcher.unsubscribe("TRACK", onTrack); } catch { }
    setFake("orbek-badge", null);
    if (g.sentLaunch) science([beatEvent(g, g.session, Date.now() - g.lastBeat, false, true, Date.now())]).catch(() => { });
}
async function liveTick() {
    if (!liveGame) { await startLive(); return; }
    const now = Date.now(), g = liveGame;
    badgeTimeMs += now - g.counted; g.counted = now;
    if (now - g.nativeAt > 6 * 60_000 && now - g.lastBeat >= 5 * 60_000) { // no heartbeat of Discord's own: Orbek's
        const events: any[] = [];
        if (!g.sentLaunch) events.push(launchEvent(g, g.since), beatEvent(g, g.session, 0, true, false, g.since));
        events.push(beatEvent(g, g.session, now - g.lastBeat, false, false, now));
        await science(events);
        g.sentLaunch = true; g.lastBeat = now;
    }
}

// Where the account really is, as Discord's "Your badges" window shows it (BadgeDirectoryStore): hours of Game Time,
// games of Game Variety, hours of Streaming. Read now and then while the badges are on; a number not found is -1.
// A short sample of what was read goes to Orbek once (badge-debug.json), to check it against what Discord shows.
let badgeNums = { time: -1, games: -1, stream: -1 }, badgeDebugSent = false, badgeDebug: any = null;
// how Discord shows each badge, in the user's language: its name and label, and every tier (name, threshold,
// pictures, owned) – Orbek's Badges page draws its cards from it. Sent when it changed.
let badgeLook: any = null, badgeLookSent = "";
// a badge is told by its tiers' keys, the same in every language (its name is translated, its id a number)
const TRACKS: [keyof typeof badgeNums, RegExp][] = [
    ["games", /\b(sampler|dabbler|enthusiast|ranger|explorer|adventurer|voyager|maverick|polymath|universalist)\b|variety|unique_game|games_played/i],
    ["time", /\b(casual|recreational|dedicated|committed|serious|devoted|seasoned|ironclad|unshakeable|eternal)\b|game_time|gametime|play_?time/i],
    ["stream", /\b(newcomer|fledgling|breakout|standout|trendsetter|headliner|sensation|visionary|phenomenon)\b|stream|go_live/i]];
const badgeKey = (b: any) => [b?.badge_id, b?.id, b?.current_tier, b?.next_tier, ...(Array.isArray(b?.tiers) ? b.tiers.map((t: any) => t?.key) : [])].filter(Boolean).join(" ");
function firstNumber(text: string): number {
    const m = String(text ?? "").match(/\d[\d\s.,'\u00a0\u202f]*/);
    if (!m) return -1;
    let t = m[0].replace(/[\s'\u00a0\u202f]/g, "").replace(/[.,]$/, "");
    if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, ""); // 1,234 / 1.234: thousands
    else t = t.replace(",", ".");
    const n = Number(t);
    return Number.isFinite(n) ? n : -1;
}
function badgeValue(b: any, tier: any): number {
    for (const o of [b, tier, b?.progress, b?.user_progress, b?.userProgress]) {
        if (!o || typeof o !== "object") continue;
        for (const k of ["progress", "progress_value", "progressValue", "current_value", "currentValue", "current", "value", "count", "amount", "hours"]) {
            const v = o[k];
            if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
            if (typeof v === "string" && /^\d+(\.\d+)?$/.test(v)) return Number(v);
        }
    }
    for (const t of [b?.info_label, b?.infoLabel, b?.progress_label, b?.progressLabel, tier?.info_label, tier?.description, b?.description]) {
        const n = firstNumber(t);
        if (n >= 0) return n;
    }
    return -1;
}
async function readDiscordBadges() {
    discordBadgesAt = Date.now();
    const id = UserStore.getCurrentUser()?.id;
    if (!id) return;
    const items: { b: any; tier: any; }[] = [];
    try {
        const st: any = findStore("BadgeDirectoryStore");
        const seen = new Set<string>();
        const add = (b: any) => {
            if (!b || typeof b !== "object") return;
            const k = String(b.badge_id ?? b.id ?? "");
            if (k && seen.has(k)) return;
            if (k) seen.add(k);
            let tier: any = b.current_tier ?? b.currentTier ?? null;
            try { tier ??= st?.getCurrentTier?.(k, id); } catch { }
            items.push({ b, tier });
        };
        for (const fn of ["getBadges", "getEarnableBadges", "getUnownedBadges", "getAllBadges"]) {
            try { const l = st?.[fn]?.(id); if (Array.isArray(l)) l.forEach(add); } catch { }
        }
        for (const k of ["game_time", "game_variety", "streaming", "evolving_badge_game_time", "evolving_badge_game_variety", "evolving_badge_streaming"]) {
            try { add(st?.getBadgeById?.(k, id)); } catch { }
        }
    } catch { }
    if (!items.length) { // the store is filled once Discord's badge window was opened: the profile's own list then
        try {
            const res = await RestAPI.get({ url: `/users/${id}/profile`, query: { with_mutual_guilds: false } } as any);
            for (const b of res?.body?.badges ?? []) items.push({ b, tier: null });
        } catch { }
    }
    const nums = { time: -1, games: -1, stream: -1 };
    const names: string[] = [];
    const look: any = {};
    for (const { b, tier } of items) {
        const key = badgeKey(b);
        const tr = TRACKS.find(([, re]) => re.test(key));
        if (!tr) continue;
        const v = badgeValue(b, tier);
        if (v >= 0) nums[tr[0]] = Math.max(nums[tr[0]], v);
        if (Array.isArray(b?.tiers) && b.tiers.length) {
            const img = (t: any) => String(t?.complex_icon_static_url ?? t?.simple_icon_url ?? t?.simple_icon_raster_url ?? "");
            look[tr[0]] = {
                name: String(b?.name ?? ""), label: String(b?.info_label ?? b?.infoLabel ?? ""), how: String(b?.leveling_instructions ?? b?.description ?? ""),
                current: String(b?.current_tier ?? (typeof tier === "string" ? tier : tier?.key ?? "")),
                tiers: b.tiers.map((t: any) => ({ key: String(t?.key ?? ""), name: String(t?.name ?? ""), at: Number(t?.requirements?.[0]?.threshold ?? 0), unit: String(t?.requirements?.[0]?.unit ?? ""), img: img(t), raster: String(t?.simple_icon_raster_url ?? ""), owned: !!t?.owned, text: String(t?.milestone_text ?? "") }))
            };
        }
        names.push(String(b?.description ?? b?.name ?? key).slice(0, 80));
    }
    badgeNums = nums;
    if (Object.keys(look).length) badgeLook = look;
    if (names.length) badgeDiscord = names.join(" · ");
    if (!badgeDebugSent && (nums.time >= 0 || nums.games >= 0)) { // once, when the two badges were found
        badgeDebugSent = true;
        try { badgeDebug = JSON.parse(JSON.stringify(items.filter(({ b }) => TRACKS.some(([, re]) => re.test(badgeKey(b)))).slice(0, 6), (_k, v) => typeof v === "string" && v.length > 200 ? v.slice(0, 200) : v)); } catch { }
    }
}

async function badgeStep(cmd: any) {
    const wasGo = badgeGo;
    badgeGo = !!cmd?.go; badgeVariety = Number(cmd?.variety) || 0; badgeTime = !!cmd?.time;
    if (cmd?.timeGame) timeGame = String(cmd.timeGame);
    for (const id of cmd?.done ?? []) badgeDone.add(String(id));
    if (cmd?.on && Date.now() - discordBadgesAt > 15 * 60_000) readDiscordBadges(); // where the account is, also while waiting
    if (!badgeGo) { stopLive(); if (wasGo || badgeState !== "idle") badgeState = badgeState === "error" ? "error" : "wait"; return; }
    if (Date.now() < badgeHoldUntil) return;
    try {
        if (badgeVariety > 0) { // Game Variety first: a minute's work
            stopLive();
            if (!varietyBusy && Date.now() >= varietyNext) runVariety(badgeVariety);
            return;
        }
        if (badgeTime) { badgeState = "time"; await liveTick(); badgeErr = ""; return; }
        stopLive(); badgeState = "idle";
    } catch (e: any) {
        badgeErr = errText(e); badgeState = "error"; stopLive();
        badgeHoldUntil = Date.now() + 10 * 60_000; // tried again in 10 minutes
    }
}
let badgeSent: string[] = []; // the games in the last report: said again when it did not arrive, or Orbek would ask for more than the goal
function badgeReport() {
    const r = { state: badgeState, game: liveGame?.name ?? "", gameId: liveGame?.id ?? "", since: liveGame?.since ?? 0, err: badgeErr, newGames: badgeNewGames, timeMs: badgeTimeMs, discord: badgeDiscord, discordTime: badgeNums.time, discordGames: badgeNums.games, discordStream: badgeNums.stream, debug: badgeDebug ?? undefined };
    badgeSent = badgeNewGames; badgeNewGames = []; badgeTimeMs = 0; badgeDebug = null;
    const lk = badgeLook ? JSON.stringify(badgeLook) : "";
    if (lk && lk !== badgeLookSent) { (r as any).look = badgeLook; badgeLookSent = lk; }
    return r;
}

// Discord's Quests page plays every card's video at once, the ones off screen too, and that is what makes it heavy:
// the videos out of sight are paused and play again when scrolled to (only ones Orbek paused). Orbek's own windows
// are left alone. Checked on each report; leaving the page lets everything go.
let vidObs: IntersectionObserver | null = null;
const vidSeen = new WeakSet<Element>();
function questPageLight() {
    const onPage = /quest/i.test(location.pathname);
    if (!onPage) { if (vidObs) { vidObs.disconnect(); vidObs = null; } return; }
    vidObs ??= new IntersectionObserver(entries => {
        for (const en of entries) {
            const v = en.target as HTMLVideoElement & { orbekPaused?: boolean; };
            if (!en.isIntersecting) { if (!v.paused) { v.pause(); v.orbekPaused = true; } }
            else if (v.orbekPaused) { v.orbekPaused = false; v.play().catch(() => { }); }
        }
    }, { rootMargin: "200px 0px" });
    for (const v of document.querySelectorAll("video")) {
        if (vidSeen.has(v) || v.closest("#orbek-claim, #orbek-sum, #orbek-toast, #orbek-later")) continue;
        vidSeen.add(v);
        vidObs.observe(v);
    }
}

// Discord's quest bar above the activity, hidden while Orbek's popup takes its place: found once every report
// (one lookup), instead of a CSS :has() rule the browser re-checked on every change of the page
function questBarHide(on: boolean) {
    const old = document.querySelector(".orbek-hidebar");
    if (!on) { old?.classList.remove("orbek-hidebar"); return; }
    if (old?.isConnected && old.querySelector('[class*="questProgressWrapper"]')) return;
    old?.classList.remove("orbek-hidebar");
    const w = document.querySelector('[class*="panels"] [class*="questProgressWrapper"]');
    let el = w as HTMLElement | null;
    while (el?.parentElement && !/panels/.test(String(el.parentElement.className))) el = el.parentElement;
    if (el?.parentElement) el.classList.add("orbek-hidebar");
}

// ---------- połączenie z Orbkiem ----------

async function doCmd(c: any) {
    const q = c.id ? known.get(c.id) : undefined;
    switch (c.op) {
        case "refresh":
            await loadSoon();
            break;
        case "enroll":
            if (!q) break;
            try { await enroll(q); say("enrolled", q); } catch (e) { say("enrollFail", q, errText(e)); }
            break;
        case "run":
            if (!autoAllowed) break;
            for (const id of c.ids ?? []) if (!queue.includes(id) && !runs.has(id)) queue.push(id);
            pump();
            break;
        case "stop": {
            const i = queue.indexOf(c.id);
            if (i >= 0) queue.splice(i, 1);
            else { const r = runs.get(c.id); if (r) endRun(r); }
            break;
        }
        case "stopAll":
            stopAll();
            break;
        case "focus": // Discord started again after an update: its window to the front, not left in the tray
            Native.focusDiscord();
            break;
        case "show": // pokaż zadanie w Discordzie (do zrobienia ręcznie)
            if (c.id) showQuest(c.id);
            break;
        case "claim": // jedna nagroda albo wszystkie po kolei
            if (c.ids?.length) claimStart(c.ids);
            else if (q && q.completedAt && !q.claimedAt) claimStart([q.id]);
            else openQuests();
            break;
    }
}

let timer: ReturnType<typeof setTimeout> | undefined;
let alive = false, lastOk = 0;

async function tick() {
    if (!alive) return;
    try {
        if (!lastLoad || Date.now() - lastLoad > refreshMs) void loadSoon(); // never waited for: see loadSoon
        mergeLive();
        // findOrbIcon() is no longer called: Orbek draws its own Orbs picture, and that scan of Discord's Quests page
        // (every "Orbs" text, 8 levels up, sizes measured) made the page lag badly
        fetchDecos();
        const me = UserStore.getCurrentUser();
        const body = JSON.stringify({
            v: 1,
            plugin: PLUGIN_VERSION,
            focus: document.hasFocus(), // you use this Discord now: Orbek picks it when Phoenix runs too
            user: me ? { id: me.id, name: (me as any).globalName ?? me.username, avatar: me.getAvatarURL?.(undefined, 128) ?? "" } : null,
            quests: [...known.values()].map(withDecos),
            loaded, err: loadErr, orbs,
            runs: [...runs.values()].map(r => ({ id: r.id, progress: r.progress, progressAt: r.progressAt, note: r.note, since: r.since })),
            queue: [...queue],
            enrollBlockedUntil: enrollBlockedUntil > Date.now() ? enrollBlockedUntil : 0,
            badge: badgeReport(),
            unseen: [...unreadable].filter(([id]) => !known.has(id)).map(([id, name]) => ({ id, name })),
            events: events.splice(0),
            desktop: isDesktop(),
            orbTile, orbGlyph, orbTiles,
            orbDebug: (() => { const j = JSON.stringify(orbDebug); if (j === orbDebugSent) return undefined; orbDebugSent = j; return orbDebug; })()
        });
        const raw = await Native.sync(body);
        if (!raw) badgeNewGames = badgeSent.concat(badgeNewGames);
        if (raw) {
            lastOk = Date.now();
            const res = JSON.parse(raw);
            autoAllowed = !!res.auto;
            if (Number(res.refresh) >= 1) refreshMs = Number(res.refresh) * 60_000;
            autoClick = res.autoClick !== false;
            fastClose = res.fastClose !== false;
            barSwap = res.questBar !== false;
            if (res.pop) pop = { new: res.pop.new !== false, every: Math.max(0, Number(res.pop.every) || 0), min: Math.max(0, Number(res.pop.min) || 0), exp: res.pop.exp !== false, expHours: Math.max(1, Number(res.pop.expHours) || 24) };
            questBarHide(barSwap);
            questPageLight();
            maxParallel = Math.max(0, Number(res.parallel ?? 1));
            if (!autoAllowed && (runs.size || queue.length)) stopAll();
            // not one after another: a slow one (a list read, an enroll Discord holds back) must not hold up
            // the next, above all "Stop" (stop, stopAll and run do their part at once, before any wait)
            for (const c of res.cmds ?? []) doCmd(c).catch(e => console.warn(TAG, c.op, e));
            badgeStep(res.badges).catch(e => console.warn(TAG, "badges", e));
            claimToast();
        } else if (Date.now() - lastOk > 30_000) {
            if (runs.size || queue.length) stopAll(); // Orbek zniknął – nic nie robimy na ślepo
            if (badgeGo) { badgeGo = false; stopLive(); }
        }
    } catch (e) {
        console.warn(TAG, e);
    }
    pump();
    if (alive) timer = setTimeout(tick, Date.now() - lastOk > 15_000 ? 8000 : runs.size ? 1000 : 2000);
}

export default definePlugin({
    name: "Orbek",
    description: "Łączy Discorda z programem Orbek: zadania (Questy) i Orby w osobnym oknie (by Sówka)",
    authors: [{ name: "Sówka", id: 0n }],
    dependencies: ["VencordToolbox"],

    toolboxActions: {
        "Otwórz Orbka": () => { Native.openOrbek(); }
    },

    // Discord's quest bar in the account panel (above the activity) renders nothing while Orbek's popup
    // stands in for it (the same place Questify patches)
    patches: [{
        find: 'collapsed-with-rewards":"collapsed-without-rewards',
        replacement: {
            match: /(?<=function\(\)\{)(let (\i)=\(0,\i\.\i\)\(\),\i=\(0,\i\.\i\)\(.{0,55}?\);)(?=switch\(\2\.type\)\{case (\i\.\i\.QUEST):)/,
            replace: "$1if($2?.type===$3&&$self.hideBar())return null;"
        }
    }],
    hideBar: () => barSwap,

    start() {
        alive = true;
        claimCss();
        FluxDispatcher.subscribe("QUESTS_CLAIM_REWARD_SUCCESS", onClaimed);
        FluxDispatcher.subscribe("QUESTS_CLAIM_REWARD_FAILURE", onClaimFail);
        timer = setTimeout(tick, 3000);
    },

    stop() {
        alive = false;
        badgeGo = false; stopLive(); // the badge game leaves Discord's list with the plugin
        FluxDispatcher.unsubscribe("QUESTS_CLAIM_REWARD_SUCCESS", onClaimed);
        FluxDispatcher.unsubscribe("QUESTS_CLAIM_REWARD_FAILURE", onClaimFail);
        claimEnd();
        document.getElementById("orbek-toast")?.remove();
        questBarHide(false);
        if (vidObs) { vidObs.disconnect(); vidObs = null; }
        if (timer) clearTimeout(timer);
        stopAll();
    }
});
