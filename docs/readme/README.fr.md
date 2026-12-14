<p align="center"><img src="../../docs/img/icon.png" width="104" alt=""></p>
<h1 align="center">Orbek – Discord Quests &amp; Orbs</h1>
<p align="center">Orbek affiche toutes les quêtes Discord – pour des Orbs, des cosmétiques Discord et des récompenses en jeu – triées comme tu veux, avec la progression en direct. Il installe tout ce qu'il lui faut dans Discord en un clic.</p>
<p align="center"><a href="../../README.md" title="English"><img src="../../docs/flags/en.svg" width="24" alt="English"></a> <a href="../../docs/readme/README.pl.md" title="Polski"><img src="../../docs/flags/pl.svg" width="24" alt="Polski"></a> <a href="../../docs/readme/README.de.md" title="Deutsch"><img src="../../docs/flags/de.svg" width="24" alt="Deutsch"></a> <a href="../../docs/readme/README.fr.md" title="Français"><img src="../../docs/flags/fr.svg" width="24" alt="Français"></a> <a href="../../docs/readme/README.es.md" title="Español"><img src="../../docs/flags/es.svg" width="24" alt="Español"></a> <a href="../../docs/readme/README.it.md" title="Italiano"><img src="../../docs/flags/it.svg" width="24" alt="Italiano"></a> <a href="../../docs/readme/README.pt.md" title="Português (BR)"><img src="../../docs/flags/pt.svg" width="24" alt="Português (BR)"></a> <a href="../../docs/readme/README.ru.md" title="Русский"><img src="../../docs/flags/ru.svg" width="24" alt="Русский"></a> <a href="../../docs/readme/README.uk.md" title="Українська"><img src="../../docs/flags/uk.svg" width="24" alt="Українська"></a> <a href="../../docs/readme/README.tr.md" title="Türkçe"><img src="../../docs/flags/tr.svg" width="24" alt="Türkçe"></a> <a href="../../docs/readme/README.ja.md" title="日本語"><img src="../../docs/flags/ja.svg" width="24" alt="日本語"></a> <a href="../../docs/readme/README.zh.md" title="简体中文"><img src="../../docs/flags/zh.svg" width="24" alt="简体中文"></a></p>
<p align="center">
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/releases/latest/download/Orbek.exe"><b>⬇ Télécharger pour Windows</b></a> &nbsp;·&nbsp;
  <a href="https://yasaiek.github.io/Orbek-Discord-Quests-Orbs/"><b>🌐 Site</b></a> &nbsp;·&nbsp;
  <a href="../../CHANGELOG.md">Changements</a> &nbsp;·&nbsp;
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/issues/new">Signaler un bug</a> &nbsp;·&nbsp;
  <a href="#support">☕ Soutenir</a>
</p>
> **🔥 Discord Phoenix** – Orbek marche dans Phoenix – la nouvelle appli de Discord réécrite en Rust – via Sunbird, un chargeur de plugins pour elle. Installe Sunbird (sunbird.tools) et lance Discord une fois par lui ; le panneau d'Orbek affiche alors « Installer pour Phoenix ». Vidéos, activités et jeux y marchent, avec un panneau de progression au-dessus de ton compte ; les streams demandent toujours le Discord normal. Avec « Cliquer tout seul sur Récupérer » activé, les récompenses sont récupérées via l'API de Discord – si Discord veut un captcha, la page des quêtes s'ouvre pour ton clic. Avec les deux Discord ouverts, Orbek prend celui que tu utilises et change d'apparence avec lui.

<p align="center"><img src="../../docs/img/panel.png" alt="Orbek" width="880"></p>
<table align="center"><tr>
<td align="center" valign="top"><img src="../../docs/img/settings.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="../../docs/img/badges.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="../../docs/img/mini.png" alt="" width="150"></td>
</tr></table>

## Ce qu'il fait

- **Toutes les quêtes au même endroit** – Jeux, vidéos et activités par onglets, avec le temps restant et des anneaux de progression en direct.
- **Les récompenses d'un coup d'œil** – Orbs, décorations d'avatar, effets de profil, objets en jeu – vois ce que donne une quête avant de la commencer.
- **Tri et filtres** – Finissent bientôt, le plus d'Orbs, les plus courtes ou les plus récentes ; cosmétiques Discord seulement ; vue mini et petite fenêtre.
- **Installation en un clic** – Orbek télécharge Vencord, ajoute son plugin, le compile et le branche sur Discord. Rien à installer à la main.
- **Automatisation au choix** – Orbek peut faire les quêtes tout seul, plusieurs à la fois. Désactivée par défaut – Discord l'interdit, donc à tes risques.
- **Se met à jour tout seul** – Les nouvelles versions viennent des releases GitHub, vérifiées par SHA-256. 12 langues.
- **Badges Discord (optionnel)** – Game Variety et Game Time, d'après BadgeFarmer de rico (aboveproof). Désactivé par défaut et seulement quand il n'y a pas de quêtes – contre les règles de Discord, à tes risques.

## Phoenix et Vencord – ce qui marche où

Ce qu'Orbek sait faire aujourd'hui dans chaque Discord. &nbsp; <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> marche &nbsp; <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> autrement &nbsp; <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> absent

