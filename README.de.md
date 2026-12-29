<p align="center">
  <img src="docs/images/logo.png" width="96" alt="LernKern-Logo">
</p>

<h1 align="center">LernKern</h1>

<p align="center">
  <b>Eine ruhige Notiz-App für Schule, Ausbildung und Alltag, die ganz ohne Internet funktioniert.</b><br>
  Direkt auf der Seite schreiben, lebendige Blöcke einfügen, Notizen verknüpfen und die Woche auf einen Blick sehen.
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.tr.md">Türkçe</a> ·
  <b>Deutsch</b> ·
  <a href="README.az.md">Azərbaycanca</a>
</p>

<p align="center">
  <img alt="Windows 10 / 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-2383e2?style=flat-square">
  <img alt="Funktioniert offline" src="https://img.shields.io/badge/funktioniert-offline-0f7b6c?style=flat-square">
  <img alt="4 Sprachen" src="https://img.shields.io/badge/Sprachen-EN%20%C2%B7%20TR%20%C2%B7%20DE%20%C2%B7%20AZ-9065b0?style=flat-square">
  <img alt="MIT-Lizenz" src="https://img.shields.io/badge/Lizenz-MIT-d9730d?style=flat-square">
  <img alt="Gebaut mit Tauri und Rust" src="https://img.shields.io/badge/Tauri%20%2B%20Rust-555?style=flat-square">
</p>

