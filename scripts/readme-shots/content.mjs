// Sample notes for the README pictures, one set per app language. The pictures are taken from the
// browser demo of the app (npm run dev), whose notes live in localStorage: see shoot.mjs.

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const blk = (marker, attrs) =>
  `<div ${marker}="true"${Object.entries(attrs)
    .map(([k, v]) => ` data-${k}="${esc(typeof v === "string" ? v : JSON.stringify(v))}"`)
    .join("")}></div>`;
const callout = (variant, style, body) => `<div data-callout="${variant}" data-style="${style}" data-color="">\n\n${body}\n\n</div>`;
const toggle = (summary, body) => `<div data-toggle-card="true" data-summary="${esc(summary)}" data-style="card" data-color="">\n\n${body}\n\n</div>`;
const cols = (...c) => `<div data-columns="${c.length}">\n\n${c.map((x) => `<div data-column="true">\n\n${x}\n\n</div>`).join("\n\n")}\n\n</div>`;
const table = (head, rows) => [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
const C = { blue: "#2383e2", green: "#0f7b6c", orange: "#d9730d", purple: "#9065b0", red: "#e03e3e", yellow: "#dfab01", teal: "#0b6e99", pink: "#e255a1", gray: "#9b9a97" };

const iso = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/* ---------------- words of every language ---------------- */
const W = {
  en: {
    folders: ["Study", "Life", "Projects"],
    dash: "Weekly Dashboard", plan: "My Week", net: "Networking Basics", osi: "The OSI Model", vocab: "German Words",
    move: "Moving Checklist", smart: "Smart Home Project", soup: "Lentil Soup", ideasT: "Ideas Inbox",
    tags: { study: "#study", tech: "#tech", life: "#life", plan: "#planning", german: "#german", project: "#project", food: "#recipe" },
    bannerT: "My week at a glance", bannerS: "Apprenticeship · 2nd year · week 49",
    intro: "One page for the whole week: goals, progress, tasks and numbers. Every block can be moved with **⋮⋮**, restyled and recoloured. Linked note:",
    toc: "On this page",
    hGlance: "This week at a glance", hProgress: "Progress", hPlan: "Plan and tasks", hData: "Numbers", hCompare: "Comparison", hTips: "Notes and tips",
    m: [["Focus time", "18.5 h", "+12%"], ["Tasks done", "9 / 12", "75%"], ["Open questions", "3", "−2"]],
    cards: [["Goal of the week", "Finish the PLC exercise and hand in the report on Friday."], ["Focus rule", "2 × 50 minutes without the phone, 10 min break."], ["Win", "I wired a star-delta starter on my own."]],
    cd1: "Intermediate exam", cd2: "Report due",
    p1: "Module 4 · PLC basics", p2: "German B2 course",
    rateT: "How do I rate myself?", rate: ["Circuits", "PLC programming", "Measuring", "Technical German"],
    kanT: "Conveyor project", kan: [["To do", ["List the sensors", "Emergency stop circuit"]], ["In progress", ["FBD program", "Cable plan"]], ["Done", ["Order parts", "Safety training"]]],
    stepsT: "Project road map", steps: [["Analysis", "Needs and wiring plan"], ["Programming", "PLC, FBD"], ["Testing", "Simulation and site"], ["Hand-over", "Documentation"]],
    today: "Today:", tasks: [["School: three-phase systems", true], ["Workshop: contactor wiring", true], ["Weekly report", false], ["German words (20 min)", false]],
    habT: "Habits", hab: ["German 20 min", "Sport", "Early to bed"],
    chartT: "Study hours this week", days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    donutT: "Where my time goes", donut: ["Workshop", "School", "Homework"],
    radarT: "Skill map", radar: ["Circuits", "PLC", "Measuring", "German", "Safety"],
    tblH: ["Day", "School", "Workshop", "Note"], tbl: [["Monday", "Electrical engineering", "—", "Homework due"], ["Tuesday", "—", "Contactor circuits", "Measurement log"], ["Thursday", "PLC", "—", "Short test"]],
    cmpL: "PLC control", cmpR: "Relay control", cmpLi: ["Changed by a new program", "Little wiring, small cabinet", "Faults shown on screen"], cmpRi: ["Every change means rewiring", "Mechanical wear", "Bulky in large systems"],
    tip: "**Ohm's law:** U = R · I — voltage is resistance times current.",
    warn: "Before working on a cabinet use the **5 safety rules**: isolate, secure against reconnection, verify that it is dead, earth and short-circuit, cover nearby live parts.",
    ok: "This week my measurement log was **approved** at the first try.",
    togT: "Formula card (open / close)", tog: ["Power: **P = U · I**", "Three-phase: **P = √3 · U · I · cos φ**", "Series resistors: R = R1 + R2 + …"],
    sticky: "Friday 2 pm — talk about the weekly report with my trainer. Bring the measurement log!",
    quote: "Mastery is not building the same circuit a hundred times, but building it a little better each time.", quoteA: "Workshop note",
    // planner
    planBanner: "Plan the week, keep the focus", weekT: "Week plan", weekTags: ["School", "Workshop", "Workshop", "School", "Workshop"],
    week: [["Maths test", "Bring calculator"], ["Contactor circuits"], ["Measurement log"], ["PLC short test", "German course 18:00"], ["Weekly report"]],
    pomoT: "Study session", calT: "Dates", cal: [[2, "Dentist 9:00"], [5, "Exam registration"], [9, "Mia's birthday"], [14, "Report due"]],
    moodT: "How am I today?", expT: "Money this month", exp: [["Rent share", "Home", "320"], ["Groceries", "Food", "146"], ["Train ticket", "Travel", "49"], ["Cinema", "Fun", "14"]],
    schedT: "Today", sched: [["08:00", "12:00", "Vocational school"], ["13:00", "16:30", "Workshop"], ["18:00", "19:30", "German course"], ["21:00", "21:30", "Read"]],
    clockL: "Home",
    // others
    netBody: "Everything about networks starts with the [[The OSI Model]]. Notes from the vocational school, block 3.",
    netH1: "Addresses", netH2: "Quick check",
    netTbl: [["IPv4", "32 bit", "192.168.0.10"], ["IPv6", "128 bit", "fe80::1"], ["MAC", "48 bit", "00:1A:2B:3C:4D:5E"]], netTblH: ["Kind", "Length", "Example"],
    flashT: "Test yourself", flash: [["What does DHCP do?", "It hands out IP addresses automatically."], ["Which port does HTTPS use?", "443"]],
    osiBody: "Seven layers, from the cable to the app. See also [[Networking Basics]].",
    osiTblH: ["Layer", "Name", "Example"], osiTbl: [["7", "Application", "HTTP, DNS"], ["4", "Transport", "TCP, UDP"], ["3", "Network", "IP"], ["2", "Data link", "Ethernet, MAC"], ["1", "Physical", "Cable, radio"]],
    osiTip: "Memory hook: **P**lease **D**o **N**ot **T**hrow **S**ausage **P**izza **A**way.",
    vocabT: "Workshop words", vocabW: [["die", "Schraube", "screw", "Die Schraube ist locker."], ["der", "Schalter", "switch", "Drück den Schalter."], ["das", "Kabel", "cable", "Das Kabel ist zu kurz."], ["die", "Zange", "pliers", "Gib mir die Zange."]],
    vocabBody: "Words from the workshop, with article and an example. Used in [[Weekly Dashboard]].",
    moveBody: "Everything for the move to Munich. Linked: [[My Week]]",
    moveT: "Moving", moveG: [["Before", ["Register the new address", "Cancel internet contract", "Book the van"]], ["Moving day", ["Keys for the old flat", "Meter readings"]], ["After", ["Change bank address", "Get a residence certificate"]]],
    smartBody: "A small home project: lights and heating that follow the day. Uses ideas from [[Ideas Inbox]].",
    smartTlT: "Milestones", smartTl: [[3, "Parts ordered"], [10, "First light scene"], [21, "Heating schedule"]],
    smartKan: [["Ideas", ["Door sensor", "Plant watering"]], ["Doing", ["Light scenes"]], ["Done", ["Hub set up"]]],
    soupBody: "Quick, warm and cheap. Serves four.", ingT: "Ingredients", ing: [["250", "g", "Red lentils"], ["1", "", "Onion"], ["2", "tbsp", "Tomato paste"], ["1", "l", "Vegetable stock"], ["", "", "Salt, pepper, cumin"]],
    soupSteps: ["Fry the onion in a little oil.", "Add tomato paste, lentils and stock.", "Cook for 20 minutes, then blend."],
    ideasBody: "Everything that comes to mind, sorted later. #project",
    ideas: ["Door sensor that turns on the hall light", "Weekly report template for the workshop", "Plant watering with a small pump"],
  },
  tr: {
    folders: ["Okul", "Yaşam", "Projeler"],
    dash: "Haftalık Pano", plan: "Haftam", net: "Ağ Temelleri", osi: "OSI Modeli", vocab: "Almanca Kelimeler",
    move: "Taşınma Listesi", smart: "Akıllı Ev Projesi", soup: "Mercimek Çorbası", ideasT: "Fikir Kutusu",
    tags: { study: "#okul", tech: "#teknik", life: "#yasam", plan: "#planlama", german: "#almanca", project: "#proje", food: "#tarif" },
    bannerT: "Haftama bir bakış", bannerS: "Ausbildung · 2. yıl · 49. hafta",
    intro: "Bütün hafta tek sayfada: hedefler, ilerleme, görevler ve sayılar. Her blok **⋮⋮** ile taşınır, tasarımı ve rengi değişir. Bağlantılı not:",
    toc: "Bu sayfada",
    hGlance: "Bu hafta bir bakışta", hProgress: "İlerleme", hPlan: "Plan ve görevler", hData: "Sayılar", hCompare: "Karşılaştırma", hTips: "Notlar ve ipuçları",
    m: [["Odak süresi", "18,5 sa", "+%12"], ["Biten görev", "9 / 12", "%75"], ["Açık soru", "3", "−2"]],
    cards: [["Haftanın hedefi", "SPS ödevini bitir, cuma raporu teslim et."], ["Odak kuralı", "Telefonsuz 2 × 50 dakika, arada 10 dk mola."], ["Kazanım", "Yıldız-üçgen yol vermeyi kendi başıma kurdum."]],
    cd1: "Ara sınav", cd2: "Rapor teslimi",
    p1: "Modül 4 · SPS temelleri", p2: "Almanca B2 kursu",
    rateT: "Kendimi nasıl değerlendiriyorum?", rate: ["Devreler", "SPS programlama", "Ölçme", "Teknik Almanca"],
    kanT: "Konveyör projesi", kan: [["Yapılacak", ["Sensör listesini çıkar", "Acil durdurma devresi"]], ["Devam ediyor", ["FUP programı", "Kablo planı"]], ["Bitti", ["Malzeme siparişi", "Güvenlik eğitimi"]]],
    stepsT: "Proje yol haritası", steps: [["Analiz", "Gereksinimler ve şema"], ["Programlama", "SPS, FUP"], ["Test", "Simülasyon ve saha"], ["Teslim", "Dokümantasyon"]],
    today: "Bugün:", tasks: [["Okul: üç fazlı sistemler", true], ["Atölye: kontaktör bağlantısı", true], ["Haftalık rapor", false], ["Almanca kelime tekrarı (20 dk)", false]],
    habT: "Alışkanlıklar", hab: ["Almanca 20 dk", "Spor", "Erken yatmak"],
    chartT: "Bu haftaki çalışma saatleri", days: ["Pzt", "Sal", "Çar", "Per", "Cum"],
    donutT: "Zamanım nereye gidiyor", donut: ["Atölye", "Okul", "Ödev"],
    radarT: "Yetkinlik haritası", radar: ["Devreler", "SPS", "Ölçme", "Almanca", "Güvenlik"],
    tblH: ["Gün", "Okul", "Atölye", "Not"], tbl: [["Pazartesi", "Elektroteknik", "—", "Ödev teslimi"], ["Salı", "—", "Kontaktör devreleri", "Ölçüm protokolü"], ["Perşembe", "SPS", "—", "Kısa sınav"]],
    cmpL: "SPS kumanda", cmpR: "Röle kumanda", cmpLi: ["Programla kolayca değişir", "Az kablo, küçük pano", "Hata ekrandan görünür"], cmpRi: ["Her değişiklik yeniden kablolama", "Mekanik aşınma", "Büyük sistemlerde hantal"],
    tip: "**Ohm Kanunu:** U = R · I — gerilim, direnç ile akımın çarpımıdır.",
    warn: "Pano üzerinde çalışmadan önce **5 güvenlik kuralını** uygula: ayır, tekrar açılmaya karşı emniyete al, gerilimsizliği ölç, topraklayıp kısa devre et, komşu parçaları ört.",
    ok: "Bu hafta ölçüm protokolüm ilk denemede **onaylandı**.",
    togT: "Formül kartı (aç / kapa)", tog: ["Güç: **P = U · I**", "Üç faz: **P = √3 · U · I · cos φ**", "Seri direnç: R = R1 + R2 + …"],
    sticky: "Cuma 14:00 — usta ile haftalık rapor görüşmesi. Ölçüm protokolünü yanına al!",
    quote: "Usta olmak, aynı devreyi yüz kez değil, her seferinde biraz daha iyi kurmaktır.", quoteA: "Atölye notu",
    planBanner: "Haftayı planla, odağı koru", weekT: "Hafta planı", weekTags: ["Okul", "Atölye", "Atölye", "Okul", "Atölye"],
    week: [["Matematik sınavı", "Hesap makinesi"], ["Kontaktör devreleri"], ["Ölçüm protokolü"], ["SPS kısa sınavı", "Almanca kursu 18:00"], ["Haftalık rapor"]],
    pomoT: "Çalışma seansı", calT: "Tarihler", cal: [[2, "Diş hekimi 9:00"], [5, "Sınav kaydı"], [9, "Mia'nın doğum günü"], [14, "Rapor teslimi"]],
    moodT: "Bugün nasılım?", expT: "Bu ayın harcamaları", exp: [["Kira payı", "Ev", "320"], ["Market", "Yemek", "146"], ["Tren bileti", "Yol", "49"], ["Sinema", "Eğlence", "14"]],
    schedT: "Bugün", sched: [["08:00", "12:00", "Meslek okulu"], ["13:00", "16:30", "Atölye"], ["18:00", "19:30", "Almanca kursu"], ["21:00", "21:30", "Kitap"]],
    clockL: "Ev",
    netBody: "Ağlarla ilgili her şey [[OSI Modeli]] ile başlar. Meslek okulu notları, 3. blok.",
    netH1: "Adresler", netH2: "Kendini dene",
    netTbl: [["IPv4", "32 bit", "192.168.0.10"], ["IPv6", "128 bit", "fe80::1"], ["MAC", "48 bit", "00:1A:2B:3C:4D:5E"]], netTblH: ["Tür", "Uzunluk", "Örnek"],
    flashT: "Kendini test et", flash: [["DHCP ne yapar?", "IP adreslerini otomatik dağıtır."], ["HTTPS hangi portu kullanır?", "443"]],
    osiBody: "Kablodan uygulamaya yedi katman. Ayrıca bkz. [[Ağ Temelleri]].",
    osiTblH: ["Katman", "Adı", "Örnek"], osiTbl: [["7", "Uygulama", "HTTP, DNS"], ["4", "Taşıma", "TCP, UDP"], ["3", "Ağ", "IP"], ["2", "Veri bağı", "Ethernet, MAC"], ["1", "Fiziksel", "Kablo, radyo"]],
    osiTip: "Akılda tutmak için: katmanları aşağıdan yukarı **F-V-A-T-O-S-U** diye say.",
    vocabT: "Atölye kelimeleri", vocabW: [["die", "Schraube", "vida", "Die Schraube ist locker."], ["der", "Schalter", "anahtar", "Drück den Schalter."], ["das", "Kabel", "kablo", "Das Kabel ist zu kurz."], ["die", "Zange", "pense", "Gib mir die Zange."]],
    vocabBody: "Atölyeden kelimeler, artikel ve örnek cümleyle. [[Haftalık Pano]] notunda kullanılıyor.",
    moveBody: "Münih'e taşınma için her şey. Bağlantılı: [[Haftam]]",
    moveT: "Taşınma", moveG: [["Önce", ["Yeni adresi kaydettir", "İnternet sözleşmesini iptal et", "Kamyonet ayırt"]], ["Taşınma günü", ["Eski evin anahtarları", "Sayaç değerleri"]], ["Sonra", ["Bankaya yeni adres", "İkamet belgesi al"]]],
    smartBody: "Küçük bir ev projesi: güne göre çalışan ışıklar ve ısıtma. [[Fikir Kutusu]] notundaki fikirleri kullanıyor.",
    smartTlT: "Kilometre taşları", smartTl: [[3, "Parçalar sipariş edildi"], [10, "İlk ışık senaryosu"], [21, "Isıtma programı"]],
    smartKan: [["Fikirler", ["Kapı sensörü", "Bitki sulama"]], ["Yapılıyor", ["Işık senaryoları"]], ["Bitti", ["Merkez kuruldu"]]],
    soupBody: "Hızlı, sıcak ve ucuz. Dört kişilik.", ingT: "Malzemeler", ing: [["250", "g", "Kırmızı mercimek"], ["1", "adet", "Soğan"], ["2", "yk", "Domates salçası"], ["1", "l", "Sebze suyu"], ["", "", "Tuz, karabiber, kimyon"]],
    soupSteps: ["Soğanı biraz yağda kavur.", "Salça, mercimek ve suyu ekle.", "20 dakika pişir, sonra blenderdan geçir."],
    ideasBody: "Aklıma gelen her şey, sonra düzenlenecek. #proje",
    ideas: ["Koridor ışığını açan kapı sensörü", "Atölye için haftalık rapor şablonu", "Küçük pompayla bitki sulama"],
  },
  de: {
    folders: ["Schule", "Alltag", "Projekte"],
    dash: "Wochen-Dashboard", plan: "Meine Woche", net: "Netzwerk-Grundlagen", osi: "Das OSI-Modell", vocab: "Fachwörter",
    move: "Umzugs-Checkliste", smart: "Smart-Home-Projekt", soup: "Linsensuppe", ideasT: "Ideen-Eingang",
    tags: { study: "#schule", tech: "#technik", life: "#alltag", plan: "#planung", german: "#deutsch", project: "#projekt", food: "#rezept" },
    bannerT: "Meine Woche auf einen Blick", bannerS: "Ausbildung · 2. Lehrjahr · KW 49",
    intro: "Die ganze Woche auf einer Seite: Ziele, Fortschritt, Aufgaben und Zahlen. Jeder Block lässt sich mit **⋮⋮** verschieben, umgestalten und einfärben. Verknüpfte Notiz:",
    toc: "Auf dieser Seite",
    hGlance: "Diese Woche auf einen Blick", hProgress: "Fortschritt", hPlan: "Plan und Aufgaben", hData: "Zahlen", hCompare: "Vergleich", hTips: "Notizen und Tipps",
    m: [["Fokuszeit", "18,5 Std.", "+12 %"], ["Erledigt", "9 / 12", "75 %"], ["Offene Fragen", "3", "−2"]],
    cards: [["Wochenziel", "SPS-Aufgabe fertig machen, Berichtsheft am Freitag abgeben."], ["Fokusregel", "2 × 50 Minuten ohne Handy, 10 Min. Pause."], ["Erfolg", "Stern-Dreieck-Anlauf allein verdrahtet."]],
    cd1: "Zwischenprüfung", cd2: "Berichtsheft-Abgabe",
    p1: "Modul 4 · SPS-Grundlagen", p2: "Deutschkurs B2",
    rateT: "Wie schätze ich mich ein?", rate: ["Schaltungen", "SPS-Programmierung", "Messen", "Fachdeutsch"],
    kanT: "Förderband-Projekt", kan: [["Offen", ["Sensorliste erstellen", "Not-Halt-Kreis"]], ["In Arbeit", ["FUP-Programm", "Kabelplan"]], ["Erledigt", ["Material bestellt", "Sicherheitsunterweisung"]]],
    stepsT: "Projekt-Fahrplan", steps: [["Analyse", "Anforderungen und Schaltplan"], ["Programmierung", "SPS, FUP"], ["Test", "Simulation und Anlage"], ["Übergabe", "Dokumentation"]],
    today: "Heute:", tasks: [["Schule: Drehstromsysteme", true], ["Werkstatt: Schützschaltung", true], ["Berichtsheft KW 49", false], ["Vokabeln wiederholen (20 Min.)", false]],
    habT: "Gewohnheiten", hab: ["Deutsch 20 Min.", "Sport", "Früh schlafen"],
    chartT: "Lernstunden diese Woche", days: ["Mo", "Di", "Mi", "Do", "Fr"],
    donutT: "Wohin meine Zeit geht", donut: ["Werkstatt", "Schule", "Hausaufgaben"],
    radarT: "Kompetenzkarte", radar: ["Schaltungen", "SPS", "Messen", "Deutsch", "Sicherheit"],
    tblH: ["Tag", "Schule", "Werkstatt", "Notiz"], tbl: [["Montag", "Elektrotechnik", "—", "Hausaufgabe fällig"], ["Dienstag", "—", "Schützschaltungen", "Messprotokoll"], ["Donnerstag", "SPS", "—", "Kurztest"]],
    cmpL: "SPS-Steuerung", cmpR: "Relaissteuerung", cmpLi: ["Änderung per Programm", "Wenig Verdrahtung, kleiner Schrank", "Fehler am Bildschirm"], cmpRi: ["Jede Änderung neu verdrahten", "Mechanischer Verschleiß", "Groß und schwer bei großen Anlagen"],
    tip: "**Ohmsches Gesetz:** U = R · I — Spannung ist Widerstand mal Strom.",
    warn: "Vor Arbeiten am Schaltschrank die **5 Sicherheitsregeln**: freischalten, gegen Wiedereinschalten sichern, Spannungsfreiheit feststellen, erden und kurzschließen, benachbarte Teile abdecken.",
    ok: "Mein Messprotokoll wurde diese Woche beim ersten Versuch **abgenommen**.",
    togT: "Formelkarte (auf / zu)", tog: ["Leistung: **P = U · I**", "Drehstrom: **P = √3 · U · I · cos φ**", "Reihenschaltung: R = R1 + R2 + …"],
    sticky: "Freitag 14 Uhr — Berichtsheft mit dem Ausbilder besprechen. Messprotokoll mitnehmen!",
    quote: "Meister wird man nicht, indem man dieselbe Schaltung hundertmal baut, sondern jedes Mal ein wenig besser.", quoteA: "Werkstatt-Notiz",
    planBanner: "Woche planen, Fokus halten", weekT: "Wochenplan", weekTags: ["Schule", "Betrieb", "Betrieb", "Schule", "Betrieb"],
    week: [["Mathe-Test", "Taschenrechner mitnehmen"], ["Schützschaltungen"], ["Messprotokoll"], ["SPS-Kurztest", "Deutschkurs 18:00"], ["Berichtsheft"]],
    pomoT: "Lerneinheit", calT: "Termine", cal: [[2, "Zahnarzt 9:00"], [5, "Prüfungsanmeldung"], [9, "Geburtstag Mia"], [14, "Berichtsheft-Abgabe"]],
    moodT: "Wie geht es mir heute?", expT: "Ausgaben diesen Monat", exp: [["Mietanteil", "Wohnen", "320"], ["Einkauf", "Essen", "146"], ["Deutschlandticket", "Fahrt", "49"], ["Kino", "Freizeit", "14"]],
    schedT: "Heute", sched: [["08:00", "12:00", "Berufsschule"], ["13:00", "16:30", "Betrieb"], ["18:00", "19:30", "Deutschkurs"], ["21:00", "21:30", "Lesen"]],
    clockL: "Zuhause",
    netBody: "Alles über Netzwerke beginnt mit dem [[Das OSI-Modell]]. Notizen aus der Berufsschule, Block 3.",
    netH1: "Adressen", netH2: "Selbsttest",
    netTbl: [["IPv4", "32 Bit", "192.168.0.10"], ["IPv6", "128 Bit", "fe80::1"], ["MAC", "48 Bit", "00:1A:2B:3C:4D:5E"]], netTblH: ["Art", "Länge", "Beispiel"],
    flashT: "Teste dich", flash: [["Was macht DHCP?", "Es vergibt IP-Adressen automatisch."], ["Welchen Port nutzt HTTPS?", "443"]],
    osiBody: "Sieben Schichten, vom Kabel bis zur App. Siehe auch [[Netzwerk-Grundlagen]].",
    osiTblH: ["Schicht", "Name", "Beispiel"], osiTbl: [["7", "Anwendung", "HTTP, DNS"], ["4", "Transport", "TCP, UDP"], ["3", "Vermittlung", "IP"], ["2", "Sicherung", "Ethernet, MAC"], ["1", "Bitübertragung", "Kabel, Funk"]],
    osiTip: "Eselsbrücke: **B**itte **S**ag **V**ati **T**schüss, **S**onst **D**reht **A**lex durch.",
    vocabT: "Werkstattwörter", vocabW: [["die", "Schraube", "screw · vida", "Die Schraube ist locker."], ["der", "Schalter", "switch · anahtar", "Drück den Schalter."], ["das", "Kabel", "cable · kablo", "Das Kabel ist zu kurz."], ["die", "Zange", "pliers · pense", "Gib mir die Zange."]],
    vocabBody: "Wörter aus der Werkstatt, mit Artikel und Beispielsatz. Verwendet in [[Wochen-Dashboard]].",
    moveBody: "Alles für den Umzug nach München. Verknüpft: [[Meine Woche]]",
    moveT: "Umzug", moveG: [["Vorher", ["Neue Adresse anmelden", "Internetvertrag kündigen", "Transporter mieten"]], ["Umzugstag", ["Schlüssel der alten Wohnung", "Zählerstände"]], ["Danach", ["Adresse bei der Bank ändern", "Meldebescheinigung holen"]]],
    smartBody: "Ein kleines Projekt für zu Hause: Licht und Heizung, die dem Tag folgen. Nutzt Ideen aus [[Ideen-Eingang]].",
    smartTlT: "Meilensteine", smartTl: [[3, "Teile bestellt"], [10, "Erste Lichtszene"], [21, "Heizplan"]],
    smartKan: [["Ideen", ["Türsensor", "Pflanzen gießen"]], ["In Arbeit", ["Lichtszenen"]], ["Erledigt", ["Zentrale eingerichtet"]]],
    soupBody: "Schnell, warm und günstig. Für vier Personen.", ingT: "Zutaten", ing: [["250", "g", "Rote Linsen"], ["1", "", "Zwiebel"], ["2", "EL", "Tomatenmark"], ["1", "l", "Gemüsebrühe"], ["", "", "Salz, Pfeffer, Kreuzkümmel"]],
    soupSteps: ["Zwiebel in etwas Öl anbraten.", "Tomatenmark, Linsen und Brühe dazugeben.", "20 Minuten kochen, dann pürieren."],
    ideasBody: "Alles, was mir einfällt, wird später sortiert. #projekt",
    ideas: ["Türsensor, der das Flurlicht einschaltet", "Berichtsheft-Vorlage für die Werkstatt", "Pflanzen gießen mit kleiner Pumpe"],
  },
  az: {
    folders: ["Məktəb", "Həyat", "Layihələr"],
    dash: "Həftəlik Panel", plan: "Həftəm", net: "Şəbəkə Əsasları", osi: "OSI Modeli", vocab: "Alman Sözləri",
    move: "Köçmə Siyahısı", smart: "Ağıllı Ev Layihəsi", soup: "Mərci Şorbası", ideasT: "İdeya Qutusu",
    tags: { study: "#mekteb", tech: "#texniki", life: "#heyat", plan: "#planlama", german: "#almanca", project: "#layihe", food: "#resept" },
    bannerT: "Həftəmə bir baxış", bannerS: "Ausbildung · 2-ci il · 49-cu həftə",
    intro: "Bütün həftə bir səhifədə: məqsədlər, irəliləyiş, tapşırıqlar və rəqəmlər. Hər blok **⋮⋮** ilə daşınır, dizaynı və rəngi dəyişir. Bağlı qeyd:",
    toc: "Bu səhifədə",
    hGlance: "Bu həftə bir baxışda", hProgress: "İrəliləyiş", hPlan: "Plan və tapşırıqlar", hData: "Rəqəmlər", hCompare: "Müqayisə", hTips: "Qeydlər və məsləhətlər",
    m: [["Fokus vaxtı", "18,5 saat", "+12%"], ["Bitən tapşırıq", "9 / 12", "75%"], ["Açıq sual", "3", "−2"]],
    cards: [["Həftənin məqsədi", "SPS tapşırığını bitir, cümə günü hesabatı təhvil ver."], ["Fokus qaydası", "Telefonsuz 2 × 50 dəqiqə, arada 10 dəq fasilə."], ["Uğur", "Ulduz-üçbucaq işə salmanı özüm qurdum."]],
    cd1: "Aralıq imtahan", cd2: "Hesabat təhvili",
    p1: "Modul 4 · SPS əsasları", p2: "Alman dili B2 kursu",
    rateT: "Özümü necə qiymətləndirirəm?", rate: ["Dövrələr", "SPS proqramlaşdırma", "Ölçmə", "Texniki alman dili"],
    kanT: "Konveyer layihəsi", kan: [["Ediləcək", ["Sensor siyahısını çıxar", "Qəza dayandırma dövrəsi"]], ["Davam edir", ["FUP proqramı", "Kabel planı"]], ["Bitdi", ["Material sifarişi", "Təhlükəsizlik təlimi"]]],
    stepsT: "Layihə yol xəritəsi", steps: [["Təhlil", "Tələblər və sxem"], ["Proqramlaşdırma", "SPS, FUP"], ["Test", "Simulyasiya və sahə"], ["Təhvil", "Sənədləşmə"]],
    today: "Bu gün:", tasks: [["Məktəb: üç fazalı sistemlər", true], ["Emalatxana: kontaktor qoşulması", true], ["Həftəlik hesabat", false], ["Alman sözlərinin təkrarı (20 dəq)", false]],
    habT: "Vərdişlər", hab: ["Alman dili 20 dəq", "İdman", "Erkən yatmaq"],
    chartT: "Bu həftəki dərs saatları", days: ["B.e", "Ç.a", "Çər", "C.a", "Cüm"],
    donutT: "Vaxtım hara gedir", donut: ["Emalatxana", "Məktəb", "Ev tapşırığı"],
    radarT: "Bacarıq xəritəsi", radar: ["Dövrələr", "SPS", "Ölçmə", "Alman dili", "Təhlükəsizlik"],
    tblH: ["Gün", "Məktəb", "Emalatxana", "Qeyd"], tbl: [["Bazar ertəsi", "Elektrotexnika", "—", "Ev tapşırığı"], ["Çərşənbə axşamı", "—", "Kontaktor dövrələri", "Ölçmə protokolu"], ["Cümə axşamı", "SPS", "—", "Qısa test"]],
    cmpL: "SPS idarəetmə", cmpR: "Rele idarəetmə", cmpLi: ["Proqramla asan dəyişir", "Az kabel, kiçik şkaf", "Xəta ekranda görünür"], cmpRi: ["Hər dəyişiklik yenidən kabel çəkmək", "Mexaniki aşınma", "Böyük sistemlərdə ağır"],
    tip: "**Om qanunu:** U = R · I — gərginlik müqavimət ilə cərəyanın hasilidir.",
    warn: "Şkafda işləməzdən əvvəl **5 təhlükəsizlik qaydasını** tətbiq et: ayır, yenidən qoşulmaya qarşı qoru, gərginliyin olmadığını ölç, torpaqla və qısa qapa, yaxın hissələri ört.",
    ok: "Bu həftə ölçmə protokolum ilk cəhddə **təsdiqləndi**.",
    togT: "Düstur kartı (aç / bağla)", tog: ["Güc: **P = U · I**", "Üç faza: **P = √3 · U · I · cos φ**", "Ardıcıl müqavimət: R = R1 + R2 + …"],
    sticky: "Cümə 14:00 — usta ilə həftəlik hesabat söhbəti. Ölçmə protokolunu götür!",
    quote: "Usta olmaq eyni dövrəni yüz dəfə qurmaq deyil, hər dəfə bir az daha yaxşı qurmaqdır.", quoteA: "Emalatxana qeydi",
    planBanner: "Həftəni planla, fokusu qoru", weekT: "Həftə planı", weekTags: ["Məktəb", "İş", "İş", "Məktəb", "İş"],
    week: [["Riyaziyyat testi", "Kalkulyator götür"], ["Kontaktor dövrələri"], ["Ölçmə protokolu"], ["SPS qısa test", "Alman kursu 18:00"], ["Həftəlik hesabat"]],
    pomoT: "Dərs seansı", calT: "Tarixlər", cal: [[2, "Diş həkimi 9:00"], [5, "İmtahan qeydiyyatı"], [9, "Mianın ad günü"], [14, "Hesabat təhvili"]],
    moodT: "Bu gün necəyəm?", expT: "Bu ayın xərcləri", exp: [["Kirayə payı", "Ev", "320"], ["Market", "Yemək", "146"], ["Qatar bileti", "Yol", "49"], ["Kino", "Əyləncə", "14"]],
    schedT: "Bu gün", sched: [["08:00", "12:00", "Peşə məktəbi"], ["13:00", "16:30", "Emalatxana"], ["18:00", "19:30", "Alman kursu"], ["21:00", "21:30", "Kitab"]],
    clockL: "Ev",
    netBody: "Şəbəkələrlə bağlı hər şey [[OSI Modeli]] ilə başlayır. Peşə məktəbi qeydləri, 3-cü blok.",
    netH1: "Ünvanlar", netH2: "Özünü yoxla",
    netTbl: [["IPv4", "32 bit", "192.168.0.10"], ["IPv6", "128 bit", "fe80::1"], ["MAC", "48 bit", "00:1A:2B:3C:4D:5E"]], netTblH: ["Növ", "Uzunluq", "Nümunə"],
    flashT: "Özünü sına", flash: [["DHCP nə edir?", "IP ünvanlarını avtomatik paylayır."], ["HTTPS hansı portu istifadə edir?", "443"]],
    osiBody: "Kabeldən tətbiqə yeddi təbəqə. Həmçinin bax: [[Şəbəkə Əsasları]].",
    osiTblH: ["Təbəqə", "Adı", "Nümunə"], osiTbl: [["7", "Tətbiq", "HTTP, DNS"], ["4", "Nəqliyyat", "TCP, UDP"], ["3", "Şəbəkə", "IP"], ["2", "Kanal", "Ethernet, MAC"], ["1", "Fiziki", "Kabel, radio"]],
    osiTip: "Yadda saxlamaq üçün: təbəqələri aşağıdan yuxarı **F-K-Ş-N-S-T-T** kimi say.",
    vocabT: "Emalatxana sözləri", vocabW: [["die", "Schraube", "vint", "Die Schraube ist locker."], ["der", "Schalter", "açar", "Drück den Schalter."], ["das", "Kabel", "kabel", "Das Kabel ist zu kurz."], ["die", "Zange", "kəlbətin", "Gib mir die Zange."]],
    vocabBody: "Emalatxanadan sözlər, artikl və nümunə cümlə ilə. [[Həftəlik Panel]] qeydində istifadə olunur.",
    moveBody: "Münhenə köçmək üçün hər şey. Bağlı: [[Həftəm]]",
    moveT: "Köçmə", moveG: [["Əvvəl", ["Yeni ünvanı qeydiyyatdan keçir", "İnternet müqaviləsini ləğv et", "Furqon sifariş et"]], ["Köçmə günü", ["Köhnə evin açarları", "Sayğac göstəriciləri"]], ["Sonra", ["Bankda ünvanı dəyiş", "Yaşayış arayışı al"]]],
    smartBody: "Kiçik ev layihəsi: günə görə işləyən işıqlar və istilik. [[İdeya Qutusu]] qeydindəki ideyalardan istifadə edir.",
    smartTlT: "Mərhələlər", smartTl: [[3, "Hissələr sifariş edildi"], [10, "İlk işıq ssenarisi"], [21, "İstilik proqramı"]],
    smartKan: [["İdeyalar", ["Qapı sensoru", "Bitki suvarma"]], ["Edilir", ["İşıq ssenariləri"]], ["Bitdi", ["Mərkəz quruldu"]]],
    soupBody: "Tez, isti və ucuz. Dörd nəfərlik.", ingT: "İnqrediyentlər", ing: [["250", "q", "Qırmızı mərci"], ["1", "ədəd", "Soğan"], ["2", "x.q", "Tomat pastası"], ["1", "l", "Tərəvəz bulyonu"], ["", "", "Duz, istiot, zirə"]],
    soupSteps: ["Soğanı bir az yağda qovur.", "Tomat pastası, mərci və bulyonu əlavə et.", "20 dəqiqə bişir, sonra blenderdən keçir."],
    ideasBody: "Ağlıma gələn hər şey, sonra sıralanacaq. #layihe",
    ideas: ["Dəhliz işığını yandıran qapı sensoru", "Emalatxana üçün həftəlik hesabat şablonu", "Kiçik nasosla bitki suvarma"],
  },
};

const slug = (s) =>
  s.toLowerCase()
    .replace(/[çćč]/g, "c").replace(/ğ/g, "g").replace(/[ıİ]/g, "i").replace(/[öø]/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/ä/g, "a").replace(/ß/g, "ss").replace(/ə/g, "e")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const folderKey = (f) => f.replace(/\s+/g, "_");

export function buildVault(lang) {
  const w = W[lang];
  const [fStudy, fLife, fProj] = w.folders.map(folderKey);
  const notes = {};
  const designs = {};
  const add = (folder, title, body, design) => {
    const rel = `${folder}/${slug(title)}.md`;
    notes[rel] = `# ${title}\n\n${body.trim()}\n`;
    if (design) designs[rel] = JSON.stringify({ cover: "none", icon: "", items: [], pattern: "none", ...design });
    return rel;
  };

  const dash = add(fStudy, w.dash, `
${blk("data-banner", { title: w.bannerT, subtitle: w.bannerS, preset: "0", color: "", variant: "mesh" })}

${w.intro} [[${w.net}]] · ${w.tags.study} ${w.tags.tech}

## ${w.hGlance}

${blk("data-metric-block", { variant: "bento", items: [
    { label: w.m[0][0], value: w.m[0][1], delta: w.m[0][2], trend: "up", color: C.blue },
    { label: w.m[1][0], value: w.m[1][1], delta: w.m[1][2], trend: "up", color: C.green },
    { label: w.m[2][0], value: w.m[2][1], delta: w.m[2][2], trend: "down", color: C.orange },
  ] })}

${blk("data-cards", { variant: "glass", items: [
    { icon: "target", title: w.cards[0][0], text: w.cards[0][1], color: C.blue },
    { icon: "zap", title: w.cards[1][0], text: w.cards[1][1], color: C.orange },
    { icon: "check", title: w.cards[2][0], text: w.cards[2][1], color: C.green },
  ] })}

${cols(
    blk("data-countdown", { title: w.cd1, date: iso(88), color: C.blue, variant: "hero" }),
    blk("data-countdown", { title: w.cd2, date: iso(27), color: C.orange, variant: "hero" }),
  )}

## ${w.hProgress}

${blk("data-progress-bar", { label: w.p1, value: "72", color: C.blue, variant: "gradient", current: "18", target: "25" })}

${blk("data-progress-bar", { label: w.p2, value: "45", color: C.purple, variant: "segmented", current: "", target: "" })}

${blk("data-rating", { title: w.rateT, color: C.yellow, variant: "stars", items: w.rate.map((label, i) => ({ label, value: [4, 3, 4, 2][i] })) })}

## ${w.hPlan}

${blk("data-kanban", { title: w.kanT, variant: "soft", items: w.kan.map(([title, cards], i) => ({ title, color: [C.gray, C.blue, C.green][i], cards })) })}

${blk("data-steps-block", { title: w.stepsT, variant: "horizontal", color: C.blue, items: w.steps.map(([title, subtitle], i) => ({ title, subtitle, state: ["done", "active", "todo", "todo"][i] })) })}

${w.today}

${w.tasks.map(([t, d]) => `- [${d ? "x" : " "}] ${t}`).join("\n\n")}

${blk("data-habits", { title: w.habT, color: C.green, variant: "check", items: w.hab.map((name, i) => ({ name, days: [[true, true, true, false, true, false, false], [true, false, true, false, false, true, false], [false, true, true, true, false, false, false]][i] })) })}

## ${w.hData}

${blk("data-chart-block", { title: w.chartT, "chart-type": "bar", variant: "card", items: w.days.map((label, i) => ({ label, value: [3, 4.5, 2, 5, 4][i], color: i === 3 ? C.green : C.blue })) })}

${cols(
    blk("data-chart-block", { title: w.donutT, "chart-type": "donut", variant: "minimal", items: w.donut.map((label, i) => ({ label, value: [20, 12, 6][i], color: [C.blue, C.purple, C.orange][i] })) }),
    blk("data-chart-block", { title: w.radarT, "chart-type": "radar", variant: "minimal", items: w.radar.map((label, i) => ({ label, value: [8, 6, 7, 4, 9][i], color: C.green })) }),
  )}

${table(w.tblH, w.tbl)}

## ${w.hCompare}

${blk("data-compare-block", { lt: w.cmpL, rt: w.cmpR, lc: C.green, rc: C.red, variant: "split", li: w.cmpLi, ri: w.cmpRi })}

## ${w.hTips}

${callout("info", "card", w.tip)}

${callout("warning", "stripe", w.warn)}

${callout("success", "banner", w.ok)}

${toggle(w.togT, w.tog.map((x) => `- ${x}`).join("\n"))}

${blk("data-sticky", { text: w.sticky, color: "#fbf3db", tilt: "left" })}

${blk("data-quote-block", { text: w.quote, author: w.quoteA, variant: "card", color: C.blue })}
`, { cover: "aurora" });

  const plan = add(fLife, w.plan, `
${blk("data-banner", { title: w.planBanner, subtitle: `${w.tags.plan} · ${w.tags.life}`, preset: "2", color: "", variant: "soft" })}

${blk("data-week", { title: w.weekT, days: JSON.stringify([...w.week.map((items, i) => ({ tag: w.weekTags[i], items: items.map((t, j) => ({ t, done: i < 2 && j === 0 })) })), { items: [] }, { items: [] }]), weekend: "false", color: C.green, variant: "columns", dates: "true" })}

${cols(
    blk("data-pomodoro", { title: w.pomoT, work: "25", break: "5", done: "2", goal: "4", color: C.orange, variant: "ring" }),
    blk("data-calendar", { variant: "month", color: C.blue, events: w.cal.map(([d, t]) => ({ d: iso(d), t })), weeknums: "false" }),
  )}

${cols(
    blk("data-schedule", { title: w.schedT, color: C.blue, variant: "timeline", items: w.sched.map(([s, e, t], i) => ({ s, e, t, c: [C.blue, C.orange, C.purple, C.green][i], d: i === 0 })) }),
    blk("data-expenses", { title: w.expT, budget: "600", cur: "€", color: C.green, variant: "split", items: w.exp.map(([t, c, a], i) => ({ d: iso(-i * 3), t, c, a })) }),
  )}

${blk("data-mood", { title: w.moodT, "mood-v": "4", energy: "3", sleep: "7.5", grat: ["", "", ""], note: "", color: C.pink, variant: "card" })}
`, { cover: "sunrise" });

  add(fStudy, w.net, `
${w.tags.tech} ${w.tags.study}

${w.netBody}

## ${w.netH1}

${table(w.netTblH, w.netTbl)}

\`\`\`bash
ping 192.168.0.1
ipconfig /all
\`\`\`

## ${w.netH2}

${blk("data-flashcards", { title: w.flashT, color: C.blue, variant: "flip", index: "0", deck: w.flash.map(([q, a]) => ({ q, a })) })}
`, { cover: "ocean" });

  add(fStudy, w.osi, `
${w.tags.tech}

${w.osiBody}

${table(w.osiTblH, w.osiTbl)}

${callout("info", "card", w.osiTip)}
`);

  add(fStudy, w.vocab, `
${w.tags.german} ${w.tags.study}

${w.vocabBody}

${blk("data-vocab", { title: w.vocabT, variant: "table", quiz: "false", words: w.vocabW.map(([art, word, m, ex]) => ({ art, w: word, m, ex })) })}
`, { cover: "lavender" });

  add(fLife, w.move, `
${w.tags.life} ${w.tags.plan}

${w.moveBody}

${blk("data-checklist", { title: w.moveT, color: C.teal, variant: "card", hide: "false", groups: w.moveG.map(([n, items], gi) => ({ n, items: items.map((t, i) => ({ t, d: gi === 0 && i < 2 })) })) })}
`, { cover: "sand" });

  add(fProj, w.smart, `
${w.tags.project} ${w.tags.tech}

${w.smartBody}

${blk("data-timeline", { title: w.smartTlT, color: C.purple, variant: "line", events: w.smartTl.map(([d, title], i) => ({ date: iso(d - 7), title, text: "", done: i === 0 })) })}

${blk("data-kanban", { title: w.smart, variant: "soft", items: w.smartKan.map(([title, cards], i) => ({ title, color: [C.gray, C.blue, C.green][i], cards })) })}
`, { cover: "nightsky" });

  add(fLife, w.soup, `
${w.tags.food} ${w.tags.life}

${w.soupBody}

${blk("data-ingredients", { title: w.ingT, base: "4", serv: "4", color: C.orange, variant: "list", items: w.ing.map(([q, u, n]) => ({ q, u, n })) })}

${w.soupSteps.map((s, i) => `${i + 1}. ${s}`).join("\n")}
`, { cover: "peach" });

  add(fProj, w.ideasT, `
${w.ideasBody}

${w.ideas.map((x) => `- ${x}`).join("\n")}

See: [[${w.smart}]]
`.replace("See:", { en: "See:", tr: "Bkz.:", de: "Siehe:", az: "Bax:" }[lang]));

  return { notes, designs, folders: [fStudy, fLife, fProj], dash, plan };
}

/** A few weeks of ticked tasks and habits, so the statistics page has days, streaks and a calendar. */
export function buildStats(vault, lang) {
  const w = W[lang];
  const now = Math.floor(Date.now() / 1000);
  const day = 86400;
  const lines = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let d = 70; d >= 0; d--) {
    const n = d % 7 === 5 || d % 7 === 6 ? Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 5);
    for (let i = 0; i < n; i++) {
      const t = now - d * day - Math.floor(rnd() * 36000);
      const x = w.tasks[i % w.tasks.length][0];
      lines.push(JSON.stringify({ t, b: "md", k: "task", a: "done", x }));
      if (i === 0) lines.push(JSON.stringify({ t: t + 60, b: "hab1", k: "habit", a: "done", x: w.hab[(d + i) % 3] }));
    }
  }
  return { [vault.dash]: lines.join("\n") + "\n" };
}

export const LANGS = ["en", "tr", "de", "az"];
