; A IDE ligada ao SentinelQA mantém um processo do próprio SentinelQA.exe e o abre de novo assim que ele é encerrado.
; Esse processo prende o app.asar, e a troca de versão falhava. Aqui o executável sai do lugar antes de encerrar os
; processos: um arquivo vazio com o mesmo nome guarda os atalhos, e a IDE não consegue abrir outro no meio da troca.

!include "getProcessInfo.nsh"
Var pid

!define KEPT_EXECUTABLE "SentinelQA.anterior.exe"

!macro holdExecutable
  ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  ${andIfNot} ${FileExists} "$INSTDIR\${KEPT_EXECUTABLE}"
    ClearErrors
    Rename "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "$INSTDIR\${KEPT_EXECUTABLE}"
    ${ifNot} ${Errors}
      FileOpen $R2 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" w
      FileClose $R2
    ${endIf}
    ClearErrors
  ${endIf}
!macroend

; A versão antiga volta a abrir quando a troca não acontece.
!macro releaseExecutable
  ${if} ${FileExists} "$INSTDIR\${KEPT_EXECUTABLE}"
    Delete "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    Rename "$INSTDIR\${KEPT_EXECUTABLE}" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ClearErrors
  ${endIf}
!macroend

!macro customCheckAppRunning
  !insertmacro IS_POWERSHELL_AVAILABLE
  ${GetProcessInfo} 0 $pid $1 $2 $3 $4
  ${if} $3 != "${APP_EXECUTABLE_FILENAME}"
    ${if} ${isUpdated}
      ; O aplicativo ainda pode estar fechando sozinho.
      Sleep 300
    ${endIf}
    !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
    ${if} $R0 == 0
      ${ifNot} ${isUpdated}
        MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(appRunning)" /SD IDOK IDOK stopProcess
        Quit
        stopProcess:
      ${else}
        Sleep 1000
      ${endIf}
      !insertmacro holdExecutable
      StrCpy $R1 0
      stopLoop:
        IntOp $R1 $R1 + 1
        !insertmacro KILL_PROCESS "${APP_EXECUTABLE_FILENAME}" 1
        Sleep 500
        !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
        ${if} $R0 == 0
          ${if} $R1 < 5
            Goto stopLoop
          ${endIf}
          MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY stopLoop
          !insertmacro releaseExecutable
          SetErrorLevel 2
          Quit
        ${endIf}
    ${else}
      !insertmacro holdExecutable
    ${endIf}
  ${endIf}
!macroend

; O desinstalador antigo não conseguiu mover um arquivo e já devolveu os que tinha movido.
!macro customUnInstallCheck
  IfErrors 0 +2
  Return
  ${if} $R0 != 0
    !insertmacro releaseExecutable
    MessageBox MB_OK|MB_ICONEXCLAMATION "Não foi possível trocar a versão do SentinelQA: outro programa está usando um arquivo dele. A versão anterior continua instalada.$\r$\n$\r$\nFeche o Cursor, o VS Code, o Claude e o SentinelQA e tente de novo. ($R0)" /SD IDOK
    SetErrorLevel 2
    Quit
  ${endif}
!macroend

!macro customInstall
  Delete "$INSTDIR\${KEPT_EXECUTABLE}"
  ClearErrors
!macroend
