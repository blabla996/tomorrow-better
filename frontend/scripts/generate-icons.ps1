# Generates the PNG icons for Android from the SVG logos, using headless Microsoft Edge.
# Run from the frontend folder:  npm run icons
$ErrorActionPreference = 'Stop'
$icons = Join-Path $PSScriptRoot '..\public\icons' | Resolve-Path
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edge)) { $edge = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" }

$jobs = @(
  @{ svg = 'logo.svg'; png = 'icon-192.png'; size = 192 },
  @{ svg = 'logo.svg'; png = 'icon-512.png'; size = 512 },
  @{ svg = 'logo-maskable.svg'; png = 'icon-maskable-512.png'; size = 512 }
)
foreach ($job in $jobs) {
  $svgPath = Join-Path $icons $job.svg
  $pngPath = Join-Path $icons $job.png
  $html = Join-Path $env:TEMP "mejorate-icon.html"
  $svgUrl = ([System.Uri]$svgPath).AbsoluteUri
  "<html><body style='margin:0;background:transparent'><img src='$svgUrl' width='$($job.size)' height='$($job.size)' style='display:block'></body></html>" | Set-Content -Encoding utf8 $html
  & $edge --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 `
    --window-size="$($job.size),$($job.size)" --screenshot="$pngPath" ([System.Uri]$html).AbsoluteUri | Out-Null
  Start-Sleep -Seconds 2
  Write-Output "Created $($job.png)"
}
