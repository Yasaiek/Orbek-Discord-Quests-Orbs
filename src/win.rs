//! Windows: the icon next to the clock with its menu, notifications, the panel's browser windows and their taskbar button,
//! starting with Windows, the folder picker, Discord Phoenix's processes.
use crate::{engine::{Cmd, Engine}, i18n::{say, tr}, server, trayview, traywin, usage, util::*, APP, SITE, VERSION};
use include_dir::{include_dir, Dir};
use std::{cell::RefCell, collections::{HashMap, HashSet}, path::Path, process::Command, sync::{atomic::{AtomicBool, AtomicIsize, AtomicU32, Ordering::SeqCst}, Arc, OnceLock}, time::{Duration, Instant}};
use windows::{core::{w, BOOL, GUID, HSTRING, PCSTR, PWSTR}, Win32::{Foundation::*, Graphics::Gdi::*, System::{Com::*, LibraryLoader::*, Threading::*}, UI::{Shell::{PropertiesSystem::*, *}, WindowsAndMessaging::*}}};

static ASSETS: Dir = include_dir!("$CARGO_MANIFEST_DIR/assets");
const TRAY: u32 = WM_USER + 1;
static WND: AtomicIsize = AtomicIsize::new(0);
static ICON: AtomicIsize = AtomicIsize::new(0);
static OWN_WINDOW: AtomicBool = AtomicBool::new(false);
static TASKBAR: AtomicU32 = AtomicU32::new(0);
static ENGINE: OnceLock<Arc<Engine>> = OnceLock::new();

// ------------------------------------------------------------------ tray
fn icon(name: &str) -> HICON {
    let b = ASSETS.get_file(format!("{name}.ico")).map_or(&[][..], |f| f.contents());
    unsafe {
        // the picture in the file nearest to 32 pixels, a bigger one rather than a smaller
        let count = b.get(4..6).map_or(0, |c| u16::from_le_bytes([c[0], c[1]]) as usize);
        let at = |i: usize, o: usize| b.get(6 + i * 16 + o..6 + i * 16 + o + 4).map_or(0, |x| u32::from_le_bytes([x[0], x[1], x[2], x[3]]) as usize);
        let wide = |i: usize| match b.get(6 + i * 16) { Some(0) | None => 256, Some(w) => *w as i32 };
        let Some(i) = (0..count).min_by_key(|i| { let d = wide(*i) - 32; if d < 0 { 1000 - d } else { d } }) else { return HICON::default() };
        b.get(at(i, 12)..at(i, 12) + at(i, 8)).and_then(|d| CreateIconFromResourceEx(d, true, 0x30000, 32, 32, LR_DEFAULTCOLOR).ok()).unwrap_or_default()
    }
}
/// An icon as the small picture of a menu item.
fn picture(i: HICON) -> HBITMAP {
    unsafe {
        let (cx, cy) = (GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON));
        let dc = GetDC(None);
        let mem = CreateCompatibleDC(Some(dc));
        let head = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: size_of::<BITMAPINFOHEADER>() as u32, biWidth: cx, biHeight: cy, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() };
        let bmp = CreateDIBSection(Some(mem), &head, DIB_RGB_COLORS, &mut std::ptr::null_mut(), None, 0).unwrap_or_default();
        let old = SelectObject(mem, bmp.into());
        let _ = DrawIconEx(mem, 0, 0, i, cx, cy, 0, None, DI_NORMAL);
        SelectObject(mem, old);
        let _ = DeleteDC(mem);
        ReleaseDC(None, dc);
        bmp
    }
}
fn hwnd() -> HWND { HWND(WND.load(SeqCst) as _) }
fn put<const N: usize>(to: &mut [u16; N], s: &str) {
    let mut v: Vec<u16> = s.encode_utf16().take(N - 1).collect();
    if v.last().is_some_and(|c| (0xD800..0xDC00).contains(c)) { v.pop(); } // never half of a character
    to[..v.len()].copy_from_slice(&v);
}
fn shell(how: NOTIFY_ICON_MESSAGE, change: impl FnOnce(&mut NOTIFYICONDATAW)) {
    if WND.load(SeqCst) == 0 { return }
    let mut n = NOTIFYICONDATAW { cbSize: size_of::<NOTIFYICONDATAW>() as u32, hWnd: hwnd(), uID: 100, uFlags: NIF_MESSAGE | NIF_ICON, uCallbackMessage: TRAY, hIcon: HICON(ICON.load(SeqCst) as _), ..Default::default() };
    change(&mut n);
    unsafe { let _ = Shell_NotifyIconW(how, &n); }
}
fn tip(n: &mut NOTIFYICONDATAW) { n.uFlags |= NIF_TIP; put(&mut n.szTip, &ENGINE.get().map_or(APP.into(), |e| format!("{APP} – {}\n{}", state(e).0, usage::line()))) }
/// Shows a Windows notification from the tray icon, with the system sound.
pub fn notify(title: &str, text: &str) {
    shell(NIM_MODIFY, |n| { n.uFlags |= NIF_INFO; put(&mut n.szInfoTitle, title); put(&mut n.szInfo, text); n.dwInfoFlags = NIIF_USER | NIIF_LARGE_ICON; n.hBalloonIcon = n.hIcon })
}
pub fn remove_tray() { shell(NIM_DELETE, |_| {}) }

