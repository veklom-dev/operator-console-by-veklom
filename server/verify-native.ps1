$ErrorActionPreference='Stop'
$inputFile=Join-Path $PSScriptRoot '../docs/native-replay.json'
$run=Get-Content -LiteralPath $inputFile -Raw|ConvertFrom-Json
$end=([DateTimeOffset]$run.at).LocalDateTime
$events=Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-CodeIntegrity/Operational';Id=3077;StartTime=$end.AddHours(-1);EndTime=$end.AddSeconds(5)} -ErrorAction SilentlyContinue
$byHash=@{}
foreach($event in $events){
 $fields=([xml]$event.ToXml()).Event.EventData.Data
 $file=($fields|Where-Object Name -eq 'File Name').'#text'
 if($file -notmatch '\\veklom-kernel-[^\\]+\\kernel\.exe$'){continue}
 $digest=($fields|Where-Object Name -eq 'SHA256 Flat Hash').'#text'
 if($digest){$byHash[$digest]=$event.RecordId}
}
$rows=foreach($row in $run.results){
 $record=if($row.binarySha256){$byHash[$row.binarySha256]}
 $state=if($row.passed -and $row.runs.Count -eq 2){'MATCHED'}elseif($record -and $row.error -eq 'UNKNOWN'){'OS_POLICY_BLOCKED'}else{'UNVERIFIED'}
 [ordered]@{id=$row.id;sha256=$row.binarySha256;outcome=$state;codeIntegrity3077=$record}
}
$summary=[ordered]@{
 at=$run.at
 selected=$rows.Count
 compiled=@($rows|Where-Object sha256).Count
 matched=@($rows|Where-Object outcome -eq 'MATCHED').Count
 blocked=@($rows|Where-Object outcome -eq 'OS_POLICY_BLOCKED').Count
 unverified=@($rows|Where-Object outcome -eq 'UNVERIFIED').Count
 results=$rows
}
$summary|ConvertTo-Json -Depth 4|Set-Content (Join-Path $PSScriptRoot '../docs/native-integrity.json') -Encoding utf8
[pscustomobject]$summary|Select-Object selected,compiled,matched,blocked,unverified


