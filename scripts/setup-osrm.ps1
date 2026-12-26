#Requires -Version 5.1
<#
.SYNOPSIS
    Tu dong tai va tien xu ly du lieu ban do Viet Nam (OpenStreetMap) cho OSRM Docker.
#>
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$OsrmDir = Join-Path $RepoRoot "osrm-data"
$PbfFile = Join-Path $OsrmDir "vietnam-latest.osm.pbf"
$CellsFile = Join-Path $OsrmDir "vietnam-latest.osrm.cells"
$PbfUrl = "https://download.geofabrik.de/asia/vietnam-latest.osm.pbf"
$OsrmImage = "osrm/osrm-backend:latest"

Write-Host "=== [1/5] Kiem tra Docker ===" -ForegroundColor Cyan
docker info | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Error "Docker chua chay. Vui long mo Docker Desktop truoc khi chay script nay."
    exit 1
}

if (-not (Test-Path $OsrmDir)) {
    New-Item -ItemType Directory -Path $OsrmDir | Out-Null
}

if ((Test-Path $PbfFile) -and ((Get-Item $PbfFile).Length -gt 10MB)) {
    Write-Host "=== [2/5] Da co vietnam-latest.osm.pbf, bo qua buoc tai ===" -ForegroundColor Green
} else {
    Write-Host "=== [2/5] Dang tai vietnam-latest.osm.pbf tu Geofabrik (~250MB)... ===" -ForegroundColor Cyan
    curl.exe -L --fail --progress-bar $PbfUrl -o $PbfFile
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Tai file ban do that bai."
        exit 1
    }
}

if (Test-Path $CellsFile) {
    Write-Host "=== Du lieu OSRM da duoc tien xu ly truoc do ($CellsFile). Hoan tat! ===" -ForegroundColor Green
    exit 0
}

Write-Host "=== [3/5] Chay osrm-extract ===" -ForegroundColor Cyan
docker run --rm -t -v "${OsrmDir}:/data" $OsrmImage osrm-extract -p /opt/car.lua /data/vietnam-latest.osm.pbf
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "=== [4/5] Chay osrm-partition ===" -ForegroundColor Cyan
docker run --rm -t -v "${OsrmDir}:/data" $OsrmImage osrm-partition /data/vietnam-latest.osrm
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "=== [5/5] Chay osrm-customize ===" -ForegroundColor Cyan
docker run --rm -t -v "${OsrmDir}:/data" $OsrmImage osrm-customize /data/vietnam-latest.osrm
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Hoan tat! Ban co the khoi dong OSRM bang lenh: docker-compose up -d osrm-backend" -ForegroundColor Green
