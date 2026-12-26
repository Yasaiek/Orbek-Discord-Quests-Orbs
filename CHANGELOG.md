# Changelog

## 0.7.6 (plugin 0.7.6)
- ✨ **Arrange the tiles your way.** “Edit” above the tiles on the Quests page works like in Loorek: drag them to a new place, change their width, remove them and add them back. “Restore the default layout” undoes it all.
- ⚡ **Shorter tiles.** The CPU and RAM charts now sit next to the number, so the whole row is about a third lower and more quests fit on the screen.
- 🔧 **Claiming no longer throws you out of a game (Discord Phoenix).** When Discord wants a captcha while you play, Orbek waits. It opens the Quests page and presses “Claim reward” only once you switch to Discord or Orbek yourself.
- 🔧 **Popups go away by themselves.** The popup with rewards closes after about 20 seconds of using Discord, 2 minutes at most, as if you clicked “Later”.
- ⚡ **Shorter breaks between rewards.** The next claim starts 1–1.5 s after a captcha (it was 5–8 s). Orbek now also asks for every reward without a captcha first; whether one is needed is up to Discord. After updating Orbek, click “Update plugin” in its panel.

## 0.7.5 (plugin 0.7.5)
- 🔧 **Game Variety stays at your goal.** Game Time picked a new random game after every break, and Discord counted each of them for Game Variety, so the badge kept growing past the goal. Game Time now always runs with the same game, one that is already counted, also after a restart. Games Discord has already counted stay counted.
- 🔧 **No batch counted twice.** When Orbek missed a report about reported games, it could ask for one batch too many. The plugin now says it again. After updating Orbek, click “Update plugin” in its panel.

## 0.7.4 (plugin 0.7.4)
- ✨ **Orbek clicks “Claim reward” in Discord Phoenix by itself.** When Discord wants a captcha, Orbek finds the reward on the Quests page, scrolls to it and presses the button. All that is left for you is the captcha. Your mouse and keyboard stay free.
- 🔧 **The reward window closes by itself.** After a claim Discord's window with the Orbs stayed open and covered the next reward. Orbek now closes it and goes on. If you like to look at your rewards, switch off “Close the reward window at once”: then it goes away only before the next one.
- 🔧 **A second try for refused rewards.** When Discord refuses a reward with an error such as “Unknown Message”, Orbek tries it with the button on the Quests page. After updating Orbek, click “Update plugin” in its panel; Phoenix restarts by itself.

## 0.7.3 (plugin 0.7.3)
- ✨ **A captcha no longer stops claiming in Discord Phoenix.** When Discord wants a captcha, Orbek opens the Quests page and a small window says which reward to claim. You click “Claim reward” there and solve the captcha; Orbek sees the reward come and claims the rest by itself. At the next captcha it waits for you again.
- ⚡ **Skip or stop.** The same window can skip that reward or end claiming. Without you, Orbek waits 10 minutes and leaves the rewards for later. After updating Orbek, click “Update plugin” in its panel; Phoenix restarts by itself.

## 0.7.2
- 🔧 **The update window no longer freezes.** After an update an open Orbek window could stay on “Downloading… 0.1 MB” forever, although the new version was already running. Now it switches to the new version by itself.

## 0.7.1 (plugin 0.6.9)
- ✨ **Orbek's popup in Discord Phoenix.** Rewards waiting to be claimed now show in a small window in the top right corner, with “Claim all” and “Later”, as in Discord with Vencord. It follows the same popup settings, speaks Orbek's language and stays where you drag it.
- 🔧 **No more Discord quest card in Phoenix.** With “Orbek's popup instead of Discord's quest bar” on, the card above your account goes away, also for a finished quest. It is hidden only on this computer, and the Quests page works as before. After updating Orbek, click “Update plugin” in its panel; Phoenix restarts by itself.

## 0.7.0
- 🚀 **Rewritten in Rust.** Orbek looks and works the same, but the program file is 3 times smaller and it takes less memory while it waits next to the clock.
- 🛡️ **Tougher settings.** If one saved setting gets damaged, only that one goes back to its default and the rest stay as you set them.

