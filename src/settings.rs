//! The settings (settings.json) and what the automat may do by itself: kinds of reward, kinds of task, which games.
use crate::{engine::Quest, util::*};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, path::Path};

pub const KINDS: [&str; 5] = ["orbs", "cosmetic", "ingame", "code", "other"];
pub const TASKS: [&str; 4] = ["video", "play", "activity", "stream"];

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub lang: String,             // "" = the system's
    pub auto_mode: bool,          // the user allowed doing quests automatically
    pub auto_all: bool,           // ...and open quests are done without asking
    pub auto_kinds: Vec<String>,  // which rewards the automat goes for
    pub auto_tasks: Vec<String>,  // which tasks
    pub auto_games: String,       // all | only (the games in game_list) | except (all but those)
    pub game_list: Vec<String>,
    pub open_on_start: bool,      // show the panel when the program starts
    pub autostart: bool,          // start with Windows
    pub parallel: i64,            // how many quests at once (0 = no limit)
    pub auto_update: bool,
    pub refresh_min: i64,         // how often the plugin reads the quest list again (minutes)
    // Discord activity: on, and what it shows (quest and progress, Orbs you have, Orbs to get, the buttons)
    pub rpc_on: bool,
    pub rpc_quest: bool,
    pub rpc_orbs: bool,
    pub rpc_to_get: bool,
    pub rpc_btn: bool,
    pub rpc_init: bool,           // the choices above have their defaults (and so on for every *_init)
    pub orb_anim: bool,           // the Orbs picture moves
    pub look_init: bool,
    pub stats: bool,              // anonymous statistics for the website (on unless switched off)
    pub stats_init: bool,
    pub expiry_warn: bool,        // remind of rewards about to be lost
    pub expiry_hours: i64,        // how long before the end
    pub expiry_init: bool,
    pub click_self: bool,         // claiming one by one: the plugin presses "Claim reward" (a captcha stays for the person)
    pub click_init: bool,
    pub fast_close: bool,         // the reward window closes at once; a summary of everything comes at the end
    pub quest_bar: bool,          // Discord's quest bar above the activity is hidden; Orbek's popup shows rewards to claim
    pub bar_init: bool,
    // when Orbek's popup in Discord shows the rewards waiting to be claimed (any rule that is on shows it)
    pub pop_new: bool,            // a reward came that was not there when the popup was put away
    pub pop_every_on: bool,       // again every pop_every minutes, also after "Later"
    pub pop_every: i64,           // minutes (1 – 30 days)
    pub pop_every_init: bool,
    pub pop_min: i64,             // only from this many waiting rewards (new / every); 0 or 1 = from one
    pub pop_exp: bool,            // a reward ends within expiry_hours: shown whatever the count
    pub pop_init: bool,
    pub fast_init: bool,
    pub vencord_dir: String,      // where the Vencord source is (for installing the plugin)
    // Discord's own Orbs pictures, as the plugin found them on Discord's quests page:
    pub orb_tile: String,         // the big reward tile
    pub orb_glyph: String,        // the small white sign
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub orb_tiles: BTreeMap<String, String>, // Orbs amount → Discord's tile for it (learnt by the plugin)
    pub home_layout: String,      // the main page's tiles: order, widths, hidden ones (JSON, the panel's own; "" = as built)
    pub ambient: String,          // themes and atmosphere (JSON, the panel's own)
    pub perf: String,             // the performance switches (JSON, the panel's own)
    // Badges (Discord's Game Variety and Game Time profile badges): off until the user turns them on, and only
    // when no quest has anything to do. After BadgeFarmer by rico (aboveproof).
    pub badges_on: bool,
    pub badge_variety: bool,      // Game Variety: games reported as played, up to badge_games
    pub badge_games: i64,
    pub badge_time: bool,         // Game Time: a game shown as running, in real time, up to badge_hours
    pub badge_hours: i64,
    pub badge_init: bool,
}

