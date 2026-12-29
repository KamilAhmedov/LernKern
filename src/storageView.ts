/* ============================================================================
 * Storage window: overview with a smart cleanup, per-note sizes, every
 * attachment with where it is used, history logs and backups.
 * ============================================================================ */
import { api, AttachmentInfo, AttachmentStatus, BackupInfo, NoteMeta, StatsStorage, StorageReport, StorageStats } from "./api";
import { resolveImageSrc } from "./attachments";
import { icons } from "./icons";
import { escapeHtml } from "./visualBlocks";
import { fmtDate as fmtDateLoc, fmtNumber, t, tn } from "./i18n";
import { foldCase } from "./textFold";

type Tab = "overview" | "notes" | "attachments" | "stats" | "backups";
type AttFilter = "all" | AttachmentStatus;

export interface StorageViewCtx {
  notes: NoteMeta[];
  showToast: (msg: string) => void;
  openNote: (rel: string) => void;
  /** writes pending saves and history events before measuring */
  flush: () => Promise<void>;
  restoreBackup: (name: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  onChanged: (stats: StorageStats) => void;
}

const view = { tab: "overview" as Tab, attFilter: "all" as AttFilter, noteSort: "total" as "total" | "attachments" | "history", q: "", open: new Set<string>() };

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const STATUS_KEY = {
  used: "storage.st.used",
  canvas: "storage.st.canvas",
  trash: "storage.st.trash",
  history: "storage.st.history",
  orphan: "storage.st.orphan",
} as const satisfies Record<AttachmentStatus, string>;

/** "20261205_184401_foto.png" → "foto.png" */
const displayName = (n: string) => n.replace(/^\d{8}_\d{6}_/, "");
const isImage = (n: string) => /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(n);

function armConfirm(btn: HTMLElement, run: () => void) {
  if (btn.dataset.armed === "1") {
    btn.dataset.armed = "";
    run();
    return;
  }
  const original = btn.innerHTML;
  btn.dataset.armed = "1";
  btn.textContent = t("app.sure");
  btn.classList.add("armed");
  window.setTimeout(() => {
    if (btn.dataset.armed !== "1") return;
    btn.dataset.armed = "";
    btn.innerHTML = original;
    btn.classList.remove("armed");
  }, 3000);
}

interface Data {
  stats: StorageStats;
  report: StorageReport | null;
  statsStore: StatsStorage | null;
  backups: BackupInfo[];
}

export async function mountStorageView(body: HTMLElement, ctx: StorageViewCtx): Promise<void> {
  await ctx.flush();
  body.innerHTML = `<div class="sv-loading">${t("storage.measuring")}</div>`;
  const [stats, report, statsStore, backups] = await Promise.all([
    api.getStorageStats(),
    api.storageReport().catch(() => null),
    api.getStatsStorage().catch(() => null),
    api.listBackups().catch(() => [] as BackupInfo[]),
  ]);
  ctx.onChanged(stats);
  render(body, ctx, { stats, report, statsStore, backups });
}

function render(body: HTMLElement, ctx: StorageViewCtx, data: Data) {
  const refresh = () => void mountStorageView(body, ctx);
  const tabs: [Tab, string][] = [
    ["overview", t("storage.tabOverview")],
    ["notes", t("storage.tabNotes")],
    ["attachments", `${t("storage.tabAttachments")}${data.report ? ` <span class="sv-badge">${data.report.attachments.length}</span>` : ""}`],
    ["stats", t("storage.tabStats")],
    ["backups", t("storage.tabBackups")],
  ];
  const pane =
    view.tab === "overview"
      ? overviewHtml(data)
      : view.tab === "notes"
      ? notesHtml(data, ctx)
      : view.tab === "attachments"
      ? attachmentsHtml(data, ctx)
      : view.tab === "stats"
      ? data.statsStore
        ? statsSectionHtml(data.statsStore, ctx.notes)
        : `<div class="sv-empty">${t("storage.statsUnreadable")}</div>`
      : backupsHtml(data);
  body.innerHTML = `
    <div class="sv-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" class="sv-tab ${view.tab === k ? "on" : ""}" data-sv-tab="${k}">${l}</button>`).join("")}</div>
    <div class="sv-pane">${pane}</div>`;

  body.querySelectorAll<HTMLElement>("[data-sv-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      view.tab = b.dataset.svTab as Tab;
      render(body, ctx, data);
    })
  );
  body.querySelector("#openFolderBtn")?.addEventListener("click", () => api.openVaultFolder());
  body.querySelectorAll<HTMLElement>("[data-goto]").forEach((b) =>
    b.addEventListener("click", () => {
      view.tab = b.dataset.goto as Tab;
      if (b.dataset.filter) view.attFilter = b.dataset.filter as AttFilter;
      render(body, ctx, data);
    })
  );

  // ---- overview: smart cleanup
  const cleanBtn = body.querySelector<HTMLButtonElement>("#svCleanBtn");
  const sumSelected = () => {
    if (!data.report) return 0;
    const p = data.report.plan;
    let n = 0;
    body.querySelectorAll<HTMLInputElement>("[data-clean]:checked").forEach((c) => {
      const k = c.dataset.clean;
      n += k === "orphan" ? p.orphan_bytes : k === "history" ? p.history_only_bytes : k === "dead" ? p.dead_sidecar_bytes : k === "versions" ? p.old_version_bytes : 0;
    });
    return n;
  };
  const paintClean = () => {
    if (!cleanBtn) return;
    const n = sumSelected();
    cleanBtn.disabled = n === 0;
    cleanBtn.innerHTML = `${icons.zap} ${t("storage.cleanSelected")}${n ? ` · ${formatBytes(n)}` : ""}`;
  };
  body.querySelectorAll<HTMLInputElement>("[data-clean]").forEach((c) => c.addEventListener("change", paintClean));
  paintClean();
  cleanBtn?.addEventListener("click", () =>
    armConfirm(cleanBtn, async () => {
      if (!data.report) return;
      const on = (k: string) => !!body.querySelector<HTMLInputElement>(`[data-clean="${k}"]:checked`);
      const names = data.report.attachments.filter((a) => (on("orphan") && a.status === "orphan") || (on("history") && a.status === "history")).map((a) => a.name);
      try {
        const freed = await api.cleanupStorageSelected({ attachments: names, dead_sidecars: on("dead"), old_versions: on("versions") });
        ctx.showToast(t("storage.cleaned", { size: formatBytes(freed) }));
      } catch (err) {
        ctx.showToast(t("storage.cleanFailed", { err: String(err) }));
      }
      refresh();
    })
  );
  body.querySelector<HTMLElement>("#svEmptyTrash")?.addEventListener("click", (e) =>
    armConfirm(e.currentTarget as HTMLElement, async () => {
      await ctx.emptyTrash();
      refresh();
    })
  );

  // ---- notes
  body.querySelector<HTMLSelectElement>("#svNoteSort")?.addEventListener("change", (e) => {
    view.noteSort = (e.target as HTMLSelectElement).value as typeof view.noteSort;
    render(body, ctx, data);
  });
  const qIn = body.querySelector<HTMLInputElement>("#svNoteQ");
  qIn?.addEventListener("input", () => {
    view.q = qIn.value;
    render(body, ctx, data);
    const again = body.querySelector<HTMLInputElement>("#svNoteQ");
    again?.focus();
    again?.setSelectionRange(again.value.length, again.value.length);
  });
  body.querySelectorAll<HTMLElement>("[data-note-row]").forEach((row) =>
    row.addEventListener("click", () => {
      const rel = row.dataset.noteRow!;
      if (view.open.has(rel)) view.open.delete(rel);
      else view.open.add(rel);
      render(body, ctx, data);
    })
  );
  body.querySelectorAll<HTMLElement>("[data-open-note]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      ctx.openNote(b.dataset.openNote!);
    })
  );

  // ---- attachments
  body.querySelectorAll<HTMLElement>("[data-att-filter]").forEach((b) =>
    b.addEventListener("click", () => {
      view.attFilter = b.dataset.attFilter as AttFilter;
      render(body, ctx, data);
    })
  );
  const delBtn = body.querySelector<HTMLButtonElement>("#svAttDel");
  const paintDel = () => {
    if (!delBtn || !data.report) return;
    const picked = [...body.querySelectorAll<HTMLInputElement>("[data-att-pick]:checked")].map((c) => c.dataset.attPick!);
    const bytes = data.report.attachments.filter((a) => picked.includes(a.name)).reduce((s, a) => s + a.bytes, 0);
    delBtn.disabled = !picked.length;
    delBtn.innerHTML = `${icons.trash} ${t("storage.deleteSelected")}${picked.length ? ` (${picked.length} · ${formatBytes(bytes)})` : ""}`;
  };
  body.querySelectorAll<HTMLInputElement>("[data-att-pick]").forEach((c) => c.addEventListener("change", paintDel));
  body.querySelector<HTMLInputElement>("#svAttAll")?.addEventListener("change", (e) => {
    const on = (e.target as HTMLInputElement).checked;
    body.querySelectorAll<HTMLInputElement>("[data-att-pick]").forEach((c) => (c.checked = on));
    paintDel();
  });
  paintDel();
  delBtn?.addEventListener("click", () =>
    armConfirm(delBtn, async () => {
      const names = [...body.querySelectorAll<HTMLInputElement>("[data-att-pick]:checked")].map((c) => c.dataset.attPick!);
      try {
        const freed = await api.cleanupStorageSelected({ attachments: names, dead_sidecars: false, old_versions: false });
        ctx.showToast(tn("trash.attachmentsDeleted", names.length, { size: formatBytes(freed) }));
      } catch (err) {
        ctx.showToast(t("app.deleteFailed", { err: String(err) }));
      }
      refresh();
    })
  );
  // thumbnails load after the list is on screen
  body.querySelectorAll<HTMLImageElement>("img[data-thumb]").forEach((img) => {
    void resolveImageSrc(`attachment://${img.dataset.thumb}`).then((src) => {
      if (src) img.src = src;
      else img.closest(".sv-thumb")?.classList.add("none");
    });
  });

  // ---- stats
  body.querySelectorAll<HTMLElement>("[data-del-stats]").forEach((btn) =>
    btn.addEventListener("click", () =>
      armConfirm(btn, async () => {
        try {
          await api.deleteStatLog(btn.dataset.delStats!);
          ctx.showToast(t("storage.statLogDeleted"));
        } catch (err) {
          ctx.showToast(t("app.deleteFailed", { err: String(err) }));
        }
        refresh();
      })
    )
  );
  body.querySelector("#cleanOrphanStatsBtn")?.addEventListener("click", async () => {
    try {
      const freed = await api.cleanOrphanStats();
      ctx.showToast(t("storage.orphanStatsCleaned", { size: formatBytes(freed) }));
    } catch (err) {
      ctx.showToast(t("storage.cleanFailed", { err: String(err) }));
    }
    refresh();
  });

  // ---- backups
  body.querySelector<HTMLButtonElement>("#runBackupBtn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try {
      const res = await api.createBackup();
      ctx.showToast(t("storage.backupDone", { size: formatBytes(res.size_bytes), ms: res.elapsed_ms }));
    } catch (err) {
      ctx.showToast(t("storage.backupFailed", { err: String(err) }));
    }
    refresh();
  });
  body.querySelectorAll<HTMLElement>("[data-restore-bkp]").forEach((btn) =>
    btn.addEventListener("click", () => armConfirm(btn, () => void ctx.restoreBackup(btn.dataset.restoreBkp!)))
  );
}

