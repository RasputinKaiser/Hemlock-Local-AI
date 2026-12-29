$ErrorActionPreference='Stop'
$address='http://127.0.0.1:8775/'
function Read-Desk(){
  try { (Invoke-WebRequest -Uri $address -UseBasicParsing -TimeoutSec 1).Content -match '<title>Hemlock · Training Desk</title>' }
  catch { $false }
}
if(-not (Read-Desk)){
  $py=(Get-Command python -ErrorAction Stop).Source
  $script=Join-Path $PSScriptRoot 'hemlock_train.py'
  $process=Start-Process -FilePath $py -ArgumentList @('-B',('"{0}"' -f $script),'gui','--port','8775') -PassThru -WindowStyle Hidden
  $ready=$false
  for($i=0;$i -lt 24;$i++){
    if(Read-Desk){$ready=$true;break}
    if($process.HasExited){break}
    Start-Sleep -Milliseconds 250
  }
  if(-not $ready){throw 'Hemlock did not start on port 8775. Check whether another local app is using that port.'}
}
Start-Process $address
