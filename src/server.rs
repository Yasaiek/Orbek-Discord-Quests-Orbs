//! The local server: the panel's page, its commands, and the bridge the plugin inside Discord reports to.
use crate::{engine::{Cmd, Engine, Sync}, hand, i18n::{self, say, tr}, location, setup, sunbird, update, usage, util::*, win, APP, VERSION};
use include_dir::{include_dir, Dir};
use std::{io::{BufRead, BufReader, Read, Write}, net::{TcpListener, TcpStream}, os::windows::io::AsRawSocket, sync::Arc, time::Duration};
use windows::Win32::{Foundation::*, Networking::WinSock::*, Storage::FileSystem::{GetFileType, FILE_TYPE_PIPE}};

pub static UI: Dir = include_dir!("$CARGO_MANIFEST_DIR/ui");
const SITE_BADGES: &str = "https://github.com/aboveproof/BadgeFarmer"; // whose idea and research Orbek's badges follow
/// The author's donation pages, opened from the "Support" banner. The panel only names one by its key, so it can open nothing else.
const SUPPORT: [(&str, &str); 3] = [("bc", "https://buycoffee.to/yasai"), ("kofi", "https://ko-fi.com/E1E411UW1V"), ("bmc", "https://buymeacoffee.com/qvhowcvxc3")];