pub fn reward_kind(t: i64) -> &'static str { match t { 4 => "orbs", 3 => "cosmetic", 2 => "ingame", 1 => "code", _ => "other" } }
pub fn task_kind(t: &str) -> &'static str {
    if t.starts_with("WATCH_VIDEO") { return "video" }
    match t { "STREAM_ON_DESKTOP" => "stream", "PLAY_ACTIVITY" | "ACHIEVEMENT_IN_ACTIVITY" => "activity", _ => "play" }
}
/// Only known values, in their usual order.
fn clean(v: &J, known: &[&str]) -> Vec<String> {
    let got = v.as_array().map_or(&[][..], |a| a);
    known.iter().filter(|k| got.iter().any(|x| text(x) == **k)).map(|k| k.to_string()).collect()
}
fn within(to: &mut i64, v: &J, from: i64, till: i64) { let n = num(v); if (from..=till).contains(&n) { *to = n } }

impl Settings {
    pub fn load(p: &Path) -> Settings {
        let mut s = Settings { open_on_start: true, auto_update: true, ..Default::default() };
        let old = read_value(p).map(no_nulls).unwrap_or_default();
        // one spoilt value must not cost the user all the others: they are taken one by one
        let mut have = serde_json::to_value(&s).unwrap_or_default();
        for (k, v) in old.as_object().into_iter().flatten() {
            let before = have.as_object_mut().and_then(|h| h.insert(k.clone(), v.clone()));
            match serde_json::from_value(have.clone()) { Ok(x) => s = x, Err(_) => match before { Some(b) => have[k] = b, None => { have.as_object_mut().map(|h| h.shift_remove(k)); } } }
        }
        s.defaults(&old);
        s
    }
    fn defaults(&mut self, old: &J) {
        let once = |done: &mut bool| !std::mem::replace(done, true);
        if once(&mut self.badge_init) { (self.badge_variety, self.badge_games, self.badge_time, self.badge_hours) = (true, 100, true, 20) }
        if once(&mut self.rpc_init) { (self.rpc_quest, self.rpc_orbs, self.rpc_to_get, self.rpc_btn) = (true, true, true, true) }
        if once(&mut self.bar_init) { self.quest_bar = true }
        if once(&mut self.pop_init) { (self.pop_new, self.pop_exp) = (true, true) }
        if once(&mut self.pop_every_init) { // 0.4.42 kept "off" as popEvery 0
            self.pop_every_on = self.pop_every > 0;
            if self.pop_every <= 0 { self.pop_every = 60 }
        }
        if once(&mut self.fast_init) { self.fast_close = true }
        if once(&mut self.click_init) { self.click_self = true }
        if once(&mut self.expiry_init) { (self.expiry_warn, self.expiry_hours) = (true, 24) }
        if once(&mut self.stats_init) { self.stats = true }
        if once(&mut self.look_init) { self.orb_anim = true }
        if self.refresh_min <= 0 { self.refresh_min = 10 }
        let words = |w: &[&str]| w.iter().map(|x| x.to_string()).collect::<Vec<_>>();
        if !old["autoKinds"].is_array() { // up to 0.2.1 one choice: autoOnly = all | orbs | cosmetic
            self.auto_kinds = match old["autoOnly"].as_str() { Some("orbs") => words(&["orbs"]), Some("cosmetic") => words(&["cosmetic"]), _ => words(&KINDS) };
        }
        if !old["autoTasks"].is_array() { self.auto_tasks = words(&["video", "play", "activity"]) } // a stream needs a voice channel with someone
        if self.auto_games.is_empty() { self.auto_games = "all".into() }
    }
    /// May the automat take this quest by itself?
    pub fn wants(&self, q: &Quest) -> bool {
        let has = |l: &[String], x: &str| l.iter().any(|y| y == x);
        has(&self.auto_tasks, task_kind(&q.task)) && q.rewards.iter().any(|r| has(&self.auto_kinds, reward_kind(r.kind)))
            && match self.auto_games.as_str() { "only" => has(&self.game_list, &q.game), "except" => !has(&self.game_list, &q.game), _ => true }
    }
    /// How often the rewards popup comes back, in minutes (0 = not at all).
    pub fn pop_minutes(&self) -> i64 { if self.pop_every_on { self.pop_every.max(1) } else { 0 } }

