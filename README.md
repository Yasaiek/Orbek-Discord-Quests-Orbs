<p align="center"><img src="docs/img/icon.png" width="104" alt=""></p>
<h1 align="center">Orbek – Discord Quests &amp; Orbs</h1>
<p align="center">Orbek shows all Discord quests – for Orbs, Discord cosmetics and in-game rewards – sorted the way you want, with progress you can watch live. It installs everything it needs in Discord with one click.</p>
<p align="center"><a href="README.md" title="English"><img src="docs/flags/en.svg" width="24" alt="English"></a> <a href="docs/readme/README.pl.md" title="Polski"><img src="docs/flags/pl.svg" width="24" alt="Polski"></a> <a href="docs/readme/README.de.md" title="Deutsch"><img src="docs/flags/de.svg" width="24" alt="Deutsch"></a> <a href="docs/readme/README.fr.md" title="Français"><img src="docs/flags/fr.svg" width="24" alt="Français"></a> <a href="docs/readme/README.es.md" title="Español"><img src="docs/flags/es.svg" width="24" alt="Español"></a> <a href="docs/readme/README.it.md" title="Italiano"><img src="docs/flags/it.svg" width="24" alt="Italiano"></a> <a href="docs/readme/README.pt.md" title="Português (BR)"><img src="docs/flags/pt.svg" width="24" alt="Português (BR)"></a> <a href="docs/readme/README.ru.md" title="Русский"><img src="docs/flags/ru.svg" width="24" alt="Русский"></a> <a href="docs/readme/README.uk.md" title="Українська"><img src="docs/flags/uk.svg" width="24" alt="Українська"></a> <a href="docs/readme/README.tr.md" title="Türkçe"><img src="docs/flags/tr.svg" width="24" alt="Türkçe"></a> <a href="docs/readme/README.ja.md" title="日本語"><img src="docs/flags/ja.svg" width="24" alt="日本語"></a> <a href="docs/readme/README.zh.md" title="简体中文"><img src="docs/flags/zh.svg" width="24" alt="简体中文"></a></p>
<p align="center">
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/releases/latest/download/Orbek.exe"><b>⬇ Download for Windows</b></a> &nbsp;·&nbsp;
  <a href="https://yasaiek.github.io/Orbek-Discord-Quests-Orbs/"><b>🌐 Website</b></a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a> &nbsp;·&nbsp;
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/issues/new">Report a bug</a> &nbsp;·&nbsp;
  <a href="#support">☕ Support</a>
</p>
> **🔥 Discord Phoenix** – Orbek works in Phoenix – Discord's new app rebuilt in Rust – through Sunbird, a plugin loader for it. Install Sunbird (sunbird.tools) and start Discord through it once; Orbek's panel then shows “Install for Phoenix”. Videos, activities and games work there, with a progress panel above your account; streams still need the regular Discord. With “Click Claim reward by itself” on, rewards are claimed through Discord's API – when Discord wants a captcha, the Quests page opens for your click. With both Discords open, Orbek picks the one you use and changes its look with it.

<p align="center"><img src="docs/img/panel.png" alt="Orbek" width="880"></p>
<table align="center"><tr>
<td align="center" valign="top"><img src="docs/img/settings.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="docs/img/badges.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="docs/img/mini.png" alt="" width="150"></td>
</tr></table>

## What it does

- **All quests in one place** – Games, videos and activities in tabs, with the time left and live progress rings.
- **Rewards at a glance** – Orbs, avatar decorations, profile effects, in-game items – see what a quest gives before you start it.
- **Sorting and filters** – Ending soonest, most Orbs, shortest or newest; Discord cosmetics only; a compact mini view and a small window.
- **One-click setup** – Orbek downloads Vencord, adds its plugin, builds it and hooks it into Discord. Nothing to install by hand.
- **Optional automation** – Let Orbek do quests by itself, several at once. Off by default – Discord forbids it, so it is at your own risk.
- **Updates itself** – New versions come from GitHub releases, checked against their SHA-256. 12 languages.
- **Discord badges (optional)** – Game Variety and Game Time, after BadgeFarmer by rico (aboveproof). Off by default and only when there are no quests to do – against Discord's rules, at your own risk.

## Phoenix and Vencord – what works where

What Orbek can do in each Discord today. &nbsp; <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> works &nbsp; <img src="docs/img/st-part.svg" width="18" height="18" align="top" alt=""> differently &nbsp; <img src="docs/img/st-no.svg" width="18" height="18" align="top" alt=""> not there

