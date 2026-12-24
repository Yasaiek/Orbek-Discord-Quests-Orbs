//! The one-click setup. Orbek's Discord side is a Vencord plugin, and a Vencord with your own plugins has to be built from its
//! source. The setup does all of it for people who never touched that:
//!   1. Node.js (a portable copy in Orbek's folder, nothing is installed system-wide)
//!   2. the Vencord source (the user's own copy if there is one, otherwise downloaded)
//!   3. the Orbek plugin put into it
//!   4. the build (pnpm install + pnpm build)
//!   5. Vencord put into the Discord app (Vencord's own installer, the same as "pnpm inject")
//!   6. the plugin switched on in Vencord's settings, and Discord started again
use crate::{engine::Engine, i18n::{say, tr}, net, util::*};
use serde::Serialize;
use std::{io::Read, path::{Path, PathBuf}, process::{Command, Stdio}, sync::{Arc, Mutex, OnceLock}, time::Duration};

const PLUGIN: [(&str, &str); 3] = [("index.tsx", include_str!("../plugin/index.tsx")), ("native.ts", include_str!("../plugin/native.ts")), ("BUILD-I-RESTART.cmd", include_str!("../plugin/BUILD-I-RESTART.cmd"))];
type Res<T> = Result<T, String>;
fn txt(e: impl ToString) -> String { e.to_string() }

/// The version of the plugin files this program carries.
pub fn plugin_version() -> &'static str { static V: OnceLock<String> = OnceLock::new(); V.get_or_init(|| version_after(PLUGIN[0].1, "PLUGIN_VERSION = \"")) }
/// The Vencord source folder: the one in the settings, or the usual places.
pub fn vencord_dir(e: &Engine) -> Option<PathBuf> {
    let pref = e.lock().set.vencord_dir.clone();
    let h = home();
    let usual = [h.join("Documents"), h.clone(), h.join("Desktop"), h.join("Downloads")].map(|d| d.join("Vencord"));
    // no userplugins folder yet is fine: the setup makes it
    Some(PathBuf::from(pref)).filter(|p| !p.as_os_str().is_empty()).into_iter().chain(usual).find(|d| d.join("src").join("userplugins").is_dir() || d.join("src").join("plugins").is_dir())
}

