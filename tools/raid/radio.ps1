# Offline, optional WinRT Chinese voice render. No speaker or network required.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$null=[Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Length -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$finish=$asTask.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$directory=Join-Path $PSScriptRoot '..\..\.cache\r2-voices'
$rows=Get-Content -LiteralPath (Join-Path $directory 'voice.json') -Encoding UTF8 -Raw|ConvertFrom-Json
foreach($row in $rows){
  if($row.key -notmatch '^[a-zA-Z]+$'){throw 'unexpected clip'}
  $v=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices|Where-Object {$_.DisplayName -eq $row.voice}|Select-Object -First 1
  if(!$v){throw 'Chinese voices unavailable'}
  $s=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::new()
  try{
    $s.Voice=$v
    $s.Options.SpeakingRate=$row.rate
    $s.Options.AudioPitch=$row.pitch
    $task=$finish.Invoke($null,@($s.SynthesizeTextToStreamAsync($row.text)))
    $task.Wait()
    $stream=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.Result)
    $output=[IO.File]::Create((Join-Path $directory ($row.key+'.wav')))
    try{$stream.CopyTo($output)}finally{$output.Dispose();$stream.Dispose()}
  }finally{$s.Dispose()}
}
