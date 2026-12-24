//! Orbek for Discord Phoenix, through Sunbird (https://github.com/sunbird-tools/sunbird).
//!
//! Phoenix is Discord's new app rebuilt in Rust: no Electron, so no Vencord. Sunbird loads plugins into it, and Orbek's
//! Phoenix plugin (plugin/sunbird/orbek.js) talks to this program the same way the Vencord one does. Sunbird keeps its things
//! in its "home": %LOCALAPPDATA%\DiscordPhoenix\sunbird (Sunbird 0.8), for the Phoenix of a regular Discord install
//! <Discord install>\phoenix\sunbird (Sunbird 0.8.2), and with newer Discord builds <Discord install>-PhoenixData\sunbird
//! (Sunbird 0.8.5). There:
//!   plugins\orbek.js       the plugin, started with Discord
//!   storage\orbek.json     the plugin's storage: Orbek writes {"bridge": {port, key}} there, because a Phoenix plugin cannot
//!                          read files (the Vencord plugin reads %APPDATA%\Orbek\bridge.json)
//!   repos.json, plugin-sources.json   this project's releases as a plugin repository, so Sunbird updates it too
//! Sunbird reads these when Discord starts: a new plugin or bridge takes effect at the next start through Sunbird.
use crate::{engine::Engine, i18n::say, util::*, win};
use serde::Serialize;
use std::{collections::BTreeMap, path::{Path, PathBuf}};

const SOURCE: &str = include_str!("../plugin/sunbird/orbek.js");
/// The plugin list this project's latest release carries (external.json), Sunbird's address for it.
const INDEX: &str = "https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/releases/latest/download/external.json";
const INSTALLS: [&str; 4] = ["Discord", "DiscordPTB", "DiscordCanary", "DiscordDevelopment"];

fn header_version(src: &str) -> String { version_after(src, "// @version") }
fn launcher() -> Option<PathBuf> { local().map(|l| l.join("Sunbird").join("sunbird.exe")).filter(|p| p.exists()) }