#[derive(Clone, Serialize)]
struct Step { key: &'static str, /// wait | run | ok | fail
    state: &'static str }
#[derive(Clone, Default, Serialize)]
struct Progress { running: bool, done: bool, err: String, steps: Vec<Step>, lines: Vec<String>, /// the whole setup, or only the plugin update
    full: bool }
#[derive(Default)]
pub struct Setup(Mutex<Progress>);
impl Setup {
    pub fn view(&self) -> J { let s = lock(&self.0); json!({"running": s.running, "done": s.done, "err": s.err, "steps": s.steps, "lines": s.lines[s.lines.len().saturating_sub(40)..], "full": s.full}) }
    fn line(&self, l: impl Into<String>) { let s = &mut *lock(&self.0); s.lines.push(l.into().trim().into()); let n = s.lines.len(); if n > 400 { s.lines.drain(..n - 400); } }
    fn mark(&self, key: &str, state: &'static str) { for s in &mut lock(&self.0).steps { if s.key == key { s.state = state } } }
    fn step<T>(&self, key: &str, f: impl FnOnce() -> Res<T>) -> Res<T> {
        self.mark(key, "run");
        let r = f();
        match &r { Ok(_) => self.mark(key, "ok"), Err(x) => self.line(format!("✖ {x}")) }
        r
    }
    /// Runs a program; what it prints goes into the setup log line by line.
    fn run(self: &Setup, c: &mut Command) -> Res<()> {
        let mut p = c.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(txt)?;
        let (out, err) = (p.stdout.take(), p.stderr.take());
        std::thread::scope(|s| {
            s.spawn(|| self.follow(err));
            self.follow(out);
        });
        let s = p.wait().map_err(txt)?;
        if s.success() { Ok(()) } else { Err(format!("exit status {}", s.code().unwrap_or(-1))) }
    }
    fn follow(&self, r: Option<impl Read>) {
        let (Some(mut r), mut line, mut b) = (r, vec![], [0u8; 4096]) else { return };
        loop {
            let n = r.read(&mut b).unwrap_or(0);
            for &c in &b[..n] { if matches!(c, b'\r' | b'\n') { self.printed(&mut line) } else { line.push(c) } }
            if n == 0 { return self.printed(&mut line) }
        }
    }
    fn printed(&self, line: &mut Vec<u8>) {
        let l = plain(&String::from_utf8_lossy(&std::mem::take(line)));
        if !l.trim().is_empty() { self.line(l) }
    }
}
/// Without the terminal's colour codes.
fn plain(s: &str) -> String {
    let (mut out, mut c) = (String::new(), s.chars());
    while let Some(x) = c.next() { if x == '\x1b' { for y in c.by_ref() { if y.is_ascii_alphabetic() { break } } } else { out.push(x) } }
    out
}

/// Runs the setup in the background. full = false only refreshes the plugin (steps 3, 4, 6). false: one is running already.
pub fn start(e: &Arc<Engine>, full: bool) -> bool {
    {
        let s = &mut *lock(&e.setup.0);
        if s.running { return false }
        let keys: &[&'static str] = if full { &["node", "vencord", "plugin", "build", "inject", "enable"] } else { &["node", "plugin", "build", "enable"] };
        *s = Progress { running: true, full, steps: keys.iter().map(|key| Step { key, state: "wait" }).collect(), ..Default::default() };
    }
    let e = e.clone();
    spawn(move || {
        let r = whole(&e, full);
        {
            let s = &mut *lock(&e.setup.0);
            (s.running, s.done) = (false, r.is_ok());
            if let Err(x) = &r { s.err = x.clone(); for t in &mut s.steps { if t.state == "run" { t.state = "fail" } } }
        }
        match r { Ok(()) => e.log.ok(tr("L.setupDone")), Err(x) => e.log.warn(say("L.setupFail", &[&x])) }
    });
    true
}
fn whole(e: &Engine, full: bool) -> Res<()> {
    let s = &e.setup;
    let node = s.step("node", || node(e))?;
    let mut dir = vencord_dir(e);
    if full { dir = Some(s.step("vencord", || match dir { Some(d) => { s.line(format!("Vencord: {}", d.display())); Ok(d) } None => vencord(e) })?) }
    let dir = dir.ok_or("no Vencord source folder found")?;
    s.step("plugin", || {
        let to = dir.join("src").join("userplugins").join("orbQuests");
        std::fs::create_dir_all(&to).map_err(txt)?;
        for (n, t) in PLUGIN { std::fs::write(to.join(n), t).map_err(txt)? }
        s.line(format!("Plugin {} → {}", plugin_version(), to.display()));
        Ok(())
    })?;
    s.step("build", || build(e, &node, &dir))?;
    let test = cfg!(debug_assertions) && !env("ORBEK_NO_INJECT").is_empty(); // tests build the plugin but leave Discord alone
    if !test { for n in ["Discord.exe", "DiscordPTB.exe", "DiscordCanary.exe"] { let _ = hidden("taskkill").args(["/F", "/IM", n]).output(); } }
    nap_ms(2000);
    e.plugin_installed();
    if full && !test { s.step("inject", || inject(e, &dir))? }
    s.step("enable", enable)?;
    if let Some(u) = local().map(|l| l.join("Discord").join("Update.exe")).filter(|u| u.exists()) { let _ = Command::new(u).args(["--processStart", "Discord.exe"]).spawn(); }
    Ok(())
}

// ---- 1. Node.js
fn node(e: &Engine) -> Res<PathBuf> {
    let (s, tools) = (&e.setup, e.dir.join("tools"));
    let base = tools.join("node");
    if let Some(p) = find_in(&base, "node.exe", 5) { s.line(format!("Node.js: {}", p.display())); return Ok(p) }
    s.line("Node.js: looking up the current LTS…");
    let list = web("https://nodejs.org/dist/index.json")?.json(8 << 20).map_err(txt)?;
    let ver = list.as_array().into_iter().flatten().find(|v| v["lts"].is_string() && ver_nums(&text(&v["version"]))[0] >= 22 && v["files"].as_array().is_some_and(|f| f.iter().any(|x| x == "win-x64-zip"))).map(|v| text(&v["version"])).ok_or("no Node.js LTS found")?; // newest first
    let name = format!("node-{ver}-win-x64");
    let zip = tools.join(format!("{name}.zip"));
    s.line(format!("Node.js {ver}: downloading…"));
    download(&format!("https://nodejs.org/dist/{ver}/{name}.zip"), &zip)?;
    s.line(format!("Node.js {ver}: unpacking…"));
    let _ = std::fs::remove_dir_all(&base);
    unzip(&zip, &base)?;
    let _ = std::fs::remove_file(zip);
    find_in(&base, "node.exe", 5).ok_or("node.exe missing in the download".into())
}

// ---- 2. Vencord source
/// Keeps the commit a downloaded Vencord source was made from (a zip has no .git).
const COMMIT: &str = ".orbek-vencord-commit";
fn is_commit(s: &str) -> bool { s.len() == 40 && s.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f')) }
fn vencord(e: &Engine) -> Res<PathBuf> {
    let (s, docs) = (&e.setup, home().join("Documents"));
    let mut dst = docs.join("Vencord");
    if dst.exists() { dst = docs.join("Vencord-Orbek") }
    let zip = e.dir.join("tools").join("vencord.zip");
    s.line("Vencord: downloading the source…");
    download("https://codeload.github.com/Vendicated/Vencord/zip/refs/heads/main", &zip)?;
    let tmp = dst.with_extension("tmp");
    let _ = std::fs::remove_dir_all(&tmp);
    let commit = unzip(&zip, &tmp)?; // GitHub's source zips carry the commit they were made from as the zip comment
    let _ = std::fs::remove_file(zip);
    let inner: Vec<PathBuf> = std::fs::read_dir(&tmp).map_err(txt)?.flatten().map(|d| d.path()).collect();
    let root = if let [one] = &inner[..] { if one.is_dir() { one.clone() } else { tmp.clone() } } else { tmp.clone() }; // the archive holds one folder (Vencord-main)
    std::fs::rename(root, &dst).map_err(txt)?;
    let _ = std::fs::remove_dir_all(tmp);
    if is_commit(&commit) { let _ = std::fs::write(dst.join(COMMIT), commit); } // the build names it (see git_env)
    { let st = &mut *e.lock(); st.set.vencord_dir = dst.to_string_lossy().into(); e.save_settings(st) }
    s.line(format!("Vencord: {}", dst.display()));
    Ok(dst)
}
/// Vencord's build asks git for the commit and the remote (scripts/build/common.mjs) and stops when the folder is not a git
/// repository, as with the source Orbek downloads as a zip, or when git is not installed. It takes both from VENCORD_HASH and
/// VENCORD_REMOTE instead when they are set.
fn git_env(dir: &Path) -> Vec<(&'static str, String)> {
    if dir.join(".git").exists() && hidden("git").arg("--version").output().is_ok() { return vec![] }
    let hash = std::fs::read_to_string(dir.join(COMMIT)).ok().map(|c| c.trim().to_string()).filter(|c| is_commit(c)).map_or("unknown".into(), |c| c[..7].to_string());
    [("VENCORD_HASH", hash), ("VENCORD_REMOTE", "Vendicated/Vencord".into())].into_iter().filter(|(k, _)| env(k).is_empty()).collect()
}

// ---- 4. build
fn build(e: &Engine, node: &Path, dir: &Path) -> Res<()> {
    let s = &e.setup;
    let pm = read_value(&dir.join("package.json")).map_or(String::new(), |p| text(&p["packageManager"]));
    let ver = pm.strip_prefix("pnpm@").and_then(|v| v.split('+').next()).unwrap_or("latest").to_string();
    let at = e.dir.join("tools").join(format!("pnpm-{ver}"));
    let bin = node.parent().unwrap_or(Path::new(""));
    let git = git_env(dir);
    if !git.is_empty() { s.line(format!("Vencord: building without git ({})", git.iter().map(|(k, v)| format!("{k}={v}")).collect::<Vec<_>>().join(" "))) }
    let run = |cwd: &Path, args: &[&std::ffi::OsStr]| s.run(hidden(node).args(args).current_dir(cwd).env("PATH", format!("{};{}", bin.display(), env("PATH"))).env("CI", "1").env("npm_config_update_notifier", "false").envs(git.clone()));
    // the file Node runs pnpm from: bin/pnpm.cjs up to pnpm 10, bin/pnpm.mjs from pnpm 11
    let entry = || ["pnpm.cjs", "pnpm.mjs", "pnpm.js"].iter().map(|n| at.join("node_modules").join("pnpm").join("bin").join(n)).find(|p| p.exists());
    let pnpm = match entry() {
        Some(p) => p,
        None => {
            let npm = find_in(bin, "npm-cli.js", 5).ok_or("npm missing next to node")?;
            s.line(format!("pnpm {ver}: installing…"));
            let _ = std::fs::remove_dir_all(&at);
            std::fs::create_dir_all(&at).map_err(txt)?;
            // No install scripts: newer npm blocks them anyway, and pnpm runs from its own Node entry
            let pkg = format!("pnpm@{ver}");
            run(&at, &[npm.as_ref(), "install".as_ref(), "--no-audit".as_ref(), "--no-fund".as_ref(), "--ignore-scripts".as_ref(), "--prefix".as_ref(), at.as_ref(), pkg.as_ref()]).map_err(|x| format!("pnpm: {x}"))?;
            entry().ok_or("pnpm: no entry point found after installing")?
        }
    };
    s.line("pnpm install…");
    run(dir, &[pnpm.as_ref(), "install".as_ref(), "--frozen-lockfile".as_ref()]).or_else(|_| run(dir, &[pnpm.as_ref(), "install".as_ref()])).map_err(|x| format!("pnpm install: {x}"))?;
    s.line("pnpm build…");
    run(dir, &[pnpm.as_ref(), "build".as_ref()]).map_err(|x| format!("pnpm build: {x}"))
}

// ---- 5. into Discord
fn inject(e: &Engine, dir: &Path) -> Res<()> {
    let s = &e.setup;
    let cli = dir.join("dist").join("Installer").join("VencordInstallerCli.exe");
    s.line("Vencord Installer: downloading…");
    download("https://github.com/Vencord/Installer/releases/latest/download/VencordInstallerCli.exe", &cli)?;
    let run = |args: &[&str]| s.run(hidden(&cli).args(args).current_dir(dir).env("VENCORD_USER_DATA_DIR", dir).env("VENCORD_DEV_INSTALL", "1"));
    run(&["--install", "--branch", "auto"]).or_else(|_| { s.line("retrying without --branch…"); run(&["--install"]) })
}

// ---- 6. switch the plugin on
fn enable() -> Res<()> {
    let p = roaming().ok_or("no settings folder")?.join("Vencord").join("settings").join("settings.json");
    let mut m = json!({});
    if let Ok(raw) = std::fs::read(&p) { m = serde_json::from_slice(&raw).map_err(|x| format!("Vencord settings: {x}"))?; if !m.is_object() { return Err("Vencord settings: not an object".into()) } }
    if !m["plugins"].is_object() { m["plugins"] = json!({}) }
    for n in ["Orbek", "VencordToolbox"] { if !m["plugins"][n].is_object() { m["plugins"][n] = json!({}) } m["plugins"][n]["enabled"] = json!(true) }
    let mut out = vec![];
    m.serialize(&mut serde_json::Serializer::with_formatter(&mut out, serde_json::ser::PrettyFormatter::with_indent(b"    "))).map_err(txt)?;
    if let Some(d) = p.parent() { let _ = std::fs::create_dir_all(d); }
    write_atomic(&p, &out).map_err(txt)
}

// ---- helpers
fn web(u: &str) -> Res<net::Resp> { let r = net::get(u, Duration::from_secs(60)).map_err(txt)?; if r.status == 200 { Ok(r) } else { Err(format!("{u}: HTTP {}", r.status)) } }
fn download(u: &str, dst: &Path) -> Res<()> {
    let mut r = web(u)?;
    if let Some(d) = dst.parent() { let _ = std::fs::create_dir_all(d); }
    let part = dst.with_extension("part");
    let done = std::fs::File::create(&part).and_then(|mut f| std::io::copy(&mut r, &mut f));
    if let Err(x) = done { let _ = std::fs::remove_file(part); return Err(txt(x)) }
    std::fs::rename(part, dst).map_err(txt)
}
/// Unpacks a zip, nothing outside the target folder; gives back the zip's comment.
fn unzip(src: &Path, dst: &Path) -> Res<String> {
    let mut z = zip::ZipArchive::new(std::fs::File::open(src).map_err(txt)?).map_err(txt)?;
    for i in 0..z.len() {
        let mut f = z.by_index(i).map_err(txt)?;
        let Some(p) = f.enclosed_name().map(|n| dst.join(n)) else { continue };
        if f.is_dir() { std::fs::create_dir_all(p).map_err(txt)?; continue }
        if let Some(d) = p.parent() { std::fs::create_dir_all(d).map_err(txt)? }
        std::io::copy(&mut f, &mut std::fs::File::create(p).map_err(txt)?).map_err(txt)?;
    }
    Ok(String::from_utf8_lossy(z.comment()).trim().into())
}
/// Looks for a file by name a few folders deep.
fn find_in(dir: &Path, name: &str, deep: usize) -> Option<PathBuf> {
    let all: Vec<_> = std::fs::read_dir(dir).ok()?.flatten().collect();
    all.iter().find(|d| d.file_name().to_string_lossy().eq_ignore_ascii_case(name) && d.path().is_file()).map(|d| d.path())
        .or_else(|| if deep == 0 { None } else { all.iter().filter(|d| d.path().is_dir()).find_map(|d| find_in(&d.path(), name, deep - 1)) })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn versions_and_colours() {
        assert!(ver_nums(plugin_version())[1] > 0 && crate::sunbird::find().latest == plugin_version(), "both plugins must say the same version");
        assert_eq!(plain("\x1b[32mok\x1b[0m done"), "ok done");
    }
}