/// The line under the program's name in the tray menu, whether Discord is connected, how many quests run.
fn state(e: &Engine) -> (String, bool, usize) {
    let st = e.lock();
    if !st.connected() { return (tr("tray.noDiscord"), false, 0) }
    let run = st.last.runs.len();
    let mut l = say("tray.status", &[&st.open_quests()]);
    if run > 0 { l += &format!(" · {}", say("tray.running", &[&run])) }
    (l, true, run)
}
const HEAD: usize = 1;
const STATE: usize = 2;
const USE: usize = 3;
const OPEN: usize = 4;
const MINI: usize = 5;
const STOP: usize = 6;
const UPD: usize = 7;
const SITE_: usize = 8;
const DIR: usize = 9;
const QUIT: usize = 10;
thread_local! { static MENU: RefCell<Option<(HMENU, HashMap<&'static str, HBITMAP>, String)>> = const { RefCell::new(None) }; }
/// The menu's texts, pictures and what can be clicked, as they are now. An open menu is brought up to date too.
fn refresh(e: &Engine) {
    let (line, on, run) = state(e);
    let use_ = usage::line();
    let stop = if run > 0 { say("tray.stopN", &[&run]) } else { tr("tray.stopAll") };
    let items: [(usize, &'static str, String, bool); 10] = [(HEAD, "icon", format!("{APP} {VERSION}"), true), (STATE, if on { "menu/on" } else { "menu/off" }, line, true), (USE, "menu/usage", use_, true), (OPEN, "menu/open", tr("tray.show"), true), (MINI, "menu/mini", tr("tray.mini"), true),
        (STOP, "menu/stop", stop, run > 0), (UPD, "menu/update", tr("tray.update"), true), (SITE_, "menu/site", tr("tray.site"), true), (DIR, "menu/folder", tr("tray.folder"), true), (QUIT, "menu/quit", tr("quit"), true)];
    MENU.with(|m| {
        let Some((menu, pics, seen)) = &mut *m.borrow_mut() else { return };
        let now = items.iter().map(|i| format!("{}\0{}\0", i.1, i.2)).collect::<String>();
        if *seen == now { return }
        *seen = now;
        for (id, pic, title, enabled) in &items {
            let mut t: Vec<u16> = title.encode_utf16().chain([0]).collect();
            let bmp = *pics.entry(pic).or_insert_with(|| picture(icon(pic)));
            let i = MENUITEMINFOW { cbSize: size_of::<MENUITEMINFOW>() as u32, fMask: MIIM_STRING | MIIM_STATE | MIIM_BITMAP, fState: if *enabled { MFS_ENABLED } else { MFS_DISABLED }, dwTypeData: PWSTR(t.as_mut_ptr()), cch: t.len() as u32 - 1, hbmpItem: bmp, ..Default::default() };
            unsafe { let _ = SetMenuItemInfoW(*menu, *id as u32, false, &i); }
        }
    });
}
fn chosen(e: &Arc<Engine>, id: usize) {
    let e = e.clone();
    match id {
        HEAD | STATE | USE | OPEN => spawn(move || server::show(&e)),
        MINI => spawn(move || server::show_mini(&e)),
        STOP => e.stop_all(),
        UPD => spawn(move || e.update_check(true)),
        SITE_ => open_url(SITE),
        DIR => if let Some(d) = exe().parent() { open_folder(d) },
        QUIT => spawn(move || e.quit_app()), // closes the windows too, then the program
        _ => {}
    }
}
/// A click in the tray window.
fn clicked(e: &Arc<Engine>, id: &'static str) {
    let op = |j: J| { server::command(e, &j); };
    match id {
        "claim" => op(json!({"op": "claimAll"})),
        "refresh" => e.push(Cmd { op: "refresh", ..Default::default() }),
        "mini" => chosen(e, MINI),
        "stop" => chosen(e, STOP),
        "update" => chosen(e, UPD),
        "site" => chosen(e, SITE_),
        "folder" => chosen(e, DIR),
        "quit" => chosen(e, QUIT),
        _ => match id.strip_prefix("set:") { // a switch: the opposite of what it is now
            Some(k) => { let m = trayview::model(e); op(json!({"op": "settings", "patch": {k: !match k { "autoAll" => m.auto, "badgesOn" => m.badges, "rpcOn" => m.rpc, _ => m.warn }}})) }
            None => chosen(e, OPEN),
        },
    }
}
unsafe extern "system" fn proc(h: HWND, m: u32, a: WPARAM, b: LPARAM) -> LRESULT {
    let Some(e) = ENGINE.get() else { return DefWindowProcW(h, m, a, b) };
    match m {
        TRAY => match b.0 as u32 {
            WM_LBUTTONUP => { let e = e.clone(); spawn(move || server::show(&e)) }
            WM_RBUTTONUP if OWN_WINDOW.load(SeqCst) => traywin::toggle(),
            WM_RBUTTONUP => { // Windows refused the window: the plain menu
                refresh(e);
                let mut p = POINT::default();
                let _ = GetCursorPos(&mut p);
                let _ = SetForegroundWindow(h);
                let menu = MENU.with(|m| m.borrow().as_ref().map(|m| m.0)); // not held while the menu is open: refresh() comes in then
                if let Some(menu) = menu { let _ = TrackPopupMenu(menu, TPM_BOTTOMALIGN | TPM_LEFTALIGN, p.x, p.y, None, h, None); }
                let _ = PostMessageW(Some(h), WM_NULL, WPARAM(0), LPARAM(0));
            }
            _ => {}
        },
        WM_COMMAND => chosen(e, a.0 & 0xffff),
        WM_TIMER => { refresh(e); shell(NIM_MODIFY, tip) }
        WM_CLOSE => { let e = e.clone(); spawn(move || e.leave()) } // another program (an installer, taskkill) asks to close
        WM_ENDSESSION => if a.0 != 0 { remove_tray() },
        m if m != 0 && m == TASKBAR.load(SeqCst) => shell(NIM_ADD, tip), // Explorer started again
        _ => return DefWindowProcW(h, m, a, b),
    }
    LRESULT(0)
}
/// Puts the icon next to the clock and stays until the program ends.
pub fn run_tray(e: Arc<Engine>) {
    let _ = ENGINE.set(e.clone());
    unsafe {
        // Makes the program's menus dark, whatever the Windows theme, with the same switch Windows' own apps use (uxtheme
        // ordinals 135 SetPreferredAppMode and 136 FlushMenuThemes, Windows 10 1903 and newer).
        if let Ok(ux) = LoadLibraryW(w!("uxtheme.dll")) {
            if let Some(f) = GetProcAddress(ux, PCSTR(135 as _)) { std::mem::transmute::<_, unsafe extern "system" fn(i32) -> i32>(f)(2); } // ForceDark
            if let Some(f) = GetProcAddress(ux, PCSTR(136 as _)) { std::mem::transmute::<_, unsafe extern "system" fn()>(f)(); }
        }
        let inst = HINSTANCE(GetModuleHandleW(None).unwrap_or_default().0);
        TASKBAR.store(RegisterWindowMessageW(w!("TaskbarCreated")), SeqCst);
        RegisterClassExW(&WNDCLASSEXW { cbSize: size_of::<WNDCLASSEXW>() as u32, lpfnWndProc: Some(proc), hInstance: inst, lpszClassName: w!("OrbekTray"), ..Default::default() });
        let menu = CreatePopupMenu().unwrap_or_default();
        for id in [HEAD, STATE, USE, 0, OPEN, MINI, STOP, 0, UPD, SITE_, DIR, 0, QUIT] { let _ = AppendMenuW(menu, if id == 0 { MF_SEPARATOR } else { MF_STRING }, id, w!("")); }
        MENU.with(|m| *m.borrow_mut() = Some((menu, HashMap::new(), String::new())));
        ICON.store(icon("icon").0 as isize, SeqCst);
        if let Ok(h) = CreateWindowExW(WINDOW_EX_STYLE(0), w!("OrbekTray"), w!(""), WS_OVERLAPPEDWINDOW, 0, 0, 0, 0, None, None, Some(inst), None) {
            WND.store(h.0 as isize, SeqCst);
            shell(NIM_ADD, tip);
            SetTimer(Some(h), 1, 2000, None);
        }
        refresh(&e);
        let (a, b) = (e.clone(), e.clone());
        OWN_WINDOW.store(traywin::create(move || trayview::model(&a), move |id| clicked(&b, id)), SeqCst);
        let mut m = MSG::default();
        while GetMessageW(&mut m, None, 0, 0).0 > 0 { let _ = TranslateMessage(&m); DispatchMessageW(&m); }
    }
}

// ------------------------------------------------------------------ the panel's windows
/// A Chromium-based browser already installed on the computer (Edge first: every Windows has it).
fn browser() -> Option<std::path::PathBuf> {
    let own = env("ORBEK_BROWSER");
    if !own.is_empty() { return Some(own.into()) }
    [r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe", r"BraveSoftware\Brave-Browser\Application\brave.exe"].iter()
        .flat_map(|rel| ["ProgramFiles(x86)", "ProgramFiles", "LocalAppData"].iter().map(|r| env(r)).filter(|r| !r.is_empty()).map(move |r| Path::new(&r).join(rel))).find(|p| p.is_file())
}
/// Shows the panel (or the small window) as a chromeless app window: a browser profile of its own, running only while the
/// window is open.
pub fn open_window(url: &str, data: &Path, mini: bool) -> std::io::Result<()> {
    let Some(exe) = browser() else { open_url(url); return Ok(()) };
    let mut c = Command::new(exe);
    c.arg(format!("--app={url}")).arg(format!("--user-data-dir={}", data.join(if mini { "mini-profile" } else { "panel-profile" }).display())).arg(if mini { "--window-size=380,620" } else { "--window-size=1180,820" })
        .args(["--no-first-run", "--no-default-browser-check", "--disable-sync", "--disable-background-networking", "--disable-extensions"])
        // The title bar of an app window is drawn by the browser and takes the colours of the browser's theme (a page's theme-color
        // is ignored there), so the window's profile gets a dark theme in the app's own colour instead of the default grey.
        .arg("--install-autogenerated-theme=139,108,255").args(env("ORBEK_BROWSER_FLAGS").split_whitespace());
    usage::track(c.spawn()?.id());
    spawn(tag_windows);
    Ok(())
}
/// Opens an address in the user's default browser.
pub fn open_url(u: &str) { let _ = Command::new("rundll32").arg("url.dll,FileProtocolHandler").arg(u).spawn(); }
pub fn open_folder(d: &Path) { let _ = Command::new("explorer").arg(d).spawn(); }

unsafe extern "system" fn found(h: HWND, to: LPARAM) -> BOOL {
    let read = |f: &dyn Fn(&mut [u16]) -> i32| { let mut b = [0u16; 64]; let n = f(&mut b).max(0) as usize; String::from_utf16_lossy(&b[..n]) };
    // an app window shows just the page's title; a normal tab adds " - Microsoft Edge"
    if IsWindowVisible(h).as_bool() && read(&|b| GetClassNameW(h, b)) == "Chrome_WidgetWin_1" && read(&|b| GetWindowTextW(h, b)) == APP { (*(to.0 as *mut Vec<HWND>)).push(h) }
    true.into()
}
/// The panel is an app window of Edge/Chrome. Windows groups the windows of one program under one taskbar button, so Orbek's
/// window landed under Loorek's (also a browser app window). An AppUserModelID of their own makes Orbek's windows a taskbar
/// button of their own, with Orbek's icon and name. This watches for them for a while.
fn tag_windows() {
    unsafe { let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED); }
    let end = Instant::now() + Duration::from_secs(25);
    let mut done = HashSet::new();
    while Instant::now() < end {
        let mut all: Vec<HWND> = vec![];
        unsafe { let _ = EnumWindows(Some(found), LPARAM(&mut all as *mut _ as isize)); }
        if all.iter().any(|h| !done.contains(&h.0)) {
            let own = usage::ours();
            for h in all {
                let mut pid = 0;
                unsafe { GetWindowThreadProcessId(h, Some(&mut pid)); }
                if own.contains(&pid) && !done.contains(&h.0) && tag(h).is_ok() { done.insert(h.0); } // only Orbek's own windows, never another program's
            }
        }
        nap_ms(400);
    }
}
fn tag(h: HWND) -> windows::core::Result<()> {
    const MODEL: GUID = GUID::from_u128(0x9F4C2855_9F79_4B39_A8D0_E1D42DE1D5F3);
    #[repr(C)]
    struct Text { vt: u16, r: [u16; 3], val: *const u16, pad: usize } // a PROPVARIANT holding a text
    let exe = exe().to_string_lossy().into_owned();
    unsafe {
        let ps: IPropertyStore = SHGetPropertyStoreForWindow(h)?;
        // RelaunchCommand (a pinned button starts Orbek), RelaunchDisplayNameResource, RelaunchIconResource, ID
        for (pid, s) in [(2, format!("\"{exe}\"")), (4, APP.to_string()), (3, format!("{exe},0")), (5, "Yasaiek.Orbek".to_string())] {
            let s = HSTRING::from(s);
            let v = Text { vt: 31, r: [0; 3], val: s.as_ptr(), pad: 0 }; // VT_LPWSTR
            ps.SetValue(&PROPERTYKEY { fmtid: MODEL, pid }, &v as *const Text as *const _)?;
        }
        ps.Commit()
    }
}

// ------------------------------------------------------------------ the rest
/// Adds or removes this program from the user's "start with Windows" list.
pub fn set_autostart(on: bool) -> std::io::Result<()> {
    let (k, _) = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).create_subkey_with_flags(r"Software\Microsoft\Windows\CurrentVersion\Run", winreg::enums::KEY_SET_VALUE)?;
    if on { return k.set_value(APP, &format!("\"{}\" --tray", exe().display())) }
    match k.delete_value(APP) { Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e), _ => Ok(()) }
}
/// Shows the system folder picker (through PowerShell, in front of other windows); "" when cancelled.
pub fn pick_folder(title: &str, start: &str) -> String {
    let q = |s: &str| format!("'{}'", s.replace('\'', "''").replace('\u{2019}', "\u{2019}\u{2019}"));
    let script = format!("[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object System.Windows.Forms.Form -Property @{{TopMost = $true; ShowInTaskbar = $false; Opacity = 0}}
$f.Show(); $f.Activate()
$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.Description = {}
$d.ShowNewFolderButton = $true
$d.SelectedPath = {}
if ($d.ShowDialog($f) -eq 'OK') {{ $d.SelectedPath }}
$f.Close()", q(title), q(start));
    hidden("powershell").args(["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", &script]).output().ok().filter(|o| o.status.success()).map_or(String::new(), |o| String::from_utf8_lossy(&o.stdout).trim_start_matches('\u{feff}').trim().into())
}
/// The processes of Discord Phoenix, its new app rebuilt in Rust. Phoenix is Discord.exe from the install's phoenix-<version>
/// folder, next to the app-<version> folder of the regular (Electron) Discord, or from Sunbird's DiscordPhoenix\app; after
/// Sunbird installs the build it supports, the exe is DiscordDevelopment.exe.
fn phoenix() -> Vec<u32> {
    if cfg!(debug_assertions) { if let Ok(p) = env("ORBEK_PHOENIX").parse() { return vec![p] } } // tests: a pretend Phoenix
    let path = |pid: u32| unsafe {
        let h = usage::Handle(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?);
        let (mut b, mut n) = (vec![0u16; 32768], 32768);
        QueryFullProcessImageNameW(h.0, PROCESS_NAME_FORMAT(0), PWSTR(b.as_mut_ptr()), &mut n).ok()?;
        Some(String::from_utf16_lossy(&b[..n as usize]).to_lowercase())
    };
    usage::processes().into_iter().filter(|p| matches!(p.2.as_str(), "discord.exe" | "discordptb.exe" | "discordcanary.exe" | "discorddevelopment.exe"))
        .filter(|p| path(p.0).is_some_and(|f| f.contains(r"\phoenix-") || f.contains(r"\discordphoenix\app\"))).map(|p| p.0).collect()
}
/// Phoenix's own window, or one of Orbek's, is the one being used now. Phoenix comes to the front when a button in it is
/// pressed, whatever is on the screen (a full screen game goes to the desktop): nothing is pressed in it otherwise.
pub fn phoenix_front() -> bool {
    if cfg!(debug_assertions) { let f = env("ORBEK_FRONT"); if !f.is_empty() { return Path::new(&f).exists() } } // tests: a hidden desktop has no window in front
    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(GetForegroundWindow(), Some(&mut pid)); }
    pid != 0 && (phoenix().contains(&pid) || usage::ours().contains(&pid))
}
/// Discord Phoenix's windows on the screen now.
pub fn phoenix_windows() -> Vec<HWND> {
    unsafe extern "system" fn add(h: HWND, to: LPARAM) -> BOOL { if IsWindowVisible(h).as_bool() && !IsIconic(h).as_bool() { (*(to.0 as *mut Vec<HWND>)).push(h) } true.into() }
    let (own, mut all) = (phoenix(), Vec::<HWND>::new());
    if !own.is_empty() { unsafe { let _ = EnumWindows(Some(add), LPARAM(&mut all as *mut _ as isize)); } }
    all.retain(|h| { let mut pid = 0; unsafe { GetWindowThreadProcessId(*h, Some(&mut pid)); } own.contains(&pid) });
    all
}
pub fn phoenix_running() -> bool { !phoenix().is_empty() }
/// Closes Discord Phoenix only (the regular Discord, also Discord.exe, stays).
pub fn kill_phoenix() {
    let all = phoenix();
    for p in &all { usage::kill(*p) }
    if !all.is_empty() { nap_ms(2000) }
}
