# Run in a NEW pwsh process: affinity/priority changes affect this process and descendants only.
# pwsh -NoProfile -File scripts/pokemon-battle/advisor-v2-resume.ps1 -DataDir C:/path/to/adv-v2
param(
  [Parameter(Mandatory=$true)][string]$DataDir,
  [ValidateRange(1,14)][int]$Workers = 12
)
$ErrorActionPreference = 'Stop'
if ([Environment]::ProcessorCount -lt 32) { throw 'This affinity preset requires at least 32 logical CPUs.' }
$me = [System.Diagnostics.Process]::GetCurrentProcess()
# Logical CPU bits 16..31; a 64-bit value, not signed Int32.
$me.ProcessorAffinity = [IntPtr]([long]4294901760)
$me.PriorityClass = [System.Diagnostics.ProcessPriorityClass]::BelowNormal
$env:OMP_NUM_THREADS = '1'
$env:MKL_NUM_THREADS = '1'
$env:OPENBLAS_NUM_THREADS = '1'
$env:NUMEXPR_NUM_THREADS = '1'
$env:UV_THREADPOOL_SIZE = '1'
$generator = Join-Path $PSScriptRoot 'advisor-v2-dataset.mjs'
$train = Join-Path $DataDir 'train'
$test = Join-Path $DataDir 'test8'
Write-Output "Sequential TRAIN then TEST; workers=$Workers; affinity=FFFF0000 (16..31); priority=BelowNormal"
& node $generator --teams 920000..920041 --subset all --seeds 3 --out-dir $train --workers $Workers
if ($LASTEXITCODE -ne 0) { throw 'TRAIN failed; TEST not started. Resume with the same command.' }
& node $generator --teams 930000..930023 --subset even --seeds 8 --out-dir $test --workers $Workers
if ($LASTEXITCODE -ne 0) { throw 'TEST generation failed. Resume with the same command.' }
Write-Output 'Generation completed. No model scoring or release performed.'