struct Req { method: String, path: String, query: String, host: String, key: String, len: Option<u64>, chunked: bool, close: bool, expect: bool }
struct Answer { code: u16, kind: &'static str, body: Vec<u8> }
fn say_text(code: u16, s: &str) -> Answer { Answer { code, kind: "text/plain; charset=utf-8", body: format!("{s}\n").into_bytes() } }
fn say_json(j: &J) -> Answer { let mut body = j.to_string().into_bytes(); body.push(b'\n'); Answer { code: 200, kind: "application/json", body } }

pub fn serve(e: Arc<Engine>, l: TcpListener) {
    for c in l.incoming().flatten() { private(&c); let e = e.clone(); spawn(move || { let _ = talk(&e, c); }) }
}
/// Keeps a connection out of the programs started from here. Windows hands every accepted socket on to them, the next version
/// after an update too; then the connection outlives this program and the panel waits forever for an answer on it.
fn private(c: &TcpStream) { unsafe { let _ = SetHandleInformation(HANDLE(c.as_raw_socket() as _), HANDLE_FLAG_INHERIT.0, HANDLE_FLAGS(0)); } }
/// Closes the connections to `port` that the previous version handed on in that way. Only before this program opens its own.
pub fn drop_inherited(port: u16) {
    drop(TcpListener::bind(("127.0.0.1", 0))); // starts Winsock
    for h in (4..0x8000usize).step_by(4) {
        let (mut a, mut n) = (SOCKADDR_IN::default(), size_of::<SOCKADDR_IN>() as i32);
        unsafe {
            if GetFileType(HANDLE(h as _)) != FILE_TYPE_PIPE { continue } // sockets are among these
            if getsockname(SOCKET(h), &mut a as *mut _ as *mut SOCKADDR, &mut n) == 0 && a.sin_family == AF_INET && u16::from_be(a.sin_port) == port { closesocket(SOCKET(h)); }
        }
    }
}
/// One connection, as many requests as the other side sends.
fn talk(e: &Arc<Engine>, mut c: TcpStream) -> std::io::Result<()> {
    c.set_read_timeout(Some(Duration::from_secs(90)))?;
    c.set_write_timeout(Some(Duration::from_secs(30)))?;
    c.set_nodelay(true)?;
    let other = c.try_clone()?;
    private(&other); // Windows makes the copy one to hand on again
    let mut r = BufReader::new(other);
    loop {
        let Some(q) = head(&mut r)? else { return Ok(()) };
        if q.expect { c.write_all(b"HTTP/1.1 100 Continue\r\n\r\n")? }
        let body = body(&q, &mut r)?; // always read whole, so the next request starts where it should
        let a = match body { Some(b) => answer(e, &q, &b), None => say_text(413, "too long") };
        let reason = match a.code { 200 => "OK", 400 => "Bad Request", 403 => "Forbidden", 404 => "Not Found", 405 => "Method Not Allowed", _ => "Error" };
        let close = q.close || a.code == 413;
        let mut out = format!("HTTP/1.1 {} {reason}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: {}\r\n\r\n", a.code, a.kind, a.body.len(), if close { "close" } else { "keep-alive" }).into_bytes();
        if q.method != "HEAD" { out.extend(a.body) }
        c.write_all(&out)?;
        if close { return Ok(()) }
    }
}
fn line(r: &mut impl BufRead) -> std::io::Result<Option<String>> {
    let mut b = vec![];
    r.take(65536).read_until(b'\n', &mut b)?;
    if b.last() != Some(&b'\n') { return if b.is_empty() { Ok(None) } else { Err(std::io::ErrorKind::InvalidData.into()) } }
    Ok(Some(String::from_utf8_lossy(&b).trim_end().into()))
}
fn head(r: &mut impl BufRead) -> std::io::Result<Option<Req>> {
    let Some(first) = line(r)? else { return Ok(None) };
    let mut p = first.split(' ');
    let mut q = Req { method: p.next().unwrap_or("").into(), path: String::new(), query: String::new(), host: String::new(), key: String::new(), len: None, chunked: false, close: false, expect: false };
    let at = p.next().unwrap_or("").split('#').next().unwrap_or("");
    let (path, query) = at.split_once('?').unwrap_or((at, ""));
    (q.path, q.query, q.close) = (path.into(), query.into(), p.next() != Some("HTTP/1.1"));
    for _ in 0..200 {
        let Some(l) = line(r)? else { return Ok(None) };
        if l.is_empty() { return Ok(Some(q)) }
        let (k, v) = l.split_once(':').unwrap_or((&l, ""));
        let v = v.trim();
        match k.trim().to_lowercase().as_str() {
            "host" => q.host = v.into(),
            "x-orbek-key" => q.key = v.into(),
            "content-length" => q.len = Some(v.parse().map_err(|_| std::io::Error::from(std::io::ErrorKind::InvalidData))?),
            "transfer-encoding" => q.chunked = v.to_lowercase().contains("chunked"),
            "connection" => q.close |= v.eq_ignore_ascii_case("close"),
            "expect" => q.expect = v.eq_ignore_ascii_case("100-continue"),
            _ => {}
        }
    }
    Err(std::io::ErrorKind::InvalidData.into())
}
const MAX: u64 = 16 << 20;
fn body(q: &Req, r: &mut impl BufRead) -> std::io::Result<Option<Vec<u8>>> {
    let mut out = vec![];
    if q.chunked {
        loop {
            let n = line(r)?.and_then(|l| u64::from_str_radix(l.split(';').next()?.trim(), 16).ok()).ok_or(std::io::ErrorKind::InvalidData)?;
            if n + out.len() as u64 > MAX { return Ok(None) }
            if n == 0 { while line(r)?.is_some_and(|l| !l.is_empty()) {} return Ok(Some(out)) }
            let start = out.len();
            out.resize(start + n as usize, 0);
            r.read_exact(&mut out[start..])?;
            line(r)?;
        }
    }
    let n = q.len.unwrap_or(0);
    if n > MAX { return Ok(None) }
    out.resize(n as usize, 0);
    r.read_exact(&mut out)?;
    Ok(Some(out))
}

fn answer(e: &Arc<Engine>, q: &Req, body: &[u8]) -> Answer {
    let host = q.host.rsplit_once(':').filter(|p| p.1.bytes().all(|b| b.is_ascii_digit())).map_or(q.host.as_str(), |p| p.0);
    let here = matches!(host, "127.0.0.1" | "localhost");
    let known = here && q.key == e.key;
    let no = || say_text(403, "forbidden");
    let post = q.method == "POST";
    match q.path.as_str() {
        "/api/state" => if known { say_json(&view(e)) } else { no() },
        "/api/op" => match serde_json::from_slice::<J>(body) {
            _ if !post => say_text(405, "method"),
            _ if !known => no(),
            Ok(r) if r.is_object() || r.is_null() => say_json(&command(e, &r)),
            _ => say_text(400, "bad request"),
        },
        // the plugin inside Discord reports here and picks up what to do
        "/bridge/sync" => {
            if !post { return Answer { code: 200, kind: "text/plain; charset=utf-8", body: vec![] } }
            if !known { return no() }
            match serde_json::from_slice::<J>(body).ok().and_then(|v| serde_json::from_value::<Sync>(no_nulls(v)).ok()) {
                Some(s) => { let hand = (s.client == "phoenix").then(|| hand::step(e, &s)); let mut r = e.on_sync(s); if let Some(h) = hand { r["hand"] = h; r["front"] = json!(win::phoenix_front()) } say_json(&r) }
                None => say_text(400, "bad request") }
        }
        // a second start of the program asks the running one to show its panel
        "/api/show" => if known { show(e); Answer { code: 200, kind: "text/plain; charset=utf-8", body: b"ok".to_vec() } } else { no() },
        "/changelog.md" => Answer { code: 200, kind: "text/plain; charset=utf-8", body: if q.query.split('&').any(|a| a == "lang=pl") { update::CHANGELOG_PL } else { update::CHANGELOG }.into() },
        _ if !here => no(), // the page carries the key: local addresses only
        p => {
            let name = match p.trim_start_matches('/') { "" | "panel" => "index.html", n => n };
            let Some(f) = UI.get_file(name) else { return say_text(404, "404 page not found") };
            let kind = match name.rsplit('.').next().unwrap_or("") {
                "html" => "text/html; charset=utf-8", "json" => "application/json; charset=utf-8", "svg" => "image/svg+xml", "ico" => "image/x-icon", "webp" => "image/webp", "png" => "image/png", "js" => "text/javascript; charset=utf-8", "css" => "text/css; charset=utf-8",
                _ => "application/octet-stream",
            };
            let body = match f.contents_utf8().filter(|_| kind.starts_with("text/html")) { Some(t) => t.replace("__KEY__", &e.key).into(), None => f.contents().to_vec() };
            Answer { code: 200, kind, body }
        }
    }
}

/// Opens the panel window; an open panel, and the small window, close themselves when they see the new generations (the
/// small window's "Full window" comes back here).
pub fn show(e: &Engine) { open(e, false) }
/// Opens the small window with just the quests' rewards and progress rings, in the panel's place.
pub fn show_mini(e: &Engine) { open(e, true) }
fn open(e: &Engine, mini: bool) {
    let gen = { let st = &mut *e.lock(); st.win_gen += 1; st.mini_gen += 1; if mini { st.mini_gen } else { st.win_gen } };
    if let Err(x) = win::open_window(&format!("http://127.0.0.1:{}/panel?{}g={gen}", e.port, if mini { "mini=1&" } else { "" }), &e.dir, mini) { e.log.err(say("L.panelFail", &[&x])) }
}

/// Everything the panel shows.
fn view(e: &Engine) -> J {
    let vencord = setup::vencord_dir(e);
    let (setup, usage, log, loc) = (e.setup.view(), usage::current(), e.log.tail(), location::read());
    let st = e.lock();
    let (s, b, r) = (&st.last, &st.badges, &st.badge);
    let quests: Vec<J> = s.quests.iter().map(|q| json!({
        "id": q.id, "name": q.name, "game": q.game, "publisher": q.publisher, "task": q.task, "target": q.target, "progress": q.progress, "rewards": q.rewards, "hero": q.hero, "icon": q.icon,
        "startsAt": q.starts_at, "expiresAt": q.expires_at, "enrolledAt": q.enrolled_at, "completedAt": q.completed_at, "claimedAt": q.claimed_at, "auto": q.auto, "orbs": q.orbs(), "cosmetic": q.cosmetic(),
        "taskTitle": q.task_title, "taskDesc": q.task_desc, "actName": q.act_name, "actUrl": q.act_url, "problem": st.problems.get(&q.id),
    })).collect();
    // every Discord reporting now
    let clients: Vec<J> = ["phoenix", ""].iter().filter(|k| st.fresh(k)).map(|k| json!({"client": k, "plugin": st.clients[*k].s.plugin, "active": *k == st.active})).collect();
    json!({
        "app": APP, "version": VERSION, "lang": i18n::current(), "closing": st.closing, "winGen": st.win_gen, "miniGen": st.mini_gen,
        "dataDir": e.dir.to_string_lossy(), "dataDefault": location::data_dir_in(&location::default_root()).to_string_lossy(), "dataCustom": !loc.root.is_empty(),
        "connected": st.connected(), "lastAt": st.last_at.map_or(0, |t| t.ms), "user": s.user, "loaded": s.loaded, "err": s.err, "orbs": s.orbs, "runs": s.runs, "queue": s.queue, "desktop": s.desktop,
        "plugin": s.plugin, "pluginWait": st.plug_waiting(), "pluginStuck": st.plug_stuck(), "pluginLatest": setup::plugin_version(), "phoenix": st.phoenix, "client": s.client, "clients": clients, "unseen": s.unseen, "enrollBlockedUntil": s.enroll_lock,
        "badges": {"games": b.games.len(), "timeMs": b.time_ms, "idle": st.badge_idle, "state": r.state, "game": r.game, "since": r.since, "err": r.err, "discord": r.discord,
            "discordTime": b.discord_time, "discordGames": b.discord_games, "discordStream": b.discord_stream, "discordAt": b.discord_at, "look": b.discord_look},
        "sunbird": st.sunbird, "sunbirdBusy": st.sunbird_busy, "vencord": vencord.map_or(String::new(), |d| d.to_string_lossy().into()), "usage": usage, "games": st.games(),
        "rpc": {"state": st.rpc_state, "ready": true, "err": st.rpc_err}, "statsOn": true, "alert": st.alert, "orbTile": st.set.orb_tile, "orbTiles": st.set.orb_tiles, "orbGlyph": st.set.orb_glyph,
        "setup": setup, "update": st.upd.view(), "quests": quests, "settings": st.set, "log": log,
    })
}

/// A click in the panel.
pub fn command(e: &Arc<Engine>, r: &J) -> J {
    let id = text(&r["id"]);
    let later = |f: fn(&Arc<Engine>)| { let e = e.clone(); spawn(move || f(&e)) };
    let (yes, no) = (json!({"ok": true}), json!({"ok": false}));
    let push = |op: &'static str, id: String, ids: Vec<String>| e.push(Cmd { op, id, ids });
    match r["op"].as_str().unwrap_or("") {
        "refresh" => push("refresh", String::new(), vec![]),
        "stopAll" => e.stop_all(),
        "claimAll" => { // every reward waiting to be claimed, soonest ending first: Discord shows them one by one
            let now = now_ms();
            let mut w: Vec<(i64, String)> = e.lock().last.quests.iter().filter(|q| q.to_claim(now)).map(|q| (q.expires_at, q.id.clone())).collect();
            w.sort_by_key(|x| x.0);
            push("claim", String::new(), w.into_iter().map(|x| x.1).collect());
        }
        op @ ("enroll" | "stop" | "claim" | "show") => {
            if id.is_empty() { return no }
            push(match op { "enroll" => "enroll", "stop" => "stop", "claim" => "claim", _ => "show" }, id, vec![]);
        }
        "run" => {
            let ids: Vec<String> = r["ids"].as_array().into_iter().flatten().map(text).collect();
            let allowed = { let st = &mut *e.lock(); st.forgive(&ids); st.set.auto_mode };
            if !allowed || ids.is_empty() { return no }
            push("run", String::new(), ids);
        }
        "settings" => {
            let (was, now) = {
                let st = &mut *e.lock();
                let was = st.set.clone();
                for (k, v) in r["patch"].as_object().into_iter().flatten() { st.set.change(k, v) }
                e.save_settings(st);
                (was, st.set.clone())
            };
            if now.lang != was.lang { i18n::apply(&now.lang) }
            if now.badges_on != was.badges_on { e.log.info(tr(if now.badges_on { "L.badgesOn" } else { "L.badgesOff" })) }
            if now.auto_mode != was.auto_mode { e.log.info(tr(if now.auto_mode { "L.autoOn" } else { "L.autoOff" })) } // written down, so "the automat went off by itself" can be checked in the log
            if !now.auto_mode { push("stopAll", String::new(), vec![]) }
            if !r["patch"]["autostart"].is_null() { if let Err(x) = win::set_autostart(now.autostart) { e.log.warn(say("L.autostartFail", &[&x])) } }
        }
        "badgeReset" => e.badge_reset(),
        "clearLog" => e.log.clear(),
        "pluginInstall" => {
            // the regular Discord's plugin (Phoenix may be the one Orbek works with)
            let current = { let st = e.lock(); let vp = st.vencord_plugin(); !vp.is_empty() && !newer(setup::plugin_version(), vp) };
            if current { return json!({"ok": false, "err": "current"}) } // Discord already runs the newest plugin
            return json!({"ok": setup::start(e, false)});
        }
        "setup" => return json!({"ok": setup::start(e, true)}),
        "sunbirdInstall" => { // Orbek's Phoenix plugin into Sunbird (install or update), then Phoenix again through Sunbird
            if std::mem::replace(&mut e.lock().sunbird_busy, true) { return json!({"ok": false, "err": "busy"}) }
            later(|e| {
                match sunbird::install(e) { Err(x) => e.log.warn(say("L.sunbirdFail", &[&x])), Ok(()) => if win::phoenix_running() { sunbird::restart_phoenix() } }
                e.lock().sunbird_busy = false;
            });
        }
        "sunbirdRemove" => { sunbird::remove(); let f = sunbird::find(); e.lock().sunbird = f }
        "badgeSource" => win::open_url(SITE_BADGES),
        "sunbirdSite" => win::open_url("https://sunbird.tools/"),
        "updCheck" => later(|e| e.update_check(false)),
        "updInstall" => later(|e| e.update_check(true)),
        "mini" => later(|e| show_mini(e)),
        "panel" => later(|e| show(e)), // the small window's way back to the full panel
        "quit" => later(|e| e.quit_app()),
        "openLink" => match SUPPORT.iter().find(|s| s.0 == id) { Some(s) => { win::open_url(s.1); return json!({"ok": true, "opened": true}) } None => return no },
        "dataOpen" => win::open_folder(&e.dir),
        "dataPick" => { // the system folder picker; the program's own folder is made inside the one picked
            let p = win::pick_folder(&tr("set.dataDir"), &e.dir.parent().unwrap_or(&e.dir).to_string_lossy());
            if p.is_empty() { return no }
            return json!({"ok": true, "path": p, "target": location::data_dir_in(p.as_ref()).to_string_lossy()});
        }
        "dataMove" => {
            if !env("ORBEK_DATA").is_empty() { return json!({"ok": false, "err": "bad"}) }
            let dir = match location::choose(&id, &e.dir) { Ok(d) => d, Err(x) => return json!({"ok": false, "err": x}) };
            e.log.info(say("L.dataMoving", &[&dir.display()]));
            later(|e| { nap_ms(400); if let Err(x) = e.restart("--moved") { e.log.err(say("L.dataMoveFail", &[&x])) } }); // when it fails, the next start moves them
            return json!({"ok": true, "target": dir.to_string_lossy()});
        }
        _ => return no,
    }
    yes
}
