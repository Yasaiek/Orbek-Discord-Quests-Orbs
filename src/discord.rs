//! Discord Rich Presence. While Orbek is doing a quest it tells the Discord client on this computer, and Discord shows it on
//! the profile: the quest, its progress, the Orbs. Nothing is shown while Orbek only waits, and nothing at all unless the
//! user switches it on. It talks to the client over its local pipe.
use crate::{engine::{real_asset, Engine}, i18n::{say, tr}, settings::task_kind, util::*, APP, SITE, VERSION};
use std::{fs::File, io::{Error, ErrorKind, Read, Write}, os::windows::io::AsRawHandle, sync::Arc, time::{Duration, Instant}};
use windows::Win32::{Foundation::HANDLE, System::Pipes::PeekNamedPipe};

/// Orbek's application in the Discord Developer Portal (names the activity, holds its pictures).
const APP_ID: &str = "1574392419363848326";
const REPO: &str = "https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs";

/// Fits a text into what Discord accepts for one field: 2 to 128 characters.
fn fit(s: &str) -> String {
    let s = s.trim();
    match s.chars().count() { 0 | 1 => String::new(), 2..=128 => s.into(), _ => format!("{}…", s.chars().take(127).collect::<String>().trim()) }
}
/// 900 seconds → "15 min", 59 → "59 s".
pub fn mins(s: f64) -> String { if s < 60.0 { format!("{} s", s as i64) } else { format!("{} min", s as i64 / 60) } }
fn or(a: String, b: impl FnOnce() -> String) -> String { if a.is_empty() { b() } else { a } }

/// What Discord should show right now; None when there is nothing to show.
fn presence(e: &Engine) -> Option<J> {
    let st = e.lock();
    let (set, last) = (&st.set, &st.last);
    if !set.rpc_on || !st.connected() { return None }
    let run = last.runs.first()?; // only while a quest is being done
    let q = last.quests.iter().find(|q| q.id == run.id)?;
    let (mut details, mut state, mut large, mut large_text) = (tr("rpc.doingAny"), String::new(), "logo".to_string(), String::new());
    if set.rpc_quest {
        details = say("rpc.doing", &[&q.name]);
        if q.target > 0.0 { let p = run.progress.min(q.target); state = say("rpc.prog", &[&mins(p), &mins(q.target), &((p * 100.0 / q.target) as i64)]) }
        let ic = real_asset(&q.icon);
        if !ic.is_empty() && ic.len() <= 256 { large = ic } // without a real picture: Orbek's logo, not Discord's "?"
        large_text = or(q.game.clone(), || q.name.clone());
    }
    if last.runs.len() > 1 { let more = say("rpc.more", &[&(last.runs.len() - 1)]); state = if state.is_empty() { more } else { format!("{state} · {more}") } }
    let mut extra = vec![];
    if let Some(o) = last.orbs.filter(|_| set.rpc_orbs) { extra.push(say("rpc.orbs", &[&(o as i64)])) }
    if set.rpc_to_get { let now = now_ms(); let left: f64 = last.quests.iter().filter(|q| q.open(now)).map(|q| q.orbs()).sum(); if left > 0.0 { extra.push(say("rpc.toGet", &[&(left as i64)])) } }
    let kind = task_kind(&q.task);
    let since = if run.since > 0 { run.since } else { now_ms() } / 1000;
    let mut act = json!({"type": 0, "details": fit(&details), "state": fit(&state), "timestamps": {"start": since}, "instance": false,
        "assets": {"large_image": large, "large_text": fit(&or(large_text, || format!("{APP} {VERSION}"))), "small_image": kind, "small_text": fit(&or(extra.join(" · "), || tr(&format!("f.t.{kind}"))))}});
    for k in ["details", "state"] { if act[k] == "" { act.as_object_mut()?.shift_remove(k); } }
    for k in ["large_text", "small_text"] { if act["assets"][k] == "" { act["assets"].as_object_mut()?.shift_remove(k); } }
    if set.rpc_btn { act["buttons"] = json!([{"label": fit(&tr("rpc.btn")), "url": SITE}, {"label": "GitHub", "url": REPO}]) }
    Some(act)
}

// ---- the connection
enum Fail { /// Discord does not know this application
    Id, /// the activity itself was refused
    Refused(String), Lost(String) }