/* ---------------- overview ---------------- */

function overviewHtml({ stats, report }: Data): string {
  const parts: [string, number, string][] = [
    [t("storage.tabNotes"), stats.notes_bytes, "#2383e2"],
    [t("storage.tabAttachments"), stats.attachments_bytes, "#d9730d"],
    [t("storage.partHistory"), stats.history_bytes, "#6940a5"],
    [t("storage.tabStats"), stats.stats_bytes ?? 0, "#0f7b6c"],
    [t("storage.partTrash"), stats.trash_bytes, "#9b9a97"],
    [t("storage.tabBackups"), stats.backups_bytes, "#dfab01"],
  ];
  const total = Math.max(1, stats.total_bytes);
  const p = report?.plan;
  const row = (key: string, title: string, count: number, bytes: number, desc: string, checked: boolean, extra = "") =>
    count
      ? `<label class="sv-clean-row">
          <input type="checkbox" data-clean="${key}" ${checked ? "checked" : ""} />
          <span class="sv-clean-text"><b>${title}</b><span>${desc}</span></span>
          <span class="sv-clean-size">${count} · ${formatBytes(bytes)}${extra}</span>
        </label>`
      : "";
  const cleanRows = p
    ? [
        row("orphan", t("storage.orphanTitle"), p.orphan_count, p.orphan_bytes, t("storage.orphanDesc"), true, ` <button type="button" class="sv-link" data-goto="attachments" data-filter="orphan">${t("storage.see")}</button>`),
        row("dead", t("storage.deadTitle"), p.dead_sidecar_count, p.dead_sidecar_bytes, t("storage.deadDesc"), true),
        row("versions", t("storage.versionsTitle"), p.old_version_count, p.old_version_bytes, tn("storage.versionsDesc", report!.keep_versions), true),
        row("history", t("storage.historyTitle"), p.history_only_count, p.history_only_bytes, t("storage.historyDesc"), false, ` <button type="button" class="sv-link" data-goto="attachments" data-filter="history">${t("storage.see")}</button>`),
      ].join("")
    : "";
  const trashNote =
    p && (p.trash_only_count || stats.trash_bytes)
      ? `<div class="sv-clean-info">${icons.trash}<span>${t("storage.partTrash")} <b>${formatBytes(stats.trash_bytes)}</b>${p.trash_only_count ? ` · ${tn("storage.trashOnly", p.trash_only_count, { size: formatBytes(p.trash_only_bytes) })}` : ""}.</span>${stats.trash_bytes ? `<button type="button" class="btn sv-small" id="svEmptyTrash">${t("storage.emptyTrash")}</button>` : ""}</div>`
      : "";
  return `
    <div class="setting-card">
      <div class="sv-label">${t("storage.vaultLabel")}</div>
      <div class="setting-row">
        <div class="path-box">${escapeHtml(stats.vault_path)}</div>
        <button class="btn" id="openFolderBtn">${icons.folder} ${t("sidebar.openFolder")}</button>
      </div>
    </div>
    <div class="setting-card">
      <div class="setting-row" style="margin-bottom:8px;">
        <strong>${t("storage.totalUsage")}</strong>
        <span class="sv-total">${formatBytes(stats.total_bytes)}</span>
      </div>
      <div class="sv-stack">${parts.map(([l, b, c]) => (b ? `<div style="width:${Math.max(0.6, (b / total) * 100)}%;background:${c}" title="${l}: ${formatBytes(b)}"></div>` : "")).join("")}</div>
      <div class="sv-legend">${parts
        .map(([l, b, c]) => `<span><i style="background:${c}"></i>${l}<b>${formatBytes(b)}</b><em>${t("stats.percent", { n: Math.round((b / total) * 100) })}</em></span>`)
        .join("")}</div>
    </div>
    <div class="setting-card">
      <div class="setting-row" style="margin-bottom:6px;">
        <strong>${t("storage.smartClean")}</strong>
        <span class="sv-muted">${t("storage.smartCleanSafe")}</span>
      </div>
      ${
        cleanRows
          ? `<div class="sv-clean">${cleanRows}</div>
             <div class="sv-clean-foot"><button class="btn btn-primary" id="svCleanBtn">${icons.zap} ${t("storage.cleanSelected")}</button></div>`
          : `<div class="sv-ok">${icons.check}<span>${t("storage.allClean")}</span></div>`
      }
      ${trashNote}
    </div>`;
}

