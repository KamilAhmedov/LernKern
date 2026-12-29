//! "PDF olarak dışa aktar": the WebView2 engine prints the page exactly as it is drawn
//! (print stylesheet hides the app around the note) into a PDF file. No extra renderer,
//! so the PDF looks like the note on screen: covers, patterns, blocks and pictures.

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;
use tauri::WebviewWindow;
use tauri_plugin_dialog::DialogExt;

/// Characters Windows does not allow in a file name.
pub fn safe_file_name(title: &str) -> String {
    let cleaned: String = title
        .chars()
        .map(|c| {
            if "<>:\"/\\|?*".contains(c) || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_end_matches('.').trim();
    let base = if trimmed.is_empty() { "Not" } else { trimmed };
    let short: String = base.chars().take(120).collect();
    format!("{short}.pdf")
}

/// Asks where to save, then prints the window's page into that file.
/// `scale` shrinks the page so the note's on-screen width fits on A4.
pub async fn export_pdf(
    app: tauri::AppHandle,
    window: WebviewWindow,
    title: String,
    scale: f64,
) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("PDF olarak kaydet")
        .set_file_name(safe_file_name(&title))
        .add_filter("PDF", &["pdf"])
        .blocking_save_file();
    let Some(picked) = picked else {
        return Ok(None); // cancelled
    };
    let mut path: PathBuf = picked
        .into_path()
        .map_err(|e| format!("Kayıt yeri okunamadı: {e}"))?;
    if path
        .extension()
        .map(|e| !e.eq_ignore_ascii_case("pdf"))
        .unwrap_or(true)
    {
        path.set_extension("pdf");
    }
    print_to_pdf(&window, &path, scale.clamp(0.3, 1.0)).await?;
    Ok(Some(path.display().to_string()))
}

#[cfg(windows)]
async fn print_to_pdf(window: &WebviewWindow, path: &Path, scale: f64) -> Result<(), String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment6, ICoreWebView2_7, COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows::core::{Interface, HSTRING};

    let (tx, rx) = mpsc::channel::<Result<(), String>>();
    let target = HSTRING::from(path.as_os_str());
    window
        .with_webview(move |wv| {
            let start = || -> windows::core::Result<()> {
                unsafe {
                    let core = wv.controller().CoreWebView2()?;
                    let core7: ICoreWebView2_7 = core.cast()?;
                    let env6: ICoreWebView2Environment6 = wv.environment().cast()?;
                    let settings = env6.CreatePrintSettings()?;
                    // A4 in inches, small margins, colours and backgrounds as on screen
                    settings.SetOrientation(COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT)?;
                    settings.SetPageWidth(8.27)?;
                    settings.SetPageHeight(11.69)?;
                    settings.SetMarginTop(0.35)?;
                    settings.SetMarginBottom(0.35)?;
                    settings.SetMarginLeft(0.3)?;
                    settings.SetMarginRight(0.3)?;
                    settings.SetScaleFactor(scale)?;
                    settings.SetShouldPrintBackgrounds(true)?;
                    settings.SetShouldPrintHeaderAndFooter(false)?;
                    let done = tx.clone();
                    let handler = PrintToPdfCompletedHandler::create(Box::new(move |res, ok| {
                        let out = match res {
                            Err(e) => Err(format!("PDF oluşturulamadı: {e}")),
                            Ok(()) if !ok => Err(
                                "PDF oluşturulamadı (dosya yazılamadı ya da açık olabilir)"
                                    .to_string(),
                            ),
                            Ok(()) => Ok(()),
                        };
                        let _ = done.send(out);
                        Ok(())
                    }));
                    core7.PrintToPdf(&target, &settings, &handler)
                }
            };
            if let Err(e) = start() {
                let _ = tx.send(Err(format!("PDF başlatılamadı: {e}")));
            }
        })
        .map_err(|e| format!("PDF başlatılamadı: {e}"))?;
    tauri::async_runtime::spawn_blocking(move || {
        rx.recv_timeout(Duration::from_secs(120))
            .unwrap_or_else(|_| Err("PDF oluşturma zaman aşımına uğradı".to_string()))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(not(windows))]
async fn print_to_pdf(window: &WebviewWindow, _path: &Path, _scale: f64) -> Result<(), String> {
    // other systems: the print dialog, where "Save as PDF" can be chosen
    window.print().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_names_are_safe() {
        assert_eq!(
            safe_file_name("Elektrik: Ohm / Kirchhoff?"),
            "Elektrik_ Ohm _ Kirchhoff_.pdf"
        );
        assert_eq!(safe_file_name("  ...  "), "Not.pdf");
        assert_eq!(safe_file_name("Ders notu."), "Ders notu.pdf");
    }
}
