<p align="center"><img src="../../docs/img/icon.png" width="104" alt=""></p>
<h1 align="center">Orbek – Discord Quests &amp; Orbs</h1>
<p align="center">OrbekはDiscordのすべてのクエスト（Orbs、Discordコスメ、ゲーム内報酬）を好きな順に並べ、進行状況をリアルタイムで表示します。Discordに必要なものはワンクリックでインストールします。</p>
<p align="center"><a href="../../README.md" title="English"><img src="../../docs/flags/en.svg" width="24" alt="English"></a> <a href="../../docs/readme/README.pl.md" title="Polski"><img src="../../docs/flags/pl.svg" width="24" alt="Polski"></a> <a href="../../docs/readme/README.de.md" title="Deutsch"><img src="../../docs/flags/de.svg" width="24" alt="Deutsch"></a> <a href="../../docs/readme/README.fr.md" title="Français"><img src="../../docs/flags/fr.svg" width="24" alt="Français"></a> <a href="../../docs/readme/README.es.md" title="Español"><img src="../../docs/flags/es.svg" width="24" alt="Español"></a> <a href="../../docs/readme/README.it.md" title="Italiano"><img src="../../docs/flags/it.svg" width="24" alt="Italiano"></a> <a href="../../docs/readme/README.pt.md" title="Português (BR)"><img src="../../docs/flags/pt.svg" width="24" alt="Português (BR)"></a> <a href="../../docs/readme/README.ru.md" title="Русский"><img src="../../docs/flags/ru.svg" width="24" alt="Русский"></a> <a href="../../docs/readme/README.uk.md" title="Українська"><img src="../../docs/flags/uk.svg" width="24" alt="Українська"></a> <a href="../../docs/readme/README.tr.md" title="Türkçe"><img src="../../docs/flags/tr.svg" width="24" alt="Türkçe"></a> <a href="../../docs/readme/README.ja.md" title="日本語"><img src="../../docs/flags/ja.svg" width="24" alt="日本語"></a> <a href="../../docs/readme/README.zh.md" title="简体中文"><img src="../../docs/flags/zh.svg" width="24" alt="简体中文"></a></p>
<p align="center">
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/releases/latest/download/Orbek.exe"><b>⬇ Windows版をダウンロード</b></a> &nbsp;·&nbsp;
  <a href="https://yasaiek.github.io/Orbek-Discord-Quests-Orbs/"><b>🌐 ウェブサイト</b></a> &nbsp;·&nbsp;
  <a href="../../CHANGELOG.md">変更履歴</a> &nbsp;·&nbsp;
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/issues/new">バグを報告</a> &nbsp;·&nbsp;
  <a href="#support">☕ 支援する</a>
</p>
> **🔥 Discord Phoenix** – Orbek は Phoenix（Rust で作り直された Discord の新アプリ）で、そのプラグインローダー Sunbird を通じて動きます。Sunbird（sunbird.tools）をインストールして一度それで Discord を起動すると、Orbek のパネルに「Phoenix にインストール」が表示されます。動画・アクティビティ・ゲームが動作し、アカウントの上に進捗パネルが出ます。配信は通常版 Discord が必要です。「報酬受け取りを自動クリック」が有効なら Discord の API で報酬を受け取り、CAPTCHA が必要な場合は Orbek がクエストページでボタンを押し、あなたは CAPTCHA を解くだけです。両方の Discord が開いていると、Orbek は使っている方を選び、見た目も合わせて切り替えます。

<p align="center"><img src="../../docs/img/panel.png" alt="Orbek" width="880"></p>
<table align="center"><tr>
<td align="center" valign="top"><img src="../../docs/img/settings.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="../../docs/img/badges.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="../../docs/img/mini.png" alt="" width="150"></td>
</tr></table>

## できること

- **すべてのクエストを一か所に** – ゲーム・動画・アクティビティをタブで、残り時間とリアルタイムの進行リング付きで。
- **報酬がひと目でわかる** – Orbs、アバターデコ、プロフィールエフェクト、ゲーム内アイテム – 始める前に何がもらえるか分かります。
- **並べ替えとフィルター** – 終了が早い順、Orbsが多い順、短い順、新しい順。Discordコスメのみ、ミニ表示、小さいウィンドウ。
- **ワンクリックでセットアップ** – OrbekがVencordをダウンロードし、プラグインを追加してビルドし、Discordに組み込みます。手作業は不要です。
- **オプションの自動化** – Orbekにクエストを自動で、複数同時に実行させられます。初期設定はオフ – Discordが禁止しているため自己責任で。
- **自動でアップデート** – 新しいバージョンはGitHubのリリースから取得し、SHA-256で確認します。12言語対応。
- **Discord バッジ（任意）** – Game Variety と Game Time。rico (aboveproof) の BadgeFarmer を参考にしています。既定で無効、クエストがないときだけ動作 – Discord の規約違反、自己責任で。

## Phoenix と Vencord – どこで何が動くか

今日 Orbek がそれぞれの Discord でできること。 &nbsp; <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> 動作 &nbsp; <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> 異なる &nbsp; <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> なし