| Fonction | <img src="../../docs/img/vencord.png" width="18" height="18" align="top" alt=""> Vencord | <img src="../../docs/img/sunbird.svg" width="18" height="18" align="top" alt=""> Phoenix (Sunbird) |
| --- | --- | --- |
| **Quêtes vidéo** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** |
| **Quêtes de jeu** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** – Discord croit le jeu lancé et compte le temps lui-même | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **autrement** – toutes les 20 s Orbek dit à Discord que tu joues – Discord peut ne pas compter certains jeux |
| **Quêtes d'activité (jeux dans Discord)** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** |
| **Quêtes de stream** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** – dans un salon vocal où quelqu'un regarde | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **absent** |
| **Succès dans les jeux et activités** | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **absent** – à faire toi-même | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **absent** – à faire toi-même |
| **Récupérer les récompenses** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** – Orbek clique sur « Récupérer » pour toi, tu résous le captcha | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **autrement** – Orbek récupère tout seul ; si Discord veut un captcha, il ouvre la page des quêtes |
| **Fenêtre de récupération avec résumé** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** | <img src="../../docs/img/st-no.svg" width="18" height="18" align="top" alt=""> **absent** – une notification seulement |
| **Popup des récompenses dans Discord** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **autrement** – une notification seulement |
| **Badge Game Variety** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **autrement** – Discord peut le compter autrement que dans l'appli normale |
| **Badge Game Time** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** – ton profil affiche « Joue à… » | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **autrement** – ça compte, mais sans « Joue à… » sur le profil |
| **Progression et bouton dans Discord même** | <img src="../../docs/img/st-na.svg" width="18" height="18" align="top" alt=""> tout dans la fenêtre d'Orbek | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** – une barre de progression au-dessus de ton compte et un bouton « Orbek » près du chat |
| **Installation** | <img src="../../docs/img/st-yes.svg" width="18" height="18" align="top" alt=""> **marche** – un clic – Orbek installe tout | <img src="../../docs/img/st-part.svg" width="18" height="18" align="top" alt=""> **autrement** – Sunbird d'abord, puis un clic |

## Tutoriel

1. **Télécharge et lance Orbek** – Télécharge Orbek.exe depuis la page du projet, mets-le dans un dossier à part et lance-le. Son icône apparaît près de l'horloge.
2. **Clique sur « Tout installer »** – Dans l'onglet Installation, Orbek télécharge Node.js et Vencord, y met le plugin, le compile et le branche sur Discord. Ça prend quelques minutes. Vencord est recompilé depuis les sources, mais rien de ce que tu as ne casse : réglages de Vencord, thèmes, plugins activés dans les réglages de Vencord et tes autres userplugins (par ex. DMLogger) restent tels quels – Orbek n'écrit que son propre dossier src/userplugins/orbQuests.
3. **Discord redémarre tout seul** – Après l'installation, Discord redémarre avec le plugin Orbek. « Discord connecté » passe au vert en bas de la fenêtre.
4. **Parcours les quêtes** – Onglets Jeux, Vidéos et Pour des Orbs, tri et filtre des cosmétiques. Chaque quête montre ses récompenses, sa progression et le temps restant.
5. **Accepter et récupérer** – « Accepter la quête » la prend. Une fois faite, clique « Récupérer une par une dans Discord » – Discord montre les récompenses l'une après l'autre, tu ne résous qu'un captcha s'il apparaît.
6. **Automatisation – à tes risques** – Dans les Paramètres, tu peux laisser Orbek faire les quêtes tout seul, plusieurs à la fois. Discord l'interdit et peut reprendre les récompenses ou bannir le compte.
7. **Vue mini** – Passe la vue en « Mini » ou ouvre « Petite fenêtre » pour ne voir que les récompenses et les anneaux de progression.
8. **Mises à jour** – Orbek se met à jour tout seul depuis GitHub. Quand un plugin plus récent sort, une barre « Mettre à jour le plugin » apparaît.

## Questions

**Est-ce autorisé ?**  
Parcourir et accepter des quêtes, c'est exactement ce que fait Discord. Les faire automatiquement enfreint ses règles – il peut reprendre les récompenses ou bannir le compte.

**Orbek voit-il mon mot de passe ou mon token Discord ?**  
Non. Tout passe par un plugin dans ta propre appli Discord. Orbek ne reçoit que la liste des quêtes ; ton token ne quitte jamais Discord.

**Qu'est-ce que Vencord ?**  
Un mod populaire pour l'appli Discord sur ordinateur. Le plugin d'Orbek tourne dedans ; l'installation le met en place pour toi.

**Windows avertit d'un éditeur inconnu.**  
Le fichier n'est pas signé. Le code est public et chaque release est compilée à partir de lui par GitHub Actions.

## Compiler depuis les sources

Go 1.24 ou plus récent :

```
go build -trimpath -ldflags "-H=windowsgui -s -w" -o Orbek.exe .
```

<h2 id="support">☕ Soutenir l'auteur</h2>

Cette appli est gratuite et faite par une seule personne sur son temps libre. Si elle vous fait gagner du temps, un café aide à la faire vivre. Merci ! ♥

<p align="center">
  <a href="https://buycoffee.to/yasai"><img src="https://buycoffee.to/btn/buycoffeeto-btn-primary.svg" alt="buycoffee.to" height="40"></a>&nbsp;
  <a href="https://ko-fi.com/E1E411UW1V"><img src="https://storage.ko-fi.com/cdn/brandasset/v2/support_me_on_kofi_blue.png" alt="Ko-fi" height="40"></a>&nbsp;
  <a href="https://buymeacoffee.com/qvhowcvxc3"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>
</p>

## Avertissement

Faire les quêtes Discord automatiquement enfreint les règles de Discord. Orbek n'est pas affilié à Discord. Tu l'utilises à tes risques.
