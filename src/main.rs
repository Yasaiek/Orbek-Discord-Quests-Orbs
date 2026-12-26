#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#![recursion_limit = "256"]
//! Orbek by Yasaiek: Discord Quests and Orbs. The panel is a page (ui/index.html) in a browser app window, served by this
//! program; the work inside Discord is done by a plugin (plugin/), which reports to the same server.
mod discord;
mod engine;
mod hand;
mod i18n;
mod location;
mod net;
mod server;
mod settings;
mod setup;
mod sunbird;
mod trayview;
mod traywin;
mod update;
mod usage;
mod util;
mod win;

use std::{net::TcpListener, path::PathBuf, time::Duration};
use util::*;

pub const APP: &str = "Orbek";
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
pub const SITE: &str = "https://yasaiek.github.io/Orbek-Discord-Quests-Orbs/";
const PORT: u16 = 47626;

fn main() {
    let has = |a: &str| std::env::args().skip(1).any(|x| x == a);
    let (tray_only, updated, moved) = (has("--tray"), has("--updated"), has("--moved")); // moved: restarted after the data folder was changed in the settings
    exe();
    // everything the program keeps lives in %LOCALAPPDATA%\Yasaiek\Orbek, or where the settings say
    let fixed = env("ORBEK_DATA");
    let dir = if fixed.is_empty() { location::data_dir_in(&location::data_root()) } else { PathBuf::from(&fixed) };
    let inst = dir.join("instance.json");
    if !updated && !moved && show_running(&dir, fixed.is_empty()) { return }

    // An update comes up on the same port and with the same key, so an open panel simply carries on.
    let given = env("ORBEK_PORT").parse::<u16>().ok().filter(|p| *p > 0);
    if let Some(p) = given.filter(|_| updated || moved) { server::drop_inherited(p) }
    let bind = |p: u16| TcpListener::bind(("127.0.0.1", p)).ok();
    let mut l = None;
    for (n, p) in given.into_iter().chain([PORT]).enumerate() {
        l = bind(p);
        for _ in 0..40 { if l.is_some() || n > 0 || !(updated || moved) { break } nap_ms(200); l = bind(p) } // the previous copy is still letting go
        if l.is_some() { break }
    }
    let Some(l) = l.or_else(|| bind(0)) else { eprintln!("cannot open a local port"); std::process::exit(1) };
    // the previous copy has let go of the files now: move them if they are somewhere else
    if fixed.is_empty() { location::settle(&dir) }
    let _ = std::fs::create_dir_all(&dir);
    let port = l.local_addr().map_or(0, |a| a.port());
    let (kept, given) = (bridge_key(&dir), env("ORBEK_KEY"));
    let key = if given.is_empty() { kept } else { given };
    let e = engine::Engine::new(&dir, key, port, env("ORBEK_GEN").parse().unwrap_or(0));
    let _ = write_json(&inst, &json!({"port": port, "key": e.key}));
    update::cleanup();
    if updated {
        let u = &mut e.lock().upd;
        (u.done, u.from) = (now_ms(), env("ORBEK_FROM"));
        e.log.ok(i18n::say("L.updDone", &[&VERSION]));
    }
    if moved { e.log.ok(i18n::say("L.dataMoved", &[&dir.display()])) }
    { let e = e.clone(); spawn(move || server::serve(e, l)) }
    e.run();
    let open = !tray_only && e.lock().set.open_on_start;
    if open && env("ORBEK_NO_WINDOW").is_empty() { server::show(&e) }
    win::run_tray(e.clone());
    e.leave()
}

/// Already running? That copy shows its panel and this one leaves.
fn show_running(dir: &std::path::Path, look_around: bool) -> bool {
    // a copy of an older version keeps its files next to the program
    let old = exe().parent().filter(|_| look_around).map(|p| [p.join("Orbek-data"), p.join("data")]);
    let Some(i) = std::iter::once(dir.to_path_buf()).chain(old.into_iter().flatten()).find_map(|d| read_value(&d.join("instance.json"))) else { return false };
    let port = num(&i["port"]);
    port > 0 && net::ask("GET", &format!("http://127.0.0.1:{port}/api/show"), &[("X-Orbek-Key", &text(&i["key"]))], None, Duration::from_secs(2)).is_ok_and(|r| r.status == 200)
}
/// The key the plugins use, kept from run to run (the Phoenix plugin gets it only when Discord starts, so a new key at every
/// start would cut it off until then).
fn bridge_key(dir: &std::path::Path) -> String {
    let p = dir.join("bridge-key");
    if let Some(k) = std::fs::read_to_string(&p).ok().map(|k| k.trim().to_string()).filter(|k| k.len() == 32 && k.bytes().all(|b| b.is_ascii_hexdigit())) { return k }
    let k = rand_hex(32);
    let _ = std::fs::write(p, &k);
    k
}