| 機能 | <img src="../../docs/img/vencord.png" width="18" height="18" align="top" alt=""> Vencord | <img src="../../docs/img/sunbird.svg" width="18" height="18" align="top" alt=""> Phoenix (Sunbird) |
| --- | --- | --- |
| **動画クエスト** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** |
| **ゲームクエスト** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** – Discord がゲーム起動中と認識し、自分で時間を数えます | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **異なる** – Orbek が 20 秒ごとに「プレイ中」と Discord に伝えます – 一部のゲームは数えられないことがあります |
| **アクティビティクエスト（Discord 内のゲーム）** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** |
| **配信クエスト** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** – 誰かが見ているボイスチャンネルで | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **なし** |
| **ゲーム・アクティビティの実績** | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **なし** – 自分で行います | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **なし** – 自分で行います |
| **報酬の受け取り** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** – Orbek が代わりに「受け取る」を押し、CAPTCHA はあなたが解きます | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **異なる** – Orbek が自動で受け取り、CAPTCHA が必要ならクエストページであなたが解き、残りは Orbek が受け取ります |
| **まとめ付きの受け取りウィンドウ** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **なし** – 通知のみ |
| **Discord 内の報酬ポップアップ** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** |
| **Game Variety バッジ** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **異なる** – 通常のアプリとは数え方が違う可能性があります |
| **Game Time バッジ** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** – プロフィールに「プレイ中」が表示されます | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **異なる** – 数えられますが、プロフィールに「プレイ中」は出ません |
| **Discord 内の進捗とボタン** | <img src="../../docs/img/st-na.svg" width="18" height="18" align="top" alt=""> すべて Orbek のウィンドウで | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** – アカウントの上の進捗バーとチャット横の「Orbek」ボタン |
| **導入** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **動作** – ワンクリック – Orbek がすべて導入 | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **異なる** – 先に Sunbird、その後ワンクリック |

## チュートリアル

1. **Orbekをダウンロードして起動** – プロジェクトページからOrbek.exeをダウンロードし、専用のフォルダーに入れて起動します。時計の横にアイコンが表示されます。
2. **「すべてインストール」をクリック** – セットアップタブでOrbekがNode.jsとVencordをダウンロードし、プラグインを入れてビルドし、Discordに組み込みます。数分かかります。 Vencord はソースから再ビルドされますが、既存のものは壊れません。Vencord の設定・テーマ・Vencord の設定でオンにしたプラグイン・ほかの userplugins（例: DMLogger）はそのまま残ります。Orbek が書き込むのは自分のフォルダー src/userplugins/orbQuests だけです。
3. **Discordが自動で再起動** – セットアップ後、DiscordがOrbekプラグイン付きで再起動します。ウィンドウ下部の「Discord接続中」が緑になります。
4. **クエストを見る** – ゲーム・動画・Orbsタブ、並べ替え、コスメのフィルター。各クエストに報酬、進行状況、残り時間が表示されます。
5. **受注して受け取る** – 「クエストを受ける」でクエストを受注します。完了したら「Discordで順番に受け取る」をクリック – Discordが報酬を順番に表示し、CAPTCHAが出たときだけ解きます。
6. **自動化 – 自己責任で** – 設定でOrbekにクエストを自動で、複数同時に実行させられます。Discordはこれを禁止しており、報酬の取り消しやアカウント停止の可能性があります。
7. **ミニ表示** – 表示を「ミニ」に切り替えるか「小さいウィンドウ」を開くと、報酬と進行リングだけが見られます。
8. **アップデート** – OrbekはGitHubから自動で更新されます。新しいプラグインが出ると「プラグインを更新」のバーが表示されます。

## よくある質問

**使っても大丈夫？**  
クエストの閲覧や受注はDiscord自身がしていることと同じです。自動で実行するのはDiscordのルール違反で、報酬の取り消しやアカウント停止の可能性があります。

**OrbekはDiscordのパスワードやトークンを見ますか？**  
いいえ。すべてあなたのDiscordアプリ内のプラグインを通ります。Orbekが受け取るのはクエスト一覧だけで、トークンはDiscordの外に出ません。

**Vencordとは？**  
PC版Discordアプリ向けの人気のMODです。Orbekのプラグインはその中で動き、セットアップが代わりにインストールします。

**Windowsが不明な発行元と警告します。**  
ファイルにはコード署名がありません。ソースは公開されており、各リリースはGitHub Actionsでビルドされます。

## ソースからビルド

Rust 1.88以降：

```
cargo build --release
```

<h2 id="support">☕ 作者を支援</h2>

このアプリは無料で、ひとりが空き時間に作っています。役に立ったら、コーヒー1杯が開発を続ける力になります。ありがとう！♥

<p align="center">
  <a href="https://buycoffee.to/yasai"><img src="https://buycoffee.to/btn/buycoffeeto-btn-primary.svg" alt="buycoffee.to" height="40"></a>&nbsp;
  <a href="https://ko-fi.com/E1E411UW1V"><img src="https://storage.ko-fi.com/cdn/brandasset/v2/support_me_on_kofi_blue.png" alt="Ko-fi" height="40"></a>&nbsp;
  <a href="https://buymeacoffee.com/qvhowcvxc3"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>
</p>

## 免責事項

Discordのクエストを自動で実行することはDiscordのルールに反します。OrbekはDiscordとは関係ありません。自己責任でご利用ください。
