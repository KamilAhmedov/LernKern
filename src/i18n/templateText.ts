/* Names, descriptions and contents of the note templates in the "Yeni not" window.
 * The Turkish text lives with the template (templates.ts); other languages are
 * listed here by template id. A missing id or field shows the Turkish one.
 * The note a template creates keeps its own (Turkish) sample content. */
import { getLang, type Lang } from "./index";

export interface TplText {
  name: string;
  desc: string;
  parts: string[];
}
type Partial3 = { name?: string; desc?: string; parts?: string[] };

const DE: Record<string, Partial3> = {
  empty: { name: "Leere Seite", desc: "Nur ein Titel. Richte dir alles selbst ein." },
  "de-grammar": { name: "Grammatikthema", desc: "Regel, Vergleich, Konjugationstabelle, Ausnahmen und Lernkarten zum Selbsttest.", parts: ["Regelbox", "Vergleich", "Konjugationstabelle", "Ausnahmen", "Testkarten"] },
  "de-phrases": { name: "Redemittel-Sammlung", desc: "Fertige Sätze je nach Situation: Telefon, Behörde, Arbeitsplatz. Wiederholung im Quizmodus.", parts: ["Situationskarten", "Redemittel (Quiz)", "Beispieldialog", "Notizen"] },
  "de-errors": { name: "Fehlertagebuch", desc: "Sammle deine korrigierten Fehler und sieh, wo du hängen bleibst.", parts: ["Fehlertabelle", "Themenpunkte", "Diagramm der häufigsten Fehler", "Regeln"] },
  "de-diary": { name: "Tagebuch auf Deutsch", desc: "Schreib jeden Tag ein paar Sätze, die Korrektur darunter, und sammle neue Wörter.", parts: ["Schreibfeld", "Korrigierte Fassung", "Neue Wörter", "Gewohnheitskette"] },
  "de-exam": { name: "Sprachprüfung vorbereiten", desc: "Goethe / telc / TestDaF: Countdown, Fortschritt je Modul, Wochenplan, Materialien.", parts: ["Countdown", "Modulanzeigen", "Wochenplan", "Aufgabenboard", "Pomodoro", "Materialien"] },
  "de-letter": { name: "Formeller Brief / E-Mail", desc: "Betreff, Anrede, Einleitung-Hauptteil-Schluss und fertige Redemittel für deutsche Schreiben.", parts: ["Schreibschritte", "Briefentwurf", "Redemittel", "Checkliste"] },
  "ab-lesson": { name: "Unterrichtsnotiz (Lernfeld)", desc: "Zusammenfassung, Begriffskarten, Formeln, Fachbegriffe und Prüfungsfragen.", parts: ["Zusammenfassung", "Begriffskarten", "Formel / Code", "Fachbegriffe", "Prüfungsfragen", "Offene Fragen"] },
  "ab-bericht": { name: "Berichtsheft-Woche", desc: "Betriebs- und Schultage, Tätigkeiten mit Stunden, was du gelernt hast.", parts: ["Wochenplan (Betrieb/Schule)", "Tätigkeitstabelle", "Stundendiagramm", "Was ich gelernt habe"] },
  "ab-exam": { name: "Prüfungsvorbereitung (Schule / Prüfung)", desc: "Countdown, Themenliste, Vorbereitungsanzeigen, Prioritätenmatrix und Testkarten.", parts: ["Countdown", "Themenanzeigen", "Prioritätenmatrix", "Lernkalender", "Testkarten"] },
  "ab-project": { name: "Projekt / Arbeitsauftrag", desc: "Ziel, Schritte, Materialliste, Sicherheit, Aufgabenboard und Abgabetermin.", parts: ["Zielkarten", "Fahrplan", "Materialtabelle", "Sicherheitshinweis", "Aufgabenboard", "Abgabe"] },
  "life-recipe": { name: "Rezept", desc: "Zutatenliste, die sich nach Portionen umrechnet, Zeiten, Zubereitung Schritt für Schritt, Tipps, Bewertung.", parts: ["Titelbanner", "Zeitkarten", "Zutaten (nach Portionen)", "Zubereitung", "Tipps", "Bewertung"] },
  "life-shopping": { name: "Einkaufsliste", desc: "Nach Abteilungen gruppierte Liste (mit Fortschrittsring), Kassenbon / Ausgaben mit Budget, Vorratscheck.", parts: ["Checkliste nach Abteilungen", "Kassenbon / Ausgaben + Budget", "Vorratscheck"] },
  "life-mealplan": { name: "Wochen-Essensplan", desc: "Mahlzeiten Tag für Tag, Einkaufsliste und Rezepte zum Ausprobieren.", parts: ["Wochenplan (Mahlzeiten)", "Einkaufsliste", "Rezepte zum Ausprobieren"] },
  "life-behoerde": { name: "Behördengänge", desc: "Anmeldung, Krankenkasse, Steuer … Schritte, Termin, Unterlagenliste, Kontakt und Redemittel fürs Telefon.", parts: ["Ablaufschritte", "Termin-Countdown", "Unterlagen (gruppiert)", "Kontaktkarte", "Redemittel fürs Telefon", "Fristwarnung"] },
  "life-budget": { name: "Monatsbudget", desc: "Einnahmen / Ausgaben im Überblick, Fixkosten, Ausgaben nach Kategorien mit Budgetwarnung, Sparziel.", parts: ["Kennzahlen", "Ausgabenverteilung", "Fixkosten", "Ausgaben (Kategorie + Budget)", "Sparziel"] },
  "life-travel": { name: "Reiseplan", desc: "Countdown, Route als Zeitleiste, Packliste, Kosten und nützliche Links.", parts: ["Banner", "Countdown", "Route", "Sehenswürdigkeiten", "Packliste (gruppiert)", "Reisebudget"] },
  "life-health": { name: "Arzttermin", desc: "Termin, Beschwerdetabelle, Fragen an den Arzt (mit Redemitteln), Medikamente.", parts: ["Termin", "Praxiskarte", "Beschwerdetabelle", "Fragen", "Redemittel", "Medikamente"] },
  "life-home": { name: "Wohnungssuche / Umzug", desc: "Anzeigen vergleichen, Kriterien, Besichtigungstermine, Umzugsboard.", parts: ["Kriterienpunkte", "Anzeigentabelle", "Vergleich zweier Wohnungen", "Besichtigungen", "Vermieterkarte", "Bewerbungsmappe", "Umzugsboard"] },
  "plan-day": { name: "Tagesplan", desc: "3 Prioritäten, Aufgaben, Stundenplan, Fokus-Timer, Zähler für Wasser / Lernen und ein Abend-Check-in.", parts: ["3 Prioritätskarten", "Aufgaben", "Tagesablauf", "Pomodoro", "Zähler", "Check-in am Abend"] },
  "plan-week": { name: "Wochenplan", desc: "Wochenziele, Plan Tag für Tag, Prioritätenmatrix, Gewohnheitskette und Wochenrückblick.", parts: ["Zielfortschritt", "Wochenplan", "Prioritätenmatrix", "Gewohnheiten", "Rückblick"] },
  "plan-goals": { name: "Ziele (Monat / Jahr)", desc: "Zielanzeigen nach Bereichen, Meilensteine und Kompetenzkarte.", parts: ["Visionsbanner", "Zielanzeigen", "Meilensteine", "Kompetenzradar", "Motivation"] },
  "plan-meeting": { name: "Besprechung / Termin", desc: "Teilnehmende, Tagesordnung, Entscheidungen und Aufgaben mit Person und Datum.", parts: ["Infotabelle", "Tagesordnung", "Entscheidungen", "Aufgaben (mit Datum)"] },
  "me-book": { name: "Buch / Film / Serie", desc: "Bewertung, Zitate, Zusammenfassung mit Spoilern und neue Wörter beim Lesen oder Schauen.", parts: ["Infokarten", "Bewertung", "Zitat", "Zusammenfassung (Spoiler)", "Neue Wörter"] },
  "me-habits": { name: "Gewohnheitstracker", desc: "Gewohnheitskette, Wochendiagramm, Zielfortschritt und kleine Belohnungen.", parts: ["Gewohnheitstabelle", "Wochendiagramm", "Ziel", "Belohnungen"] },
  "me-ideas": { name: "Ideen / Brainstorming", desc: "Haftnotizen, Ideenkarten, Prioritätenmatrix und nächste Schritte.", parts: ["Frage", "Haftnotizen", "Ideenkarten", "Prioritätenmatrix", "Nächste Schritte"] },
  "de-verbs": { name: "Verben üben", desc: "Konjugationstabelle (mit Testmodus), Perfekt / Partizip, verwandte Wörter, Beispielsätze und Wiederholungskarten.", parts: ["Konjugationstabelle (3 Zeiten)", "Zweite Verbtabelle", "Verwandte Wörter", "Beispielsätze", "Wiederholungskarten", "Lernstand"] },
  "ab-grades": { name: "Noten & Zeugnis", desc: "Gewichteter Notendurchschnitt mit Ziel, Halbjahresdiagramm, anstehende Prüfungen, Plan zum Verbessern.", parts: ["Notendurchschnitt (gewichtet)", "Zielkontrolle", "Halbjahresdiagramm", "Prüfungszeitleiste", "Verbesserungsplan"] },
  "life-expenses": { name: "Haushaltsbuch", desc: "Tägliche Ausgaben eintragen; Kategorien, Budgetwarnung und Sparziel ergeben sich von selbst.", parts: ["Ausgaben (Budget + Kategorien)", "Zähler für Fixzahlungen", "Sparziel", "Sparideen"] },
  "life-event": { name: "Feier / Event planen", desc: "Geburtstag, Einladung, Picknick: Countdown, Ablauf, Aufgaben in Gruppen, Gäste und Budget.", parts: ["Banner", "Countdown", "Ablauf", "Vorbereitung (gruppiert)", "Gästezähler", "Budget"] },
  "life-workout": { name: "Trainingsplan", desc: "Trainingstage der Woche, Übungstabelle, Satz- und Wasserzähler, Fortschrittsdiagramm und Form-Check-in.", parts: ["Wochenplan", "Übungstabelle", "Satz- & Wasserzähler", "Fortschrittsdiagramm", "Check-in"] },
  "life-contracts": { name: "Verträge & Abos", desc: "Handy, Internet, Versicherung, Fitnessstudio: Monatskosten, Kündigungsfristen, Kontaktkarten und Kündigungsschritte.", parts: ["Monatskosten", "Vertragstabelle", "Kündigungs-Countdown", "Anbieterkarten", "Kündigungsschritte"] },
  "plan-schedule": { name: "Tagesablauf nach Stunden", desc: "Zeitblöcke (der aktuelle hervorgehoben), Lücken, die 3 Aufgaben des Tages, Fokuszähler und kurzes Check-in.", parts: ["Tagesablauf (Blöcke)", "3 Aufgaben", "Zähler", "Check-in"] },
  "me-journal": { name: "Journal & Stimmung", desc: "Stimmung, Energie, Schlaf, 3 gute Dinge und Schreibfragen; kurz, aber jeden Tag machbar.", parts: ["Check-in (Stimmung, Energie, Schlaf)", "Schreibfragen", "Zitat", "Zähler"] },
};

