# Installe le Node.js portable du projet dans runtime/ (dossier non versionné).
# À lancer une fois après un clone, depuis la racine du dépôt :
#   powershell -ExecutionPolicy Bypass -File scripts/installer-node.ps1
# Télécharge Node.js officiel (nodejs.org), vérifie son SHA-256, puis le décompresse.
# Même version que scripts/build-release.mjs (NODE_VERSION) : les garder alignées.

$ErrorActionPreference = 'Stop'
$version = 'v24.23.0'
$dist = "node-$version-win-x64"
$root = Split-Path -Parent $PSScriptRoot
$cache = Join-Path $root '.cache'
$runtime = Join-Path $root 'runtime'
$zip = Join-Path $cache "$dist.zip"

if (Test-Path (Join-Path $runtime 'node.exe')) {
  Write-Host "runtime/ contient déjà node.exe :" (& (Join-Path $runtime 'node.exe') --version)
  exit 0
}

New-Item -ItemType Directory -Force $cache | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'

Write-Host "Somme de contrôle officielle de Node.js $version…"
$sums = (Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$version/SHASUMS256.txt").Content
$line = ($sums -split "`n") | Where-Object { $_ -match "\s$dist\.zip$" } | Select-Object -First 1
if (-not $line) { throw "Somme SHA-256 introuvable pour $dist.zip" }
$expected = ($line -split '\s+')[0].ToLower()

if (-not (Test-Path $zip) -or (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $expected) {
  Write-Host "Téléchargement de $dist.zip…"
  Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$version/$dist.zip" -OutFile $zip
}
$actual = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $expected) { Remove-Item $zip -Force; throw "SHA-256 incorrect : $actual (attendu $expected)" }

Write-Host 'Décompression dans runtime/…'
$tmp = Join-Path $cache 'extract'
if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
Expand-Archive -Path $zip -DestinationPath $tmp
if (Test-Path $runtime) { Remove-Item -Recurse -Force $runtime }
Move-Item (Join-Path $tmp $dist) $runtime
Remove-Item -Recurse -Force $tmp
Write-Host "OK : runtime/node.exe" (& (Join-Path $runtime 'node.exe') --version)
