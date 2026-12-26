//! Orbek never talks to Discord itself. Everything goes through the "Orbek" plugin inside the Discord app (Vencord, or
//! Sunbird for Discord Phoenix): it sends the quest list here every couple of seconds and takes back what the user
//! clicked. Requests to Discord therefore come from the real Discord client, and the account's token never leaves it.
use crate::{discord, i18n::{self, say, tr}, settings::Settings, setup::Setup, sunbird, update::Upd, usage, util::*, win, VERSION};
use serde::{Deserialize, Serialize};
use std::{collections::{BTreeMap, HashMap, HashSet}, path::{Path, PathBuf}, sync::{Arc, Mutex, MutexGuard}, time::{Duration, Instant}};

/// What Orbek has reported for the badges so far (badges.json), so a run goes on where it was.
#[derive(Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Badges {
    pub games: Vec<String>, // game ids reported as played (Game Variety)
    pub time_ms: i64,       // Game Time reported (ms)
    /// The game Game Time runs with, always the same one: Discord counts every new one for Game Variety.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub time_game: String,
    // where the account was on Discord the last time the plugin could read it (-1: not known)
    pub discord_time: f64,
    pub discord_games: f64,
    pub discord_stream: f64,
    pub discord_at: i64,
    /// How Discord shows the badges in the user's language: names, tiers, their pictures (the plugin's "look").
    #[serde(skip_serializing_if = "J::is_null")]
    pub discord_look: J,
}
impl Default for Badges { fn default() -> Badges { Badges { games: vec![], time_ms: 0, time_game: String::new(), discord_time: -1.0, discord_games: -1.0, discord_stream: -1.0, discord_at: 0, discord_look: J::Null } } }

/// The plugin's part of a report about the badges.
#[derive(Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct BadgeReport {
    pub state: String, // idle | variety | time | wait | error
    pub game: String,  // the game shown as running now (Game Time)
    game_id: String,
    pub err: String,
    new_games: Vec<String>, // reported as played since the last report
    time_ms: i64,           // Game Time reported since the last report
    pub discord: String,    // what Discord says about the badges, when the plugin could read it
    pub since: i64,         // Game Time: since when the game is shown
    // the account's own numbers from Discord's badge window (-1: not found): hours, games, hours streamed
    // (none: the plugin did not say, as older plugins and Phoenix's, which cannot read that window)
    discord_time: Option<f64>,
    discord_games: Option<f64>,
    discord_stream: Option<f64>,
    debug: Option<J>, // a sample of what the plugin read there, once
    look: Option<J>,  // names, tiers and pictures, when they changed
}

/// A quest as the plugin reports it (already in a plain shape).
#[derive(Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Quest {
    pub id: String,
    pub name: String,
    pub game: String,
    pub publisher: String,
    pub task: String,
    pub target: f64,
    pub progress: f64,
    pub rewards: Vec<Reward>,
    pub hero: String,
    pub icon: String, // the game's tile
    pub starts_at: i64,
    pub expires_at: i64,
    pub enrolled_at: i64,
    pub completed_at: i64,
    pub claimed_at: i64,
    pub auto: bool, // the plugin knows how to do this kind of task
    // what the task asks, as Discord describes it (shown for tasks Orbek cannot do)
    pub task_title: String,
    pub task_desc: String,
    pub act_name: String,
    pub act_url: String,
}
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Reward {
    #[serde(rename = "type")]
    pub kind: i64,
    pub name: String,
    pub orbs: f64,
    pub img: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub vid: String, // a film of the reward (cosmetics often have only that)
    #[serde(skip_serializing_if = "String::is_empty")]
    pub sku: String, // the Shop product of a cosmetic
    #[serde(skip_serializing_if = "String::is_empty")]
    pub deco: String, // an avatar decoration's own picture, shown on the user's avatar
}
impl Quest {
    pub fn orbs(&self) -> f64 { self.rewards.iter().filter(|r| r.kind == 4).map(|r| r.orbs).sum() }
    pub fn cosmetic(&self) -> bool { self.rewards.iter().any(|r| r.kind == 3) }
    pub fn open(&self, now: i64) -> bool { self.completed_at == 0 && (self.expires_at == 0 || now < self.expires_at) && (self.starts_at == 0 || now >= self.starts_at) }
    /// Done, and its reward still waits in Discord.
    pub fn to_claim(&self, now: i64) -> bool { self.completed_at > 0 && self.claimed_at == 0 && (self.expires_at == 0 || self.expires_at > now) }
    pub fn end(&self) -> i64 { if self.expires_at == 0 { i64::MAX } else { self.expires_at } }
    /// Done by the Discord app on the computer itself.
    pub fn desktop(&self) -> bool { matches!(self.task.as_str(), "PLAY_ON_DESKTOP" | "STREAM_ON_DESKTOP") }
}

