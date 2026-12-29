/**
 * LernKern's logo: a dark note page with a folded corner and a blue "L"
 * (since v0.24.1; the same drawing as the app icon, src-tauri/windows/art/icon.html).
 * Flat colours, so it stays sharp at 16–24 px and can appear twice on a page.
 * Colours are inline styles: general `svg { fill/stroke }` rules must not repaint it.
 */
export const appLogo = `<svg class="lk-logo" viewBox="4 3.5 57 57" aria-hidden="true">
  <path d="M12 5h30l15 15v36a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4z" style="fill:#262930;stroke:#4b505b;stroke-width:2"/>
  <path d="M42 5v11a4 4 0 0 0 4 4h11z" style="fill:#555b67;stroke:none"/>
  <path d="M21 18h8.5v22H43v8.5H21z" style="fill:#4aa3f5;stroke:#4aa3f5;stroke-width:2.4;stroke-linejoin:round"/>
</svg>`;
