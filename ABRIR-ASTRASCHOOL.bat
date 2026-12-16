@echo off
setlocal EnableExtensions EnableDelayedExpansion
title ASTRASCHOOL
cd /d "%~dp0"

rem Faixa propria: nao conflita com instalacoes anteriores.
set "PORT=3020"
rem O servidor grava aqui a porta que realmente conseguiu abrir.
set "PORTFILE=%~dp0.astraschool-port"

rem Node portatil que este atalho baixa quando o computador nao tem Node.
rem Fica DENTRO da pasta do projeto: nao instala nada no sistema, nao pede
rem senha de administrador e some junto se a pasta for apagada.
set "NODE_VERSAO=v24.19.0"
set "RUNTIME=%~dp0runtime"

rem Arquitetura definida ANTES da checagem: o caminho do Node depende dela.
set "NODE_ARCH=x64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "NODE_ARCH=arm64"
if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "NODE_ARCH=arm64"
set "NODE_PASTA=node-%NODE_VERSAO%-win-%NODE_ARCH%"

rem Usamos a pasta com o nome que o proprio zip cria, sem renomear.
rem
rem Antes o atalho renomeava para "runtime\node". Quando essa pasta ja
rem existia pela metade (download interrompido), o "move" jogava o Node
rem PARA DENTRO dela - virava runtime\node\node-v24.19.0-win-x64\node.exe.
rem O atalho procurava em runtime\node\node.exe, nao achava, e baixava os
rem 36 MB de novo A CADA ABERTURA, para sempre.
rem
rem Sem renomear, esse laco nao tem como acontecer.
set "NODE_LOCAL=%RUNTIME%\%NODE_PASTA%"

rem Este mesmo arquivo se reabre com --abrir para esperar o servidor em
rem paralelo, sem travar a inicializacao.
if /i "%~1"=="--abrir" goto :abrir_navegador

echo ==================================================
echo    ASTRASCHOOL
echo.
echo    hackeado pelo giddyzero15kkkkkkkkkkkkkkkk
echo.
echo    Preparando seu espaco de estudo...
echo    O navegador abre sozinho em alguns segundos.
echo    Para encerrar, feche esta janela preta.
echo ==================================================
echo.

rem ------------------------------------------------------------------
rem  A pasta esta completa?
rem
rem  Aconteceu de verdade: um amigo abriu o atalho e recebeu
rem  "ERR_PNPM_NO_PKG_MANIFEST: No package.json found in
rem  C:\Users\...\Downloads" e, logo abaixo, a MINHA mensagem dizendo
rem  "verifique a internet", que nao tinha nada a ver com o problema.
rem
rem  Acontece quando so o .bat foi copiado, ou quando a pessoa da dois
rem  cliques no .bat DE DENTRO do ZIP: o Windows extrai aquele arquivo
rem  sozinho para uma pasta temporaria e executa ali, sem o resto.
rem
rem  Melhor descobrir aqui, com a explicacao certa, do que deixar o
rem  pnpm falhar com uma mensagem tecnica em ingles.
rem ------------------------------------------------------------------
if not exist "%~dp0package.json" goto :pasta_incompleta
if not exist "%~dp0client" goto :pasta_incompleta
if not exist "%~dp0server" goto :pasta_incompleta

rem ------------------------------------------------------------------
rem  Node.js: usa o do computador, o portatil ja baixado, ou baixa um.
rem ------------------------------------------------------------------
if exist "%NODE_LOCAL%\node.exe" (
  set "PATH=%NODE_LOCAL%;%PATH%"
  goto :node_pronto
)
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "PATH=%APPDATA%\npm;%PATH%"
where node >nul 2>nul
if not errorlevel 1 goto :node_pronto

echo O Node.js nao foi encontrado neste computador.
echo Vou baixar uma copia portatil para dentro desta pasta ^(cerca de 36 MB^).
echo Nada sera instalado no seu sistema.
echo.

set "NODE_URL=https://nodejs.org/dist/%NODE_VERSAO%/%NODE_PASTA%.zip"

where curl >nul 2>nul
if errorlevel 1 (
  echo Este Windows nao tem o curl, entao nao consigo baixar sozinho.
  echo Instale o Node.js LTS em https://nodejs.org/ e abra este atalho de novo.
  pause
  exit /b 1
)

if not exist "%RUNTIME%" mkdir "%RUNTIME%"
echo Baixando o Node.js... isto acontece somente nesta primeira vez.
curl -L --fail --progress-bar -o "%RUNTIME%\node.zip" "%NODE_URL%"
if errorlevel 1 (
  echo Nao foi possivel baixar o Node.js. Verifique sua internet e tente de novo.
  pause
  exit /b 1
)

echo Preparando os arquivos baixados...
tar -xf "%RUNTIME%\node.zip" -C "%RUNTIME%"
if errorlevel 1 (
  echo Nao foi possivel abrir o pacote baixado.
  echo Instale o Node.js LTS em https://nodejs.org/ e abra este atalho de novo.
  pause
  exit /b 1
)

rem Nada de renomear: o zip ja cria a pasta com o nome que NODE_LOCAL espera.
if not exist "%NODE_LOCAL%\node.exe" (
  echo O pacote baixado nao trouxe o Node.js como esperado.
  echo Instale o Node.js LTS em https://nodejs.org/ e abra este atalho de novo.
  pause
  exit /b 1
)
set "PATH=%NODE_LOCAL%;%PATH%"
echo Node.js pronto, dentro da pasta do projeto.
echo.

:node_pronto