## 0.6.11
- 🔧 **Ready for Sunbird 0.8.7.** Newer Discord builds keep the plugins of Discord Phoenix in a new folder (Discord-PhoenixData). Orbek finds it, so the plugin installs in the right place and stays connected to the app.
- 🔧 **Removed means removed.** Taking Orbek out of Phoenix also clears the old folders Discord sets aside, so Sunbird doesn't bring the plugin back.

## 0.6.10
- ✨ **Santa follows your pointer.** A sleigh with three reindeer (and Orbek in the sack) flies after the pointer in the panel and leaves golden stars; a click makes sparks. In December it is on by itself – Settings → Themes and atmosphere switches it off, or on at any time of the year.

## 0.6.9
- ✨ **A tray window.** A right click on the icon next to the clock opens Orbek's own window: the quests being done with pictures and live progress, what comes next, your Orbs and how many are left to earn.
- ✨ **Claim from the tray.** Rewards waiting in Discord are listed at the top of that window; one click claims them.
- ✨ **Switches at hand.** Automatic quests, badges, Discord activity and reminders switch on and off in the tray. Automatic quests still have to be allowed in the panel first.
- ⚡ **A readable "what's new".** Every change has an icon that says whether it is new, improved or fixed, a short title and the details under it. Open it any time from Settings → Updates.
- 🔧 **Notifications appear again.** Windows dropped the reminder of a reward about to be lost because of a wrong field in its data.
- 🔧 **"Stop everything" in the tray really stops.** The automat could start the same quests again at once; now it leaves them alone for 3 hours, like the panel's button.

## 0.6.8 (plugin 0.6.8)
- ⚡ **Discord's Quests page is lighter.** Discord plays every quest card's video at once, also the ones off screen. The plugin pauses the videos out of sight and plays them again when you scroll to them.

## 0.6.7 (plugin 0.6.7)
- ✨ **A wait window when Discord refuses a claim.** On "Reward error" (403, code 10008) Orbek reloads Discord's quest list and claims once more. If Discord still refuses, a window shows a 10-minute countdown, "Refresh Discord" and then "Claim now"; the round goes on with the other rewards.
- 🔧 **No more lag on Discord's Quests page.** The plugin no longer scans the whole page every few seconds, and hiding Discord's quest bar is a single lookup.

## 0.6.6 (plugin 0.6.6)
- ⚡ **The Log says why a claim failed.** It quotes Discord's own answer, once per reward and round.
- 🔧 **The Log no longer fills with badge lines.** With both Discords open the same line came back every two seconds; now it is written once per game.

## 0.6.5 (plugin 0.6.5)
- ⚡ **Decorations on your own avatar in the small window.** Before, there was an empty square.
- 🔧 **"What's new" is not shown twice.** The small window did not know you had seen it in the panel.

## 0.6.4 (plugin 0.6.4)
- ⚡ **One window at a time.** The small window takes the panel's place, and its "Full window" button brings the panel back.
- 🔧 **The small window shows its quests again.** An old style stretched the Orbs picture over the whole window.
- 🔧 **A narrow panel.** The quest tabs wrap instead of running off the window.

## 0.6.3 (plugin 0.6.3)
- ⚡ **Badges look like Discord's.** Each card opens with the tier you are at, its picture and names from Discord in your language, and a bar to the next tier; the tiers below are tiles, the ones you have in colour.
- 🔧 **Discord comes to the front after a plugin update.** Before, it started again hidden in the tray.

## 0.6.2 (plugin 0.6.2)
- ⚡ **One plugin update window instead of two.** Orbek asks only about the Discord you use and updates both plugins at once when both need it.
- ⚡ **When badges show up.** The Badges page says that Discord updates profile badges only every 24–48 hours.
- 🔧 **Badges read in any language.** Before, only "Streaming" was found when Discord was not in English.

## 0.6.1 (plugin 0.6.1)
- ⚡ **Badges show where your account really is.** The hours and games come from Discord's own badge window, together with what Orbek has added since. Discord Phoenix cannot read that window, so there only Orbek's part is counted.
- ⚡ **Each badge says what it is doing.** What is being played, that the goal is reached, or why it waits.

