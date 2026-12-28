; Offers Folio under "Open with", and never makes it the default app. Tauri's own setting for file types would take the types over.
!define FOLIO_KIND "Folio.Document"
!macro FOLIO_OFFER EXT
  WriteRegStr HKCU "Software\Classes\.${EXT}\OpenWithProgids" "${FOLIO_KIND}" ""
!macroend
!macro FOLIO_WITHDRAW EXT
  DeleteRegValue HKCU "Software\Classes\.${EXT}\OpenWithProgids" "${FOLIO_KIND}"
!macroend
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\${FOLIO_KIND}" "" "Document"
  WriteRegStr HKCU "Software\Classes\${FOLIO_KIND}\DefaultIcon" "" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  WriteRegStr HKCU "Software\Classes\${FOLIO_KIND}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  !insertmacro FOLIO_OFFER pdf
  !insertmacro FOLIO_OFFER docx
  !insertmacro FOLIO_OFFER xlsx
  !insertmacro FOLIO_OFFER pptx
  !insertmacro FOLIO_OFFER doc
  !insertmacro FOLIO_OFFER xls
  !insertmacro FOLIO_OFFER ppt
  !insertmacro FOLIO_OFFER jpg
  !insertmacro FOLIO_OFFER jpeg
  !insertmacro FOLIO_OFFER png
  !insertmacro FOLIO_OFFER webp
  !insertmacro FOLIO_OFFER heic
  !insertmacro FOLIO_OFFER tif
  !insertmacro FOLIO_OFFER tiff
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
!macro NSIS_HOOK_POSTUNINSTALL
  ; An update removes the old version first and installs again: the entries come back then.
  DeleteRegKey HKCU "Software\Classes\${FOLIO_KIND}"
  !insertmacro FOLIO_WITHDRAW pdf
  !insertmacro FOLIO_WITHDRAW docx
  !insertmacro FOLIO_WITHDRAW xlsx
  !insertmacro FOLIO_WITHDRAW pptx
  !insertmacro FOLIO_WITHDRAW doc
  !insertmacro FOLIO_WITHDRAW xls
  !insertmacro FOLIO_WITHDRAW ppt
  !insertmacro FOLIO_WITHDRAW jpg
  !insertmacro FOLIO_WITHDRAW jpeg
  !insertmacro FOLIO_WITHDRAW png
  !insertmacro FOLIO_WITHDRAW webp
  !insertmacro FOLIO_WITHDRAW heic
  !insertmacro FOLIO_WITHDRAW tif
  !insertmacro FOLIO_WITHDRAW tiff
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
