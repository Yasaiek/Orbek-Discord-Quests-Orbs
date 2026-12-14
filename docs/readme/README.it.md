<p align="center"><img src="../../docs/img/icon.png" width="104" alt=""></p>
<h1 align="center">Orbek – Discord Quests &amp; Orbs</h1>
<p align="center">Orbek mostra tutte le missioni di Discord – per Orb, cosmetici di Discord e premi nei giochi – ordinate come vuoi, con l'avanzamento in diretta. Installa tutto ciò che gli serve in Discord con un clic.</p>
<p align="center"><a href="../../README.md" title="English"><img src="../../docs/flags/en.svg" width="24" alt="English"></a> <a href="../../docs/readme/README.pl.md" title="Polski"><img src="../../docs/flags/pl.svg" width="24" alt="Polski"></a> <a href="../../docs/readme/README.de.md" title="Deutsch"><img src="../../docs/flags/de.svg" width="24" alt="Deutsch"></a> <a href="../../docs/readme/README.fr.md" title="Français"><img src="../../docs/flags/fr.svg" width="24" alt="Français"></a> <a href="../../docs/readme/README.es.md" title="Español"><img src="../../docs/flags/es.svg" width="24" alt="Español"></a> <a href="../../docs/readme/README.it.md" title="Italiano"><img src="../../docs/flags/it.svg" width="24" alt="Italiano"></a> <a href="../../docs/readme/README.pt.md" title="Português (BR)"><img src="../../docs/flags/pt.svg" width="24" alt="Português (BR)"></a> <a href="../../docs/readme/README.ru.md" title="Русский"><img src="../../docs/flags/ru.svg" width="24" alt="Русский"></a> <a href="../../docs/readme/README.uk.md" title="Українська"><img src="../../docs/flags/uk.svg" width="24" alt="Українська"></a> <a href="../../docs/readme/README.tr.md" title="Türkçe"><img src="../../docs/flags/tr.svg" width="24" alt="Türkçe"></a> <a href="../../docs/readme/README.ja.md" title="日本語"><img src="../../docs/flags/ja.svg" width="24" alt="日本語"></a> <a href="../../docs/readme/README.zh.md" title="简体中文"><img src="../../docs/flags/zh.svg" width="24" alt="简体中文"></a></p>
<p align="center">
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/releases/latest/download/Orbek.exe"><b>⬇ Scarica per Windows</b></a> &nbsp;·&nbsp;
  <a href="https://yasaiek.github.io/Orbek-Discord-Quests-Orbs/"><b>🌐 Sito</b></a> &nbsp;·&nbsp;
  <a href="../../CHANGELOG.md">Novità</a> &nbsp;·&nbsp;
  <a href="https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/issues/new">Segnala un bug</a> &nbsp;·&nbsp;
  <a href="#support">☕ Supporta</a>
</p>
> **🔥 Discord Phoenix** – Orbek funziona in Phoenix – la nuova app di Discord riscritta in Rust – tramite Sunbird, un caricatore di plugin per essa. Installa Sunbird (sunbird.tools) e avvia Discord una volta con esso; il pannello di Orbek mostrerà «Installa per Phoenix». Video, attività e giochi funzionano lì, con un pannello di avanzamento sopra il tuo account; gli stream richiedono ancora il Discord normale. Con «Clicca Riscatta da solo» attivo, le ricompense si riscattano tramite l'API di Discord – se Discord vuole un captcha, si apre la pagina delle missioni per il tuo clic. Con entrambi i Discord aperti, Orbek sceglie quello che usi e cambia aspetto con lui.

<p align="center"><img src="../../docs/img/panel.png" alt="Orbek" width="880"></p>
<table align="center"><tr>
<td align="center" valign="top"><img src="../../docs/img/settings.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="../../docs/img/badges.png" alt="" width="420"></td>
<td align="center" valign="top"><img src="../../docs/img/mini.png" alt="" width="150"></td>
</tr></table>

## Cosa fa

- **Tutte le missioni in un posto** – Giochi, video e attività in schede, con il tempo rimasto e anelli di avanzamento in diretta.
- **Premi a colpo d'occhio** – Orb, decorazioni avatar, effetti profilo, oggetti di gioco – vedi cosa dà una missione prima di iniziarla.
- **Ordinamento e filtri** – Scadono prima, più Orb, più brevi o più nuove; solo cosmetici di Discord; vista mini e finestra piccola.
- **Installazione con un clic** – Orbek scarica Vencord, aggiunge il suo plugin, lo compila e lo collega a Discord. Niente da installare a mano.
- **Automazione a scelta** – Orbek può fare le missioni da solo, più insieme. Disattivata di default – Discord lo vieta, quindi a tuo rischio.
- **Si aggiorna da solo** – Le nuove versioni arrivano dalle release di GitHub, verificate con SHA-256. 12 lingue.
- **Badge di Discord (opzionale)** – Game Variety e Game Time, sul modello di BadgeFarmer di rico (aboveproof). Disattivato di default e solo quando non ci sono missioni – contro le regole di Discord, a tuo rischio.

## Phoenix e Vencord a confronto

Cosa sa fare Orbek ora in ciascun Discord. ✅ funziona · ⚠️ funziona diversamente o in parte · ❌ non c'è.