## 0.6.0 (plugin 0.6.0)
- ✨ **The Badges tab.** Discord's Game Variety and Game Time profile badges, off by default and behind a warning: this breaks Discord's terms and may cost the badges, quest rewards or the account. Quests always come first.
- ✨ **Game Variety.** Games Discord can detect are reported as played, 20 a batch, up to the tier you click.
- ✨ **Game Time.** One game is shown as running and counted in real time, up to the tier you click. In Discord Phoenix it works without "Playing…". Streaming is not done: Discord counts only a real stream someone watches.
- ✨ **Thanks to BadgeFarmer.** The idea and the research are by rico (aboveproof) – github.com/aboveproof/BadgeFarmer; Orbek has its own code on the same principle.

## 0.5.8 (plugin 0.5.5)
- Discord locks accepting quests for a while when too many are accepted in a short time, on the whole account. Both plugins now read until when from Discord's quest list itself, and the Quests page says it in one line with the exact time ("Discord locks accepting new quests until …"). Until then Orbek tries to accept nothing (a try only makes the lock longer), then accepts by itself; quests already accepted go on. The advice no longer says to accept by hand, since that does not work during the lock either.

## 0.5.7 (plugin 0.5.4)
- A quest that did not work says why, and what to do, where you look: on its card and in a box at the top of the Quests page ("Didn't work – why, and what to do"), with "Try again" and a click that takes you to its card. The Log says it in words too. The reasons: Discord slowed or blocked the requests, accepting quests locked for a while, the enrollment refused, the game's time not counted, a game Discord does not know, desktop app only, no conversation for an activity, a kind of quest Orbek cannot do, a stream in Phoenix.
- When Discord says when to try again (a rate limit or a lock on accepting quests), Orbek waits until then and tries by itself, instead of hammering or giving up for 3 hours; accepting is not asked for again until the lock is over.
- A game Discord does not count time for no longer runs forever: after about 7.5 minutes without a heartbeat (8 minutes without progress in Phoenix) it stops with that reason.
- Quests Discord has that Orbek cannot read are no longer left out silently: the Quests page lists them, with "Refresh the list", and the Log names them. Quests hidden by the filters or the search are counted under the filters, with "Show all".
- Discord Phoenix, as other Sunbird quest plugins do it: game heartbeats every ~20 s; a claim sends the reward's platform and the quest's traffic metadata like Discord's own Claim; Discord's own reads of the quest list are taken in at once; an "Orbek" button in the chat header opens Orbek's panel, and while quests run a panel above your account shows the progress with Orbek and Stop buttons.

## 0.5.6 (plugin 0.5.3)
- Two Discords at once (the regular one with Vencord and Phoenix): Orbek no longer jumps between them every second. It works with one: the regular Discord while its window is active, otherwise Phoenix. The other one only has its log lines written, and nothing it still does is started twice. The Log says when Orbek switches.
- The panel takes on the Discord it works with by itself: its icon (Vencord or Sunbird) sits on Orbek's logo, its name stands up by "Orbek" (Vencord / Phoenix (Sunbird)), and each has its own theme, chosen in Settings → Themes ("Theme for: Vencord / Phoenix"; Phoenix starts with a new fire theme). A note says when the other Discord runs too. Vencord plugin updates are not offered while Orbek works with Phoenix.
- "Stop all" works with many quests running: the quests leave the list at once (their last request to Discord ends in the background), the link with Discord no longer waits for the quest list or for one slow command, so a stop is never stuck behind them, and what was stopped is not started again by the automat after 2 minutes. At most 10 quests run at once, "all" included, in both plugins and in Orbek; more only made Discord rate-limit everything.
- The plugin update window no longer says "Installing…" forever: when Discord already runs the newest plugin it says so, and when the update did not start it says that, with an OK button.
- Discord Phoenix: with "Click Claim reward by itself" on, rewards are claimed through Discord's API, one by one with a pause. When Discord wants a captcha (a Phoenix plugin cannot show one) or refuses, the Quests page opens for your click, as before, and the Log says which ones. Discord forbids this kind of automation.