/* ---------------- notes ---------------- */

function notesHtml({ report }: Data, ctx: StorageViewCtx): string {
  if (!report) return `<div class="sv-empty">${t("storage.noReport")}</div>`;
  const title = (rel: string) => ctx.notes.find((n) => n.rel_path === rel)?.title || rel.replace(/\.md$/, "").split("/").pop() || rel;
  const q = foldCase(view.q.trim());
  const key = view.noteSort === "attachments" ? "attachments_bytes" : view.noteSort === "history" ? "history_bytes" : "total_bytes";
  const list = report.notes.filter((n) => !q || foldCase(title(n.rel_path)).includes(q)).sort((a, b) => b[key] - a[key]);
  const max = Math.max(1, ...report.notes.map((n) => n.total_bytes));
  const seg = (b: number, c: string) => (b ? `<i style="width:${(b / max) * 100}%;background:${c}"></i>` : "");
  return `
    <div class="sv-toolbar">
      <input class="sv-input" id="svNoteQ" placeholder="${t("storage.searchNote")}" value="${escapeHtml(view.q)}" />
      <select class="sv-input" id="svNoteSort">
        <option value="total" ${view.noteSort === "total" ? "selected" : ""}>${t("storage.sortTotal")}</option>
        <option value="attachments" ${view.noteSort === "attachments" ? "selected" : ""}>${t("storage.sortAtt")}</option>
        <option value="history" ${view.noteSort === "history" ? "selected" : ""}>${t("storage.sortHist")}</option>
      </select>
    </div>
    <div class="sv-legend small">
      <span><i style="background:#2383e2"></i>${t("storage.colText")}</span><span><i style="background:#d9730d"></i>${t("storage.tabAttachments")}</span><span><i style="background:#6940a5"></i>${t("storage.colVersions")}</span><span><i style="background:#0f7b6c"></i>${t("storage.legDesign")}</span>
    </div>
    <div class="sv-notes">
      <div class="sv-nrow sv-nhead"><span>${t("storage.colNote")}</span><span>${t("storage.colText")}</span><span>${t("storage.tabAttachments")}</span><span>${t("storage.colVersions")}</span><span>${t("storage.colTotal")}</span></div>
      ${list
        .map((n) => {
          const open = view.open.has(n.rel_path);
          const atts = open ? report.attachments.filter((a) => a.notes.includes(n.rel_path)) : [];
          return `<div class="sv-nrow ${open ? "open" : ""}" data-note-row="${escapeHtml(n.rel_path)}">
              <span class="sv-ntitle"><b>${escapeHtml(title(n.rel_path))}</b><span class="sv-nbar">${seg(n.note_bytes, "#2383e2")}${seg(n.attachments_bytes, "#d9730d")}${seg(n.history_bytes, "#6940a5")}${seg(n.design_bytes + n.stats_bytes, "#0f7b6c")}</span></span>
              <span>${formatBytes(n.note_bytes)}</span>
              <span>${n.attachment_count ? `${formatBytes(n.attachments_bytes)} <em>${n.attachment_count}</em>` : "—"}</span>
              <span>${n.history_count ? `${formatBytes(n.history_bytes)} <em>${n.history_count}</em>` : "—"}</span>
              <span class="sv-ntotal">${formatBytes(n.total_bytes)}</span>
            </div>
            ${
              open
                ? `<div class="sv-ndetail">
                    <div class="sv-ndetail-row"><span>${t("storage.path")}</span><b>${escapeHtml(n.rel_path)}</b></div>
                    <div class="sv-ndetail-row"><span>${t("storage.design")}</span><b>${formatBytes(n.design_bytes)}</b><span>${t("storage.statLog")}</span><b>${formatBytes(n.stats_bytes)}</b></div>
                    ${atts.length ? `<div class="sv-ndetail-atts">${atts.map((a) => attChip(a)).join("")}</div>` : `<div class="sv-muted">${t("storage.noAtts")}</div>`}
                    <button type="button" class="btn sv-small" data-open-note="${escapeHtml(n.rel_path)}">${icons.fileText} ${t("storage.openNote")}</button>
                  </div>`
                : ""
            }`;
        })
        .join("")}
    </div>`;
}

