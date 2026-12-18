; THERMAL-9 NSIS installer styling + dev note.
; Tauri !includes this file near the top of its installer template (bundle.windows.nsis.installerHooks),
; before any page is inserted, so the MUI defines below apply to the Welcome and Finish pages.
; Saved as UTF-8 with BOM so NSIS reads the Thai line correctly.

; Colours from the game menu (src/index.css: bg-panel, text-main, signal-amber) for the header, Welcome and Finish pages (and the uninstaller header).
!define MUI_BGCOLOR "0A0A0A"
!define MUI_TEXTCOLOR "E9E9E7"
; Without this, Windows themes draw the Finish-page checkbox text black (unreadable on dark).
!define MUI_FORCECLASSICCONTROLS

; Welcome page = dev note.
!define MUI_WELCOMEPAGE_TITLE "THERMAL-9 // OVERWATCH"
!define MUI_WELCOMEPAGE_TEXT "Setup will install THERMAL-9 on this PC.$\r$\n$\r$\nA NOTE FROM THE DEV$\r$\nThanks for flying the drone with us. THERMAL-9 is an early tester build, so expect bugs and rough edges. Tell me what you love, what breaks and what you want next. Every message gets read.$\r$\n$\r$\nขอบคุณที่มาช่วยเทสครับ เจอบั๊กหรืออยากได้อะไร ส่งมาบอกได้เลย$\r$\n$\r$\nFeedback: sunn.studio.cnx@gmail.com$\r$\n- the dev, SUNN STUDIO"

; Finish page with a clickable feedback link.
!define MUI_FINISHPAGE_TITLE "LINK ESTABLISHED"
!define MUI_FINISHPAGE_TEXT "THERMAL-9 is installed. New versions install from inside the game with the Update button.$\r$\n$\r$\nFound a bug or have an idea? Email the dev:"
!define MUI_FINISHPAGE_LINK "sunn.studio.cnx@gmail.com"
!define MUI_FINISHPAGE_LINK_LOCATION "mailto:sunn.studio.cnx@gmail.com?subject=THERMAL-9%20feedback"
!define MUI_FINISHPAGE_LINK_COLOR "D4A24C"