/// One report of the plugin.
#[derive(Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Sync {
    pub user: Option<User>,
    pub quests: Vec<Quest>,
    pub loaded: bool, // the plugin has read the list at least once
    pub err: String,
    pub orbs: Option<f64>,
    pub runs: Vec<Run>,
    pub queue: Vec<String>,
    events: Vec<Event>,
    pub desktop: bool,  // the Discord app (not a browser): games can be done
    pub plugin: String, // the plugin's version
    pub client: String, // "phoenix" for the Phoenix plugin (Sunbird); "" for the Vencord one
    pub hand: crate::hand::Ask, // the reward whose "Claim reward" should be pressed in Phoenix, until it is claimed
    focus: bool,        // the Discord window has the focus now (the Vencord plugin says it)
    orb_tile: String,   // Discord's Orbs pictures (from Discord's own page), when the plugin saw them
    orb_glyph: String,
    orb_tiles: BTreeMap<String, String>, // Orbs amount → the tile Discord shows with it
    claim_debug: Option<J>, // how Discord claims (learnt from a claim by hand) and the last try
    orb_debug: Option<J>,   // what the plugin saw around "Orbs" on Discord's page
    badge: Option<BadgeReport>,
    pub unseen: Vec<Unseen>, // quests Discord has that the plugin could not read
    #[serde(rename = "enrollBlockedUntil")]
    pub enroll_lock: i64, // Discord locked accepting quests until then (ms), 0: not
}
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Unseen { id: String, name: String }
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct User { id: String, pub name: String, avatar: String }
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Run {
    pub id: String,
    pub progress: f64,
    pub progress_at: i64, // when the progress last changed (the panel counts on from there)
    note: String,
    pub since: i64,
}
/// Something the plugin did, for the log.
#[derive(Clone, Default, Deserialize)]
#[serde(default)]
struct Event { k: String, id: String, name: String, msg: String, /// fail: why (see Problem)
    code: String, /// fail: try again from then (ms), when Discord said
    until: i64 }
