/**
 * Locked notes, the screens around them: master password set-up, the recovery key (shown once),
 * unlocking, forgotten password, lock settings, the lock screen in place of a locked note, and the
 * automatic lock (minimised window, idle time). The encryption itself is in Rust (lock.rs).
 */
import { api } from "./api";
import { icons } from "./icons";
import { t } from "./i18n";

export const lockState = { configured: false, unlocked: false };

export async function refreshLockStatus() {
  Object.assign(lockState, await api.lockStatus());
  return lockState;
}

/* ---------------- settings ---------------- */

export interface LockPrefs {
  /** lock as soon as the window is minimised */
  lockOnMinimize: boolean;
  /** lock after this many minutes without use (0: never) */
  idleMinutes: number;
}
const PREFS_KEY = "lernkern_lock_prefs";
const DEFAULT_PREFS: LockPrefs = { lockOnMinimize: false, idleMinutes: 0 };

export function getLockPrefs(): LockPrefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function setLockPrefs(p: Partial<LockPrefs>) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...getLockPrefs(), ...p }));
  } catch {
    /* ignore */
  }
}

/* ---------------- dialogs ---------------- */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface Dialog {
  box: HTMLElement;
  close: () => void;
  error: (msg: string) => void;
  busy: (on: boolean) => void;
}

/**
 * A small modal. `onSubmit` runs on the main button and on Enter; it returns true to close.
 * Errors thrown by it are shown in the dialog.
 */
