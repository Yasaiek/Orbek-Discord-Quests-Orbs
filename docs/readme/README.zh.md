<p align="center"><img src="../../docs/img/icon.png" width="104" alt=""></p>
<h1 align="center">Orbek – Discord Quests &amp; Orbs</h1>
<p align="center">Orbek 显示所有 Discord 任务——可获得 Orbs、Discord 装饰和游戏内奖励——按你喜欢的方式排序，并实时显示进度。它在 Discord 中需要的一切都能一键安装。</p>
<p align="center"><a href="../../README.md" title="English"><img src="../../docs/flags/en.svg" width="24" alt="English"></a> <a href="../../docs/readme/README.pl.md" title="Polski"><img src="../../docs/flags/pl.svg" width="24" alt="Polski"></a> <a href="../../docs/readme/README.de.md" title="Deutsch"><img src="../../docs/flags/de.svg" width="24" alt="Deutsch"></a> <a href="../../docs/readme/README.fr.md" title="Français"><img src="../../docs/flags/fr.svg" width="24" alt="Français"></a> <a href="../../docs/readme/README.es.md" title="Español"><img src="../../docs/flags/es.svg" width="24" alt="Español"></a> <a href="../../docs/readme/README.it.md" title="Italiano"><img src="../../docs/flags/it.svg" width="24" alt="Italiano"></a> <a href="../../docs/readme/README.pt.md" title="Português (BR)"><img src="../../docs/flags/pt.svg" width="24" alt="Português (BR)"></a> <a href="../../docs/readme/README.ru.md" title="Русский"><img src="../../docs/flags/ru.svg" width="24" alt="Русский"></a> <a href="../../docs/readme/README.uk.md" title="Українська"><img src="../../docs/flags/uk.svg" width="24" alt="Українська"></a> <a href="../../docs/readme/README.tr.md" title="Türkçe"><img src="../../docs/flags/tr.svg" width="24" alt="Türkçe"></a> <a href="../../docs/readme/README.ja.md" title="日本語"><img src="../../docs/flags/ja.svg" width="24" alt="日本語"></a> <a href="../../docs/readme/README.zh.md" title="简体中文"><img src="../../docs/flags/zh.svg" width="24" alt="简体中文"></a></p>
<p align="center">
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/releases/latest/download/Orbek.exe"><b>⬇ 下载 Windows 版</b></a> &nbsp;·&nbsp;
  <a href="https://yasaiek.github.io/Orbek-Discord-Quests-Orbs/"><b>🌐 网站</b></a> &nbsp;·&nbsp;
  <a href="../../CHANGELOG.md">更新日志</a> &nbsp;·&nbsp;
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/issues/new">报告问题</a> &nbsp;·&nbsp;
  <a href="#support">☕ 支持</a>
</p>
> **🔥 Discord Phoenix** – Orbek 通过 Sunbird（Phoenix 的插件加载器）在 Phoenix——用 Rust 重写的 Discord 新应用——中运行。安装 Sunbird（sunbird.tools）并用它启动一次 Discord，Orbek 面板就会显示“安装到 Phoenix”。视频、活动和游戏都能在那里完成，账号上方会显示进度面板；直播仍需要普通版 Discord。开启“自动点击领取奖励”后，奖励通过 Discord API 领取——如果 Discord 需要验证码，会打开任务页面让你点击。两个 Discord 同时打开时，Orbek 会选择你正在用的那个，并随之切换外观。

<p align="center"><img src="../../docs/img/panel.png" alt="Orbek" width="880"></p>
<table align="center"><tr>
<td align="center" valign="top"><img src="../../docs/img/settings.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="../../docs/img/badges.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="../../docs/img/mini.png" alt="" width="150"></td>
</tr></table>

## 功能

- **所有任务集中一处** – 游戏、视频和活动分页显示，附带剩余时间和实时进度环。
- **奖励一目了然** – Orbs、头像装饰、个人资料特效、游戏内物品——开始前就能看到任务给什么。
- **排序和筛选** – 最早结束、Orbs 最多、最短或最新；仅限 Discord 装饰；迷你视图和小窗口。
- **一键安装** – Orbek 会下载 Vencord、加入插件、构建并接入 Discord。无需手动安装任何东西。
- **可选的自动化** – Orbek 可以自动完成任务，还能多个同时进行。默认关闭——Discord 禁止这样做，风险自负。
- **自动更新** – 新版本来自 GitHub 发布，并用 SHA-256 校验。支持 12 种语言。
- **Discord 徽章（可选）** – Game Variety 与 Game Time，参考 rico (aboveproof) 的 BadgeFarmer。默认关闭，只在没有任务时运行——违反 Discord 规则，风险自负。

## Phoenix 与 Vencord – 哪里能用什么

Orbek 现在在两种 Discord 中能做的事。 &nbsp; <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> 可用 &nbsp; <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> 不同 &nbsp; <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> 没有

