<#
Prova a instalação pelo terminal depois de publicar: recusa um download adulterado e instala a versão publicada.
  powershell -File scripts/check-terminal.ps1 <versão>
#>
param([Parameter(Mandatory)][string]$Version)
$ErrorActionPreference = 'Stop'

# A API do GitHub limita acessos anônimos por endereço, e as máquinas de release dividem o mesmo.
if ($env:GH_TOKEN) { $global:PSDefaultParameterValues['Invoke-RestMethod:Headers'] = @{ Authorization = "Bearer $env:GH_TOKEN" } }
$env:SENTINELQA_CHANNEL = if ($Version.Contains('-')) { 'beta' } else { 'stable' }
# A lista de releases pode demorar alguns segundos para mostrar a que acabou de sair.
for ($attempt = 0; $attempt -lt 12; $attempt++) {
    $tags = @(Invoke-RestMethod 'https://api.github.com/repos/GCarin1/SentinelQA/releases?per_page=50' -UseBasicParsing | ForEach-Object { $_ } | ForEach-Object { $_.tag_name })
    if ($tags -contains "v$Version") { break }
    Start-Sleep -Seconds 5
}
# O mesmo caminho do comando do README: o texto baixado é executado com iex.
$script = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'install.ps1'), [Text.Encoding]::UTF8)
$program = Join-Path $env:LOCALAPPDATA 'Programs\SentinelQA\SentinelQA.exe'

function global:Get-FileHash { [pscustomobject]@{ Hash = '0' * 64 } }
$reason = ''
try { Invoke-Expression $script } catch { $reason = $_.Exception.Message }
Remove-Item Function:\Get-FileHash
if ($reason -notlike '*SHA256 do download não confere*') { throw "Um download adulterado não foi recusado: $reason" }
if (Test-Path $program) { throw 'Um download adulterado foi instalado.' }
Write-Host 'Download adulterado recusado.'

Invoke-Expression $script
& node (Join-Path $PSScriptRoot 'check-install.mjs') $Version $program
if ($LASTEXITCODE -ne 0) { throw 'A versão instalada pelo terminal não abriu.' }
Write-Host 'O terminal instalou a versão publicada.'

# Quem desinstala e instala logo em seguida: o desinstalador ainda está apagando quando o comando começa.
Start-Process (Join-Path (Split-Path $program) 'Uninstall SentinelQA.exe') -ArgumentList '/S'
Invoke-Expression $script
& node (Join-Path $PSScriptRoot 'check-install.mjs') $Version $program
if ($LASTEXITCODE -ne 0) { throw 'A versão reinstalada logo depois de desinstalar não abriu.' }
Write-Host 'O terminal reinstalou durante a desinstalação.'