| Feature | <img src="docs/img/vencord.png" width="18" height="18" align="top" alt=""> Vencord | <img src="docs/img/sunbird.svg" width="18" height="18" align="top" alt=""> Phoenix (Sunbird) |
| --- | --- | --- |
| **Video quests** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** |
| **Game quests** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** – Discord thinks the game is running and counts the time itself | <img src="docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **differently** – every 20 s Orbek tells Discord you're playing – Discord may not count some games |
| **Activity quests (games inside Discord)** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** |
| **Stream quests** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** – in a voice channel where someone watches | <img src="docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **not there** |
| **Achievements in games and activities** | <img src="docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **not there** – you do these yourself | <img src="docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **not there** – you do these yourself |
| **Claiming rewards** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** – Orbek clicks “Claim” for you, you solve the captcha | <img src="docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **differently** – Orbek claims by itself; when Discord wants a captcha, it opens the Quests page |
| **Claiming window with a summary** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** | <img src="docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **not there** – a notification only |
| **Rewards popup in Discord** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** | <img src="docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **differently** – a notification only |
| **Game Variety badge** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** | <img src="docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **differently** – Discord may count it differently than in the regular app |
| **Game Time badge** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** – your profile shows “Playing…” | <img src="docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **differently** – it counts, but no “Playing…” on your profile |
| **Progress and a button inside Discord** | <img src="docs/img/st-na.svg" width="18" height="18" align="top" alt=""> all in Orbek's window | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** – a progress bar above your account and an “Orbek” button by the chat |
| **Setup** | <img src="docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **works** – one click – Orbek installs everything | <img src="docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **differently** – Sunbird first, then one click |

## Tutorial

1. **Download and run Orbek** – Download Orbek.exe from the project page, put it in a folder of its own and run it. Its icon appears next to the clock.
2. **Click “Install everything”** – On the Setup tab Orbek downloads Node.js and Vencord, puts the plugin in, builds it and hooks it into Discord. It takes a few minutes. Vencord is built again from source, but nothing you already have breaks: Vencord's settings, themes, the plugins you switched on in Vencord's settings and your other userplugins (for example DMLogger) stay as they are – Orbek only writes its own folder, src/userplugins/orbQuests.
3. **Discord restarts by itself** – After the setup Discord starts again with the Orbek plugin. “Discord connected” turns green at the bottom of the window.
4. **Browse the quests** – Games, Videos and For Orbs tabs, sorting and a cosmetics filter. Every quest shows its rewards, progress and time left.
5. **Accept and claim** – “Accept quest” takes the quest. When it's done, click “Claim one by one in Discord” – Discord shows the rewards one after another and you only solve a captcha when one appears.
6. **Automation – at your own risk** – In Settings you can let Orbek do quests by itself, several at once. Discord forbids this and may take the rewards back or ban the account.
7. **Mini view** – Switch the view to “Mini” or open “Small window” to see just the rewards and progress rings.
8. **Updates** – Orbek updates itself from GitHub. When a newer plugin is out you will see an “Update plugin” bar.

## Questions

**Is it allowed?**  
Browsing and accepting quests is exactly what Discord does itself. Doing them automatically breaks Discord's rules – it may take the rewards back or ban the account.

**Does Orbek see my Discord password or token?**  
No. Everything goes through a plugin inside your own Discord app. Orbek only gets the quest list from it; your token never leaves Discord.

**What is Vencord?**  
A popular mod for the Discord desktop app. Orbek's plugin runs in it; the setup installs it for you.

**Windows warns about an unknown publisher.**  
The file is not code-signed. The source is public and every release is built from it by GitHub Actions.

## Build from source

Go 1.24 or newer:

```
go build -trimpath -ldflags "-H=windowsgui -s -w" -o Orbek.exe .
```

<h2 id="support">☕ Support the author</h2>

This app is free and made by one person after hours. If it saves you time, a coffee helps keep it going. Thank you! ♥

<p align="center">
  <a href="https://buycoffee.to/yasai"><img src="https://buycoffee.to/btn/buycoffeeto-btn-primary.svg" alt="buycoffee.to" height="40"></a>&nbsp;
  <a href="https://ko-fi.com/E1E411UW1V"><img src="https://storage.ko-fi.com/cdn/brandasset/v2/support_me_on_kofi_blue.png" alt="Ko-fi" height="40"></a>&nbsp;
  <a href="https://buymeacoffee.com/qvhowcvxc3"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>
</p>

## Disclaimer

Doing Discord quests automatically is against Discord's rules. Orbek is not affiliated with Discord. You use it at your own risk.
