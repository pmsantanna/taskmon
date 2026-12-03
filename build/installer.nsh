; Telas do assistente de instalação (NSIS Modern UI 2, usado pelo electron-builder).
; Incluído pelo package.json (build.nsis.include). As imagens são geradas por tools/arte-instalador.py.

; ---------- Boas-vindas (com a imagem da esquerda) ----------
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Bem-vindo ao Taskmon"
  !define MUI_WELCOMEPAGE_TEXT "Um joguinho idle de criaturas que mora em cima da barra de tarefas.$\r$\n$\r$\nEste assistente vai instalar o Taskmon ${VERSION} no seu computador.$\r$\n$\r$\nSe o Taskmon estiver aberto, feche pelo ícone perto do relógio antes de continuar.$\r$\n$\r$\nClique em Avançar pra continuar."
  !insertmacro MUI_PAGE_WELCOME
!macroend

; ---------- Conclusão: abrir agora ----------
!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
    !define MUI_FINISHPAGE_RUN_TEXT "Abrir o Taskmon agora"
  !endif
  !define MUI_FINISHPAGE_TITLE "Tudo pronto!"
  !define MUI_FINISHPAGE_TEXT "O Taskmon foi instalado.$\r$\n$\r$\nEle aparece em cima da barra de tarefas. Pelo ícone perto do relógio dá pra mover a faixa, mudar o tamanho e iniciar junto com o Windows."
  !insertmacro MUI_PAGE_FINISH
!macroend

; ---------- Desinstalação: avisa que o progresso fica guardado ----------
!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Desinstalar o Taskmon"
  !define MUI_WELCOMEPAGE_TEXT "Este assistente vai remover o Taskmon do computador.$\r$\n$\r$\nSeu progresso (save e ajustes) continua guardado em %APPDATA%\taskmon: se instalar de novo, o jogo continua de onde parou. Pra apagar tudo, remova essa pasta depois.$\r$\n$\r$\nClique em Avançar pra continuar."
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

; ---------- Atalhos com o ícone do jogo ----------
; O electron-builder cria os atalhos com o ícone embutido no Taskmon.exe. Aqui eles são refeitos apontando
; direto pro resources\icon.ico (vai junto pelo extraResources), então o ícone fica certo mesmo se a troca
; do ícone do .exe falhar ou o Windows tiver o ícone antigo em cache.
!macro customInstall
  ${if} ${FileExists} "$INSTDIR\resources\icon.ico"
    ${if} ${FileExists} "$newStartMenuLink"
      CreateShortCut "$newStartMenuLink" "$appExe" "" "$INSTDIR\resources\icon.ico" 0 "" "" "${APP_DESCRIPTION}"
      ClearErrors
      WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
    ${endIf}
    ${if} ${FileExists} "$newDesktopLink"
      CreateShortCut "$newDesktopLink" "$appExe" "" "$INSTDIR\resources\icon.ico" 0 "" "" "${APP_DESCRIPTION}"
      ClearErrors
      WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
    ${endIf}
    System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
  ${endIf}
!macroend