## 0.5.5 (plugin 0.5.2)
- Claiming no longer gets stuck on a video quest: a video is done through Discord's API, so Discord's own Quests page still showed it as "Watch video", with no "Claim reward" button, and Orbek waited there until you pressed Skip. Discord now reloads its quest list as soon as a video is done, and again while Orbek looks for the claim button; a reward it still cannot find goes to the end of the round instead of holding up the others.
- Discord's "You are being rate limited" no longer fails a quest (the automat then left it alone for 3 hours): Orbek waits as long as Discord says and tries again. Quests from the queue start a few seconds apart instead of all in the same second, also with "Quests at once" set to no limit.
- Discord Phoenix: no change, the plugin only takes the new version number.

## 0.5.4 (plugin 0.5.1)
- Discord Phoenix: the plugin no longer puts an Orbek button next to Mute; Orbek opens from its tray icon as before.

## 0.5.3 (plugin 0.5.0)
- Discord Phoenix: Sunbird 0.8.2 keeps its plugins and settings in a new folder for the Phoenix of a regular Discord install (Discord\phoenix\sunbird instead of DiscordPhoenix\sunbird) and doesn't move the old ones over. Orbek now looks in the folder Sunbird really uses, so after that update it offers to install the Phoenix plugin again instead of saying it is up to date, and it installs there.

## 0.5.2 (plugin 0.5.0)
- The Setup page has a Discord Phoenix (Sunbird) part: where Orbek stands in Phoenix, one button for what's next (get Sunbird, install, update or restart through Sunbird) and its three steps.

## 0.5.1 (plugin 0.5.0)
- The button on the Discord Phoenix banner sits level in the middle of the banner.

## 0.5.0 (plugin 0.5.0)
- Discord Phoenix: Orbek works in Discord's new app through Sunbird, a plugin loader for Phoenix. Orbek finds Phoenix and Sunbird by itself; the banner on the Quests page and Settings → "Phoenix plugin (Sunbird)" install the plugin, and Phoenix restarts through Sunbird so it loads. Videos, activities and games work; streams still need the regular Discord; rewards are claimed on Phoenix's Quests page (Orbek opens it). A "Orbek" button next to Mute in Phoenix opens the panel.
- Plugin updates for both: when there's a new version, Orbek asks once, like for the Vencord plugin, and updates the one in Vencord or in Sunbird. Sunbird also takes new versions of the Phoenix plugin from Orbek's releases.
- The key the plugins use to talk to Orbek stays the same from run to run.

## 0.4.45 (plugin 0.4.16)
- Claiming: when Discord answers a claim with an error ("Something went wrong" / "Try again"), Orbek presses "Try again" itself (or the claim button once more), up to 4 times with longer and longer pauses. A reward that still fails goes to the end of the queue once, then it is skipped, so the claim window no longer gets stuck on it. A claim that gets no answer at all is tried again after 20 s. A captcha is never touched: Orbek waits while it is open, and a captcha that was not solved is left for you to click.
- Claiming: a pause of 5-8 s between claims (and retries), because many claims in a row made Discord ask for a captcha almost every time.

## 0.4.44 (plugin 0.4.15)
- Discord Phoenix: when Discord runs as Phoenix (its new app rebuilt in Rust, Nitro early access), the panel says so and how to switch back to the regular Discord – Phoenix has no Vencord, so Orbek's plugin cannot start in it. A version of Orbek for Phoenix is on the way: through Vencord if it comes to Phoenix, or as Orbek's own plugins without Vencord. The same note is on the website and in the README.

## 0.4.43 (plugin 0.4.15)
- Rewards popup in Discord: "Remind me every so often" is a switch, and the time is any number of minutes, hours or days (up to 30 days), the same way as "Look for new quests every".

## 0.4.42 (plugin 0.4.15)
- Settings → "Rewards popup in Discord": choose when Orbek's popup with rewards to claim shows up. The rules add up: when a new reward comes, again every 15 min – 4 h (also after "Later"), only from a minimum number of rewards, and when a reward is about to be lost. "About to be lost" uses the time from Reminders, so both stay in step; the popup then names the reward and how long is left.

## 0.4.41 (plugin 0.4.14)
- The summary after claiming shows cosmetics as they look: an avatar decoration on your own avatar (click to enlarge), other cosmetics as their film. The claim window's list does the same.

