# Downloads the LGPL-only BtbN FFmpeg build for Windows (DESIGN_DOC 6.4).
# Usage: powershell -ExecutionPolicy Bypass -File scripts\fetch-ffmpeg.ps1 [-Force]
# Output: src-tauri\binaries\{ffmpeg,ffprobe}-x86_64-pc-windows-msvc.exe
param([switch]$Force)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is very slow with the progress bar

$Triple  = 'x86_64-pc-windows-msvc'
$Version = '9.1'
# Release-branch build matching the macOS version; "lgpl" in the name = no GPL/nonfree parts.
$Archive = "ffmpeg-n$Version-latest-win64-lgpl-$Version"
$BaseUrl = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest'

if ($Archive -notmatch 'lgpl') { throw 'Refusing to use a non-LGPL archive.' }

$Root = Split-Path -Parent $PSScriptRoot
$Out  = Join-Path (Join-Path $Root 'src-tauri') 'binaries'
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$FfmpegOut  = Join-Path $Out "ffmpeg-$Triple.exe"
$FfprobeOut = Join-Path $Out "ffprobe-$Triple.exe"
$Stamp      = Join-Path $Out ".ffmpeg-$Triple.version"

if (-not $Force -and (Test-Path $FfmpegOut) -and (Test-Path $FfprobeOut) `
    -and ((Get-Content $Stamp -ErrorAction SilentlyContinue) -eq $Archive)) {
    Write-Host "ffmpeg $Version for $Triple already present; use -Force to re-download."
    exit 0
}

$Work = Join-Path ([System.IO.Path]::GetTempPath()) ("bookbinder-ffmpeg-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $Work | Out-Null
try {
    $Zip = Join-Path $Work 'ffmpeg.zip'
    Write-Host "Downloading $BaseUrl/$Archive.zip"
    Invoke-WebRequest -Uri "$BaseUrl/$Archive.zip" -OutFile $Zip
    # shortcut: "latest" is a rolling tag, so the hash only guards integrity (same release as the zip), not a pinned build.
    Invoke-WebRequest -Uri "$BaseUrl/checksums.sha256" -OutFile (Join-Path $Work 'checksums.sha256')

    $Line = Get-Content (Join-Path $Work 'checksums.sha256') | Where-Object { $_ -match "\s\*?$([regex]::Escape($Archive)).zip$" } | Select-Object -First 1
    if (-not $Line) { throw "No checksum for $Archive.zip in checksums.sha256." }
    $Expected = ($Line -split '\s+')[0].ToLower()
    $Actual = (Get-FileHash -Algorithm SHA256 $Zip).Hash.ToLower()
    if ($Expected -ne $Actual) { throw "SHA256 mismatch: expected $Expected, got $Actual." }

    Expand-Archive -Path $Zip -DestinationPath $Work -Force
    $Bin = Join-Path (Join-Path $Work $Archive) 'bin'
    $Ff = Join-Path $Bin 'ffmpeg.exe'
    $Fp = Join-Path $Bin 'ffprobe.exe'

    # Verify in $Work first; nothing reaches binaries\ unless every check passes.
    $Conf = (& $Ff -hide_banner -version) -join "`n"
    if ($Conf -match '--enable-(gpl|nonfree)') { throw 'Build is not LGPL-only (configuration).' }
    $Lic = (& $Ff -L) -join "`n"
    # "GNU General Public" does not match "GNU Lesser General Public"; the phrase may wrap before "License".
    if ($Lic -notmatch 'Lesser General Public' -or $Lic -match 'GNU General Public') { throw 'Build is not LGPL-only (license).' }
    $Enc = (& $Ff -hide_banner -encoders) -join "`n"
    if ($Enc -notmatch '\baac\b') { throw 'aac encoder missing.' }
    & $Fp -version | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'ffprobe cannot run.' }

    Copy-Item $Ff $FfmpegOut -Force
    Copy-Item $Fp $FfprobeOut -Force
    Set-Content -Path $Stamp -Value $Archive
    Write-Host "OK: $((& $FfmpegOut -version | Select-Object -First 1))"
} finally {
    Remove-Item -Recurse -Force $Work -ErrorAction SilentlyContinue
}