rem --- pnpm: usa o do projeto via corepack, sem instalar nada no sistema ---
rem Sem esta variavel o corepack pergunta "deseja baixar? [Y/n]" e fica
rem esperando resposta numa janela onde ninguem consegue responder.
set "COREPACK_ENABLE_DOWNLOAD_PROMPT=0"
set "PNPM=call corepack.cmd pnpm"
where corepack.cmd >nul 2>nul
if errorlevel 1 (
  if exist "%APPDATA%\npm\pnpm.cmd" (
    set "PNPM=call "%APPDATA%\npm\pnpm.cmd""
  ) else (
    echo O gerenciador de pacotes do Node.js nao esta disponivel.
    echo Reinstale o Node.js LTS ^(que ja inclui o corepack^) e tente novamente.
    pause
    exit /b 1
  )
)

rem ------------------------------------------------------------------
rem  Dependencias (somente na primeira vez, ou quando faltar alguma).
rem
rem  Nao basta a pasta node_modules EXISTIR. Um download interrompido
rem  (internet caiu, janela fechada no meio, antivirus barrou) deixa a
rem  pasta criada e vazia por dentro. O teste antigo via a pasta,
rem  pulava a instalacao, e o app morria com
rem  "'cross-env' nao e reconhecido como um comando interno" - sem
rem  nenhuma pista de que faltava instalar. Aconteceu no computador de
rem  um amigo.
rem
rem  Por isso conferimos os programas que o atalho realmente usa, e
rem  nao a existencia da pasta.
rem ------------------------------------------------------------------
set "FALTA_INSTALAR="
if not exist "node_modules" set "FALTA_INSTALAR=1"
if not exist "node_modules\.bin\cross-env.cmd" set "FALTA_INSTALAR=1"
if not exist "node_modules\.bin\tsx.cmd" set "FALTA_INSTALAR=1"
if not exist "node_modules\.bin\vite.cmd" set "FALTA_INSTALAR=1"

rem  --ignore-scripts: os pacotes deste projeto trazem binario pronto por
rem  plataforma e nao precisam rodar script nenhum na instalacao (medido:
rem  o Tailwind gera o CSS e o build passa sem eles). Sem essa opcao, o
rem  script de instalacao do esbuild rodava e FALHAVA no computador de um
rem  amigo, derrubando o pnpm install inteiro e deixando o app sem subir.
rem  De quebra, some o aviso amarelo "Ignored build scripts" que assusta
rem  sem motivo.
if defined FALTA_INSTALAR (
  echo Baixando o que o aplicativo precisa. Pode levar alguns minutos...
  echo Nao feche esta janela ate terminar.
  echo.
  %PNPM% install --ignore-scripts
  if errorlevel 1 (
    echo.
    echo Nao foi possivel baixar os arquivos.
    echo Verifique a internet e abra o atalho de novo.
    pause
    exit /b 1
  )
)

rem Confere de novo: se ainda falta, a instalacao terminou incompleta e
rem seguir daqui so produziria um erro tecnico sem explicacao.
if not exist "node_modules\.bin\tsx.cmd" (
  echo.
  echo A instalacao terminou incompleta.
  echo.
  echo Apague a pasta "node_modules" que esta aqui dentro e abra o
  echo atalho de novo. Ela sera baixada do zero.
  echo.
  pause
  exit /b 1
)

rem --- abre o navegador na porta que ESTE servidor anunciar ---
rem Antes daqui varria a faixa 3020-3029 e abria a primeira porta que
rem respondesse. Quando sobrava uma instancia antiga no ar, o atalho abria a
rem versao velha do aplicativo. Agora quem escolheu a porta e quem informa: o
rem servidor grava o numero em .astraschool-port assim que sobe.
rem
rem A marca antiga e invalidada ESCREVENDO por cima (linha em branco, que o
rem for /f ignora). Nada de "del" aqui: este atalho e distribuido para outras
rem pessoas e nao deve conter nenhum comando que apague arquivos.
> "%PORTFILE%" echo.
start "" /b "%~f0" --abrir

%PNPM% dev

echo.
echo O app parou. Pode fechar esta janela.
pause
exit /b 0

rem ==================================================================
rem  A pasta do aplicativo nao veio junto com o atalho.
rem ==================================================================
:pasta_incompleta
echo    Este atalho precisa estar DENTRO da pasta do ASTRASCHOOL.
echo.
echo    Ele esta rodando em:
echo      %~dp0
echo    e aqui nao tem os arquivos do aplicativo.
echo.
echo    Isso costuma acontecer por dois motivos:
echo.
echo      1. Voce abriu o atalho de dentro do arquivo ZIP.
echo         O Windows extrai so ele e deixa o resto para tras.
echo         Extraia o ZIP INTEIRO primeiro ^(botao direito no ZIP,
echo         "Extrair tudo"^) e abra o atalho de dentro da pasta.
echo.
echo      2. So o atalho foi copiado, sem a pasta.
echo         Peca a pasta completa do ASTRASCHOOL.
echo.
echo    Ao lado do atalho tem que existir: package.json, client, server.
echo.
pause
exit /b 1

rem ==================================================================
rem  Auxiliar: espera o servidor anunciar a porta e abre o navegador.
rem ==================================================================
:abrir_navegador
rem 120 tentativas de ~1s cobrem ate a primeira abertura, que compila tudo.
rem A espera e feita com ping, e nao com timeout: timeout exige console
rem interativo e desiste na hora se a entrada estiver redirecionada, o que
rem faria o laco inteiro terminar em 2 segundos sem esperar por nada.
for /l %%t in (1,1,120) do (
  if exist "%PORTFILE%" (
    for /f "usebackq tokens=1 delims= " %%p in ("%PORTFILE%") do (
      rem So abre depois que a porta realmente responde.
      curl -s -o nul -m 2 http://127.0.0.1:%%p/ && (
        start "" http://127.0.0.1:%%p/
        exit /b 0
      )
    )
  )
  ping -n 2 127.0.0.1 >nul
)
exit /b 1