> [!WARNING]
> **Windows zeigt beim Öffnen des Installers eine Warnung.** LernKern ist ein kostenloses Projekt und nicht mit einem kostenpflichtigen Code-Signing-Zertifikat signiert. Deshalb kennt Windows den Herausgeber noch nicht.
>
> Wenn das blaue Fenster **„Der Computer wurde durch Windows geschützt"** erscheint, klicke auf **Weitere Informationen** und dann auf **Trotzdem ausführen**.
>
> Auch der Browser kann fragen, ob du die Datei behalten möchtest: wähle **Beibehalten** / **Behalten**.
>
> [Warum das passiert und wie du die Datei prüfst ↓](#smartscreen)

<p align="center">
  <img src="docs/images/de/editor.webp" alt="LernKern: ein Wochen-Dashboard mit Titelbild, Banner und Kennzahlen" width="100%">
</p>

---

## Inhalt

- [Was ist LernKern?](#what-is)
- [Herunterladen und installieren](#download)
- [Die Windows-Warnung (SmartScreen)](#smartscreen)
- [Ein Rundgang durch die App](#tour)
- [Deine Notizen sind sicher](#safety)
- [Tastenkürzel](#shortcuts)
- [Datenschutz](#privacy)
- [Für Entwickler](#developers)
- [Lizenz](#licence)

---

<a id="what-is"></a>

## 💡 Was ist LernKern?

LernKern ist eine Notiz-App für deinen Computer. Du schreibst direkt auf der Seite wie in einem Dokument und fügst **Blöcke** genau dort ein, wo du sie brauchst: Aufgaben, Tabellen, Diagramme, einen Wochenplan, einen Fokus-Timer, Lernkarten und vieles mehr. Notizen lassen sich miteinander verknüpfen und wachsen mit der Zeit zu deiner eigenen kleinen Wissensdatenbank.

Gedacht ist LernKern für Azubis und Schüler in Deutschland (Ausbildung, Berufsschule, Berichtsheft). Es passt aber genauso gut zu Schule, Arbeit, Sprachenlernen, Rezepten, einem Umzug oder der Wochenplanung.

**So funktioniert es, in einem Bild:**

```mermaid
flowchart LR
    A["✍️ Du schreibst<br/>Text, Aufgaben, #Tags"] --> B["🧩 Blöcke<br/>Wochenplan, Diagramme,<br/>Kanban, Timer …"]
    A --> C["🔗 Verknüpfungen<br/>[[eine andere Notiz]]"]
    B --> D[("📁 Notizordner<br/>einfache Markdown-Dateien<br/>Dokumente\LernKern_Vault")]
    C --> D
    D --> E["👀 Ansichten<br/>Galerie · Zeitleiste · Kanban<br/>Wissensgraph · Mindmap"]
    D --> F["📊 Statistik<br/>Erledigtes, Serien,<br/>Kalender"]
    D --> G["🛟 Sicherheit<br/>Versionen · Papierkorb<br/>Backups · Sperre"]
```

Die wichtigsten Ideen:

| | |
|---|---|
| 📝 **Auf der Seite schreiben** | Es gibt keinen eigenen Bearbeitungsmodus. Tippe `/` oder klicke auf das **+** neben einer Zeile, um einen Block einzufügen. |
| 📁 **Deine Dateien gehören dir** | Jede Notiz ist eine normale Markdown-Datei (`.md`) in `Dokumente\LernKern_Vault`. Du kannst sie mit jedem Editor öffnen, kopieren oder sichern. |
| 🔗 **Vernetzt denken** | Tippe `[[`, um auf eine andere Notiz zu verlinken. Jede Notiz zeigt, welche Notizen auf sie verweisen. |
| 🏷️ **Tags** | Schreib `#schule` oder `#rezept` irgendwo in eine Notiz oder füge über der Seite mit **+ Tag hinzufügen** einen Tag hinzu, ohne den Text zu ändern. Tags erscheinen in der Seitenleiste und in allen Ansichten. |
| 🔍 **Schlaue Suche** | `Strg+K` findet Notizen auch mit Tippfehlern und ohne Umlaute: `pruefung` oder `prufng` findet „Prüfung", `muller` findet „Müller". Die besten Treffer stehen oben, die gefundenen Wörter sind markiert. |
| 🌙 **Ruhiges Design** | Helles und dunkles Design, Aufbau ähnlich wie Notion, kompakt und aufgeräumt. |
| 🌍 **Vier Sprachen** | Deutsch, English, Türkçe und Azərbaycanca. Jederzeit in der Titelleiste umschaltbar. |
| ✈️ **Offline** | Nichts wird irgendwohin geschickt. Kein Konto, keine Cloud, kein Tracking. |

---

<a id="download"></a>

## 📥 Herunterladen und installieren

> [!NOTE]
> LernKern läuft unter **Windows 10 und Windows 11 (64 Bit)**. Es braucht die Microsoft Edge WebView2-Laufzeit, die bei Windows 10 und 11 schon dabei ist. Administratorrechte sind nicht nötig.

Lade die neueste Version von der **[Releases-Seite](https://github.com/KamilAhmedov/LernKern/releases/latest)** herunter. Dort gibt es zwei Dateien:

| Datei | Was es ist | Gut für |
|---|---|---|
| `LernKern-Setup-<Version>.exe` | **Installer.** Öffnet das eigene Installationsfenster von LernKern, legt einen Eintrag im Startmenü und auf Wunsch eine Desktop-Verknüpfung an. Aktualisiert eine ältere Version direkt. | Die meisten |
| `LernKern-Portable-<Version>.exe` | **Portable App.** Es wird nichts installiert: Doppelklick, und sie startet. Die Notizen werden trotzdem in `Dokumente\LernKern_Vault` gespeichert. | USB-Stick, zum Ausprobieren, PCs in Schule oder Betrieb |

**Installation Schritt für Schritt:**

1. Lade `LernKern-Setup-<Version>.exe` herunter.
2. Öffne die Datei. Windows zeigt die SmartScreen-Warnung: Klicke auf **Weitere Informationen → Trotzdem ausführen** ([warum?](#smartscreen)).
3. Wähle im Installationsfenster den Ordner (die Vorgabe passt) und ob du eine Desktop-Verknüpfung möchtest.
4. Klicke auf **Installieren**. Lass am Ende **LernKern jetzt öffnen** eingeschaltet und klicke auf **Fertig**.

<p align="center">
  <img src="docs/images/de/setup.webp" alt="Das Installationsfenster von LernKern" width="620">
</p>

- **Aktualisieren:** Lade den neuen Installer herunter und starte ihn. Er findet deine Installation und zeigt z. B. `0.25 → 0.26`. Deine Notizen bleiben unberührt.
- **Deinstallieren:** *Windows-Einstellungen → Apps → LernKern → Deinstallieren*. Deine Notizen bleiben in `Dokumente\LernKern_Vault`, solange du den Ordner nicht selbst löschst.

---

<a id="smartscreen"></a>

## 🛡️ Die Windows-Warnung (SmartScreen)

Wenn du ein Programm aus dem Internet öffnest, prüft Windows zwei Dinge: Ist es mit einem Code-Signing-Zertifikat **signiert**, und haben es **schon viele Menschen heruntergeladen**? LernKern ist ein junges, kostenloses Projekt ohne kostenpflichtiges Zertifikat (die kosten einige hundert Euro im Jahr). Darum zeigt Windows dieses blaue Fenster. Es bedeutet **nicht**, dass ein Virus gefunden wurde.

<p align="center">
  <img src="docs/images/smartscreen-de.png" alt="Schritt 1: Auf Weitere Informationen klicken. Schritt 2: Auf Trotzdem ausführen klicken." width="100%">
</p>

1. Klicke auf **Weitere Informationen**.
2. Prüfe, dass die App die heruntergeladene `LernKern-Setup-….exe` ist, und klicke auf **Trotzdem ausführen**.

Windows merkt sich deine Entscheidung für diese Datei. Die Warnung kommt erst bei einer neuen Version wieder.

<details>
<summary><b>Auch der Browser warnt („wird nicht häufig heruntergeladen")</b></summary>

<br>

- **Microsoft Edge:** In der Download-Liste neben der Datei auf **⋯** → **Beibehalten** → **Mehr anzeigen** → **Trotzdem beibehalten**.
- **Google Chrome:** In der Download-Liste auf **Behalten** klicken (oder im **⋮**-Menü die Datei trotzdem herunterladen).
- **Firefox:** meist keine Warnung; sonst im Download-Bereich erlauben.

</details>

<details>
<summary><b>Wie kann ich sicher sein, dass die Datei echt ist?</b></summary>

<br>

- Lade LernKern **nur von der Releases-Seite dieses Repositorys** herunter.
- Zu jeder Version steht die **SHA-256-Prüfsumme** jeder Datei. In PowerShell kannst du sie vergleichen:

  ```powershell
  Get-FileHash .\LernKern-Setup-0.26.0.exe -Algorithm SHA256
  ```

  Der lange Code muss genau mit dem auf der Releases-Seite übereinstimmen.
- Der gesamte Quellcode liegt in diesem Repository: Du kannst ihn lesen und [die App selbst bauen](#developers).
- Falls dein Virenscanner die Datei fälschlich meldet, eröffne bitte ein Issue.

</details>

---

<a id="tour"></a>

## 🧭 Ein Rundgang durch die App

### ✍️ Eine Seite, die mehr kann als Text

Überschriften, Listen und Aufgaben funktionieren wie in jedem Editor; Markdown-Kürzel wie `#`, `-` oder `[]` werden beim Tippen zu Formatierung. **Blöcke** fügst du mit `/`, mit dem **+** neben einer Zeile oder über das Feld **Element einfügen** ein. Jeder Block lässt sich mit **⋮⋮** ziehen, viele haben mehrere Designs und frei wählbare Farben.

<p align="center">
  <img src="docs/images/de/blocks.webp" alt="Kanban-Board, Fahrplan, Aufgaben und Gewohnheiten in einer Notiz" width="100%">
</p>

<p align="center">
  <img src="docs/images/de/charts.webp" alt="Balken-, Ring- und Netzdiagramm und eine Tabelle in einer Notiz" width="100%">
</p>

<details>
<summary><b>Alle Blöcke (mehr als 50)</b></summary>

<br>

| Gruppe | Blöcke |
|---|---|
| **Text und Aufbau** | Überschriften, Listen, Aufgabenlisten, Zitate, Code mit Kopier-Knopf, Tabellen mit Farben und verbundenen Zellen, 2 oder 3 Spalten, Aufklappbox, Hinweisboxen (Info · Tipp · Warnung · Erfolg), Inhaltsverzeichnis, Trennlinie, Titelbanner |
| **Visualisierung** | Datendiagramm (Balken, horizontal, Kreis, Ring, Linie, Netz), KPI-Karten, Fortschrittsbalken (4 Designs oder „18 / 25"), Anzeigen, Schrittfolge, Vergleich, Zitatkarte, Kartenraster, Bewertung |
| **Planung** | Wochenplan (Aufgaben zwischen Tagen ziehen), Kanban-Board, Prioritätenmatrix, Zeitleiste, Tagesplan, Kalender, Countdown, Uhr, Fokus-Timer (Pomodoro), Gewohnheiten, Checkliste mit Gruppen |
| **Lernen** | Lernkarten, Vokabelliste mit Abfrage, Verbkonjugation, Notendurchschnitt, Zähler |
| **Alltag** | Tages-Check-in (Stimmung, Energie, Schlaf), Ausgaben mit Budget, Zutaten, die mit der Portionenzahl mitrechnen, Kontaktkarte, Wetter, Serien- und Filmregal mit Postern, Bibliothek für PDFs und Dateien |
| **Freies Gestalten** | Bilder (einfügen, ablegen, Größe ändern), freie Bilder zum Verschieben und Neigen, Haftnotizen, handschriftliche Pfeil-Anmerkungen, Sticker, Titelbilder und Seitenmuster, Linkkarten |

</details>

### 📅 Die Woche planen

Der **Wochenplan** zeigt die aktuelle Woche mit Datum; Aufgaben lassen sich von einem Tag zum anderen ziehen. Daneben: ein **Fokus-Timer**, der deine Einheiten zählt, ein **Kalender**, ein **Tagesplan** und eine **Ausgabenübersicht**, die den Monat mit deinem Budget vergleicht. **Heute** (`Strg+D`) öffnet die Tagesnotiz; offene Aufgaben der letzten Tage werden übernommen.

<p align="center">
  <img src="docs/images/de/planner.webp" alt="Wochenplan, Fokus-Timer und Kalender" width="100%">
</p>

<p align="center">
  <img src="docs/images/de/planner2.webp" alt="Tagesplan, Ausgaben und Tages-Check-in" width="100%">
</p>

### 🧩 Vorlagen für einen schnellen Start

**Neue Notiz** (`Strg+N`) bietet mehr als 30 fertige Seiten: Grammatikthema, nützliche Redemittel, Prüfungsvorbereitung, Berichtsheft-Woche, Unterrichtsnotiz, Projekt, Rezept, Einkaufsliste, Wochen-Essensplan, formeller Brief und mehr. Jede Vorlage ist eine echte Seite voller Blöcke: einfach ausfüllen. Beim Tippen des Titels wird eine passende Vorlage vorgeschlagen.

<p align="center">
  <img src="docs/images/de/templates.webp" alt="Die Vorlagenauswahl" width="100%">
</p>

### ➕ Das Feld „Element einfügen"

Alle Blöcke an einem Ort, nach Gruppen sortiert. Klick auf einen oder zieh ihn genau an die gewünschte Stelle der Seite. Titelbilder, Seitenmuster, Sticker und freie Bilder findest du hier auch.

<p align="center">
  <img src="docs/images/de/dock.webp" alt="Das Feld Element einfügen neben einer Notiz" width="100%">
</p>

### 👀 Dieselben Notizen, viele Ansichten

Die Leiste links wechselt zwischen den Ansichten. Alle lesen dieselben Notizen: Nichts muss doppelt eingetragen werden.

| | |
|---|---|
| <img src="docs/images/de/gallery.webp" alt="Galerie-Ansicht"><br>**Galerie** — Notizen als Karten mit Titelbild; nach Ordner oder Tag filtern. | <img src="docs/images/de/timeline.webp" alt="Zeitleiste"><br>**Zeitleiste** — jedes Datum aus deinen Notizen: Countdowns, Pläne, Kalendereinträge. |
| <img src="docs/images/de/kanban.webp" alt="Kanban-Ansicht"><br>**Kanban** — alle Aufgaben aus allen Notizen auf einem Board. | <img src="docs/images/de/graph.webp" alt="Wissensgraph"><br>**Wissensgraph** — wie deine Notizen verknüpft sind. |
| <img src="docs/images/de/mindmap.webp" alt="Mindmap"><br>**Mindmap** — Überschriften und Listen einer Notiz als Karte, auf Wunsch als SVG gespeichert. | <img src="docs/images/de/stats.webp" alt="Statistik"><br>**Statistik** — erledigte Aufgaben, Serien, ein Kalender deiner Tage und deine produktivsten Stunden. |

Außerdem gibt es eine **visuelle Leinwand** (ein freies Whiteboard) und einen **Fokusmodus**, der alle Seitenleisten ausblendet.

### 📊 Statistik und „Erledigtes"

LernKern merkt sich, was du abhakst — Aufgaben, Gewohnheiten, Wochenplan-Punkte, Fokus-Einheiten — und macht daraus eine **Kalender-Heatmap**, **Serien**, **Wochenbalken** und deinen **Tagesrhythmus**. **Erledigtes** (auch der Reiter **Verlauf** im rechten Feld) zeigt Notiz für Notiz, was du wann gemacht hast.

### 🌍 Sprachen und Designs

Wähle in der Titelleiste **Deutsch, English, Türkçe oder Azərbaycanca**: Die ganze App wechselt sofort, auch der Installer und die Einführungstour. Design (hell oder dunkel), Sprache, Speicher und die Tour findest du im Einstellungsmenü (⚙). Die Textgröße änderst du mit `Strg` + `+` / `−`, und jede Notiz kann über ihr **⋯**-Menü in voller Breite angezeigt werden. Eine kurze **Einführungstour** zeigt die Grundlagen an einer Übungsnotiz.

---

<a id="safety"></a>

## 🔒 Deine Notizen sind sicher

| | |
|---|---|
| 💾 **Automatisches Speichern** | Jede Änderung wird sofort gespeichert. Dateien werden sicher geschrieben (erst eine temporäre Kopie, dann ausgetauscht), ein Absturz kann also keine halbe Notiz hinterlassen. |
| 🕓 **Versionen** | LernKern bewahrt frühere Versionen jeder Notiz auf. Öffne **⋯ → Versionsverlauf** und stelle eine mit einem Klick wieder her. |
| 🗑️ **Papierkorb** | Gelöschte Notizen und Ordner landen zuerst im Papierkorb und lassen sich wiederherstellen. |
| 📦 **Backups** | Ein Klick packt den ganzen Notizordner in ein komprimiertes Backup (zstd); die letzten 5 werden aufbewahrt und lassen sich wiederherstellen. |
| 🔐 **Gesperrte Notizen** | Sperre einzelne Notizen mit einem Master-Passwort. Sie werden mit **XChaCha20-Poly1305** verschlüsselt; der Schlüssel entsteht mit **Argon2id** aus deinem Passwort. Ein Wiederherstellungsschlüssel hilft, wenn du das Passwort vergisst. Gesperrte Notizen schließen sich nach einer Weile oder beim Minimieren wieder (einstellbar). |
| 🧹 **Speicher** | Die Speicherseite zeigt, was Platz belegt, und räumt alte Versionen und ungenutzte Anhänge auf, aber nur, wenn du zustimmst. |

---

<a id="shortcuts"></a>

## ⌨️ Tastenkürzel

| Kürzel | Aktion |
|---|---|
| `Strg` `K` | Alle Notizen durchsuchen (auch mit Tippfehlern) |
| `Strg` `N` | Neue Notiz (mit Vorlagen) |
| `Strg` `D` | Heutige Tagesnotiz |
| `/` | Blockmenü |
| `[[` | Auf eine Notiz verlinken (mit Vorschlägen) |
| `Strg` `Umschalt` `K` | Notiz für einen Link aus einer Liste wählen |
| `F2` | Notiz umbenennen |
| `Alt` `←` / `→` | Vorherige / nächste Notiz |
| `Strg` `Umschalt` `↑` / `↓` | Block nach oben / unten verschieben |
| `Strg` `\` | Seitenleiste ein- / ausblenden |
| `F1` | Alle Tastenkürzel |

---

<a id="privacy"></a>

## 🕊️ Datenschutz

- Kein Konto, keine Cloud, keine Analyse, keine Werbung.
- Deine Notizen sind Dateien auf **deinem** Computer: `Dokumente\LernKern_Vault`.
- LernKern geht nur für wenige Blöcke online, und nur, wenn du sie benutzt:
  - **Wetter:** Vorhersage von [Open-Meteo](https://open-meteo.com).
  - **Serien- und Filmregal:** Poster und Angaben von [TVmaze](https://www.tvmaze.com) und IMDb.
  - **Sticker:** Die Sticker-Bibliothek ([Fluent Emoji](https://github.com/microsoft/fluentui-emoji) von Microsoft) wird von Iconify / jsDelivr geladen.
  - **Linkkarten:** zeigen das kleine Symbol der verlinkten Website; die Seite selbst öffnet sich erst beim Klick im Browser.

---

<a id="developers"></a>

## 🛠️ Für Entwickler

LernKern ist mit **[Tauri 2](https://tauri.app)** (Rust) und **TypeScript** mit dem **[Tiptap](https://tiptap.dev)**-Editor gebaut. Es gibt kein UI-Framework: Die Ansichten sind einfaches TypeScript und CSS.

```text
src/                 die App: Editor, Blöcke, Ansichten, Statistik, Sprachen (tr, de, en, az)
src/setup/           das Installationsfenster (dieselbe exe startet als Installer, wenn ihr Name "setup" enthält)
src-tauri/src/       Rust: Notizordner, Suche, Versionen, Papierkorb, Backups, Verschlüsselung, PDF, Installer
scripts/readme-shots das Skript für die Bilder in dieser README
docs/                Notizen zu Installer, Sprachen und Statistik
```

**Aus dem Quellcode starten** (braucht [Node.js](https://nodejs.org) 20+ und [Rust](https://rustup.rs)):

```powershell
npm install
npm run tauri dev      # die App mit Hot Reload
npm run dev            # nur der Web-Teil, im Browser mit Beispielnotizen (http://localhost:1420)
npm test               # Frontend-Tests (vitest)
cd src-tauri; cargo test
npm run tauri build    # die Release-exe: src-tauri/target/release/lernkern.exe
```

Die Release-exe ist die ganze App. Kopien mit dem Namen `LernKern-Setup-<Version>.exe` öffnen das Installationsfenster, andere Namen die App (siehe [docs/kurulum.md](docs/kurulum.md)).

**Bilder dieser README:** `npm run dev` starten, dann
`node --experimental-websocket scripts/readme-shots/shoot.mjs` ausführen (Chrome oder Edge nötig). Das Skript füllt ein temporäres Browserprofil mit Beispielnotizen in jeder Sprache und speichert die Bilder unter `docs/images/<Sprache>/`.

---

<a id="licence"></a>

## 📄 Lizenz

LernKern ist kostenlos und quelloffen unter der [MIT-Lizenz](LICENSE).
