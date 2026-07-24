$ErrorActionPreference = 'Stop'

$chromeCandidates = @(
    'C:\Program Files\Google\Chrome\Application\chrome.exe',
    'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
    'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
    'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
)

$browser = $chromeCandidates |
    Where-Object { Test-Path -LiteralPath $_ } |
    Select-Object -First 1

if (-not $browser) {
    throw 'Chrome or Edge is required to run the browser tests.'
}

$testPage = (Resolve-Path -LiteralPath "$PSScriptRoot\test.html").Path
$testUrl = ([System.Uri]$testPage).AbsoluteUri
$profileDirectory = Join-Path $env:TEMP (
    'autograde-browser-tests-' + [System.Guid]::NewGuid().ToString('N')
)
$stdoutPath = Join-Path $profileDirectory 'stdout.txt'
$stderrPath = Join-Path $profileDirectory 'stderr.txt'

try {
    New-Item -ItemType Directory -Path $profileDirectory | Out-Null

    $arguments = @(
        '--headless=new'
        '--disable-gpu'
        '--no-first-run'
        '--allow-file-access-from-files'
        "--user-data-dir=$profileDirectory"
        '--virtual-time-budget=5000'
        '--dump-dom'
        $testUrl
    )

    $process = Start-Process `
        -FilePath $browser `
        -ArgumentList $arguments `
        -WindowStyle Hidden `
        -Wait `
        -PassThru `
        -RedirectStandardOutput $stdoutPath `
        -RedirectStandardError $stderrPath

    $renderedPage = Get-Content -LiteralPath $stdoutPath -Raw
    $browserErrors = Get-Content -LiteralPath $stderrPath -Raw

    if ($renderedPage -notmatch 'PASS: all PDF Collector tests passed') {
        Write-Output $renderedPage
        Write-Output $browserErrors
        throw 'Browser tests failed.'
    }

    Write-Output 'PASS: all PDF Collector tests passed'
}
finally {
    if (Test-Path -LiteralPath $profileDirectory) {
        $resolvedProfile = (Resolve-Path -LiteralPath $profileDirectory).Path
        $resolvedTemp = (Resolve-Path -LiteralPath $env:TEMP).Path

        if ($resolvedProfile.StartsWith(
            $resolvedTemp + [System.IO.Path]::DirectorySeparatorChar
        )) {
            Remove-Item -LiteralPath $resolvedProfile -Recurse -Force
        }
    }
}