function openDialog(opts: {
  title: string;
  body: string;
  okLabel: string;
  danger?: boolean;
  cancelLabel?: string | null;
  onSubmit: (d: Dialog) => Promise<boolean> | boolean;
  onClose?: () => void;
}): Dialog {
  document.getElementById("lockModal")?.remove();
  const modal = document.createElement("div");
  modal.className = "modal-backdrop open lk-lock-modal";
  modal.id = "lockModal";
  modal.innerHTML = `
    <div class="modal-box confirm-box lk-box" role="dialog" aria-modal="true">
      <div class="lk-box-head"><span class="lk-box-ico">${icons.lock}</span><div class="confirm-title">${esc(opts.title)}</div></div>
      <div class="lk-box-body">${opts.body}</div>
      <div class="lk-err" hidden></div>
      <div class="confirm-actions">
        ${opts.cancelLabel === null ? "" : `<button class="btn" data-cancel>${esc(opts.cancelLabel || t("common.cancel"))}</button>`}
        <button class="btn ${opts.danger ? "btn-danger" : "btn-primary"}" data-ok>${esc(opts.okLabel)}</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const box = modal.querySelector<HTMLElement>(".lk-box")!;
  const errEl = modal.querySelector<HTMLElement>(".lk-err")!;
  const okBtn = modal.querySelector<HTMLButtonElement>("[data-ok]")!;
  let closed = false;
  const d: Dialog = {
    box,
    close: () => {
      if (closed) return;
      closed = true;
      modal.remove();
      document.removeEventListener("keydown", onKey, true);
      opts.onClose?.();
    },
    error: (msg) => {
      errEl.textContent = msg;
      errEl.hidden = !msg;
    },
    busy: (on) => {
      okBtn.disabled = on;
      box.classList.toggle("busy", on);
    },
  };
  const submit = async () => {
    if (okBtn.disabled) return;
    d.error("");
    d.busy(true);
    try {
      if (await opts.onSubmit(d)) d.close();
    } catch (err) {
      d.error(String(err).replace(/^Error:\s*/, ""));
    } finally {
      if (!closed) d.busy(false);
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && opts.cancelLabel !== null) {
      e.preventDefault();
      e.stopPropagation();
      d.close();
    } else if (e.key === "Enter" && !(e.target as HTMLElement).closest("textarea, [data-cancel]")) {
      e.preventDefault();
      e.stopPropagation();
      void submit();
    }
  };
  document.addEventListener("keydown", onKey, true);
  modal.querySelector("[data-cancel]")?.addEventListener("click", () => d.close());
  okBtn.addEventListener("click", () => void submit());
  setTimeout(() => (box.querySelector<HTMLElement>("input:not([type=checkbox]):not([type=radio])") || okBtn).focus(), 30);
  return d;
}

const field = (name: string, label: string, type = "password", extra = "") =>
  `<label class="lk-field"><span>${label}</span><input type="${type}" name="${name}" autocomplete="off" spellcheck="false" ${extra}/></label>`;

const val = (d: Dialog, name: string) => d.box.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value ?? "";

function checkNewPassword(pw: string, again: string) {
  if ([...pw].length < 6) throw t("lock.tooShort");
  if (pw !== again) throw t("lock.mismatch");
}

/** First use: the master password, then the recovery key. Resolves true when set. */
export function setupFlow(): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    openDialog({
      title: t("lock.setupTitle"),
      body: `
        <p class="lk-text">${t("lock.setupText")}</p>
        ${field("pw", t("lock.master"), "password", `placeholder="${t("lock.min6")}"`)}
        ${field("pw2", t("lock.repeat"))}
        <p class="lk-hint">${t("lock.setupHint")}</p>`,
      okLabel: t("lock.create"),
      onSubmit: async (d) => {
        checkNewPassword(val(d, "pw"), val(d, "pw2"));
        const key = await api.lockSetup(val(d, "pw"));
        lockState.configured = true;
        lockState.unlocked = true;
        done = true;
        d.close();
        showRecoveryKey(key, () => resolve(true));
        return false;
      },
      onClose: () => {
        if (!done) resolve(false);
      },
    });
  });
}

/** The recovery key, once, with copy and an "I saved it" tick before the dialog can be closed. */
export function showRecoveryKey(key: string, onDone: () => void) {
  const d = openDialog({
    title: t("lock.keyTitle"),
    body: `
      <p class="lk-text">${t("lock.keyText")}</p>
      <div class="lk-rk"><code>${esc(key)}</code><button class="btn" data-copy>${t("lock.copy")}</button></div>
      <label class="lk-check"><input type="checkbox" data-saved /> ${t("lock.keySaved")}</label>
      <p class="lk-hint">${t("lock.keyHint")}</p>`,
    okLabel: t("common.ok"),
    cancelLabel: null,
    onSubmit: () => {
      if (!d.box.querySelector<HTMLInputElement>("[data-saved]")?.checked) throw t("lock.tickSaved");
      return true;
    },
    onClose: onDone,
  });
  const ok = d.box.parentElement!.querySelector<HTMLButtonElement>("[data-ok]")!;
  const tick = d.box.querySelector<HTMLInputElement>("[data-saved]")!;
  ok.disabled = true;
  tick.addEventListener("change", () => (ok.disabled = !tick.checked));
  d.box.querySelector("[data-copy]")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    try {
      await navigator.clipboard.writeText(key);
      btn.textContent = t("lock.copied");
    } catch {
      window.getSelection()?.selectAllChildren(d.box.querySelector("code")!);
    }
  });
}

/** Asks for the master password. Resolves true when the notes are unlocked. */
export function unlockFlow(): Promise<boolean> {
  return new Promise((resolve) => {
    let ok = false;
    const d = openDialog({
      title: t("lockMenu.unlock"),
      body: `
        ${field("pw", t("lock.master"))}
        <button class="lk-link" data-forgot>${t("lock.forgot")}</button>`,
      okLabel: t("lock.unlockBtn"),
      onSubmit: async (d) => {
        await api.unlock(val(d, "pw"));
        lockState.unlocked = true;
        ok = true;
        return true;
      },
      onClose: () => {
        if (!handedOver) resolve(ok);
      },
    });
    let handedOver = false;
    d.box.querySelector("[data-forgot]")?.addEventListener("click", () => {
      handedOver = true; // the recovery dialog resolves instead
      d.close();
      void recoverFlow().then(resolve);
    });
  });
}

/** Forgotten password: recovery key and a new password. */
export function recoverFlow(): Promise<boolean> {
  return new Promise((resolve) => {
    let ok = false;
    openDialog({
      title: t("lock.recoverTitle"),
      body: `
        <p class="lk-text">${t("lock.recoverText")}</p>
        ${field("rk", t("lock.key"), "text", `placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" class="lk-mono"`)}
        ${field("pw", t("lock.newMaster"))}
        ${field("pw2", t("lock.repeatNew"))}
        <p class="lk-hint">${t("lock.recoverHint")}</p>`,
      okLabel: t("lock.saveNew"),
      onSubmit: async (d) => {
        if (val(d, "rk").replace(/[^a-z0-9]/gi, "").length < 25) throw t("lock.key25");
        checkNewPassword(val(d, "pw"), val(d, "pw2"));
        await api.recoverLock(val(d, "rk"), val(d, "pw"));
        lockState.unlocked = true;
        ok = true;
        return true;
      },
      onClose: () => resolve(ok),
    });
  });
}

export function changePasswordFlow(): Promise<boolean> {
  return new Promise((resolve) => {
    let ok = false;
    openDialog({
      title: t("lock.changeTitle"),
      body: `
        ${field("old", t("lock.current"))}
        ${field("pw", t("lock.newPw"))}
        ${field("pw2", t("lock.repeatNew"))}
        <p class="lk-hint">${t("lock.changeHint")}</p>`,
      okLabel: t("lock.change"),
      onSubmit: async (d) => {
        checkNewPassword(val(d, "pw"), val(d, "pw2"));
        await api.changeLockPassword(val(d, "old"), val(d, "pw"));
        ok = true;
        return true;
      },
      onClose: () => resolve(ok),
    });
  });
}

/** Makes sure a password exists and the notes are unlocked (asks for whichever is missing). */
export async function ensureUnlocked(): Promise<boolean> {
  await refreshLockStatus();
  if (!lockState.configured) return setupFlow();
  if (!lockState.unlocked) return unlockFlow();
  return true;
}

/** "Notu kilitle": whether the title stays readable. Resolves the choice, or null when cancelled. */
export function lockNoteFlow(title: string): Promise<boolean | null> {
  return new Promise((resolve) => {
    let picked: boolean | null = null;
    openDialog({
      title: t("lock.lockTitle"),
      body: `
        <p class="lk-text">${esc(t("lock.lockText", { title }))}</p>
        <div class="lk-choice">
          <label><input type="radio" name="vis" value="show" checked /><span><b>${t("lock.showTitle")}</b><small>${t("lock.showTitleHint")}</small></span></label>
          <label><input type="radio" name="vis" value="hide" /><span><b>${t("lock.hideTitle")}</b><small>${t("lock.hideTitleHint")}</small></span></label>
        </div>
        <p class="lk-hint">${t("lock.designHint")}</p>`,
      okLabel: t("lock.lockBtn"),
      onSubmit: (d) => {
        picked = d.box.querySelector<HTMLInputElement>('[name="vis"]:checked')?.value !== "hide";
        return true;
      },
      onClose: () => resolve(picked),
    });
  });
}

/** Lock settings: automatic lock, password change, lock now. */
export function lockSettingsFlow(actions: { lockNow: () => void; onChange: () => void }) {
  const p = getLockPrefs();
  const idle = [0, 5, 10, 15, 30, 60];
  const d = openDialog({
    title: t("lock.settingsTitle"),
    body: `
      <div class="lk-status ${lockState.unlocked ? "open" : ""}">${lockState.unlocked ? icons.unlock : icons.lock}<span>${
        lockState.unlocked ? t("lock.nowOpen") : t("lock.nowLocked")
      }</span></div>
      <label class="lk-row"><span>${t("lock.onClose")}</span><span class="lk-fixed">${t("lock.always")}</span></label>
      <label class="lk-row"><span>${t("lock.onMinimize")}</span><input type="checkbox" data-min ${p.lockOnMinimize ? "checked" : ""} /></label>
      <label class="lk-row"><span>${t("lock.onIdle")}</span>
        <select data-idle>${idle
          .map((m) => `<option value="${m}" ${p.idleMinutes === m ? "selected" : ""}>${m ? t("lock.afterMin", { n: m }) : t("lock.off")}</option>`)
          .join("")}</select>
      </label>
      <div class="lk-actions-row">
        <button class="btn" data-change>${t("lock.changeBtn")}</button>
        <button class="btn" data-recover>${t("lock.resetWithKey")}</button>
      </div>`,
    okLabel: lockState.unlocked ? t("lockMenu.lockNow") : t("common.close"),
    cancelLabel: lockState.unlocked ? t("common.close") : null,
    onSubmit: () => {
      if (lockState.unlocked) actions.lockNow();
      return true;
    },
  });
  d.box.querySelector<HTMLInputElement>("[data-min]")?.addEventListener("change", (e) => {
    setLockPrefs({ lockOnMinimize: (e.target as HTMLInputElement).checked });
    actions.onChange();
  });
  d.box.querySelector<HTMLSelectElement>("[data-idle]")?.addEventListener("change", (e) => {
    setLockPrefs({ idleMinutes: Number((e.target as HTMLSelectElement).value) || 0 });
    actions.onChange();
  });
  d.box.querySelector("[data-change]")?.addEventListener("click", () => {
    d.close();
    void changePasswordFlow();
  });
  d.box.querySelector("[data-recover]")?.addEventListener("click", () => {
    d.close();
    void recoverFlow().then((ok) => ok && actions.onChange());
  });
}

/* ---------------- the lock screen in place of a locked note ---------------- */

export function mountLockScreen(
  host: HTMLElement,
  opts: { title: string; titleShown: boolean; onUnlocked: () => void; onDelete: () => void }
) {
  host.innerHTML = `
    <div class="lk-screen">
      <div class="lk-screen-ico">${icons.lock}</div>
      <div class="lk-screen-title">${esc(opts.titleShown ? opts.title : t("lock.lockedNote"))}</div>
      <div class="lk-screen-sub">${t("lock.screenSub")}</div>
      <form class="lk-screen-form">
        <input type="password" placeholder="${t("lock.master")}" autocomplete="off" />
        <button class="btn btn-primary" type="submit">${t("lock.unlockBtn")}</button>
      </form>
      <div class="lk-err" hidden></div>
      <div class="lk-screen-links">
        <button class="lk-link" data-forgot>${t("lock.forgot")}</button>
        <span>·</span>
        <button class="lk-link danger" data-del title="${t("lock.delTip")}">${t("lockMenu.trashTitle")}</button>
      </div>
    </div>`;
  const form = host.querySelector<HTMLFormElement>(".lk-screen-form")!;
  const input = form.querySelector("input")!;
  const err = host.querySelector<HTMLElement>(".lk-err")!;
  const btn = form.querySelector("button")!;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.hidden = true;
    btn.disabled = true;
    try {
      if (!lockState.configured) throw t("lock.notSet");
      await api.unlock(input.value);
      lockState.unlocked = true;
      opts.onUnlocked();
    } catch (x) {
      err.textContent = String(x).replace(/^Error:\s*/, "");
      err.hidden = false;
      input.select();
    } finally {
      btn.disabled = false;
    }
  });
  host.querySelector("[data-forgot]")?.addEventListener("click", () => {
    void recoverFlow().then((ok) => ok && opts.onUnlocked());
  });
  host.querySelector("[data-del]")?.addEventListener("click", opts.onDelete);
  setTimeout(() => input.focus(), 40);
}

/* ---------------- automatic lock ---------------- */

let lastActivity = Date.now();
let autoLockStarted = false;

/** Locks when the window is minimised (setting) or after the idle time (setting). */
export function startAutoLock(lockNow: () => void) {
  if (autoLockStarted) return;
  autoLockStarted = true;
  const touch = () => (lastActivity = Date.now());
  for (const ev of ["keydown", "mousedown", "wheel", "touchstart"]) window.addEventListener(ev, touch, { passive: true, capture: true });
  let moveTick = 0;
  window.addEventListener("mousemove", () => {
    const now = Date.now();
    if (now - moveTick > 5000) {
      moveTick = now;
      touch();
    }
  }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && lockState.unlocked && getLockPrefs().lockOnMinimize) lockNow();
    if (!document.hidden) touch();
  });
  window.setInterval(() => {
    const mins = getLockPrefs().idleMinutes;
    if (mins > 0 && lockState.unlocked && Date.now() - lastActivity > mins * 60_000) lockNow();
  }, 20_000);
}
