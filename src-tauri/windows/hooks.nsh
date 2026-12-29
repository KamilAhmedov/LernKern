; LernKern installer hooks (Tauri NSIS)
; - Desktop shortcut is offered on the finish page but NOT ticked by default.
; - A "LernKern Kaldır" (uninstall) shortcut is added to the Start menu and removed on uninstall.

!macro NSIS_HOOK_PREFINISHPAGE
  !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!macroend

!macro NSIS_HOOK_POSTINSTALL
  CreateShortCut "$SMPROGRAMS\${PRODUCTNAME} Kaldır.lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\uninstall.exe" 0
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Delete "$SMPROGRAMS\${PRODUCTNAME} Kaldır.lnk"
!macroend