/// The Discord Sunbird's launcher starts, which it saves in %LOCALAPPDATA%\Sunbird\discord.txt (a phoenix-<version> build
/// folder, which may be gone after an update, or the install holding them). None when Sunbird has not saved a Discord yet.
fn active_discord(local: &Path) -> Option<PathBuf> {
    let saved = std::fs::read_to_string(local.join("Sunbird").join("discord.txt")).ok()?;
    let mut p = PathBuf::from(Some(saved.trim()).filter(|s| !s.is_empty())?);
    if p.is_file() { p.pop(); } // the Discord.exe itself
    Some(p)
}
/// The regular Discord install (its folder holds Update.exe) the active Discord belongs to; None for Phoenix from Sunbird's
/// own mirror.
fn active_root(local: &Path) -> Option<PathBuf> {
    let mut p = active_discord(local)?;
    if p.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase().starts_with("phoenix-")) { p.pop(); }
    Some(p).filter(|p| p.join("Update.exe").exists())
}
/// The home Sunbird uses for the active Discord. Since Sunbird 0.8.2 the Phoenix of a regular Discord install keeps it in
/// that install's Phoenix data folder, and Sunbird does not carry the old one over; Phoenix from Sunbird's own mirror keeps
/// the old one.
fn active_home(local: &Path) -> Option<PathBuf> {
    active_discord(local)?;
    Some(active_root(local).map_or_else(|| local.join("DiscordPhoenix"), |r| phoenix_data(&r)).join("sunbird"))
}
fn with(p: &Path, add: &str) -> PathBuf { let mut s = p.components().as_path().as_os_str().to_owned(); s.push(add); s.into() }
/// The folder Phoenix keeps the data of the Discord install in, the parent of Sunbird's home. Newer Discord builds keep it
/// beside the install, in <install>-PhoenixData, and move <install>\phoenix there at each start; Sunbird (0.8.5 and newer)
/// follows as soon as that folder is there. Older builds: <install>\phoenix.
fn phoenix_data(root: &Path) -> PathBuf { let moved = with(root, "-PhoenixData"); if moved.is_dir() { moved } else { root.join("phoenix") } }
fn same(a: &Path, b: &Path) -> bool { a.to_string_lossy().eq_ignore_ascii_case(&b.to_string_lossy()) }
/// Homes no longer in use, left by Discord's move to <install>-PhoenixData: <install>\phoenix\sunbird made anew by an older
/// Sunbird, and the ones Discord set aside as <install>-PhoenixData.unmerged-<n>, newest first. Sunbird copies from the
/// set-aside ones whatever its home lacks, so nothing is installed into them, but a removed plugin has to go from them too,
/// or it would come back.
fn set_aside(local: &Path) -> Vec<PathBuf> {
    let mut out = vec![];
    let elsewhere = active_root(local).filter(|r| r.parent().is_none_or(|p| !same(p, local))); // a Discord installed somewhere else
    for root in INSTALLS.iter().map(|f| local.join(f)).chain(elsewhere) {
        let data = with(&root, "-PhoenixData");
        if phoenix_data(&root) != data { continue }
        out.extend(Some(root.join("phoenix").join("sunbird")).filter(|h| h.exists()));
        let start = format!("{}.unmerged-", data.file_name().unwrap_or_default().to_string_lossy());
        let mut aside: Vec<(i64, PathBuf)> = data.parent().and_then(|p| std::fs::read_dir(p).ok()).into_iter().flatten().flatten()
            .filter_map(|d| Some((d.file_name().to_string_lossy().strip_prefix(&start)?.parse().ok()?, d.path().join("sunbird")))).filter(|x: &(i64, PathBuf)| x.1.exists()).collect();
        aside.sort_by_key(|x| -x.0);
        out.extend(aside.into_iter().map(|x| x.1));
    }
    out
}
/// The Sunbird homes on this computer, the one Sunbird uses first (even before Sunbird has made it); with Sunbird installed
/// but never started yet, the one Sunbird 0.8 will make.
fn homes() -> Vec<PathBuf> { local().map_or(vec![], |l| homes_in(&l)) }
fn homes_in(local: &Path) -> Vec<PathBuf> {
    let first = local.join("DiscordPhoenix").join("sunbird");
    let mut out: Vec<PathBuf> = active_home(local).into_iter().collect();
    for c in std::iter::once(first.clone()).chain(INSTALLS.iter().map(|f| phoenix_data(&local.join(f)).join("sunbird"))) {
        if c.exists() && !out.iter().any(|o| same(o, &c)) { out.push(c) }
    }
    if out.is_empty() && launcher().is_some() { out.push(first) }
    out
}
/// A Discord Phoenix install, from Sunbird's mirror or Discord's own early access.
fn phoenix_installed() -> bool {
    let Some(local) = local() else { return false };
    local.join("DiscordPhoenix").join("app").exists() || INSTALLS.iter().filter_map(|f| std::fs::read_dir(local.join(f)).ok()).flatten().flatten()
        .any(|d| d.file_name().to_string_lossy().to_lowercase().starts_with("phoenix-") && ["discord_media.exe", "discord-packaging.json"].iter().any(|n| d.path().join(n).exists()))
}
#[derive(Clone, Default, Serialize)]
pub struct Found {
    pub launcher: bool,    // Sunbird is installed
    pub phoenix: bool,     // a Phoenix install is on this computer
    pub installed: String, // Orbek's Phoenix plugin in Sunbird, its version ("" = not there)
    pub latest: String,    // the Phoenix plugin this program carries
}
fn plugin(home: &Path) -> PathBuf { home.join("plugins").join("orbek.js") }
pub fn find() -> Found {
    // what Sunbird loads; a copy left in an older home does not count
    let homes = local().and_then(|l| active_home(&l)).map_or_else(homes, |a| vec![a]);
    let installed = homes.iter().find_map(|h| std::fs::read(plugin(h)).ok()).map_or(String::new(), |b| { let v = header_version(&String::from_utf8_lossy(&b)); if v.is_empty() { "?".into() } else { v } });
    Found { launcher: launcher().is_some(), phoenix: phoenix_installed(), installed, latest: header_version(SOURCE) }
}
/// Puts the Phoenix plugin into every Sunbird home, with the bridge and this project's releases as its update source. Discord
/// need not be closed: Sunbird reads them at its next start.
pub fn install(e: &Engine) -> Result<(), String> {
    let homes = homes();
    if homes.is_empty() { return Err("Sunbird is not installed: get it from https://sunbird.tools, start Discord through it once, then try again".into()) }
    for h in &homes {
        let p = plugin(h);
        std::fs::create_dir_all(h.join("plugins")).and_then(|_| write_atomic(&p, SOURCE.as_bytes())).map_err(|x| x.to_string())?;
        write_bridge(e, h);
        // this project in repos.json, and orbek's source in plugin-sources.json
        let f = h.join("repos.json");
        let mut repos: Vec<String> = read_json(&f).unwrap_or_default();
        if !repos.iter().any(|r| r == INDEX) { repos.push(INDEX.into()); let _ = write_json(&f, &repos); }
        let f = h.join("plugin-sources.json");
        let mut src: BTreeMap<String, String> = read_json(&f).unwrap_or_default();
        if src.get("orbek").map(String::as_str) != Some(INDEX) { src.insert("orbek".into(), INDEX.into()); let _ = write_json(&f, &src); }
    }
    let f = find();
    e.lock().sunbird = f;
    e.log.ok(say("L.sunbirdInstalled", &[&header_version(SOURCE)]));
    Ok(())
}
/// The port and key in the plugin's storage, when they differ from what is there.
fn write_bridge(e: &Engine, home: &Path) {
    let path = home.join("storage").join("orbek.json");
    let mut store = read_value(&path).filter(J::is_object).unwrap_or(json!({}));
    let b = json!({"key": e.key, "port": e.port});
    if store["bridge"] == b { return }
    store["bridge"] = b;
    let _ = std::fs::create_dir_all(home.join("storage"));
    let _ = write_atomic(&path, store.to_string().as_bytes());
}
/// Takes the plugin out of Sunbird, the set-aside homes too (its storage stays).
pub fn remove() {
    for h in homes().into_iter().chain(local().map_or(vec![], |l| set_aside(&l))) {
        let _ = std::fs::remove_file(plugin(&h));
        let f = h.join("plugin-sources.json");
        if let Some(mut src) = read_json::<BTreeMap<String, String>>(&f) { if src.remove("orbek").is_some() { let _ = write_json(&f, &src); } }
    }
}
/// Keeps the bridge in the Phoenix plugin's storage current wherever the plugin is installed.
pub fn tick(e: &Engine) { for h in homes() { if plugin(&h).exists() { write_bridge(e, &h) } } }
/// Closes Discord Phoenix and starts it again through Sunbird, so the new plugin loads (a plain start of Phoenix would leave
/// Sunbird's plugins out).
pub fn restart_phoenix() {
    win::kill_phoenix();
    if let Some(l) = launcher() { let _ = std::process::Command::new(l).spawn(); }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_homes() {
        let l = std::env::temp_dir().join(format!("orbek-sb-{}", rand_hex(8)));
        let make = |p: &str| std::fs::create_dir_all(l.join(p)).unwrap();
        let file = |p: &str, t: &str| { std::fs::create_dir_all(l.join(p).parent().unwrap()).unwrap(); std::fs::write(l.join(p), t).unwrap() };
        let names = |v: Vec<PathBuf>| v.iter().map(|p| p.strip_prefix(&l).unwrap().to_string_lossy().replace('\\', "/")).collect::<Vec<_>>();
        make("DiscordPhoenix/sunbird");
        assert_eq!(names(homes_in(&l)), ["DiscordPhoenix/sunbird"]);
        // Sunbird 0.8.2: the regular install's own folder, first even before Sunbird has made it
        file("Discord/Update.exe", "");
        file("Sunbird/discord.txt", &format!("{}\n", l.join("Discord").join("phoenix-1.0.9").display()));
        assert_eq!(names(homes_in(&l)), ["Discord/phoenix/sunbird", "DiscordPhoenix/sunbird"]);
        assert!(set_aside(&l).is_empty());
        // newer Discord builds: beside the install; the old folder and the unmerged ones are set aside
        for p in ["Discord-PhoenixData/sunbird", "Discord/phoenix/sunbird", "Discord-PhoenixData.unmerged-2/sunbird", "Discord-PhoenixData.unmerged-10/sunbird", "Discord-PhoenixData.unmerged-x/sunbird", "Discord-PhoenixData.unmerged-3"] { make(p) }
        assert_eq!(names(homes_in(&l)), ["Discord-PhoenixData/sunbird", "DiscordPhoenix/sunbird"]);
        assert_eq!(names(set_aside(&l)), ["Discord/phoenix/sunbird", "Discord-PhoenixData.unmerged-10/sunbird", "Discord-PhoenixData.unmerged-2/sunbird"]);
        std::fs::remove_dir_all(l).unwrap();
    }
}