| Cosa | Vencord | Phoenix (Sunbird) |
| --- | --- | --- |
| Missioni video | ✅ | ✅ |
| Missioni di gioco | ✅ Discord stesso vede il gioco avviato | ⚠️ heartbeat di Orbek ogni ~20 s – Discord potrebbe non contare alcuni giochi |
| Missioni di attività | ✅ | ✅ |
| Missioni di stream | ✅ in un canale vocale con almeno una persona | ❌ |
| Obiettivi in giochi / attività | ❌ solo a mano | ❌ solo a mano |
| Riscattare le ricompense | ✅ preme il pulsante Riscatta di Discord; il captcha è tuo | ⚠️ tramite l'API di Discord; con un captcha si apre la pagina delle missioni |
| Finestra di riscatto con tutto il giro e un riepilogo | ✅ | ❌ solo notifiche |
| Popup delle ricompense in Discord (al posto della barra missioni) | ✅ | ⚠️ solo notifiche |
| Badge – Game Variety | ✅ | ⚠️ Discord potrebbe contare diversamente gli eventi da Phoenix |
| Badge – Game Time | ✅ mostra «Sta giocando a…» | ⚠️ solo eventi, niente «Sta giocando a…» |
| Pannello di avanzamento e pulsante dentro Discord | ➖ la finestra di Orbek e la toolbox di Vencord | ✅ un pannello di avanzamento sopra il tuo account e un pulsante «Orbek» nell'intestazione della chat |
| Installazione | ✅ un clic – Orbek compila Vencord e aggiunge il suo plugin | ⚠️ prima installare Sunbird, poi un clic |

## Guida

1. **Scarica e avvia Orbek** – Scarica Orbek.exe dalla pagina del progetto, mettilo in una cartella a parte e avvialo. L'icona compare vicino all'orologio.
2. **Clicca «Installa tutto»** – Nella scheda Installazione Orbek scarica Node.js e Vencord, inserisce il plugin, lo compila e lo collega a Discord. Ci vogliono pochi minuti. Vencord viene ricompilato dai sorgenti, ma non si rompe nulla di ciò che hai: impostazioni di Vencord, temi, plugin attivati nelle impostazioni di Vencord e gli altri tuoi userplugin (ad es. DMLogger) restano come sono – Orbek scrive solo la propria cartella src/userplugins/orbQuests.
3. **Discord si riavvia da solo** – Dopo l'installazione Discord si riavvia con il plugin Orbek. In basso nella finestra «Discord collegato» diventa verde.
4. **Sfoglia le missioni** – Schede Giochi, Video e Per Orb, ordinamento e filtro dei cosmetici. Ogni missione mostra premi, avanzamento e tempo rimasto.
5. **Accetta e riscatta** – «Accetta missione» la prende. Quando è fatta, clicca «Riscatta una alla volta in Discord»: Discord mostra i premi uno dopo l'altro e tu risolvi solo un captcha se compare.
6. **Automazione – a tuo rischio** – Nelle Impostazioni puoi lasciare che Orbek faccia le missioni da solo, più insieme. Discord lo vieta e può togliere i premi o bannare l'account.
7. **Vista mini** – Passa alla vista «Mini» o apri «Finestra piccola» per vedere solo i premi e gli anelli di avanzamento.
8. **Aggiornamenti** – Orbek si aggiorna da solo da GitHub. Quando esce un plugin più nuovo, compare la barra «Aggiorna plugin».

## Domande

**È permesso?**  
Sfogliare e accettare missioni è esattamente ciò che fa Discord. Farle automaticamente viola le sue regole – può togliere i premi o bannare l'account.

**Orbek vede la mia password o il mio token di Discord?**  
No. Tutto passa da un plugin nella tua app Discord. Orbek riceve solo la lista delle missioni; il token non esce mai da Discord.

**Cos'è Vencord?**  
Una mod popolare per l'app Discord su computer. Il plugin di Orbek gira lì dentro; l'installazione la mette per te.

**Windows avvisa di un editore sconosciuto.**  
Il file non è firmato. Il codice è pubblico e ogni release viene compilata da GitHub Actions.

## Compilare dai sorgenti

Go 1.24 o più recente:

```
go build -trimpath -ldflags "-H=windowsgui -s -w" -o Orbek.exe .
```

<h2 id="support">☕ Supporta l'autore</h2>

Questa app è gratuita e la sviluppa una sola persona nel tempo libero. Se ti fa risparmiare tempo, un caffè aiuta a portarla avanti. Grazie! ♥

<p align="center">
  <a href="https://buycoffee.to/yasai"><img src="https://buycoffee.to/btn/buycoffeeto-btn-primary.svg" alt="buycoffee.to" height="40"></a>&nbsp;
  <a href="https://ko-fi.com/E1E411UW1V"><img src="https://storage.ko-fi.com/cdn/brandasset/v2/support_me_on_kofi_blue.png" alt="Ko-fi" height="40"></a>&nbsp;
  <a href="https://buymeacoffee.com/qvhowcvxc3"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>
</p>

## Avvertenza

Fare le missioni di Discord automaticamente viola le regole di Discord. Orbek non è affiliato a Discord. Lo usi a tuo rischio.