impl From<Error> for Fail { fn from(e: Error) -> Fail { Fail::Lost(e.to_string()) } }
struct Pipe { f: File, nonce: u32 }
impl Pipe {
    fn write(&mut self, op: u32, v: &J) -> std::io::Result<()> {
        let raw = v.to_string();
        let mut b = op.to_le_bytes().to_vec();
        b.extend((raw.len() as u32).to_le_bytes());
        b.extend(raw.as_bytes());
        self.f.write_all(&b)
    }
    /// Waits for n bytes at most until end: a plain read of a pipe would wait for ever.
    fn take(&mut self, n: usize, end: Instant) -> std::io::Result<Vec<u8>> {
        let mut out = vec![0; n];
        let mut have = 0;
        while have < n {
            let mut ready = 0;
            unsafe { PeekNamedPipe(HANDLE(self.f.as_raw_handle()), None, 0, None, Some(&mut ready), None) }.map_err(|_| Error::from(ErrorKind::BrokenPipe))?;
            if ready > 0 { let till = n.min(have + ready as usize); have += self.f.read(&mut out[have..till])?; } else if Instant::now() > end { return Err(ErrorKind::TimedOut.into()) } else { nap_ms(10) }
        }
        Ok(out)
    }
    fn read(&mut self, end: Instant) -> std::io::Result<(u32, J)> {
        let h = self.take(8, end)?;
        let n = |i: usize| u32::from_le_bytes([h[i], h[i + 1], h[i + 2], h[i + 3]]);
        if n(4) > 1 << 20 { return Err(Error::other("discord: frame too long")) }
        Ok((n(0), serde_json::from_slice(&self.take(n(4) as usize, end)?).unwrap_or_default()))
    }
    /// Finds the running Discord client (it listens on one of ten pipes) and introduces the application.
    fn connect() -> Result<Pipe, Fail> {
        let mut why = Fail::Lost("discord is not running".into());
        let name = Some(env("ORBEK_PIPE")).filter(|n| cfg!(debug_assertions) && !n.is_empty()).unwrap_or("discord-ipc-".into()); // another name: tests only
        for i in 0..10 {
            let Ok(f) = File::options().read(true).write(true).open(format!(r"\\.\pipe\{name}{i}")) else { continue };
            let mut p = Pipe { f, nonce: 0 };
            match p.write(0, &json!({"v": 1, "client_id": APP_ID})).and_then(|_| p.read(Instant::now() + Duration::from_secs(5))) {
                Ok((1, m)) if m["evt"] == "READY" => return Ok(p),
                Ok((_, m)) if num(&m["code"]) == 4000 => return Err(Fail::Id),
                Ok((_, m)) => why = Fail::Lost(format!("discord: handshake refused ({} {})", num(&m["code"]), text(&m["message"]))),
                Err(e) => why = e.into(),
            }
        }
        Err(why)
    }
    /// Shows the activity (None clears it).
    fn set(&mut self, act: Option<&J>) -> Result<(), Fail> {
        self.nonce += 1;
        let nonce = self.nonce.to_string();
        let mut args = json!({"pid": std::process::id()});
        if let Some(a) = act { args["activity"] = a.clone() }
        self.write(1, &json!({"cmd": "SET_ACTIVITY", "args": args, "nonce": nonce}))?;
        let end = Instant::now() + Duration::from_secs(5);
        loop {
            match self.read(end)? {
                (3, m) => self.write(4, &m)?, // ping
                (2, m) => return Err(Fail::Lost(format!("discord closed the connection ({} {})", num(&m["code"]), text(&m["message"])))),
                (1, m) if m["nonce"] == nonce.as_str() => return if m["evt"] == "ERROR" { Err(Fail::Refused(text(&m["data"]["message"]))) } else { Ok(()) },
                _ => {}
            }
        }
    }
}

#[derive(Default)]
struct Link { pipe: Option<Pipe>, /// the activity Discord has
    last: Option<J>, sent: Option<Instant>, retry: Option<Instant>, state: &'static str, /// the last error, shown in the settings
    err: String }
/// Keeps Discord in step with what Orbek is doing.
pub fn watch(e: &Arc<Engine>) {
    let mut d = Link::default();
    loop {
        d.state = d.step(e);
        {
            let st = &mut *e.lock();
            (st.rpc_state, st.rpc_err) = (d.state, d.err.clone());
        }
        if e.quit.wait(Duration::from_secs(3)) { break }
    }
    d.close();
}
impl Link {
    fn close(&mut self) { if let Some(mut p) = self.pipe.take() { let _ = p.set(None); } self.last = None; }
    /// The state shown in the settings: off | idle | nodiscord | badid | refused | ok.
    fn step(&mut self, e: &Engine) -> &'static str {
        let Some(act) = presence(e) else {
            self.close();
            self.retry = None;
            return if e.lock().set.rpc_on { "idle" } else { "off" };
        };
        let now = Instant::now();
        if self.pipe.is_none() {
            if self.retry.is_some_and(|t| now < t) { return self.state }
            match Pipe::connect() {
                Ok(p) => { self.pipe = Some(p); (self.last, self.sent) = (None, None); e.log.debug("discord: connected".into()) }
                Err(x) => {
                    self.retry = Some(now + Duration::from_secs(20));
                    let id = matches!(x, Fail::Id);
                    self.err = match x { Fail::Id => "discord does not know this application id".into(), Fail::Refused(s) | Fail::Lost(s) => s };
                    if id { e.log.debug(format!("discord: {}", self.err)) }
                    return if id { "badid" } else { "nodiscord" };
                }
            }
        }
        if self.last.as_ref() == Some(&act) || self.sent.is_some_and(|t| t.elapsed() < Duration::from_secs(4)) { return if self.last.is_none() || self.state == "refused" { self.state } else { "ok" } } // Discord takes five changes in twenty seconds
        self.sent = Some(now);
        match self.pipe.as_mut().map_or(Ok(()), |p| p.set(Some(&act))) {
            Ok(()) => { self.err.clear(); self.last = Some(act); "ok" }
            Err(Fail::Refused(s)) => { // sending the same thing again would be refused again
                self.err = format!("discord refused the activity: {s}");
                e.log.debug(format!("discord: {}", self.err));
                self.last = Some(act);
                "refused"
            }
            Err(Fail::Lost(s)) => { self.err = s; e.log.debug(format!("discord: {}", self.err)); self.pipe = None; self.last = None; self.retry = Some(now + Duration::from_secs(10)); "nodiscord" }
            Err(Fail::Id) => "badid",
        }
    }
}