const EN: Record<string, Partial3> = {
  empty: { name: "Blank Page", desc: "Just a title. Set everything up yourself." },
  "de-grammar": { name: "Grammar Topic", desc: "Rule, comparison, conjugation table, exceptions and flashcards to test yourself.", parts: ["Rule box", "Comparison", "Conjugation table", "Exceptions", "Test cards"] },
  "de-phrases": { name: "Useful Phrases", desc: "Ready-made sentences by situation: phone, Behörde, workplace. Review them in quiz mode.", parts: ["Situation cards", "Phrases (quiz)", "Sample dialogue", "Notes"] },
  "de-errors": { name: "Mistake Diary", desc: "Collect your corrected mistakes and see where you get stuck.", parts: ["Mistake table", "Topic points", "Chart of the most common mistakes", "Rules"] },
  "de-diary": { name: "Diary in German", desc: "Write a few sentences every day, the correction below, and collect new words.", parts: ["Writing field", "Corrected version", "New words", "Habit chain"] },
  "de-exam": { name: "Language Exam Prep", desc: "Goethe / telc / TestDaF: countdown, progress per module, weekly plan, materials.", parts: ["Countdown", "Module gauges", "Weekly plan", "Task board", "Pomodoro", "Materials"] },
  "de-letter": { name: "Formal Letter / Email", desc: "Subject, greeting, introduction–body–closing and ready phrases for German letters.", parts: ["Writing steps", "Letter draft", "Phrases", "Checklist"] },
  "ab-lesson": { name: "Lesson Note (Lernfeld)", desc: "Summary, concept cards, formulas, technical terms and exam questions.", parts: ["Summary", "Concept cards", "Formula / code", "Technical terms", "Exam questions", "Open questions"] },
  "ab-bericht": { name: "Berichtsheft Week", desc: "Company and school days, activities with hours, what you learned.", parts: ["Weekly plan (company/school)", "Activity table", "Hours chart", "What I learned"] },
  "ab-exam": { name: "Exam Prep (School / Exam)", desc: "Countdown, topic list, preparation gauges, priority matrix and test cards.", parts: ["Countdown", "Topic gauges", "Priority matrix", "Study calendar", "Test cards"] },
  "ab-project": { name: "Project / Assignment", desc: "Goal, steps, materials list, safety, task board and due date.", parts: ["Goal cards", "Roadmap", "Materials table", "Safety note", "Task board", "Due date"] },
  "life-recipe": { name: "Recipe", desc: "An ingredient list that scales with the servings, times, step-by-step method, tips, rating.", parts: ["Title banner", "Time cards", "Ingredients (by servings)", "Method", "Tips", "Rating"] },
  "life-shopping": { name: "Shopping List", desc: "A list grouped by aisle (with a progress ring), receipt / expenses with a budget, pantry check.", parts: ["Checklist by aisle", "Receipt / expenses + budget", "Pantry check"] },
  "life-mealplan": { name: "Weekly Meal Plan", desc: "Meals day by day, shopping list and recipes to try.", parts: ["Weekly plan (meals)", "Shopping list", "Recipes to try"] },
  "life-behoerde": { name: "Official Errands (Behörde)", desc: "Registration, health insurance, tax … steps, appointment, document list, contact and phone phrases.", parts: ["Process steps", "Appointment countdown", "Documents (grouped)", "Contact card", "Phone phrases", "Deadline warning"] },
  "life-budget": { name: "Monthly Budget", desc: "Income / expenses at a glance, fixed costs, spending by category with a budget warning, savings goal.", parts: ["Key figures", "Spending breakdown", "Fixed costs", "Expenses (category + budget)", "Savings goal"] },
  "life-travel": { name: "Travel Plan", desc: "Countdown, route as a timeline, packing list, costs and useful links.", parts: ["Banner", "Countdown", "Route", "Sights", "Packing list (grouped)", "Travel budget"] },
  "life-health": { name: "Doctor's Appointment", desc: "Appointment, symptom table, questions for the doctor (with phrases), medicines.", parts: ["Appointment", "Practice card", "Symptom table", "Questions", "Phrases", "Medicines"] },
  "life-home": { name: "Flat Hunting / Moving", desc: "Compare listings, criteria, viewing appointments, moving board.", parts: ["Criteria points", "Listings table", "Comparing two flats", "Viewings", "Landlord card", "Application folder", "Moving board"] },
  "plan-day": { name: "Day Plan", desc: "3 priorities, tasks, hourly schedule, focus timer, counters for water / study and an evening check-in.", parts: ["3 priority cards", "Tasks", "Daily schedule", "Pomodoro", "Counters", "Evening check-in"] },
  "plan-week": { name: "Weekly Plan", desc: "Weekly goals, plan day by day, priority matrix, habit chain and weekly review.", parts: ["Goal progress", "Weekly plan", "Priority matrix", "Habits", "Review"] },
  "plan-goals": { name: "Goals (Month / Year)", desc: "Goal gauges by area, milestones and a skills map.", parts: ["Vision banner", "Goal gauges", "Milestones", "Skills radar", "Motivation"] },
  "plan-meeting": { name: "Meeting / Appointment", desc: "Participants, agenda, decisions and tasks with person and date.", parts: ["Info table", "Agenda", "Decisions", "Tasks (with date)"] },
  "me-book": { name: "Book / Film / Series", desc: "Rating, quotes, summary with spoilers and new words while reading or watching.", parts: ["Info cards", "Rating", "Quote", "Summary (spoilers)", "New words"] },
  "me-habits": { name: "Habit Tracker", desc: "Habit chain, weekly chart, goal progress and small rewards.", parts: ["Habit table", "Weekly chart", "Goal", "Rewards"] },
  "me-ideas": { name: "Ideas / Brainstorming", desc: "Sticky notes, idea cards, priority matrix and next steps.", parts: ["Question", "Sticky notes", "Idea cards", "Priority matrix", "Next steps"] },
  "de-verbs": { name: "Verb Practice", desc: "Conjugation table (with test mode), Perfekt / participle, related words, example sentences and review cards.", parts: ["Conjugation table (3 tenses)", "Second verb table", "Related words", "Example sentences", "Review cards", "Progress"] },
  "ab-grades": { name: "Grades & Report Card", desc: "Weighted grade average with a target, term chart, upcoming exams, plan to improve.", parts: ["Grade average (weighted)", "Target check", "Term chart", "Exam timeline", "Improvement plan"] },
  "life-expenses": { name: "Household Budget Book", desc: "Enter daily expenses; categories, the budget warning and the savings goal follow by themselves.", parts: ["Expenses (budget + categories)", "Counter for fixed payments", "Savings goal", "Saving ideas"] },
  "life-event": { name: "Plan a Party / Event", desc: "Birthday, invitation, picnic: countdown, schedule, tasks in groups, guests and budget.", parts: ["Banner", "Countdown", "Schedule", "Preparation (grouped)", "Guest counter", "Budget"] },
  "life-workout": { name: "Workout Plan", desc: "Training days of the week, exercise table, set and water counters, progress chart and fitness check-in.", parts: ["Weekly plan", "Exercise table", "Set & water counters", "Progress chart", "Check-in"] },
  "life-contracts": { name: "Contracts & Subscriptions", desc: "Phone, internet, insurance, gym: monthly costs, notice periods, contact cards and cancellation steps.", parts: ["Monthly costs", "Contract table", "Cancellation countdown", "Provider cards", "Cancellation steps"] },
  "plan-schedule": { name: "Hourly Day Schedule", desc: "Time blocks (the current one highlighted), gaps, the 3 tasks of the day, focus counter and a short check-in.", parts: ["Daily schedule (blocks)", "3 tasks", "Counters", "Check-in"] },
  "me-journal": { name: "Journal & Mood", desc: "Mood, energy, sleep, 3 good things and writing prompts; short, but doable every day.", parts: ["Check-in (mood, energy, sleep)", "Writing prompts", "Quote", "Counters"] },
};

