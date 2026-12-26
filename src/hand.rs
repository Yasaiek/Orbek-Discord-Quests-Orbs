//! Discord Phoenix: presses "Claim reward" on the Quests page and closes the reward window afterwards. Phoenix describes
//! its buttons to Windows for screen readers (UI Automation), so this needs no mouse, no keys and no focus. A captcha is
//! never touched: the plugin waits until the person has solved it.
use crate::{engine::{Engine, Sync}, i18n::say, util::*, win};
use serde::Deserialize;
use std::{sync::{Arc, Mutex}, time::{Duration, Instant}};
use windows::{core::Interface, Win32::{Foundation::*, System::{Com::*, Variant::VARIANT}, UI::{Accessibility::*, WindowsAndMessaging::*}}};

/// The reward the Phoenix plugin waits for ("" = none).
#[derive(Clone, Default, Deserialize)]
#[serde(default)]
pub struct Ask { id: String, name: String }

struct Now { id: String, state: &'static str, turn: u64 }
static NOW: Mutex<Now> = Mutex::new(Now { id: String::new(), state: "", turn: 0 });
const PAGE: Duration = Duration::from_secs(45); // looked for that long on an open Quests page

/// "Claim Reward" in every language of Discord.
const CLAIM: [&str; 30] = ["Вземи награда", "Vyzvednout odměnu", "Indløs belønning", "Belohnung beanspruchen", "Διεκδίκησε την ανταμοιβή", "Claim Reward", "Reclamar recompensa", "Obtener recompensa",
    "Lunasta palkinto", "Récupérer la récompense", "रिवॉर्ड क्लेम करें", "Uzmi nagradu", "Jutalom beváltása", "Riscatta ricompensa", "報酬を受け取る", "보상 받기", "Atsiimti apdovanojimą", "Beloning claimen",
    "Hent premie", "Odbierz nagrodę", "Reivindicar recompensa", "Revendică recompensa", "Получить награду", "Hämta belöning", "รับรางวัล", "Ödülü Al", "Отримати нагороду", "Nhận phần thưởng", "领取奖励",
    "領取獎勵"];
/// "Copy Quest Link", a button of the reward window.
const LINK: [&str; 29] = ["Копиране на линк към куест", "Kopírovat odkaz na úkol", "Kopier missionslink", "Quest-Link kopieren", "Αντιγραφή συνδέσμου Αποστολής", "Copy Quest Link",
    "Copiar enlace de misión", "Kopioi tehtävälinkki", "Copier le lien de la quête", "क्वेस्ट लिंक कॉपी करें", "Kopiraj link misije", "Küldetéshivatkozás másolása", "Copia il link della missione",
    "クエストリンクをコピー", "퀘스트 링크 복사", "Kopijuoti misijos nuorodą", "Missielink kopiëren", "Kopier oppdragslenke", "Kopiuj link do zadania", "Copiar link de missão", "Copiază linkul misiunii",
    "Копировать ссылку на задание", "Kopiera uppdragslänk", "คัดลอกลิงก์ภารกิจ", "Görev bağlantısını kopyala", "Копіювати посилання квесту", "Sao Chép Liên Kết Nhiệm Vụ", "复制任务链接", "複製任務連結"];
/// "Close".
const CLOSE: [&str; 29] = ["Затвори", "Zavřít", "Luk", "Schließen", "Κλείσιμο", "Close", "Cerrar", "Sulje", "Fermer", "बंद करें", "Zatvori", "Bezárás", "Chiudi", "閉じる", "닫기", "Uždaryti", "Sluiten",
    "Lukk", "Zamknij", "Fechar", "Închide", "Закрыть", "Stäng", "ปิด", "Kapat", "Закрити", "Tắt", "关闭", "關閉"];

/// A report of the plugin: starts what it asks for and says how far that is.
pub fn step(e: &Arc<Engine>, s: &Sync) -> J {
    let ask = &s.hand;
    let mut n = lock(&NOW);
    if n.id != ask.id {
        let was = std::mem::replace(&mut n.id, ask.id.clone());
        n.turn += 1;
        n.state = "";
        let (turn, e) = (n.turn, e.clone());
        if !ask.id.is_empty() {
            let (ask, names) = (ask.clone(), s.quests.iter().map(|q| q.name.to_lowercase()).filter(|n| n.chars().count() > 2).collect::<Vec<_>>());
            spawn(move || press(&e, &ask, &names, turn));
        } else if s.quests.iter().any(|q| q.id == was && q.claimed_at > 0) && e.lock().set.fast_close {
            spawn(move || if let Ok(ui) = Ui::new() { ui.close(Duration::from_secs(15), false, &|| on(&e, turn)); });
        }
    }
    json!({"id": n.id, "state": n.state})
}
fn on(e: &Engine, turn: u64) -> bool { lock(&NOW).turn == turn && !e.lock().closing }
fn set(turn: u64, state: &'static str) { let n = &mut *lock(&NOW); if n.turn == turn { n.state = state } }

fn press(e: &Engine, ask: &Ask, names: &[String], turn: u64) {
    let Ok(ui) = Ui::new() else { return };
    let go = || on(e, turn);
    ui.close(Duration::ZERO, true, &go); // the last reward's window, when it was left open: it covers the page
    let name = ask.name.to_lowercase();
    let (mut since, mut last, mut same, mut top) = (None, vec![], 0, false);
    while go() {
        if !win::phoenix_front() { (since, same) = (None, 0); nap_ms(400); continue } // in a game or another program: the reward waits
        let mut page = None;
        for h in win::phoenix_windows() {
            let all = ui.scan(h);
            let cards: Vec<&El> = all.iter().filter(|x| x.kind == UIA_GroupControlTypeId && x.r.bottom - x.r.top > 150 && names.iter().any(|n| x.name.contains(n.as_str()))).collect();
            if cards.is_empty() { continue }
            // this quest's card, not one of a longer name ("Fortnite" and "Fortnite Reload")
            let mine = |x: &El| x.name.contains(&name) && !names.iter().any(|n| n.len() > name.len() && n.contains(&name) && x.name.contains(n.as_str()));
            let hit = cards.iter().filter(|c| mine(c)).find_map(|c| all.iter().find(|b| b.is(&CLAIM) && inside(&b.r, &c.r)));
            if let Some(b) = hit {
                if !go() { return }
                if !win::phoenix_front() { page = None; break }
                if b.press() { set(turn, "pressed"); e.log.info(say("L.handPressed", &[&ask.name])); return }
            }
            page = Some((h, cards.iter().map(|c| (c.name.clone(), c.r.top)).collect::<Vec<_>>()));
            break;
        }
        let Some((h, sig)) = page else { // the Quests page is not on the screen (yet), or a reward window left open covers it
            ui.close(Duration::ZERO, true, &go);
            nap_ms(600);
            continue
        };
        if since.get_or_insert_with(Instant::now).elapsed() > PAGE || same >= 4 { break }
        // Phoenix describes only the cards near the screen: from the top down, a piece at a time
        same = if sig == last { same + 1 } else { 0 };
        last = sig;
        wheel(h, if top { -6 } else { 200 });
        top = true;
        nap_ms(450);
    }
    if go() { set(turn, "missing"); e.log.info(say("L.handMissing", &[&ask.name])) }
}
fn inside(b: &RECT, c: &RECT) -> bool { let (x, y) = ((b.left + b.right) / 2, (b.top + b.bottom) / 2); x >= c.left && x <= c.right && y >= c.top && y <= c.bottom }
/// Scrolls the page in the middle of a window, whatever the mouse is over.
fn wheel(h: HWND, notches: i32) {
    let mut r = RECT::default();
    unsafe {
        if GetWindowRect(h, &mut r).is_err() { return }
        let (x, y) = (r.left + (r.right - r.left) * 6 / 10, r.top + (r.bottom - r.top) * 6 / 10); // right of the channel list
        let _ = PostMessageW(Some(h), WM_MOUSEWHEEL, WPARAM(((notches * 120) as i16 as u16 as usize) << 16), LPARAM(((y as i16 as u16 as isize) << 16) | x as i16 as u16 as isize));
    }
}

/// One button, card (a group) or window drawn over the page.
struct El { e: IUIAutomationElement, kind: UIA_CONTROLTYPE_ID, on: bool, name: String, r: RECT }
impl El {
    /// A button with one of these texts.
    fn is(&self, names: &[&str]) -> bool { self.kind == UIA_ButtonControlTypeId && self.on && names.iter().any(|n| n.to_lowercase() == self.name) }
    fn press(&self) -> bool { unsafe { self.e.GetCurrentPattern(UIA_InvokePatternId).and_then(|p| p.cast::<IUIAutomationInvokePattern>()).and_then(|p| p.Invoke()).is_ok() } }
}
struct Ui { a: IUIAutomation, what: IUIAutomationCondition, cache: IUIAutomationCacheRequest }
impl Ui {
    fn new() -> windows::core::Result<Ui> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let a: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?;
            let kind = |k: UIA_CONTROLTYPE_ID| a.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(k.0));
            let what = a.CreateOrCondition(&a.CreateOrCondition(&kind(UIA_ButtonControlTypeId)?, &kind(UIA_GroupControlTypeId)?)?, &kind(UIA_WindowControlTypeId)?)?;
            let cache = a.CreateCacheRequest()?;
            for p in [UIA_ControlTypePropertyId, UIA_NamePropertyId, UIA_IsEnabledPropertyId, UIA_BoundingRectanglePropertyId] { cache.AddProperty(p)? }
            Ok(Ui { a, what, cache })
        }
    }
    fn scan(&self, h: HWND) -> Vec<El> {
        let read = || unsafe {
            let all = self.a.ElementFromHandle(h)?.FindAllBuildCache(TreeScope_Descendants, &self.what, &self.cache)?;
            (0..all.Length()?).map(|i| {
                let e = all.GetElement(i)?;
                Ok(El { kind: e.CachedControlType()?, on: e.CachedIsEnabled()?.as_bool(), name: e.CachedName()?.to_string().trim().to_lowercase(), r: e.CachedBoundingRectangle()?, e })
            }).collect::<windows::core::Result<Vec<El>>>()
        };
        read().unwrap_or_default()
    }
    /// Closes the reward window; waits up to `wait` for it to come. It is a window inside Phoenix's own, and while it is open
    /// Phoenix describes nothing else of the page. sure: only one with the reward window's "Copy Quest Link" in it.
    fn close(&self, wait: Duration, sure: bool, go: &dyn Fn() -> bool) {
        let (mut end, mut sure) = (Instant::now() + wait, sure);
        loop {
            if !win::phoenix_front() { // back in the game: the window stays until Discord is used again
                if wait.is_zero() || !go() { return }
                (end, sure) = (end.max(Instant::now() + Duration::from_secs(2)), true);
                nap_ms(400);
                continue
            }
            for h in win::phoenix_windows() {
                let all = self.scan(h);
                let hit = all.iter().filter(|w| w.kind == UIA_WindowControlTypeId).find_map(|w| {
                    let has = |names: &[&str]| all.iter().find(|b| b.is(names) && inside(&b.r, &w.r));
                    has(&CLOSE).filter(|_| !sure || has(&LINK).is_some())
                });
                if let Some(b) = hit { if go() && win::phoenix_front() && b.press() { return nap_ms(500) } }
            }
            if !go() || Instant::now() >= end { return }
            nap_ms(400);
        }
    }
}
