$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $projectRoot 'backend'
$url = 'http://localhost:4100'
$healthUrl = "$url/api/health"
$port = 4100
$expectedService = 'gestion-ausencias-empresa'

if (-not (Test-Path (Join-Path $backendDir 'package.json'))) {
  Write-Error "No encontre backend\\package.json en $backendDir"
  exit 1
}

function Test-ProjectHealth {
  param (
    [string]$Endpoint,
    [string]$ExpectedServiceName
  )

  try {
    $response = Invoke-WebRequest -UseBasicParsing $Endpoint
    $payload = $response.Content | ConvertFrom-Json
    return $payload.service -eq $ExpectedServiceName
  } catch {
    return $false
  }
}

$existingProcess = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
  Select-Object -First 1 -ExpandProperty OwningProcess
$projectAlreadyRunning = $false

if ($existingProcess) {
  $projectAlreadyRunning = Test-ProjectHealth -Endpoint $healthUrl -ExpectedServiceName $expectedService

  if (-not $projectAlreadyRunning) {
    Write-Error "El puerto $port ya esta en uso por otro servicio. Libera ese puerto o cambia el PORT de este proyecto."
    exit 1
  }
}

if (-not $projectAlreadyRunning) {
  Start-Process -FilePath 'npm.cmd' -ArgumentList 'run', 'dev' -WorkingDirectory $backendDir | Out-Null

  $started = $false
  for ($attempt = 0; $attempt -lt 20; $attempt++) {
    Start-Sleep -Milliseconds 500

    if (Test-ProjectHealth -Endpoint $healthUrl -ExpectedServiceName $expectedService) {
      $started = $true
      break
    }
  }

  if (-not $started) {
    Write-Error "No pude iniciar el proyecto en $url"
    exit 1
  }
}

Start-Process $url
Write-Host "Proyecto disponible en $url"
