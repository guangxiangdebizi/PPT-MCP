param([Parameter(Mandatory=$true)][string]$InputPath, [Parameter(Mandatory=$true)][string]$OutputDir, [ValidateSet('png','pdf')][string]$Format='png', [int]$Start=1, [int]$End=0)
$ErrorActionPreference = 'Stop'
$app = $null
$deck = $null
try {
    $app = New-Object -ComObject PowerPoint.Application
    $app.DisplayAlerts = 1
    $deck = $app.Presentations.Open($InputPath, $true, $false, $false)
    [System.IO.Directory]::CreateDirectory($OutputDir) | Out-Null
    if ($Format -eq 'pdf') {
        $deck.SaveAs((Join-Path $OutputDir 'presentation.pdf'), 32)
    } else {
        if ($End -eq 0) { $End = $deck.Slides.Count }
        for ($i=$Start; $i -le $End; $i++) {
            $deck.Slides.Item($i).Export((Join-Path $OutputDir ('slide-{0:D3}.png' -f $i)), 'PNG', 1600, 900)
        }
    }
    Write-Output ('EXPORTED ' + $deck.Slides.Count)
} finally {
    if ($deck) { $deck.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($deck) }
    if ($app) {
        if ($app.Presentations.Count -eq 0) { $app.Quit() }
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($app)
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}