## 0.4.40 (plugin 0.4.13)
- Claiming all: a reward whose card Orbek could not find no longer leaves a spinner forever. Cards are also found by the reward's name (two quests of one game, e.g. Orbs and a decoration), a card whose claim button shows up late is looked at again, and after 20 s the window says to claim it by hand or skip it.
- Pictures in the claim window, the popup and the summary that do not load fall back to the quest's other pictures, then to a gift.

## 0.4.39 (plugin 0.4.12)
- Avatar decorations given as a quest reward are shown on your own avatar, the way the Shop shows them; click the preview to enlarge it. Other cosmetics that have only a film show that film.
- With the automat off, a quest Orbek could do no longer just stands still: its card says the automat is off, and the button opens Settings at that switch.
- The log notes when the automat is switched on or off.

## 0.4.38 (plugin 0.4.11)
- Setup: Vencord builds again when its folder has no .git (the source Orbek downloads as a zip) or git isn't installed. The build gets the commit and the remote from VENCORD_HASH and VENCORD_REMOTE instead of asking git. Thanks to @0xE69 (#1, #2).

## 0.4.37 (plugin 0.4.11)
- The coffee in the Support banner is animated: the saucer appears, the cup lands on it, coffee is poured in, the crema swirls and steam rises, with a few sparkles and a heart. It plays when the banner comes into view and again on hover; Settings → Performance → "Coffee animation" turns it off (the coffee then just stands there). The same coffee is on the website.

## 0.4.36 (plugin 0.4.11)
- Support the author: a ☕ Support button in the sidebar and a banner at the top of Settings with buycoffee.to, Ko-fi and Buy Me a Coffee – the link opens in your own browser. The same section is on the website and in the README, and GitHub shows a Sponsor button.

## 0.4.35 (plugin 0.4.11)
- Discord's quest bar above your activity ("Get to it! No progress yet") is gone; instead, when rewards wait to be claimed, Orbek's popup shows up in the top right corner of Discord – how many, which games, how many Orbs – with "Claim all" and "Later" (it comes back when new ones are ready). Settings → Claiming rewards → "Orbek's popup instead of Discord's quest bar" (on by default).

## 0.4.34 (plugin 0.4.10)
- Claiming happens in a window in the middle of Discord instead of a bar at the top: the reward being claimed now with its picture, a progress bar, and every reward of the round with its state (claimed, now, waiting, skipped), with Skip and Stop. It lets clicks through around it and stays under Discord's own windows, so a captcha can be solved as before; at the end the summary takes its place.

## 0.4.33 (plugin 0.4.9)
- The summary after claiming shows up again: it was emptied a moment before it opened. It now also appears after rewards you claim yourself in Discord (their window closes at once), gathered into one summary.
- The summary says what came in: "+N Orbs" and how many codes, Discord cosmetics, in-game items or Nitro, each reward with its kind, codes with "Copy" – and how many Orbs you have now (and had before).
- The snow lying on a card moves with the card at once – opening and closing the settings sections no longer leaves it hanging in the air.

## 0.4.32
- Settings → Automatic → Games: the search and the list of games are always there. Clicking a game makes the automatic do only the games you pick; unpicking the last one (or clicking "All games") goes back to all of them.

## 0.4.31 (plugin 0.4.8)
- Discord now fills the picture fields of many quests with the word "PLACEHOLDER": the plugin skips it and takes the quest's next real picture, and Orbek treats such an address as no picture – the activity on your Discord profile shows Orbek's logo instead of a grey question mark, and the remembered game list drops those dead addresses.

## 0.4.30
- Settings are sections that open and close, each with its own icon and colour; the ones you open stay open.

## 0.4.29
- Animations stop only while the window is minimised (or in the tray), not whenever another window is active.
- The quest cards' glint under the pointer is much softer.

## 0.4.28
- Steam-card feel: quest cards lean after the pointer with a shine following it, and reward pictures tilt on their own. Settings → Performance → "Card effect on pictures" switches it off.

## 0.4.27
- When the panel window is not in use (another window or a game is active, or it is minimised), every animation stops – the weather, the sky and all moving bits – and carries on when you come back. In the tray there is no window at all, so nothing is drawn.

