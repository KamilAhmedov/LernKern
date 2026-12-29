import { t } from "./i18n";
export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
  iconSvg?: string;
}

/** The visible area a menu can use: the viewport cut by every scrolling / clipping ancestor. */
function visibleBounds(el: HTMLElement): { top: number; bottom: number } {
  let top = 0;
  let bottom = window.innerHeight;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (/(hidden|auto|scroll|clip)/.test(cs.overflowY + cs.overflow)) {
      const r = p.getBoundingClientRect();
      top = Math.max(top, r.top);
      bottom = Math.min(bottom, r.bottom);
    }
  }
  return { top, bottom };
}

/** Opens the menu below the trigger, or above it when there is more room there; never clipped. */
function placeMenu(trigger: HTMLElement, menu: HTMLElement) {
  menu.classList.remove("up");
  menu.style.maxHeight = "";
  const r = trigger.getBoundingClientRect();
  const { top, bottom } = visibleBounds(trigger);
  const gap = 10;
  const below = bottom - r.bottom - gap;
  const above = r.top - top - gap;
  const want = Math.min(menu.scrollHeight, 320);
  const up = want > below && above > below;
  if (up) menu.classList.add("up");
  menu.style.maxHeight = `${Math.max(120, Math.min(320, up ? above : below))}px`;
}

/**
 * Renders a sleek native-desktop style custom dropdown menu (replacing browser <select>).
 */
export function mountDesktopSelect(
  host: HTMLElement,
  options: SelectOption[],
  initialValue: string,
  onChange: (value: string) => void,
  placeholder = t("common.choose")
): { getValue: () => string; setValue: (v: string) => void } {
  let current = initialValue;

  const render = () => {
    const activeOpt = options.find((o) => o.value === current);
    host.classList.add("dk-select");
    host.innerHTML = `
      <button type="button" class="dk-select-trigger">
        <span class="dk-select-val">
          ${activeOpt?.iconSvg || ""}
          <span>${activeOpt ? escapeHtml(activeOpt.label) : escapeHtml(placeholder)}</span>
        </span>
        <svg class="icon icon-sm dk-chev" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
      </button>
      <div class="dk-select-menu">
        ${options
          .map(
            (o) => `<div class="dk-select-opt ${o.value === current ? "selected" : ""}" data-opt="${escapeHtml(o.value)}">
              <span class="dk-opt-left">
                ${o.iconSvg || ""}
                <span>${escapeHtml(o.label)}</span>
              </span>
              ${
                o.value === current
                  ? `<svg class="icon icon-sm" style="color:var(--accent)" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>`
                  : o.hint
                  ? `<span class="kbd">${escapeHtml(o.hint)}</span>`
                  : ""
              }
            </div>`
          )
          .join("")}
      </div>
    `;

    const trigger = host.querySelector<HTMLButtonElement>(".dk-select-trigger")!;
    const menu = host.querySelector<HTMLDivElement>(".dk-select-menu")!;

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const wasOpen = menu.classList.contains("open");
      document.querySelectorAll(".dk-select-menu.open").forEach((m) => m.classList.remove("open"));
      if (!wasOpen) {
        menu.classList.add("open");
        placeMenu(trigger, menu);
      }
    });

    host.querySelectorAll<HTMLElement>(".dk-select-opt").forEach((row) => {
      row.addEventListener("click", (e) => {
        e.stopPropagation();
        current = row.dataset.opt!;
        menu.classList.remove("open");
        render();
        onChange(current);
      });
    });
  };

  render();

  return {
    getValue: () => current,
    setValue: (v: string) => {
      current = v;
      render();
    },
  };
}

/**
 * Opens an in-app sleek desktop dialog prompt (never uses browser window.prompt).
 */
export function openDesktopPrompt(
  title: string,
  initialValue: string,
  onConfirm: (value: string) => void | Promise<void>
) {
  const modal = document.getElementById("promptModal");
  const titleEl = document.getElementById("promptTitle");
  const input = document.getElementById("promptInput") as HTMLInputElement | null;
  const okBtn = document.getElementById("promptOkBtn");
  if (!modal || !titleEl || !input || !okBtn) return;

  titleEl.textContent = title;
  input.value = initialValue;
  modal.classList.add("open");
  setTimeout(() => {
    input.focus();
    input.select();
  }, 35);

  const clone = okBtn.cloneNode(true) as HTMLElement;
  okBtn.parentNode?.replaceChild(clone, okBtn);

  const submit = async () => {
    const val = input.value.trim();
    if (!val) return;
    modal.classList.remove("open");
    await onConfirm(val);
  };

  clone.addEventListener("click", submit);
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    }
  };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * In-app confirmation dialog for destructive actions (Enter = confirm, Esc / click outside = cancel).
 */
export function openDesktopConfirm(opts: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  /** optional second choice between "Vazgeç" and the main button */
  altLabel?: string;
  onAlt?: () => void | Promise<void>;
}) {
  document.getElementById("confirmModal")?.remove();
  const modal = document.createElement("div");
  modal.className = "modal-backdrop open";
  modal.id = "confirmModal";
  modal.innerHTML = `
    <div class="modal-box confirm-box" role="alertdialog" aria-modal="true">
      <div class="confirm-title">${escapeHtml(opts.title)}</div>
      <div class="confirm-msg">${escapeHtml(opts.message)}</div>
      <div class="confirm-actions">
        <button class="btn" data-cancel>${t("common.cancel")}</button>
        ${opts.altLabel ? `<button class="btn" data-alt>${escapeHtml(opts.altLabel)}</button>` : ""}
        <button class="btn ${opts.danger ? "btn-danger" : "btn-primary"}" data-ok>${escapeHtml(opts.confirmLabel || t("common.confirm"))}</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => {
    modal.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const ok = async () => {
    close();
    await opts.onConfirm();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); ok(); }
  };
  document.addEventListener("keydown", onKey, true);
  modal.addEventListener("mousedown", (e) => { if (e.target === modal) close(); });
  modal.querySelector("[data-cancel]")?.addEventListener("click", close);
  modal.querySelector("[data-ok]")?.addEventListener("click", ok);
  modal.querySelector("[data-alt]")?.addEventListener("click", async () => {
    close();
    await opts.onAlt?.();
  });
  setTimeout(() => (modal.querySelector("[data-ok]") as HTMLElement | null)?.focus(), 30);
}