function attChip(a: AttachmentInfo): string {
  return `<span class="sv-chip">${isImage(a.name) ? `<span class="sv-thumb tiny"><img data-thumb="${escapeHtml(a.name)}" alt="" /></span>` : icons.paperclip}${escapeHtml(displayName(a.name))}<em>${formatBytes(a.bytes)}</em></span>`;
}

/* ---------------- attachments ---------------- */

function attachmentsHtml({ report }: Data, ctx: StorageViewCtx): string {
  if (!report) return `<div class="sv-empty">${t("storage.noReport")}</div>`;
  const title = (rel: string) => ctx.notes.find((n) => n.rel_path === rel)?.title || rel.replace(/\.md$/, "").split("/").pop() || rel;
  const counts: Record<string, [number, number]> = {};
  for (const a of report.attachments) {
    const c = (counts[a.status] = counts[a.status] || [0, 0]);
    c[0]++;
    c[1] += a.bytes;
  }
  const filters: [AttFilter, string][] = [
    ["all", t("storage.fAll")],
    ["used", t("storage.fUsed")],
    ["orphan", t("storage.fOrphan")],
    ["history", t("storage.fHistory")],
    ["trash", t("storage.fTrash")],
    ["canvas", t("storage.fCanvas")],
  ];
  const list = report.attachments.filter((a) => view.attFilter === "all" || a.status === view.attFilter);
  const deletable = (a: AttachmentInfo) => a.status === "orphan" || a.status === "history";
  const anyDeletable = list.some(deletable);
  return `
    <div class="sv-filters">${filters
      .filter(([k]) => k === "all" || counts[k])
      .map(([k, l]) => `<button type="button" class="sv-filter ${view.attFilter === k ? "on" : ""}" data-att-filter="${k}">${l} <span>${k === "all" ? report.attachments.length : counts[k][0]}</span></button>`)
      .join("")}</div>
    ${
      list.length
        ? `<div class="sv-atts">
            ${anyDeletable ? `<label class="sv-att sv-att-head"><input type="checkbox" id="svAttAll" /><span>${t("storage.selectAllDeletable")}</span></label>` : ""}
            ${list
              .slice(0, 300)
              .map(
                (a) => `<div class="sv-att">
                  ${deletable(a) ? `<input type="checkbox" data-att-pick="${escapeHtml(a.name)}" />` : `<span class="sv-att-lock" title="${t("storage.inUse")}">${icons.check}</span>`}
                  <span class="sv-thumb">${isImage(a.name) ? `<img data-thumb="${escapeHtml(a.name)}" alt="" loading="lazy" />` : icons.paperclip}</span>
                  <span class="sv-att-main">
                    <b title="${escapeHtml(a.name)}">${escapeHtml(displayName(a.name))}</b>
                    <span>${
                      a.notes.length
                        ? a.notes.map((r) => `<button type="button" class="sv-link" data-open-note="${escapeHtml(r)}">${escapeHtml(title(r))}</button>`).join(", ")
                        : `<span class="sv-st ${a.status}">${t(STATUS_KEY[a.status])}</span>`
                    }</span>
                  </span>
                  <span class="sv-att-size">${formatBytes(a.bytes)}</span>
                </div>`
              )
              .join("")}
          </div>
          ${anyDeletable ? `<div class="sv-clean-foot"><span class="sv-muted">${t("storage.inUseHint")}</span><button class="btn btn-danger" id="svAttDel" disabled>${icons.trash} ${t("storage.deleteSelected")}</button></div>` : ""}`
        : `<div class="sv-empty">${t("storage.emptyGroup")}</div>`
    }`;
}

