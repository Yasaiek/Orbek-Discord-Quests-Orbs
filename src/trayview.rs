//! What the tray window (traywin.rs) shows, collected in one go so that drawing never waits for a lock.
use crate::{engine::{real_asset, Engine, Quest, Run}, usage, util::*};
use std::collections::HashMap;

#[derive(Default)]
pub struct Doing {
    pub name: String,
    pub reward: String,
    pub icon: String, // pictures from Discord's CDN, as the panel shows them
    pub img: String,
    pub orbs: bool, // the reward is Orbs: Orbek's own picture of them
    pub cur: f64,
    pub target: f64,
}
#[derive(Default)]
pub struct Model {
    pub connected: bool,
    pub user: String,
    pub claim: usize, // rewards waiting to be claimed
    pub claim_names: String,
    pub runs: Vec<Doing>,
    pub next: String,
    pub badge: String, // the game shown for the badges when no quest runs
    pub orbs: Option<i64>,
    pub to_get: i64,
    pub open: usize,
    pub auto: bool, // quests are done by themselves
    pub auto_allowed: bool, // the user allowed doing them at all
    pub badges: bool,
    pub rpc: bool,
    pub warn: bool,
    pub cpu: String,
    pub ram: f64,
    pub upd_state: &'static str,
    pub upd_latest: String,
}
/// Lists up to n names and says how many more there are.
fn join_short(names: &[&str], n: usize) -> String {
    if names.len() > n { format!("{} +{}", names[..n].join(", "), names.len() - n) } else { names.join(", ") }
}
/// Discord reports game minutes about once a minute; between reports it is counted on, as in the panel.
fn live(q: &Quest, r: &Run, now: i64) -> f64 {
    let ago = now - r.progress_at;
    let on = (q.desktop() || q.task == "PLAY_ACTIVITY") && r.progress_at > 0 && ago > 0 && ago < 120_000;
    (q.progress.max(r.progress) + if on { ago as f64 / 1000.0 } else { 0.0 }).min(q.target)
}
pub fn model(e: &Engine) -> Model {
    let now = now_ms();
    let (cpu, ram) = usage::brief();
    let st = e.lock();
    let (s, last) = (&st.set, &st.last);
    let mut m = Model { connected: st.connected(), auto_allowed: s.auto_mode, auto: s.auto_mode && s.auto_all, badges: s.badges_on, rpc: s.rpc_on, warn: s.expiry_warn, cpu, ram, upd_state: st.upd.state, upd_latest: st.upd.latest().into(), user: last.user.as_ref().map_or(String::new(), |u| u.name.clone()), ..Default::default() };
    if !m.connected { return m } // the last report may be hours old
    m.orbs = last.orbs.map(|o| o as i64);
    let quests: HashMap<&str, &Quest> = last.quests.iter().map(|q| (q.id.as_str(), q)).collect();
    let mut claim = vec![];
    for q in &last.quests {
        if q.open(now) { m.open += 1; m.to_get += q.orbs() as i64 }
        if q.to_claim(now) { claim.push(q.name.as_str()) }
    }
    (m.claim, m.claim_names) = (claim.len(), join_short(&claim, 2));
    for r in &last.runs {
        let Some(q) = quests.get(r.id.as_str()) else { continue };
        let mut t = Doing { name: q.name.clone(), icon: real_asset(if q.icon.is_empty() { &q.hero } else { &q.icon }), cur: live(q, r, now), target: q.target, ..Default::default() };
        let n = q.orbs();
        if n > 0.0 { (t.reward, t.orbs) = (format!("{} Orbs", n as i64), true) } else if let Some(w) = q.rewards.first() { (t.reward, t.img) = (w.name.clone(), real_asset(&w.img)) }
        m.runs.push(t);
    }
    let next: Vec<&str> = last.queue.iter().filter_map(|id| quests.get(id.as_str())).map(|q| q.name.as_str()).collect();
    m.next = join_short(&next, 2);
    if s.badges_on && st.badge_idle && st.badge.state == "time" { m.badge = st.badge.game.clone() }
    m
}
/// 48210 as "48 210".
pub fn group(n: i64) -> String {
    let d = n.unsigned_abs().to_string();
    let mut s = String::from(if n < 0 { "-" } else { "" });
    for (i, c) in d.chars().enumerate() { if i > 0 && (d.len() - i) % 3 == 0 { s.push('\u{a0}') } s.push(c) }
    s
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn texts() {
        assert!(group(48210) == "48\u{a0}210" && group(-1234567) == "-1\u{a0}234\u{a0}567" && group(12) == "12");
        assert!(join_short(&["a", "b", "c"], 2) == "a, b +1" && join_short(&["a"], 2) == "a");
    }
}
