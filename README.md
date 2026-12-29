<p align="center">
  <img src="docs/images/logo.png" width="96" alt="LernKern logo">
</p>

<h1 align="center">LernKern</h1>

<p align="center">
  <b>A calm, offline notes app for school, work and everyday life.</b><br>
  Write on the page, add live blocks, link your notes and see your week at a glance.
</p>

<p align="center">
  <b>English</b> ·
  <a href="README.tr.md">Türkçe</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.az.md">Azərbaycanca</a>
</p>

<p align="center">
  <img alt="Windows 10 / 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-2383e2?style=flat-square">
  <img alt="Works offline" src="https://img.shields.io/badge/works-offline-0f7b6c?style=flat-square">
  <img alt="4 languages" src="https://img.shields.io/badge/languages-EN%20%C2%B7%20TR%20%C2%B7%20DE%20%C2%B7%20AZ-9065b0?style=flat-square">
  <img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-d9730d?style=flat-square">
  <img alt="Built with Tauri and Rust" src="https://img.shields.io/badge/built%20with-Tauri%20%2B%20Rust-555?style=flat-square">
</p>

> [!WARNING]
> **Windows will show a warning when you open the installer.** LernKern is a free project and is not signed with a paid code-signing certificate, so Windows does not know the publisher yet.
>
> When the blue **"Windows protected your PC"** window appears, click **More info**, then **Run anyway**.
>
> Your browser may also ask whether to keep the download: choose **Keep**.
>
> [Read why this happens and how to check the file ↓](#smartscreen)

<p align="center">
  <img src="docs/images/en/editor.webp" alt="LernKern: a weekly dashboard note with a cover, a banner and statistic cards" width="100%">
</p>

---

## Contents

- [What is LernKern?](#what-is)
- [Download and install](#download)
- [The Windows warning (SmartScreen)](#smartscreen)
- [A tour of the app](#tour)
- [Your notes are safe](#safety)
- [Keyboard shortcuts](#shortcuts)
- [Privacy](#privacy)
- [For developers](#developers)
- [Licence](#licence)

---

<a id="what-is"></a>

## 💡 What is LernKern?

LernKern is a notes app for your computer. You write straight on the page, as in a document, and add **blocks** wherever you need them: tasks, tables, charts, a week plan, a focus timer, flash cards and many more. Notes can be linked to each other, so over time they grow into your own small knowledge base.

It was made for apprentices and students in Germany (*Ausbildung*, *Berufsschule*, *Berichtsheft*), but it works just as well for school, work, language learning, recipes, moving house or planning the week.

**How it works, in one picture:**

```mermaid
flowchart LR
    A["✍️ You write<br/>text, tasks, #tags"] --> B["🧩 Blocks<br/>week plan, charts,<br/>kanban, timer …"]
    A --> C["🔗 Links<br/>[[another note]]"]
    B --> D[("📁 Notes folder<br/>plain Markdown files<br/>Documents\LernKern_Vault")]
    C --> D
    D --> E["👀 Views<br/>gallery · timeline · kanban<br/>graph · mind map"]
    D --> F["📊 Statistics<br/>done tasks, streaks,<br/>calendar"]
    D --> G["🛟 Safety<br/>versions · trash<br/>backups · lock"]
```

The main ideas:

| | |
|---|---|
| 📝 **Write on the page** | No separate edit mode. Type `/` or click **+** next to a line to add a block. |
| 📁 **Your files stay yours** | Every note is a normal Markdown (`.md`) file in `Documents\LernKern_Vault`. You can open them with any editor, copy them or back them up. |
| 🔗 **Linked thinking** | Type `[[` to link to another note. Every note shows which notes link to it. |
| 🏷️ **Tags** | Write `#school` or `#recipe` anywhere in a note, or add a tag with **+ Add Tag** above the page without changing the text. Tags appear in the sidebar and in every view. |
| 🔍 **Smart search** | `Ctrl+K` finds notes even with typos and without special letters: `haftlik plan` finds "Haftalık Çalışma Planı", `muller` finds "Müller". The best matches come first, with the matched words marked. |
| 🌙 **Calm design** | Light and dark theme, Notion-like layout, compact and quiet. |
| 🌍 **Four languages** | English, Türkçe, Deutsch and Azərbaycanca. Switch at any time in the title bar. |
| ✈️ **Offline** | Nothing is sent anywhere. No account, no cloud, no tracking. |

---

<a id="download"></a>

## 📥 Download and install

> [!NOTE]
> LernKern runs on **Windows 10 and Windows 11 (64-bit)**. It needs the Microsoft Edge WebView2 runtime, which Windows 10 and 11 already include. No administrator rights are needed.

Download the newest version from the **[Releases page](https://github.com/KamilAhmedov/LernKern/releases/latest)**. There are two files:

| File | What it is | Good for |
|---|---|---|
| `LernKern-Setup-<version>.exe` | **Installer.** Opens LernKern's own setup window, adds a Start menu entry and, if you like, a desktop shortcut. Updates an older version in place. | Most people |
| `LernKern-Portable-<version>.exe` | **Portable app.** Nothing is installed: double-click and it opens. Your notes are still saved in `Documents\LernKern_Vault`. | USB sticks, trying it out, school or work PCs |

**Installing, step by step:**

1. Download `LernKern-Setup-<version>.exe`.
2. Open it. Windows shows the SmartScreen warning: click **More info → Run anyway** ([why?](#smartscreen)).
3. In the setup window choose the folder (the default is fine) and whether you want a desktop shortcut.
4. Click **Install**. When it is done, leave **Open LernKern now** on and click **Finish**.

<p align="center">
  <img src="docs/images/en/setup.webp" alt="LernKern's setup window" width="620">
</p>

- **Update:** download the new installer and run it. It finds your installation and shows e.g. `0.25 → 0.26`. Your notes are not touched.
- **Uninstall:** *Windows Settings → Apps → LernKern → Uninstall*. Your notes stay in `Documents\LernKern_Vault`, unless you delete that folder yourself.

---

<a id="smartscreen"></a>

## 🛡️ The Windows warning (SmartScreen)

When you open a program downloaded from the internet, Windows checks two things: **is it signed** with a code-signing certificate, and **have many people already downloaded it**? LernKern is a young, free project without a paid certificate (they cost several hundred euros a year), so Windows shows this blue window. It does **not** mean that a virus was found.

<p align="center">
  <img src="docs/images/smartscreen-en.png" alt="Step 1: click More info. Step 2: click Run anyway." width="100%">
</p>

1. Click **More info**.
2. Check that the app is the `LernKern-Setup-….exe` you downloaded, then click **Run anyway**.

Windows remembers your choice for this file. You will see the warning again only for a new version.

<details>
<summary><b>The browser also warns me ("not commonly downloaded")</b></summary>

<br>

- **Microsoft Edge:** in the downloads list click **⋯** next to the file → **Keep** → **Show more** → **Keep anyway**.
- **Google Chrome:** click **Keep** (or **⋮ → Download dangerous file**) in the downloads list.
- **Firefox:** usually no warning; otherwise allow it in the downloads panel.

</details>

<details>
<summary><b>How can I be sure the file is the real one?</b></summary>

<br>

- Download LernKern **only from this repository's Releases page**.
- Every release lists the **SHA-256 checksum** of each file. In PowerShell you can compare it:

  ```powershell
  Get-FileHash .\LernKern-Setup-0.26.0.exe -Algorithm SHA256
  ```

  The long code must be exactly the same as on the Releases page.
- The whole source code is in this repository: you can read it and [build the app yourself](#developers).
- If your antivirus wrongly reports the file, please open an issue.

</details>

---

<a id="tour"></a>

## 🧭 A tour of the app

### ✍️ A page that is more than text

Headings, lists and tasks work like in any editor; Markdown shortcuts such as `#`, `-` or `[]` are turned into formatting as you type. Add **blocks** with `/`, with the **+** next to a line or from the **Add Element** panel. Every block can be dragged with **⋮⋮**, and many of them have several designs and free colours.

<p align="center">
  <img src="docs/images/en/blocks.webp" alt="Kanban board, road map, tasks and habit tracker inside a note" width="100%">
</p>

<p align="center">
  <img src="docs/images/en/charts.webp" alt="Bar chart, donut chart, radar chart and a table inside a note" width="100%">
</p>

<details>
<summary><b>All blocks (more than 50)</b></summary>

<br>

| Group | Blocks |
|---|---|
| **Text and structure** | headings, lists, to-do lists, quotes, code with copy button, tables with colours and merged cells, 2 or 3 columns, toggle box, callouts (info · tip · warning · success), table of contents, divider, title banner |
| **Visualisation** | data chart (bar, horizontal, pie, donut, line, radar), KPI cards, progress bar (4 designs, or "18 / 25"), gauges, step flow, comparison, quote card, card grid, rating |
| **Planning** | week plan (drag tasks between days), kanban board, priority matrix, timeline, day schedule, calendar, countdown, clock, focus timer (Pomodoro), habit tracker, checklist with groups |
| **Learning** | flash cards, word list with quiz, verb conjugation, grade average, counter |
| **Everyday life** | daily check-in (mood, energy, sleep), expense tracker with budget, ingredients that scale with servings, contact card, weather, shows & films shelf with posters, library for PDFs and files |
| **Free design** | images (paste, drop, resize), free images you can move and tilt, sticky notes, arrow annotations in hand writing, stickers, page covers and background patterns, link cards |

</details>

### 📅 Plan your week

The **week plan** shows the current week with its dates; tasks can be dragged from one day to another. Next to it: a **focus timer** that counts your sessions, a **calendar**, a **day schedule** and an **expense tracker** that compares the month with your budget. **Daily note** (`Ctrl+D`) opens today's page, with the open tasks of the last days carried over.

<p align="center">
  <img src="docs/images/en/planner.webp" alt="Week plan, focus timer and calendar" width="100%">
</p>

<p align="center">
  <img src="docs/images/en/planner2.webp" alt="Day schedule, expense tracker and daily check-in" width="100%">
</p>

### 🧩 Templates for a quick start

**New note** (`Ctrl+N`) opens more than 30 ready-made pages: grammar topic, useful phrases, exam preparation, *Berichtsheft* week, lesson note, project, recipe, shopping list, weekly meal plan, formal letter and more. Every template is a real page full of blocks: just fill it in. Typing a title suggests a matching template.

<p align="center">
  <img src="docs/images/en/templates.webp" alt="The template picker" width="100%">
</p>

### ➕ The Add Element panel

All blocks in one place, in groups. Click one, or drag it to the exact spot on the page. Covers, page patterns, stickers and free images are here too.

<p align="center">
  <img src="docs/images/en/dock.webp" alt="The Add Element panel next to a note" width="100%">
</p>

### 👀 One set of notes, many views

The left rail switches between views. They all read the same notes: nothing has to be entered twice.

| | |
|---|---|
| <img src="docs/images/en/gallery.webp" alt="Gallery view"><br>**Gallery** — notes as cards with covers; filter by folder or tag. | <img src="docs/images/en/timeline.webp" alt="Timeline view"><br>**Timeline** — every date from your notes: countdowns, plans, calendar entries. |
| <img src="docs/images/en/kanban.webp" alt="Kanban view"><br>**Kanban** — all tasks from all notes on one board. | <img src="docs/images/en/graph.webp" alt="Knowledge graph"><br>**Knowledge graph** — how your notes are linked. |
| <img src="docs/images/en/mindmap.webp" alt="Mind map"><br>**Mind map** — a note's headings and lists as a map, saved as SVG if you like. | <img src="docs/images/en/stats.webp" alt="Statistics"><br>**Statistics** — done tasks, streaks, a calendar of your days and your most productive hours. |

There is also a **visual canvas** (a free whiteboard) and a **focus mode** that hides every panel.

### 📊 Statistics and "My Progress"

LernKern notices what you tick off — tasks, habits, week plan items, focus sessions — and turns it into a **calendar heat map**, **streaks**, **weekly bars** and your **rhythm of the day**. **My Progress** (also the **History** tab in the right panel) lists, note by note, what you did and when.

### 🌍 Languages and themes

Pick **English, Türkçe, Deutsch or Azərbaycanca** in the title bar: the whole app changes at once, including the installer and the guided tour. Theme (light or dark), language, storage and the tour are in the settings menu (⚙). Text size changes with `Ctrl` + `+` / `−`, and every note can be shown full width from its **⋯** menu. A short **guided tour** shows the basics on a practice note.

---

<a id="safety"></a>

## 🔒 Your notes are safe

| | |
|---|---|
| 💾 **Autosave** | Every change is saved within a moment. Files are written safely (first a temporary copy, then swapped), so a crash cannot leave half a note. |
| 🕓 **Versions** | LernKern keeps earlier versions of every note. Open **⋯ → Version history** and restore one with a click. |
| 🗑️ **Trash** | Deleted notes and folders go to the trash first and can be restored. |
| 📦 **Backups** | One click packs the whole notes folder into a compressed backup (zstd); the last 5 are kept and can be restored. |
| 🔐 **Locked notes** | Lock single notes with a master password. They are encrypted with **XChaCha20-Poly1305**; the key comes from your password via **Argon2id**. A recovery key helps if you forget the password. Locked notes close again after a while or when the window is minimised (adjustable). |
| 🧹 **Storage** | The storage page shows what takes space and cleans up old versions and unused attachments, but only after you agree. |

---

<a id="shortcuts"></a>

## ⌨️ Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl` `K` | Search all notes (typos are fine) |
| `Ctrl` `N` | New note (with templates) |
| `Ctrl` `D` | Today's daily note |
| `/` | Block menu |
| `[[` | Link to a note (with suggestions) |
| `Ctrl` `Shift` `K` | Pick a note to link from a list |
| `F2` | Rename the note |
| `Alt` `←` / `→` | Previous / next note |
| `Ctrl` `Shift` `↑` / `↓` | Move a block up / down |
| `Ctrl` `\` | Show / hide the sidebar |
| `F1` | All shortcuts |

---

<a id="privacy"></a>

## 🕊️ Privacy

- No account, no cloud, no analytics, no ads.
- Your notes are files on **your** computer: `Documents\LernKern_Vault`.
- LernKern goes online only for a few blocks, and only when you use them:
  - **Weather:** forecast from [Open-Meteo](https://open-meteo.com).
  - **Shows & films shelf:** posters and details from [TVmaze](https://www.tvmaze.com) and IMDb.
  - **Stickers:** the sticker library ([Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft) is loaded from Iconify / jsDelivr.
  - **Link cards:** show the small icon of the linked website; the page itself opens in your browser only when you click it.

---

<a id="developers"></a>

## 🛠️ For developers

LernKern is built with **[Tauri 2](https://tauri.app)** (Rust) and **TypeScript** with the **[Tiptap](https://tiptap.dev)** editor. There is no UI framework: the views are plain TypeScript and CSS.

```text
src/                 the app: editor, blocks, views, statistics, i18n (tr, de, en, az)
src/setup/           the installer window (the same exe opens as installer when its name contains "setup")
src-tauri/src/       Rust: notes folder, search, versions, trash, backups, encryption, PDF, installer
scripts/readme-shots the script that takes the pictures in this README
docs/                notes on the installer, languages and statistics
```

**Run it from source** (needs [Node.js](https://nodejs.org) 20+ and [Rust](https://rustup.rs)):

```powershell
npm install
npm run tauri dev      # the app with hot reload
npm run dev            # only the web part, in the browser with sample notes (http://localhost:1420)
npm test               # front-end tests (vitest)
cd src-tauri; cargo test
npm run tauri build    # the release exe: src-tauri/target/release/lernkern.exe
```

The release exe is the whole app. Copies named `LernKern-Setup-<version>.exe` open the setup window, other names open the app (see [docs/kurulum.md](docs/kurulum.md)).

**Pictures of this README:** start `npm run dev`, then run
`node --experimental-websocket scripts/readme-shots/shoot.mjs` (Chrome or Edge needed). It fills a temporary browser profile with sample notes in every language and saves the pictures to `docs/images/<language>/`.

---

<a id="licence"></a>

## 📄 Licence

LernKern is free and open source under the [MIT licence](LICENSE).