/* ---------------- history logs ---------------- */

export function statsSectionHtml(st: StatsStorage, notes: NoteMeta[]): string {
  const fmtDate = (ts: number) => (ts ? fmtDateLoc(ts * 1000, { day: "numeric", month: "short", year: "numeric" }) : "—");
  const first = st.files.reduce((m, f) => (f.first_ts && (!m || f.first_ts < m) ? f.first_ts : m), 0);
  const saving = st.total_bytes ? Math.max(0, Math.round((1 - st.compressed_bytes / st.total_bytes) * 100)) : 0;
  const perEvent = st.events ? Math.round(st.total_bytes / st.events) : 0;
  const title = (rel: string) => notes.find((n) => n.rel_path === rel)?.title || rel.replace(/\.md$/, "").split("/").pop() || rel;
  const max = Math.max(1, ...st.files.map((f) => f.bytes));
  return `
    <div class="setting-card st-card">
      <div class="setting-row" style="margin-bottom:4px;">
        <strong>${t("storage.statsTitle")} <span class="st-sub">${t("storage.statsSub")}</span></strong>
        <span class="sv-total">${formatBytes(st.total_bytes)}</span>
      </div>
      ${
        st.files.length
          ? `<div class="st-kpis">
              <div><b>${fmtNumber(st.events)}</b><span>${t("storage.events")}</span></div>
              <div><b>${st.files.length}</b><span>${t("storage.notesUnit")}</span></div>
              <div><b>${perEvent} B</b><span>${t("storage.perEvent")}</span></div>
              <div><b>${fmtDate(first)}</b><span>${t("storage.oldest")}</span></div>
            </div>
            <div class="st-opt">
              <div class="st-opt-bar"><div style="width:${100 - saving}%"></div></div>
              <span>${t("storage.compressText", { raw: formatBytes(st.total_bytes), zip: formatBytes(st.compressed_bytes), pct: saving })}</span>
            </div>
            <div class="st-table">
              <div class="st-tr st-th"><span>${t("storage.colNote")}</span><span>${t("storage.colEvents")}</span><span>${t("storage.colSize")}</span><span>${t("storage.colLast")}</span><span></span></div>
              ${st.files
                .map(
                  (f) => `<div class="st-tr ${f.note_exists ? "" : "orphan"}">
                    <span class="st-name" title="${escapeHtml(f.rel_path)}">${escapeHtml(title(f.rel_path))}${f.note_exists ? "" : ` <em>${t("storage.deletedNote")}</em>`}<i style="width:${Math.max(2, Math.round((f.bytes / max) * 100))}%"></i></span>
                    <span>${f.events}</span>
                    <span>${formatBytes(f.bytes)}</span>
                    <span>${fmtDate(f.last_ts)}</span>
                    <button class="btn st-del" data-del-stats="${escapeHtml(f.rel_path)}" title="${t("storage.delStatTip")}">${icons.trash}</button>
                  </div>`
                )
                .join("")}
            </div>
            ${
              st.orphan_count
                ? `<div class="setting-row st-orphans"><span>${tn("storage.orphanStats", st.orphan_count, { size: formatBytes(st.orphan_bytes) })}</span><button class="btn" id="cleanOrphanStatsBtn">${icons.trash} ${t("storage.clean")}</button></div>`
                : ""
            }`
          : `<div class="sv-muted">${t("storage.noStats")}</div>`
      }
    </div>`;
}

/* ---------------- backups ---------------- */

function backupsHtml({ stats, backups }: Data): string {
  return `
    <div class="setting-card">
      <div class="setting-row" style="margin-bottom:8px;">
        <strong>${t("storage.backupsTitle")} <span class="st-sub">(${stats.backup_count}/${stats.max_backups} · ${formatBytes(stats.backups_bytes)})</span></strong>
        <button class="btn btn-primary" id="runBackupBtn">${icons.zap} ${t("storage.backupNow")}</button>
      </div>
      <div class="sv-muted" style="margin-bottom:6px;">${tn("storage.backupText", stats.max_backups)}</div>
      <div style="display:flex; flex-direction:column;">
        ${
          backups.length
            ? backups
                .map(
                  (b) => `<div class="setting-row sv-bkp">
                    <span>${escapeHtml(b.name)} <em>${escapeHtml(b.created_at)} · ${formatBytes(b.size_bytes)}</em></span>
                    <button class="btn sv-small" data-restore-bkp="${escapeHtml(b.name)}">${t("history.restore")}</button>
                  </div>`
                )
                .join("")
            : `<div class="sv-muted">${t("storage.noBackups")}</div>`
        }
      </div>
    </div>`;
}