| 功能 | <img src="../../docs/img/vencord.png" width="18" height="18" align="top" alt=""> Vencord | <img src="../../docs/img/sunbird.svg" width="18" height="18" align="top" alt=""> Phoenix (Sunbird) |
| --- | --- | --- |
| **视频任务** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** |
| **游戏任务** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** – Discord 以为游戏在运行，自己计算时间 | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **不同** – Orbek 每 20 秒告诉 Discord 你在玩 – 部分游戏可能不被计算 |
| **活动任务（Discord 内的游戏）** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** |
| **直播任务** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** – 在有人观看的语音频道里 | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **没有** |
| **游戏与活动中的成就** | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **没有** – 需要你自己完成 | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **没有** – 需要你自己完成 |
| **领取奖励** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** – Orbek 替你点“领取”，验证码由你完成 | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **不同** – Orbek 自动领取；Discord 需要验证码时会打开任务页面 |
| **带汇总的领取窗口** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **没有** – 只有通知 |
| **Discord 内的奖励弹窗** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **不同** – 只有通知 |
| **Game Variety 徽章** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **不同** – Discord 的计算方式可能与普通应用不同 |
| **Game Time 徽章** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** – 个人资料显示“正在玩…” | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **不同** – 会计算，但个人资料不显示“正在玩…” |
| **Discord 内的进度与按钮** | <img src="../../docs/img/st-na.svg" width="18" height="18" align="top" alt=""> 都在 Orbek 窗口里 | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** – 账号上方的进度条和聊天旁的“Orbek”按钮 |
| **安装** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **可用** – 一键 – Orbek 全部安装 | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **不同** – 先装 Sunbird，然后一键 |

## 教程

1. **下载并运行 Orbek** – 从项目页面下载 Orbek.exe，放进单独的文件夹并运行。图标会出现在时钟旁边。
2. **点击“全部安装”** – 在安装页，Orbek 会下载 Node.js 和 Vencord、放入插件、构建并接入 Discord。需要几分钟。 Vencord 会从源码重新构建，但不会破坏你已有的东西：Vencord 设置、主题、在 Vencord 设置中启用的插件以及你的其他 userplugins（例如 DMLogger）都保持不变——Orbek 只写入自己的文件夹 src/userplugins/orbQuests。
3. **Discord 会自动重启** – 安装后 Discord 会带着 Orbek 插件重新启动。窗口底部的“Discord 已连接”会变成绿色。
4. **浏览任务** – 游戏、视频和 Orbs 奖励页签、排序以及装饰筛选。每个任务都会显示奖励、进度和剩余时间。
5. **接受并领取** – “接受任务”会接下任务。完成后点击“在 Discord 中逐个领取”——Discord 会逐个显示奖励，只有出现验证码时你才需要完成它。
6. **自动化——风险自负** – 在设置中可以让 Orbek 自动完成任务，并可多个同时进行。Discord 禁止这样做，可能收回奖励或封禁账户。
7. **迷你视图** – 把视图切换为“迷你”或打开“小窗口”，只看奖励和进度环。
8. **更新** – Orbek 会从 GitHub 自动更新。有更新的插件时会出现“更新插件”提示条。

## 常见问题

**这样做允许吗？**  
浏览和接受任务正是 Discord 自己做的事。自动完成任务违反 Discord 规则——可能收回奖励或封禁账户。

**Orbek 会看到我的 Discord 密码或令牌吗？**  
不会。一切都通过你自己 Discord 应用里的插件进行。Orbek 只从插件获得任务列表；你的令牌从不离开 Discord。

**Vencord 是什么？**  
一个流行的 Discord 电脑版模组。Orbek 的插件在其中运行；安装程序会替你装好。

**Windows 提示未知发布者。**  
该文件没有代码签名。源代码是公开的，每个发布版本都由 GitHub Actions 从源码构建。

## 从源码构建

Go 1.24 或更新版本：

```
go build -trimpath -ldflags "-H=windowsgui -s -w" -o Orbek.exe .
```

<h2 id="support">☕ 支持作者</h2>

这个应用是免费的，由一个人利用业余时间开发。如果它为你节省了时间，请我喝杯咖啡就能帮助它继续发展。谢谢！♥

<p align="center">
  <a href="https://buycoffee.to/yasai"><img src="https://buycoffee.to/btn/buycoffeeto-btn-primary.svg" alt="buycoffee.to" height="40"></a>&nbsp;
  <a href="https://ko-fi.com/E1E411UW1V"><img src="https://storage.ko-fi.com/cdn/brandasset/v2/support_me_on_kofi_blue.png" alt="Ko-fi" height="40"></a>&nbsp;
  <a href="https://buymeacoffee.com/qvhowcvxc3"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>
</p>

## 免责声明

自动完成 Discord 任务违反 Discord 规则。Orbek 与 Discord 无关。使用风险自负。