## 0.4.26
- "Check now" sees a new version right after it is released: Orbek asks GitHub which release is the newest instead of relying on the "latest" link, which GitHub keeps pointing at the previous release for a few minutes.

## 0.4.25
- Themes and atmosphere and the Performance switches are kept in Orbek's settings, so they survive a restart.
- Leaves lying at the bottom stay on the bottom when the window changes size.

## 0.4.24
- Settings → Themes and atmosphere (the same as in Loorek): 12 colour themes for the whole panel (the classic Orbek, Loorek, Aurora, Sunset, Sakura, Ocean, Forest, Twitch, Kick, Autumn, Winter, Graphite) or Auto by the season.
- Weather in the window (off until you turn it on): snow, rain, leaves, petals or fireflies. Snow settles on the tiles and drifts at the bottom, leaves heap up, rain makes a puddle – sweep it with the mouse.
- Day and night: the background follows the real sun and moon for your time zone, with stars and the moon's real phase at night; "Play a whole day" shows it in 24 seconds. Fairy lights in December, fireworks on New Year's Eve.
- Settings → Performance: switch off animations, the glass blur or the background glows if the window is heavy for the PC.

## 0.4.23
- Settings → Claiming: "Close the reward window at once" (on by default). When on, Discord's reward window disappears straight after each claim, and once everything is claimed the plugin shows its own summary: what you got with pictures, the Orbs together, and reward codes with a Copy button.
- When off, Discord's reward window stays as usual and Orbek moves to the next reward once you close it.
- Plugin 0.4.7.

## 0.4.22
- Plugin 0.4.6: after a reward is claimed, Discord's reward window closes at once – no waiting for its reveal animation – and Orbek goes straight to the next reward.

## 0.4.21
- Plugin 0.4.5: "play a game" quests no longer stall until you open Discord's Quests page. When Orbek accepted a quest, Discord's own quest list didn't know it yet, and Discord only counts game time for quests it knows as accepted; now Orbek tells it right away and reloads that list (what opening the Quests page does).
- If Discord still sends no game-time heartbeat for 75 seconds, Orbek reloads its quest list and shows it the game again.

## 0.4.20
- The Discord status test button is gone again (the status works); the status line still says what went wrong, if anything.

