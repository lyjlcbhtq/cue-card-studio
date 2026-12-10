param([Parameter(Mandatory=$true)][string]$InputJson,[Parameter(Mandatory=$true)][string]$OutputDir)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$narrator = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
    $narrator.SelectVoice('Microsoft Zira Desktop')
    $narrator.Rate = 0
    $narrator.Volume = 100
    $segments = Get-Content -Raw -Encoding UTF8 -LiteralPath $InputJson | ConvertFrom-Json
    for ($index = 0; $index -lt $segments.Length; $index++) {
        $audioPath = Join-Path $OutputDir ('voice-{0:D2}.wav' -f $index)
        $narrator.SetOutputToWaveFile($audioPath)
        $narrator.Speak([string]$segments[$index])
        $narrator.SetOutputToNull()
    }
} finally {
    $narrator.Dispose()
}
