Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asyncOpType = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { 
    $_.Name -eq 'AsTask' -and 
    $_.GetParameters().Count -eq 1 -and 
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' 
} | Select-Object -First 1

function Await-AsyncOp($asyncOp, [Type]$returnType) {
    $asTask = $asyncOpType.MakeGenericMethod($returnType)
    $task = $asTask.Invoke($null, @($asyncOp))
    [void]$task.Wait(3000)
    return $task.Result
}

try {
    [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null
    $managerOp = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()
    $manager = Await-AsyncOp $managerOp ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    
    if ($manager) {
        $session = $manager.GetCurrentSession()
        if ($session) {
            $propOp = $session.TryGetMediaPropertiesAsync()
            $props = Await-AsyncOp $propOp ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
            $timeline = $session.GetTimelineProperties()
            $playback = $session.GetPlaybackInfo()
            
            $result = @{
                source = $session.SourceAppId
                title = $props.Title
                artist = $props.Artist
                album = $props.AlbumTitle
                status = $playback.PlaybackStatus.ToString()
                positionMs = $timeline.Position.TotalMilliseconds
                durationMs = $timeline.EndTime.TotalMilliseconds
            }
            Write-Output (ConvertTo-Json $result)
        } else {
            Write-Output '{"status":"NoSession"}'
        }
    } else {
        Write-Output '{"error":"NoManager"}'
    }
} catch {
    Write-Output ("{`"error`":`"" + $_.Exception.Message.Replace('"', '\"') + "`"}")
}