## 0.4.19
- Settings → Activity on Discord: a "Test" button shows a test status in Discord for 30 seconds, whatever Orbek is doing, and says what came out (works / Discord not running / Discord refused it, with Discord's reason).
- The status line also tells what went wrong last time.

## 0.4.18
- Hand-only quests: no "Enroll" button any more (you accept and play them in Discord anyway) – "Show in Discord" is the button now.
- The activity's name is shown readably: the build tag of its developer app is dropped ("[Prod] Full-moon" → "Full Moon (Werwulf)").
- The "Do the goal in …" line and the repeated "Needed" count are gone from those cards; the note explains it all.

## 0.4.17
- When everything is installed and Discord runs the newest plugin, the Installation page leaves the menu, and if opened it just says all is set (no big install button, no steps or log).
- It comes back by itself when the plugin is out of date or Discord hasn't connected for a minute (e.g. a Discord update removed Vencord).

## 0.4.16
- Smoother CPU and RAM charts: values are averaged and softened, drawn as a rounded curve, and the curve glides to each new shape instead of jumping.
- "Check now" for updates shows that it is checking and what came out ("✓ Up to date"), and the update line says when it last checked.

## 0.4.15
- Hand-only quests ("Achievement in an activity") now say exactly why: the achievement has to be earned in the activity (a mini-game run inside Discord), the activity itself records the progress on its servers, and Discord accepts it only from there – not from Orbek or the plugin.
- The card shows the task's goal in Discord's own words (when Discord gives it) and has a "Show in Discord" button that opens Discord's quest page on that quest.
- Plugin 0.4.4: reports what each task asks and can open a quest in Discord.

## 0.4.14
- "What's new" shows file names cleanly (no code marks or doubled backslashes).

## 0.4.13
- The plugin install button is off (shows "Up to date") while Discord already runs the newest plugin; Orbek also refuses a reinstall then.
- Quests Orbek can't do by itself (e.g. "Achievement in an activity", where you have to earn the achievement yourself) get a clear note on the card, a proper name instead of the raw type, and a plain count (0 / 1) instead of minutes. The automat never picks them.

## 0.4.12
- After a plugin update Orbek no longer offers the same update again while Discord restarts: it shows that it waits for Discord to come back with the new plugin, and the install buttons stay off meanwhile.
- If Discord still runs the old plugin a few minutes after the update, Orbek says so (restart Discord or install again).

## 0.4.11
- Data now lives in `%LOCALAPPDATA%\Yasaiek\Orbek` (shared Yasaiek folder, each program in its own subfolder). Files from the old places are moved over on the first start.
- Settings → Data folder: open it, or pick another place; the data is moved and Orbek restarts.
- Quitting from the tray (or the panel) now closes Orbek's windows too.
- Orbek only ever looks at its own processes (checked by program name) and tags only its own windows: no other program, game included, is touched.
- Plugin 0.4.3: while a quest pretends to play a game, the games you really play stay visible to Discord (its overlay no longer loses them), and the pretend game gets an id no real program can have.

## 0.4.10
- Orbek keeps its files in its own Orbek-data folder. With Loorek in the same folder both programs shared `data\settings.json` and overwrote each other's settings; Orbek's files are moved over on the first start.

## 0.4.9
- Smoother CPU and RAM charts: averaged values drawn as a soft curve with a round marker, never cut off at the edges.
- In a narrower window the three Orb tiles stay in one row and CPU and RAM sit side by side below them.
- Dialog buttons no longer show a white frame when the window opens (Enter still confirms).

## 0.4.8
- Five counter tiles fit in one row again; the mini window has no claim bar.
- Guide: the claim step describes claiming one by one.

## 0.4.7
- CPU and RAM tiles show a small chart of the last minutes, with min and max chips under it.
- The counter tiles wrap onto the next row in a narrow window instead of being cut off.

## 0.4.6
- When a newer plugin comes with Orbek, the panel asks once whether to update it now (it says Discord will restart). Yes shows the update in a window: the steps and the live log, like the setup; then "Done".
- "Update plugin" buttons use the same window.

## 0.4.5
- Update screen: while Orbek downloads a new version the panel shows a progress window (downloading with MB, then installing and restarting).
- After the update a "What's new" window lists the changes since your previous version.

## 0.4.4
- An empty list says what's going on: "All done!" when every quest is finished, "No quests right now" when Discord has none (both say when Orbek checks again), and only when the tab, search or a filter hides the rest – that, with a "Show all" button.

## 0.4.3
- Claiming one by one: the plugin presses "Claim reward" itself (Settings → Claiming rewards); a captcha, when Discord shows one, is yours to solve. If Discord doesn't give the reward, the bar says so and waits for your click.

## 0.4.2
- Reminders: when a quest is done but its reward isn't claimed and the quest ends within 24 h (or 6, 12, 48 h – Settings → Reminders), Orbek shows a Windows notification with a sound, plays a sound in the open panel and offers to claim one by one. Once per quest.

## 0.4.1
- Claiming one by one: the "Congratulations" window closes by itself and the next reward's claim button is selected – press Enter or click to claim it.

## 0.4.0
- Automatic claiming removed: Discord refuses claims that a person didn't click.
- Instead: "Claim one by one in Discord". Orbek opens Discord's quests page, scrolls to the first reward waiting, highlights it and shows a bar "Claim … 1/5" (Skip, End). You click "Claim reward" in Discord; once Discord gives it, the next one comes up.

## 0.3.9
- Claim test tries up to three rewards (phone-video quests last) and both places Discord claims from; one quest Discord refuses no longer stops the others – it waits 6 hours and goes to the journal.

## 0.3.8
- Claiming goes through Discord's own claim function (the one behind its "Claim reward" button), which adds the sealed data Discord wants for each quest. If Discord asks for a captcha, it shows it itself. Needs Discord's quests page opened once.

## 0.3.7
- Anonymous statistics for the website (on by default, Settings → "Send anonymous statistics"): every 15 minutes a random installation number, the version and the average CPU and RAM use. The site shows how many copies run now and their average use.

## 0.3.6
- The Orbs icon is animated; Settings → "Animated Orbs icon" switches it to a still picture.

## 0.3.5
- Discord's Orbs picture everywhere in the app: counters, rewards, tabs, labels.
- Claiming learns from Discord: claim one reward by hand in Discord and the plugin copies exactly how Discord asks for it. When the default way is refused, the panel says so. Details go to data/claim-debug.json.
- The plugin remembers which Orbs tile Discord shows for which amount.

## 0.3.4
- CPU and RAM have their own tiles: now, lowest and highest since start, with a range bar.
- The claim test no longer hangs: with an old plugin it says to update the plugin, and without an answer it stops after 45 s.

## 0.3.3
- After an update the open panel reloads itself, so the new version shows right away.
- The tray menu is dark (with the colourful icons), also when Windows uses the light theme.

## 0.3.2
- Coloured buttons no longer show a thin line at their left edge.

## 0.3.1
- Discord activity is on: Orbek's own Discord application is built in (Settings → Discord activity).

## 0.3.0
- Quests page: counters for your Orbs, rewards waiting to be claimed and rewards in quests not done yet (Orbs plus cosmetics, in-game items, codes), and PC usage now, lowest and highest.
- Settings redone: tick-box chips for rewards, tasks and games ("All games" or only the ticked ones), "how many at once" as buttons.
- Claiming (experimental) has its own card: when switched on it is tested first; if Discord wants a captcha or refuses, it switches itself off and says why. "Test now" button.
- How often to look for new quests: minutes, hours or days.
- Discord activity (Rich Presence): shown only while Orbek does a quest – quest, progress, Orbs, a "Get Orbek" button; each part can be switched off. Turns on once Orbek's Discord application is set.
- The plugin looks harder for Discord's own Orbs picture and notes what it saw (data/orb-debug.json).
- Colourful tray menu icons; nicer buttons; guide steps with icon tiles (also on the website).

## 0.2.3
- Games in the automat's filter show the game's tile; reward kinds have coloured icons (Orbs with Discord's own picture).

## 0.2.2
- Settings → Automat: choose which rewards (Orbs, Discord cosmetics, in-game items, codes, other), which tasks (videos, playing, activities, streaming) and which games (all, only chosen, all but chosen – from the games Orbek has seen) the automat takes.
- Experimental: claim finished quests by themselves, with Discord's own request. If Discord wants a captcha, it shows it in Discord or Orbek opens the quests page.
- Right-click menu in the tray: state, PC usage, open, small window, stop everything, updates, website, folder, quit – with icons.
- PC usage (CPU and RAM of Orbek with its windows) on the quests page and in the tray.
- Discord's own Orbs pictures: the colourful reward tile, or Discord's Orbs sign until the tile is seen.
- Progress on one line: time, bar and the ring centred together.
- Language picker with flags.

## 0.2.1
- Fixed: the setup stopped at "pnpm install" (Cannot find module …pnpm.cjs). New npm versions block pnpm 12's install script; Orbek now runs pnpm from its own Node entry, which needs no script.
- Orbek has its own taskbar button instead of landing under another browser-app window (e.g. Loorek).
- Every quest says what to do and what you get, like Discord does ("Play X for 15 min to win: 700 Orbs").
- Orbs show Discord's own Orbs picture: the plugin picks it up from Discord's quests page once you have opened it.
- The live preview on the site has pictures on every quest.

## 0.2.0
- Progress is live: the plugin reports every second and the rings and bars move smoothly between reports.
- Settings: how many quests Orbek may do at once (1–50 or all).
- A progress ring next to the minutes and the bar on every quest.
- Mini view (just rewards and rings, side by side) and a small always-at-hand window.
- Sorting menu (ending soonest, most Orbs, shortest, newest) with icons; Discord cosmetics filter; hide claimed and ended.
- Setup tab: one click downloads Node.js and Vencord, adds the Orbek plugin, builds it, hooks it into Discord and turns it on. "Update plugin" when a newer plugin is out.
- Guide tab with the whole tutorial.
- Orbek updates itself from GitHub releases (checked with SHA-256).
- 12 languages.
- New look, Discord-like Orbs icon, bigger planet icon, own dialog windows instead of the browser's.

## 0.1.0
- First version: Discord quests in a separate window, with a Vencord plugin as the bridge.
