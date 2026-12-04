$ErrorActionPreference='Stop'
$stage=Join-Path (Get-Location) 'tmp/maker-day-4'
$deckPath=Join-Path (Get-Location) 'BenchMate_Maker_Day_4.pptx'
$outPath=Join-Path $stage 'native-preview.pdf'
$powerpoint=New-Object -ComObject PowerPoint.Application
$deck=$powerpoint.Presentations.Open($deckPath,-1,0,0)
try {
    $deck.SaveAs($outPath,32)
    "Rendered $($deck.Slides.Count) slides"
} finally {
    $deck.Close()
    if ($powerpoint.Presentations.Count -eq 0) { $powerpoint.Quit() }
}