const AZ: Record<string, Partial3> = {
  empty: { name: "Boş Səhifə", desc: "Yalnız başlıq. Hər şeyi özün qur." },
  "de-grammar": { name: "Qrammatika Mövzusu", desc: "Qayda, müqayisə, təsrif cədvəli, istisnalar və özünü yoxlamaq üçün öyrənmə kartları.", parts: ["Qayda qutusu", "Müqayisə", "Təsrif cədvəli", "İstisnalar", "Test kartları"] },
  "de-phrases": { name: "Hazır İfadələr", desc: "Vəziyyətə görə hazır cümlələr: telefon, Behörde, iş yeri. Test rejimində təkrar.", parts: ["Vəziyyət kartları", "İfadələr (test)", "Nümunə dialoq", "Qeydlər"] },
  "de-errors": { name: "Səhv Dəftəri", desc: "Düzəldilmiş səhvlərini topla və harada ilişdiyini gör.", parts: ["Səhv cədvəli", "Mövzu bəndləri", "Ən çox edilən səhvlər qrafiki", "Qaydalar"] },
  "de-diary": { name: "Almanca Gündəlik", desc: "Hər gün bir neçə cümlə yaz, altına düzəlişi əlavə et və yeni sözləri topla.", parts: ["Yazı sahəsi", "Düzəldilmiş variant", "Yeni sözlər", "Vərdiş zənciri"] },
  "de-exam": { name: "Dil İmtahanına Hazırlıq", desc: "Goethe / telc / TestDaF: geri sayım, modul üzrə irəliləyiş, həftəlik plan, materiallar.", parts: ["Geri sayım", "Modul göstəriciləri", "Həftəlik plan", "Tapşırıq lövhəsi", "Pomodoro", "Materiallar"] },
  "de-letter": { name: "Rəsmi Məktub / E-poçt", desc: "Mövzu, müraciət, giriş–əsas hissə–nəticə və alman məktubları üçün hazır ifadələr.", parts: ["Yazı addımları", "Məktub qaralaması", "İfadələr", "Yoxlama siyahısı"] },
  "ab-lesson": { name: "Dərs Qeydi (Lernfeld)", desc: "Xülasə, anlayış kartları, düsturlar, terminlər və imtahan sualları.", parts: ["Xülasə", "Anlayış kartları", "Düstur / kod", "Terminlər", "İmtahan sualları", "Açıq suallar"] },
  "ab-bericht": { name: "Berichtsheft Həftəsi", desc: "Müəssisə və məktəb günləri, saatları ilə fəaliyyətlər, nə öyrəndiyin.", parts: ["Həftəlik plan (müəssisə/məktəb)", "Fəaliyyət cədvəli", "Saat qrafiki", "Nə öyrəndim"] },
  "ab-exam": { name: "İmtahana Hazırlıq (Məktəb / İmtahan)", desc: "Geri sayım, mövzu siyahısı, hazırlıq göstəriciləri, prioritet matrisi və test kartları.", parts: ["Geri sayım", "Mövzu göstəriciləri", "Prioritet matrisi", "Dərs təqvimi", "Test kartları"] },
  "ab-project": { name: "Layihə / Tapşırıq", desc: "Məqsəd, addımlar, material siyahısı, təhlükəsizlik, tapşırıq lövhəsi və təhvil tarixi.", parts: ["Məqsəd kartları", "Yol xəritəsi", "Material cədvəli", "Təhlükəsizlik qeydi", "Tapşırıq lövhəsi", "Təhvil"] },
  "life-recipe": { name: "Resept", desc: "Porsiyaya görə hesablanan inqrediyent siyahısı, vaxtlar, addım-addım hazırlanma, məsləhətlər, qiymət.", parts: ["Başlıq zolağı", "Vaxt kartları", "İnqrediyentlər (porsiyaya görə)", "Hazırlanması", "Məsləhətlər", "Qiymət"] },
  "life-shopping": { name: "Alış-veriş Siyahısı", desc: "Bölmələrə görə qruplanmış siyahı (irəliləyiş halqası ilə), qəbz / xərclər büdcə ilə, ehtiyat yoxlaması.", parts: ["Bölmələrə görə siyahı", "Qəbz / xərclər + büdcə", "Ehtiyat yoxlaması"] },
  "life-mealplan": { name: "Həftəlik Yemək Planı", desc: "Gün-gün yeməklər, alış-veriş siyahısı və sınanacaq reseptlər.", parts: ["Həftəlik plan (yeməklər)", "Alış-veriş siyahısı", "Sınanacaq reseptlər"] },
  "life-behoerde": { name: "Rəsmi İşlər (Behörde)", desc: "Qeydiyyat, tibbi sığorta, vergi … addımlar, termin, sənəd siyahısı, əlaqə və telefon ifadələri.", parts: ["Proses addımları", "Termin geri sayımı", "Sənədlər (qruplu)", "Əlaqə kartı", "Telefon ifadələri", "Son tarix xəbərdarlığı"] },
  "life-budget": { name: "Aylıq Büdcə", desc: "Gəlir / xərc bir baxışda, sabit xərclər, büdcə xəbərdarlığı ilə kateqoriyalar üzrə xərclər, qənaət hədəfi.", parts: ["Əsas göstəricilər", "Xərc bölgüsü", "Sabit xərclər", "Xərclər (kateqoriya + büdcə)", "Qənaət hədəfi"] },
  "life-travel": { name: "Səyahət Planı", desc: "Geri sayım, zaman xətti kimi marşrut, əşya siyahısı, xərclər və faydalı bağlantılar.", parts: ["Banner", "Geri sayım", "Marşrut", "Görməli yerlər", "Əşya siyahısı (qruplu)", "Səyahət büdcəsi"] },
  "life-health": { name: "Həkim Qəbulu", desc: "Termin, şikayət cədvəli, həkimə suallar (ifadələrlə), dərmanlar.", parts: ["Termin", "Klinika kartı", "Şikayət cədvəli", "Suallar", "İfadələr", "Dərmanlar"] },
  "life-home": { name: "Mənzil Axtarışı / Köçmə", desc: "Elanları müqayisə et, meyarlar, baxış terminləri, köçmə lövhəsi.", parts: ["Meyar bəndləri", "Elan cədvəli", "İki mənzilin müqayisəsi", "Baxışlar", "Ev sahibi kartı", "Müraciət qovluğu", "Köçmə lövhəsi"] },
  "plan-day": { name: "Gün Planı", desc: "3 prioritet, tapşırıqlar, saatlıq proqram, fokus taymeri, su / dərs üçün sayğaclar və axşam check-in.", parts: ["3 prioritet kartı", "Tapşırıqlar", "Gün proqramı", "Pomodoro", "Sayğaclar", "Axşam check-in"] },
  "plan-week": { name: "Həftəlik Plan", desc: "Həftəlik hədəflər, gün-gün plan, prioritet matrisi, vərdiş zənciri və həftənin icmalı.", parts: ["Hədəf irəliləyişi", "Həftəlik plan", "Prioritet matrisi", "Vərdişlər", "İcmal"] },
  "plan-goals": { name: "Hədəflər (Ay / İl)", desc: "Sahələrə görə hədəf göstəriciləri, mərhələlər və bacarıq xəritəsi.", parts: ["Vizyon zolağı", "Hədəf göstəriciləri", "Mərhələlər", "Bacarıq radarı", "Motivasiya"] },
  "plan-meeting": { name: "Görüş / Termin", desc: "İştirakçılar, gündəlik, qərarlar və şəxs və tarixlə tapşırıqlar.", parts: ["Məlumat cədvəli", "Gündəlik", "Qərarlar", "Tapşırıqlar (tarixli)"] },
  "me-book": { name: "Kitab / Film / Serial", desc: "Qiymət, sitatlar, spoylerli xülasə və oxuyarkən və ya baxarkən yeni sözlər.", parts: ["Məlumat kartları", "Qiymət", "Sitat", "Xülasə (spoyler)", "Yeni sözlər"] },
  "me-habits": { name: "Vərdiş İzləyicisi", desc: "Vərdiş zənciri, həftəlik qrafik, hədəf irəliləyişi və kiçik mükafatlar.", parts: ["Vərdiş cədvəli", "Həftəlik qrafik", "Hədəf", "Mükafatlar"] },
  "me-ideas": { name: "Fikirlər / Beyin Fırtınası", desc: "Yapışqan qeydlər, fikir kartları, prioritet matrisi və növbəti addımlar.", parts: ["Sual", "Yapışqan qeydlər", "Fikir kartları", "Prioritet matrisi", "Növbəti addımlar"] },
  "de-verbs": { name: "Fel Məşqi", desc: "Təsrif cədvəli (test rejimi ilə), Perfekt / feli sifət, əlaqəli sözlər, nümunə cümlələr və təkrar kartları.", parts: ["Təsrif cədvəli (3 zaman)", "İkinci fel cədvəli", "Əlaqəli sözlər", "Nümunə cümlələr", "Təkrar kartları", "Öyrənmə vəziyyəti"] },
  "ab-grades": { name: "Qiymətlər & Attestat", desc: "Hədəfli çəkili orta qiymət, yarımil qrafiki, yaxınlaşan imtahanlar, yaxşılaşdırma planı.", parts: ["Orta qiymət (çəkili)", "Hədəf yoxlaması", "Yarımil qrafiki", "İmtahan xətti", "Yaxşılaşdırma planı"] },
  "life-expenses": { name: "Ev Büdcəsi Dəftəri", desc: "Gündəlik xərcləri yaz; kateqoriyalar, büdcə xəbərdarlığı və qənaət hədəfi özü yaranır.", parts: ["Xərclər (büdcə + kateqoriyalar)", "Sabit ödənişlər üçün sayğac", "Qənaət hədəfi", "Qənaət fikirləri"] },
  "life-event": { name: "Bayram / Tədbir Planı", desc: "Ad günü, dəvət, piknik: geri sayım, axış, qruplu tapşırıqlar, qonaqlar və büdcə.", parts: ["Banner", "Geri sayım", "Axış", "Hazırlıq (qruplu)", "Qonaq sayğacı", "Büdcə"] },
  "life-workout": { name: "Məşq Planı", desc: "Həftənin məşq günləri, hərəkət cədvəli, dəst və su sayğacları, irəliləyiş qrafiki və forma check-in.", parts: ["Həftəlik plan", "Hərəkət cədvəli", "Dəst & su sayğacları", "İrəliləyiş qrafiki", "Check-in"] },
  "life-contracts": { name: "Müqavilələr & Abunələr", desc: "Telefon, internet, sığorta, idman zalı: aylıq xərclər, ləğv müddətləri, əlaqə kartları və ləğv addımları.", parts: ["Aylıq xərclər", "Müqavilə cədvəli", "Ləğv geri sayımı", "Təchizatçı kartları", "Ləğv addımları"] },
  "plan-schedule": { name: "Saatlıq Gün Proqramı", desc: "Zaman blokları (indiki vurğulanır), boşluqlar, günün 3 tapşırığı, fokus sayğacı və qısa check-in.", parts: ["Gün proqramı (bloklar)", "3 tapşırıq", "Sayğaclar", "Check-in"] },
  "me-journal": { name: "Jurnal & Əhval", desc: "Əhval, enerji, yuxu, 3 yaxşı şey və yazı sualları; qısa, amma hər gün edilə bilən.", parts: ["Check-in (əhval, enerji, yuxu)", "Yazı sualları", "Sitat", "Sayğaclar"] },
};

const BY_LANG: Partial<Record<Lang, Record<string, Partial3>>> = { de: DE, en: EN, az: AZ };

/** The template's name, description and contents in the chosen language. */
export function tplText(t: { id: string; name: string; desc: string; parts: string[] }, lang: Lang = getLang()): TplText {
  const x = BY_LANG[lang]?.[t.id];
  return {
    name: x?.name || t.name,
    desc: x?.desc || t.desc,
    parts: x?.parts && x.parts.length === t.parts.length ? x.parts : t.parts,
  };
}

/** Template ids that have a text in this language (for tests). */
export function translatedTemplateIds(lang: Lang): string[] {
  return Object.keys(BY_LANG[lang] || {});
}