/// Why a quest did not work the last time, shown on its card and at the top of the Quests page with what to do; until:
/// when Orbek tries it again by itself.
#[derive(Clone, Serialize)]
pub struct Problem { code: String, msg: String, at: i64, until: i64 }
/// Something the user asked for, waiting to be picked up by the plugin.
/// op: refresh | enroll | run | stop | stopAll | claim | show | focus
#[derive(Clone, Default, Serialize)]
pub struct Cmd {
    pub op: &'static str,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub id: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub ids: Vec<String>,
}
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Game { pub name: String, /// when a quest of it was last seen
    last: i64, #[serde(skip_serializing_if = "String::is_empty")] icon: String }
/// A reminder for the panel, which plays a sound for a new one.
#[derive(Clone, Default, Serialize)]
pub struct Alert { at: i64, text: String }

pub struct Seen { pub s: Sync, at: Stamp, /// when it last said its window has the focus
    focus: Option<Stamp> }

/// Everything that changes, behind one lock.
pub struct State {
    pub set: Settings,
    pub last: Sync,
    pub last_at: Option<Stamp>, // last report of the plugin
    /// The plugin version just installed; until Discord comes back with it, the old one's version is not shown as
    /// "needs an update" (that made the panel offer the update a second time).
    plug_wait: String,
    plug_wait_at: Option<Stamp>,
    pub phoenix: bool, // Discord runs as Phoenix (no Vencord there: only the Phoenix plugin, through Sunbird)
    pub sunbird: sunbird::Found,
    pub sunbird_busy: bool, // the Phoenix plugin is being put into Sunbird
    cmds: Vec<Cmd>,
    // Two Discords may report at once (the regular one with Vencord and Phoenix). Orbek works with one of them, "active"
    // (key: Sync::client); the other only gets its events written to the log. See pick_client.
    pub clients: HashMap<String, Seen>,
    pub active: String,
    want: String,              // the client that should become active ...
    want_since: Option<Stamp>, // ... since when (a switch waits a few seconds, so it does not flap)
    fails: HashMap<String, i64>, // quest → not handed out by the automat before this time (ms)
    pub problems: HashMap<String, Problem>,
    unseen_log: HashSet<String>, // unreadable quests already written to the log
    pub badges: Badges,
    pub badge: BadgeReport, // the plugin's last word on the badges
    pub badge_idle: bool,   // no quest has anything to do: the badges may go
    badge_logged: String,   // the Game Time game last written to the log
    auto_sent: HashMap<String, Instant>, // quests handed to the plugin by "do them by themselves"
    pub upd: Upd,
    pub closing: bool, // quitting: open windows close themselves
    games: BTreeMap<String, Game>, // games seen in quests, to choose from in the settings (key: name in small letters + name)
    games_saved: Option<Instant>,
    warned: Option<BTreeMap<String, i64>>, // quests already reminded of
    pub alert: Alert,
    pub rpc_state: &'static str, // Discord activity: off | noid | idle | nodiscord | badid | refused | ok
    pub rpc_err: String,         // what went wrong the last time, for the settings
    pub win_gen: i64,
    pub mini_gen: i64, // the small window's generation: a new one (or the panel opening) closes the older
}
pub struct Engine {
    pub dir: PathBuf,
    st: Mutex<State>,
    pub log: Logger,
    pub setup: Setup,
    pub quit: Quit,
    pub key: String,
    pub port: u16,
}

const HOLD: i64 = 3 * 3600 * 1000;

impl Engine {
    pub fn new(dir: &Path, key: String, port: u16, win_gen: i64) -> Arc<Engine> {
        let set = Settings::load(&dir.join("settings.json"));
        i18n::apply(&set.lang);
        let games: Vec<Game> = read_json(&dir.join("games.json")).unwrap_or_default();
        let games = games.into_iter().map(|mut g| { g.icon = real_asset(&g.icon); (game_key(&g.name), g) }).collect();
        let st = State {
            set, badges: read_json(&dir.join("badges.json")).unwrap_or_default(), games, win_gen, last: Default::default(), last_at: None, plug_wait: String::new(), plug_wait_at: None, phoenix: false, sunbird: Default::default(),
            sunbird_busy: false, cmds: vec![], clients: Default::default(), active: String::new(), want: String::new(), want_since: None, fails: Default::default(), problems: Default::default(), unseen_log: Default::default(), badge: Default::default(),
            badge_idle: false, badge_logged: String::new(), auto_sent: Default::default(), upd: Default::default(), closing: false, games_saved: None, warned: None, alert: Default::default(), rpc_state: "", rpc_err: String::new(), mini_gen: 0,
        };
        Arc::new(Engine { dir: dir.into(), st: Mutex::new(st), log: Logger::new(dir), setup: Setup::default(), quit: Quit::default(), key, port })
    }
    pub fn lock(&self) -> MutexGuard<'_, State> { lock(&self.st) }
    pub fn save_settings(&self, st: &State) { let _ = write_json(&self.dir.join("settings.json"), &st.set); }
    fn save_badges(&self, st: &State) { let _ = write_json(&self.dir.join("badges.json"), &st.badges); }
    pub fn push(&self, c: Cmd) { self.lock().cmds.push(c) }

    /// Takes a report of the plugin and returns what it should do.
    pub fn on_sync(&self, mut s: Sync) -> J {
        let mut guard = self.lock();
        let st = &mut *guard;
        let was_connected = st.connected();
        let focus = if s.focus { Some(Stamp::now()) } else { st.clients.get(&s.client).and_then(|c| c.focus) };
        let events = std::mem::take(&mut s.events);
        let badge = s.badge.take();
        for q in &mut s.quests { (q.icon, q.hero) = (real_asset(&q.icon), real_asset(&q.hero)) } // Discord may name a picture "PLACEHOLDER": that is no picture at all
        st.clients.insert(s.client.clone(), Seen { s: s.clone(), at: Stamp::now(), focus });
        if !st.plug_wait.is_empty() && s.client.is_empty() && !newer(&st.plug_wait, &s.plugin) {
            st.plug_wait.clear(); // the regular Discord runs the installed plugin now
            // Discord started again after the update, often into the tray (its own "start minimized"): its window to the
            // front, as it was before the restart
            st.cmds.push(Cmd { op: "focus", ..Default::default() });
        }
        let w = st.pick_client();
        if w == st.active { st.want = w } else if !st.fresh(&st.active) { self.switch_client(st, w) } else if w != st.want { (st.want, st.want_since) = (w, Some(Stamp::now())) } else if !fresh(st.want_since, 4) { self.switch_client(st, w) }
        if s.client != st.active { // the other Discord: its log lines only, nothing to do for it
            self.note_events(st, events);
            self.note_badge(st, badge, false);
            let mut r = st.reply(vec![]);
            r["badges"] = json!({"go": false});
            return r;
        }
        if !was_connected { self.log.ok(say("L.connected", &[&s.user.as_ref().map_or("", |u| &u.name)])) }
        st.last_at = Some(Stamp::now());
        for (v, name) in [(&s.claim_debug, "claim-debug.json"), (&s.orb_debug, "orb-debug.json")] { self.keep_debug(v, name) }
        let mut save = false;
        for (n, u) in &s.orb_tiles { if u.starts_with("https://") && st.set.orb_tiles.get(n) != Some(u) { st.set.orb_tiles.insert(n.clone(), u.clone()); save = true } }
        for (got, have) in [(&s.orb_tile, &mut st.set.orb_tile), (&s.orb_glyph, &mut st.set.orb_glyph)] { if got.starts_with("https://") && got != have { *have = got.clone(); save = true } }
        if save { self.save_settings(st) }
        self.note_games(st, &s.quests);
        self.note_events(st, events);
        for u in &s.unseen { if st.unseen_log.insert(u.id.clone()) { self.log.warn(say("L.unseen", &[if u.name.is_empty() { &u.id } else { &u.name }])) } }
        st.last = s;
        let queued = self.auto_queue(st);
        // quests first: the badges go only while no quest runs, waits or was just handed out
        st.badge_idle = st.last.runs.is_empty() && st.last.queue.is_empty() && st.cmds.is_empty() && !queued;
        self.note_badge(st, badge, true);
        let cmds = std::mem::take(&mut st.cmds);
        st.reply(cmds)
    }
    fn keep_debug(&self, v: &Option<J>, name: &str) {
        if let Some(v) = v.as_ref().filter(|v| v.to_string().len() > 2) { let _ = std::fs::write(self.dir.join(name), v.to_string()); }
    }
    /// Orbek works with another Discord from now on.
    fn switch_client(&self, st: &mut State, to: String) {
        let from = std::mem::replace(&mut st.active, to.clone());
        st.want = to.clone();
        if let Some(c) = st.clients.get(&to) { (st.last, st.last_at) = (c.s.clone(), Some(c.at)) }
        if st.fresh(&from) { self.log.info(tr(if to == "phoenix" { "L.usePhoenix" } else { "L.useVencord" })) } // both are on: say which one Orbek uses now
    }
    fn note_events(&self, st: &mut State, evs: Vec<Event>) {
        let log = &self.log;
        for ev in evs {
            let (n, m): (&dyn std::fmt::Display, &dyn std::fmt::Display) = (&ev.name, &ev.msg);
            match ev.k.as_str() {
                "start" => { st.problems.remove(&ev.id); log.info(say("L.runStart", &[n])) }
                "done" => { st.problems.remove(&ev.id); log.ok(say("L.done", &[n])) }
                "fail" => {
                    // Discord said when: tried again then (a little after), not in 3 hours
                    let hold = if ev.until > 0 { ev.until + 30_000 } else { now_ms() + HOLD };
                    st.fails.insert(ev.id.clone(), hold);
                    // the reason in words, and what to do, not only Discord's message
                    log.warn(if ev.code.is_empty() || ev.code == "other" { say("L.runFail", &[n, m]) } else { say("L.runFailWhy", &[n, &tr(&format!("pb.{}", ev.code)), &tr(&format!("pbFix.{}", ev.code))]) });
                    st.problems.insert(ev.id, Problem { code: ev.code, msg: ev.msg, at: now_ms(), until: hold });
                }
                "stop" => { st.fails.insert(ev.id.clone(), now_ms() + HOLD); log.info(say("L.runStopped", &[n])) } // stopped by hand: "do them by themselves" must not restart it at once
                "enrolled" => log.ok(say("L.enrolled", &[n])),
                "enrollFail" => log.warn(say("L.enrollFail", &[n, m])),
                "claimed" => log.ok(say("L.claimed", &[n])),
                "claimSkip" => log.info(say("L.claimSkipped", &[n])),
                "claimAllDone" => log.ok(tr("L.claimAllDone")),
                "claimNone" => log.info(tr("L.claimNothing")),
                "claimHand" => log.info(say("L.claimHand", &[n])),
                "claimFail" => log.warn(say("L.claimFail", &[n, m])),
                "claimLater" => log.warn(say("L.claimLater", &[n, m])),
                _ => {}
            }
        }
    }
    /// "Stop all" – what runs and waits now is not handed out again by the automat for a while.
    pub fn stop_all(&self) {
        let st = &mut *self.lock();
        let hold = now_ms() + HOLD;
        for s in st.clients.values().map(|c| &c.s).chain([&st.last]) { for id in s.runs.iter().map(|r| &r.id).chain(&s.queue) { st.fails.insert(id.clone(), hold); } }
        st.last.runs.clear(); // the panel shows them stopped at once; the plugin confirms in a second
        st.last.queue.clear();
        st.cmds.push(Cmd { op: "stopAll", ..Default::default() });
    }
    /// With "do open quests by themselves" on, hands the plugin every quest it can do.
    fn auto_queue(&self, st: &mut State) -> bool {
        let (set, last) = (&st.set, &st.last);
        // the setting, but never more than 10 at once ("all" included): more only makes Discord rate-limit everything (the plugins keep the same cap)
        let max = if (1..=10).contains(&set.parallel) { set.parallel as usize } else { 10 };
        if !set.auto_mode || !set.auto_all || !last.queue.is_empty() || !st.cmds.is_empty() || !last.loaded || last.runs.len() >= max { return false }
        // also what the other Discord still does
        let running: HashSet<&String> = st.clients.iter().filter(|(k, _)| **k == st.active || st.fresh(k)).flat_map(|(_, c)| &c.s.runs).chain(&last.runs).map(|r| &r.id).collect();
        let now = now_ms();
        let mut qs: Vec<&Quest> = last.quests.iter().filter(|q| {
            q.open(now) && q.auto && !running.contains(&q.id) && (!q.desktop() || last.desktop)
                && !(q.enrolled_at == 0 && last.enroll_lock > now) // accepting is locked: not tried (it only makes the lock longer)
                && !st.auto_sent.get(&q.id).is_some_and(|t| t.elapsed() < Duration::from_secs(120)) && !st.fails.get(&q.id).is_some_and(|t| now < *t) && set.wants(q)
        }).collect();
        if qs.is_empty() { return false }
        qs.sort_by_key(|q| q.end());
        let ids: Vec<String> = qs.iter().map(|q| q.id.clone()).collect();
        for id in &ids { st.auto_sent.insert(id.clone(), Instant::now()); }
        self.log.info(say("L.autoQueued", &[&ids.len()]));
        st.cmds.push(Cmd { op: "run", ids, ..Default::default() });
        true
    }
    /// Takes the plugin's report about the badges: new games and time into the ledger, the state for the panel, the log when
    /// something changed.
    fn note_badge(&self, st: &mut State, b: Option<BadgeReport>, active: bool) {
        let Some(mut b) = b else { return };
        let l = &mut st.badges;
        let mut have: HashSet<String> = l.games.iter().cloned().collect();
        let new: Vec<String> = std::mem::take(&mut b.new_games).into_iter().filter(|id| !id.is_empty() && have.insert(id.clone())).collect();
        let mut changed = !new.is_empty() || b.time_ms > 0;
        if !new.is_empty() {
            let n = new.len();
            l.games.extend(new);
            self.log.ok(say("L.badgeGames", &[&n, &l.games.len()]));
        }
        l.time_ms += b.time_ms.max(0);
        if active && !b.game_id.is_empty() && b.game_id != l.time_game { l.time_game = b.game_id.clone(); changed = true }
        for (got, have) in [(b.discord_time, &mut l.discord_time), (b.discord_games, &mut l.discord_games), (b.discord_stream, &mut l.discord_stream)] {
            if let Some(g) = got.filter(|g| *g >= 0.0 && g != have) { *have = g; l.discord_at = now_ms(); changed = true } // a number read now (a miss keeps the last one)
        }
        if let Some(look) = b.look.take().filter(|v| v.to_string().len() > 2 && *v != l.discord_look) { l.discord_look = look; changed = true }
        self.keep_debug(&b.debug.take(), "badge-debug.json");
        if changed { self.save_badges(st) }
        if !active { return } // the other Discord: its reported games and time count, its state does not (it only waits)
        if !b.err.is_empty() && b.err != st.badge.err { self.log.warn(say("L.badgeErr", &[&b.err])) }
        if b.state == "time" && !b.game.is_empty() && b.game != st.badge_logged { // once per game, not on every report
            st.badge_logged = b.game.clone();
            self.log.info(say("L.badgeTime", &[&b.game]));
        }
        if b.discord.is_empty() { b.discord = std::mem::take(&mut st.badge.discord) }
        st.badge = b;
    }
    /// The Badges page's "Start over": Orbek forgets what it reported (Discord does not).
    pub fn badge_reset(&self) {
        let st = &mut *self.lock();
        (st.badges.games, st.badges.time_ms) = (vec![], 0);
        self.save_badges(st);
    }
    /// Remembers the games of the quests in the list.
    fn note_games(&self, st: &mut State, qs: &[Quest]) {
        let mut changed = false;
        for q in qs {
            let name = q.game.trim();
            if name.is_empty() { continue }
            let g = st.games.entry(game_key(name)).or_insert_with(|| { changed = true; Game { name: name.into(), ..Default::default() } });
            g.last = now_ms();
            if !q.icon.is_empty() && g.icon != q.icon { g.icon = q.icon.clone(); changed = true }
        }
        if changed || !st.games_saved.is_some_and(|t| t.elapsed() < Duration::from_secs(3600)) {
            st.games_saved = Some(Instant::now());
            let _ = write_json(&self.dir.join("games.json"), &st.games.values().collect::<Vec<_>>());
        }
    }

    // ---- loops
    /// Starts everything that works by itself in the background.
    pub fn run(self: &Arc<Self>) {
        self.log.info(say("L.started", &[&VERSION]));
        self.write_bridge();
        let on = |f: fn(&Arc<Engine>)| { let e = self.clone(); spawn(move || f(&e)) };
        on(|e| e.update_loop());
        on(|e| usage::watch(&e.quit));
        on(discord::watch);
        on(|e| e.stats_loop());
        on(|e| while !e.quit.wait(Duration::from_secs(60)) { e.check_expiry() });
        on(|e| e.phoenix_loop());
        on(|e| while !e.quit.wait(Duration::from_secs(30)) { e.write_bridge() });
    }
    /// Rewards about to be lost: a quest is done but not claimed, and it ends within expiry_hours. Orbek then shows a Windows
    /// notification (with its sound), plays a sound in the open panel and writes it in the log – once per quest.
    pub fn check_expiry(&self) {
        let text = {
            let st = &mut *self.lock();
            if !st.set.expiry_warn || !st.connected() { return }
            let file = self.dir.join("warned.json");
            let warned = st.warned.get_or_insert_with(|| read_json(&file).unwrap_or_default());
            let now = now_ms();
            let mut notes = vec![];
            for q in &st.last.quests {
                let left = q.expires_at - now;
                if q.completed_at == 0 || q.claimed_at > 0 || q.expires_at == 0 || warned.contains_key(&q.id) || left <= 0 || left > st.set.expiry_hours.max(1) * 3_600_000 { continue }
                warned.insert(q.id.clone(), now);
                let when = if left < 3_600_000 { say("exp.mins", &[&(left / 60_000)]) } else { say("exp.hours", &[&(left / 3_600_000)]) };
                notes.push(say("exp.one", &[&q.name, &when]));
                self.log.warn(say("L.expiring", &[&q.name, &when]));
            }
            warned.retain(|_, at| now - *at <= 40 * 24 * 3_600_000); // forget quests that are gone
            if notes.is_empty() { return }
            let _ = write_json(&file, warned);
            let text = if notes.len() > 1 { say("exp.many", &[&notes.len()]) } else { notes.remove(0) };
            st.alert = Alert { at: now, text: text.clone() };
            text
        };
        win::notify(&tr("exp.title"), &text);
    }
    /// Anonymous statistics for the website: how many people have the program running and how much of the PC it takes on
    /// average. Every 15 minutes: a random installation number (made here, tied to nothing), the version and the average CPU
    /// and RAM since the last time. Switched off in the settings, nothing is sent.
    fn stats_loop(&self) {
        let p = self.dir.join("stats-id");
        let id = std::fs::read_to_string(&p).ok().map(|s| s.trim().to_string()).filter(|s| s.len() == 32).unwrap_or_else(|| { let id = rand_hex(32); let _ = std::fs::write(&p, &id); id });
        let mut wait = 2;
        while !self.quit.wait(Duration::from_secs(wait * 60)) {
            wait = 15;
            let (cpu, ram, pct) = usage::average();
            if !self.lock().set.stats { continue }
            let body = json!({"app": "orbek", "cpu": cpu, "id": id, "ram": ram, "ramPct": pct, "v": VERSION}).to_string();
            let _ = crate::net::ask("POST", &format!("{STATS}/ping"), &[("Content-Type", "application/json")], Some(body.as_bytes()), Duration::from_secs(15));
        }
    }
    /// Looks every 10 s whether Discord runs as Phoenix (the panel then says what to do), and keeps the bridge in Orbek's
    /// Phoenix plugin storage current. Plugin updates: by themselves while Phoenix is not running, asked in the panel while
    /// it is (together with Vencord's when both need one).
    fn phoenix_loop(&self) {
        loop {
            let on = win::phoenix_running();
            let sb = sunbird::find();
            let auto = {
                let st = &mut *self.lock();
                if on && !st.phoenix { if sb.installed.is_empty() { self.log.warn(tr("L.phoenix")) } else { self.log.info(tr("L.phoenixSunbird")) } }
                // Phoenix not running: an older Phoenix plugin is brought up to date at once, without asking – Sunbird loads it
                // at Phoenix's next start, nothing has to restart
                let auto = !on && !st.sunbird_busy && !matches!(sb.installed.as_str(), "" | "?") && newer(&sb.latest, &sb.installed);
                (st.phoenix, st.sunbird) = (on, sb);
                st.sunbird_busy |= auto;
                auto
            };
            if auto {
                if let Err(e) = sunbird::install(self) { self.log.warn(say("L.sunbirdFail", &[&e])) }
                self.lock().sunbird_busy = false;
            }
            sunbird::tick(self);
            if self.quit.wait(Duration::from_secs(10)) { return }
        }
    }
    /// Tells the plugin where to find this program.
    fn write_bridge(&self) {
        let Some(p) = bridge_path() else { return };
        let dir = p.parent().unwrap_or(Path::new(""));
        let _ = std::fs::create_dir_all(dir);
        let exe = exe().to_string_lossy().into_owned();
        write_changed(&p, json!({"exe": exe, "key": self.key, "pid": std::process::id(), "port": self.port, "version": VERSION}).to_string().as_bytes());
        write_changed(&dir.join("where.json"), json!({"exe": exe}).to_string().as_bytes()); // stays after the program ends: the plugin's "Open Orbek" starts it from there
    }
    /// A plugin version was just put into Vencord and Discord is starting again.
    pub fn plugin_installed(&self) {
        let st = &mut *self.lock();
        (st.plug_wait, st.plug_wait_at) = (crate::setup::plugin_version().into(), Some(Stamp::now()));
        st.last_at = None; // Discord is closed: the old plugin's last report no longer counts
    }

    // ---- the end
    /// The user closes the program. Its windows go too: an open panel sees "closing" within a second and closes itself, and
    /// whatever is still running of what Orbek started is ended.
    pub fn quit_app(&self) {
        if std::mem::replace(&mut self.lock().closing, true) { return }
        nap_ms(1500);
        usage::close_windows();
        self.leave();
    }
    /// Ends the program itself (its windows stay: after an update the new copy takes them over).
    pub fn leave(&self) {
        let _ = std::fs::remove_file(self.dir.join("instance.json"));
        self.quit.set();
        if let Some(p) = bridge_path() { if read_value(&p).is_some_and(|b| b["pid"] == std::process::id()) { let _ = std::fs::remove_file(p); } }
        win::remove_tray();
        nap_ms(300); // the answer to the panel goes out, Discord's activity is cleared
        std::process::exit(0)
    }
    /// Starts this program again (updated, or after the data folder was changed); the new copy takes over the port and key, so
    /// an open panel carries on. This copy ends a moment later.
    pub fn restart(self: &Arc<Self>, arg: &str) -> std::io::Result<()> {
        let gen = self.lock().win_gen;
        std::process::Command::new(exe()).args(["--tray", arg]).env("ORBEK_FROM", VERSION).env("ORBEK_KEY", &self.key).env("ORBEK_GEN", gen.to_string()).env("ORBEK_PORT", self.port.to_string()).spawn()?;
        let e = self.clone();
        spawn(move || { nap_ms(300); e.leave() });
        Ok(())
    }
}
pub const STATS: &str = "https://orbek-stats.yasaiiek.workers.dev";

impl State {
    /// The plugin reported recently.
    pub fn connected(&self) -> bool { fresh(self.last_at, 12) }
    pub fn fresh(&self, client: &str) -> bool { self.clients.get(client).is_some_and(|c| fresh(Some(c.at), 12)) }
    /// Which Discord Orbek should work with. One reporting: that one. Both: the regular one while its window has the focus (you
    /// use it), otherwise Phoenix (started on purpose, through Sunbird).
    fn pick_client(&self) -> String {
        match (self.fresh(""), self.fresh("phoenix")) {
            (true, true) => if fresh(self.clients[""].focus, 5) { "" } else { "phoenix" }.into(),
            (false, true) => "phoenix".into(),
            (true, false) => String::new(),
            _ => self.active.clone(),
        }
    }
    /// The version of the Vencord plugin reporting now ("" when no Vencord Discord does).
    pub fn vencord_plugin(&self) -> &str { if self.fresh("") { &self.clients[""].s.plugin } else { "" } }
    /// The plugin version Orbek just installed while Discord is still starting with it.
    pub fn plug_waiting(&self) -> &str { if fresh(self.plug_wait_at, 180) { &self.plug_wait } else { "" } }
    /// Installed a while ago, but Discord still runs the old plugin (not restarted, or it loads Vencord from somewhere else).
    pub fn plug_stuck(&self) -> bool { let vp = self.vencord_plugin(); !self.plug_wait.is_empty() && !fresh(self.plug_wait_at, 180) && !vp.is_empty() && newer(&self.plug_wait, vp) }
    pub fn open_quests(&self) -> usize { let now = now_ms(); self.last.quests.iter().filter(|q| q.open(now)).count() }
    pub fn games(&self) -> Vec<&Game> { self.games.values().collect() }
    /// Tried again by hand: the old reason goes until there is a new one.
    pub fn forgive(&mut self, ids: &[String]) { for id in ids { self.fails.remove(id); self.problems.remove(id); } }

    fn reply(&self, cmds: Vec<Cmd>) -> J {
        let s = &self.set;
        json!({"badges": self.badge_reply(), "cmds": cmds, "auto": s.auto_mode, "parallel": s.parallel, "autoClick": s.click_self, "fastClose": s.fast_close, "questBar": s.quest_bar,
            "pop": {"new": s.pop_new, "every": s.pop_minutes(), "min": s.pop_min, "exp": s.pop_exp, "expHours": s.expiry_hours.max(1)}, "refresh": s.refresh_min, "lang": i18n::current()})
    }
    /// What the plugin may do for the badges now. Nothing unless they are on and no quest has anything to do; Game Variety
    /// until badge_games games, Game Time until badge_hours hours.
    fn badge_reply(&self) -> J {
        let (s, l) = (&self.set, &self.badges);
        let on = s.badges_on && self.badge_idle && self.connected();
        let mut r = json!({"go": on, "on": s.badges_on});
        if !on { return r }
        // the goal counts what the account already has on Discord too (what Orbek added may already be in it: then Orbek stops
        // a little early, never late)
        let left = s.badge_games - (l.games.len() as f64 + l.discord_games.max(0.0)) as i64;
        if s.badge_variety && left > 0 {
            r["variety"] = json!(left.min(20)); // a batch at a time; the next once Orbek has it
            r["done"] = json!(l.games);         // not reported twice
        }
        if s.badge_time && l.time_ms as f64 / 3_600_000.0 + l.discord_time.max(0.0) < s.badge_hours as f64 {
            r["time"] = json!(true);
            r["timeGame"] = json!(if l.time_game.is_empty() { l.games.first() } else { Some(&l.time_game) }); // one already counted, when there is one
        }
        r
    }
}
fn game_key(name: &str) -> String { format!("{}\0{name}", name.to_lowercase()) }
/// A fixed place the plugin knows (%APPDATA%\Orbek\bridge.json).
fn bridge_path() -> Option<PathBuf> { let p = env("ORBEK_BRIDGE"); if p.is_empty() { roaming().map(|d| d.join("Orbek").join("bridge.json")) } else { Some(p.into()) } }
/// A picture's address, or "" when it is not a real picture (Discord fills some quests' picture fields with the word
/// "PLACEHOLDER", and the address built from it shows a question mark).
pub fn real_asset(u: &str) -> String { if u.starts_with("https://") && !u.to_uppercase().ends_with("/PLACEHOLDER") { u.into() } else { String::new() } }
