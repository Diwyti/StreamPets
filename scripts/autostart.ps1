param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$petsRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$petsStart = Join-Path $petsRoot 'Start.cmd'
if (-not (Test-Path -LiteralPath $petsStart -PathType Leaf)) { throw 'Extract the complete StreamPets folder first.' }
$petsStartup = [Environment]::GetFolderPath('Startup')
$petsHashBytes = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($petsRoot.ToLowerInvariant()))
$petsHash = ([BitConverter]::ToString($petsHashBytes)).Replace('-','').Substring(0,12)
$petsShortcut = Join-Path $petsStartup ('StreamPets-' + $petsHash + '.lnk')
if ($Remove) {
    if (Test-Path -LiteralPath $petsShortcut) { Remove-Item -LiteralPath $petsShortcut }
    Write-Host 'StreamPets auto-start disabled.'
} else {
    $petsShell = New-Object -ComObject WScript.Shell
    $petsLink = $petsShell.CreateShortcut($petsShortcut)
    $petsLink.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'
    $petsLink.Arguments = '"' + (Join-Path $petsRoot 'scripts\start.vbs') + '" --background'
    $petsLink.WorkingDirectory = $petsRoot
    $petsLink.WindowStyle = 7
    $petsLink.Description = 'StreamPets local pet system'
    $petsLink.Save()
    Write-Host 'StreamPets auto-start enabled for this folder.'
}