    /// One change from the panel.
    pub fn change(&mut self, k: &str, v: &J) {
        let on = v == &J::Bool(true);
        match k {
            "lang" => self.lang = text(v),
            "autoMode" => self.auto_mode = on,
            "autoAll" => self.auto_all = on,
            "autoKinds" => self.auto_kinds = clean(v, &KINDS),
            "autoTasks" => self.auto_tasks = clean(v, &TASKS),
            "autoGames" => { let x = text(v); if matches!(x.as_str(), "all" | "only" | "except") { self.auto_games = x } }
            "gameList" => {
                self.game_list.clear();
                for x in v.as_array().into_iter().flatten() { let x = text(x).trim().to_string(); if !x.is_empty() && !self.game_list.contains(&x) { self.game_list.push(x) } }
            }
            "openOnStart" => self.open_on_start = on,
            "autostart" => self.autostart = on,
            "parallel" => within(&mut self.parallel, v, 0, 50),
            "autoUpdate" => self.auto_update = on,
            "clickSelf" => self.click_self = on,
            "badgesOn" => self.badges_on = on,
            "badgeVariety" => self.badge_variety = on,
            "badgeTime" => self.badge_time = on,
            "badgeGames" => within(&mut self.badge_games, v, 1, 500),
            "badgeHours" => within(&mut self.badge_hours, v, 1, 10000),
            "fastClose" => self.fast_close = on,
            "questBar" => self.quest_bar = on,
            "popNew" => self.pop_new = on,
            "popExp" => self.pop_exp = on,
            "popEveryOn" => self.pop_every_on = on,
            "popEvery" => within(&mut self.pop_every, v, 1, 43200),
            "popMin" => within(&mut self.pop_min, v, 0, 50),
            "homeLayout" => if let Some(x) = v.as_str().filter(|x| x.len() < 1000) { self.home_layout = x.into() },
            "ambient" => if let Some(x) = v.as_str().filter(|x| x.len() < 2000) { self.ambient = x.into() },
            "perf" => if let Some(x) = v.as_str().filter(|x| x.len() < 1000) { self.perf = x.into() },
            "expiryWarn" => self.expiry_warn = on,
            "expiryHours" => within(&mut self.expiry_hours, v, 1, 168),
            "stats" => self.stats = on,
            "orbAnim" => self.orb_anim = on,
            "rpcOn" => self.rpc_on = on,
            "rpcQuest" => self.rpc_quest = on,
            "rpcOrbs" => self.rpc_orbs = on,
            "rpcToGet" => self.rpc_to_get = on,
            "rpcBtn" => self.rpc_btn = on,
            "refreshMin" => within(&mut self.refresh_min, v, 1, 43200),
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn load(j: J) -> Settings { let p = std::env::temp_dir().join(format!("orbek-set-{}.json", rand_hex(8))); std::fs::write(&p, j.to_string()).unwrap(); let s = Settings::load(&p); std::fs::remove_file(p).unwrap(); s }
    #[test]
    fn old_files() {
        let s = load(json!({"autoOnly": "orbs", "popEvery": 0, "parallel": "x", "autostart": true, "gameList": null, "refreshMin": 25}));
        assert!(s.auto_kinds == ["orbs"] && s.auto_tasks.len() == 3 && !s.pop_every_on && s.pop_every == 60 && s.parallel == 0 && s.autostart && s.refresh_min == 25 && s.open_on_start && s.auto_games == "all");
        let s = load(json!({"openOnStart": false, "autoKinds": [], "expiryInit": true, "expiryWarn": false, "expiryHours": 5}));
        assert!(!s.open_on_start && s.auto_kinds.is_empty() && !s.expiry_warn && s.expiry_hours == 5 && s.click_self);
    }
}
