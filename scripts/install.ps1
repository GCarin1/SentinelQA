<#
Instala ou atualiza o SentinelQA pelo terminal, sem assistente e sem administrador.

  Versão publicada:   irm https://raw.githubusercontent.com/GCarin1/SentinelQA/main/scripts/install.ps1 | iex
  Versão de teste:    $env:SENTINELQA_CHANNEL = 'beta', antes do comando acima
  A partir do código: $env:SENTINELQA_SOURCE = '1', antes do comando acima (exige Git e Node.js 22.12+)
#>
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Install-SentinelQA {
    $repo = 'GCarin1/SentinelQA'
    $channel = if ($env:SENTINELQA_CHANNEL -eq 'beta') { 'beta' } else { 'stable' }

    # O PowerShell 5.1 ainda pode negociar uma versão antiga de TLS.
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    $response = Invoke-RestMethod "https://api.github.com/repos/$repo/releases?per_page=50" -UseBasicParsing
    $releases = @($response | ForEach-Object { $_ } | Where-Object { -not $_.draft })
    # A API não garante a ordem: com datas próximas, a beta 9 vem antes da beta 12.
    $release = $releases | Where-Object { $channel -eq 'beta' -or -not $_.prerelease } | Sort-Object published_at -Descending | Select-Object -First 1
    if (-not $release) {
        throw "Ainda não existe versão estável. Para a versão de teste, execute `$env:SENTINELQA_CHANNEL = 'beta' e repita o comando."
    }
    $version = $release.tag_name.Substring(1)
    $installer = "SentinelQA-Setup-$version.exe"

    $temp = Join-Path ([IO.Path]::GetTempPath()) ("sentinelqa-" + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $temp | Out-Null
    try {
        if ($env:SENTINELQA_SOURCE -eq '1') {
            $file = Build-FromSource $repo $release.tag_name $version $temp
        }
        else {
            Write-Host "Baixando o SentinelQA $version"
            $file = Join-Path $temp $installer
            $sums = Join-Path $temp 'SHA256SUMS.txt'
            $base = "https://github.com/$repo/releases/download/$($release.tag_name)"
            Invoke-WebRequest "$base/$installer" -OutFile $file -UseBasicParsing
            Invoke-WebRequest "$base/SHA256SUMS.txt" -OutFile $sums -UseBasicParsing

            $line = Get-Content $sums | Where-Object { $_.EndsWith("  $installer") } | Select-Object -First 1
            if (-not $line) { throw 'O SHA256SUMS.txt não lista o instalador. A instalação foi interrompida.' }
            $expected = $line.Split(' ')[0]
            $actual = (Get-FileHash $file -Algorithm SHA256).Hash
            if ($actual -ne $expected) { throw 'O SHA256 do download não confere. A instalação foi interrompida.' }
            Write-Host 'SHA256 conferido'
        }

        $folder = Join-Path $env:LOCALAPPDATA 'Programs\SentinelQA'
        for ($attempt = 1; ; $attempt++) {
            Wait-Uninstall $folder
            Write-Host 'Instalando'
            $process = Start-Process $file -ArgumentList '/S' -PassThru -Wait
            if ($process.ExitCode -ne 0) { throw "O instalador terminou com o código $($process.ExitCode)." }
            Wait-Uninstall $folder
            $missing = Get-MissingFile $folder
            if (-not $missing) { break }
            if ($attempt -ge 2) { throw "A instalação ficou incompleta: falta $missing. Confira se o antivírus bloqueou o SentinelQA e repita o comando." }
            Write-Host 'Faltaram arquivos. Instalando de novo'
        }
        Write-Host "SentinelQA $version instalado. Abra pelo menu Iniciar."
    }
    finally {
        Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue
    }
}

# O desinstalador do Windows responde antes de terminar e continua apagando a pasta, por uma cópia dele na pasta temporária.
function Wait-Uninstall([string]$Folder) {
    for ($second = 0; $second -lt 120; $second++) {
        try {
            $running = @(Get-CimInstance Win32_Process -ErrorAction Stop | Where-Object {
                ($_.CommandLine -and $_.CommandLine.IndexOf("_?=$Folder", [StringComparison]::OrdinalIgnoreCase) -ge 0) -or
                $_.ExecutablePath -eq (Join-Path $Folder 'Uninstall SentinelQA.exe')
            })
        }
        catch { return } # Sem permissão para ver os processos: a conferência dos arquivos continua valendo.
        if ($running.Count -eq 0) { return }
        if ($second -eq 0) { Write-Host 'Esperando a desinstalação terminar. Se houver uma janela dela aberta, responda.' }
        Start-Sleep -Seconds 1
    }
    throw 'A desinstalação do SentinelQA ainda está aberta. Termine ou cancele e repita o comando.'
}

# Devolve o primeiro arquivo essencial que falta, ou nada.
function Get-MissingFile([string]$Folder) {
    $modules = Join-Path $Folder 'resources\app.asar.unpacked\node_modules'
    $needed = @((Join-Path $Folder 'SentinelQA.exe'), (Join-Path $Folder 'resources\app.asar'), $modules)
    if (Test-Path $modules) { $needed += Get-ChildItem $modules -Directory | ForEach-Object { Join-Path $_.FullName 'package.json' } }
    $needed | Where-Object { -not (Test-Path $_) } | Select-Object -First 1
}

function Invoke-Tool([string]$Name, [string[]]$Arguments) {
    # A saída vai para a tela, para não se misturar ao valor devolvido pelas funções.
    # O PowerShell 5.1 trata qualquer texto em stderr como erro; quem decide aqui é o código de saída.
    $ErrorActionPreference = 'Continue'
    & $Name @Arguments 2>&1 | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "$Name $($Arguments[0]) falhou com o código $LASTEXITCODE." }
}

function Build-FromSource([string]$Repo, [string]$Tag, [string]$Version, [string]$Temp) {
    # npm.cmd evita o npm.ps1, que a política de execução do Windows pode bloquear.
    foreach ($tool in 'git', 'node', 'npm.cmd') {
        if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
            throw "Para instalar a partir do código, instale antes o Git e o Node.js 22.12 ou mais recente ($tool não encontrado)."
        }
    }
    $source = Join-Path $Temp 'codigo'
    Write-Host "Baixando o código de $Tag"
    Invoke-Tool 'git' @('clone', '--quiet', '--depth', '1', '--branch', $Tag, "https://github.com/$Repo.git", $source)
    Push-Location $source
    try {
        Write-Host 'Compilando. Isso leva alguns minutos'
        Invoke-Tool 'npm.cmd' @('ci', '--no-fund', '--no-audit')
        Invoke-Tool 'npm.cmd' @('run', 'dist', '--', "-c.extraMetadata.version=$Version")
    }
    finally {
        Pop-Location
    }
    return Join-Path $source "dist\SentinelQA-Setup-$Version.exe"
}

Install-SentinelQA
