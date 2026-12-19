# Schema-3 generation (well mixed seeds, per-encounter features). Run in a NEW pwsh process so affinity/priority apply to it and its children only.
# pwsh -NoProfile -File scripts/pokemon-battle/advisor-v3-run.ps1 -DataDir C:/path/to/adv-v3 -Stage pilot|train|test
param(
  [Parameter(Mandatory=$true)][string]$DataDir,
  [Parameter(Mandatory=$true)][ValidateSet('pilot','train','test')][string]$Stage,
  [ValidateRange(1,14)][int]$Workers = 12
)
$ErrorActionPreference = 'Stop'
if ([Environment]::ProcessorCount -lt 32) { throw 'This affinity preset requires at least 32 logical CPUs.' }
$me = [System.Diagnostics.Process]::GetCurrentProcess()
$me.ProcessorAffinity = [IntPtr]([long]4294901760)   # logical CPUs 16..31
$me.PriorityClass = [System.Diagnostics.ProcessPriorityClass]::BelowNormal
$env:OMP_NUM_THREADS = '1'; $env:MKL_NUM_THREADS = '1'; $env:OPENBLAS_NUM_THREADS = '1'; $env:NUMEXPR_NUM_THREADS = '1'; $env:UV_THREADPOOL_SIZE = '1'
$generator = Join-Path $PSScriptRoot 'advisor-v2-dataset.mjs'
$plan = @{
  pilot = @{ teams = '940000..940005'; subset = 'all';  seeds = 3 }
  train = @{ teams = '950000..950041'; subset = 'all';  seeds = 3 }
  test  = @{ teams = '960000..960023'; subset = 'even'; seeds = 8 }
}[$Stage]
Write-Output "Stage $Stage; workers=$Workers; affinity=FFFF0000 (16..31); priority=BelowNormal"
& node $generator --teams $plan.teams --subset $plan.subset --seeds $plan.seeds --mixed-seeds --out-dir (Join-Path $DataDir $Stage) --workers $Workers
if ($LASTEXITCODE -ne 0) { throw "Stage $Stage failed. Resume with the same command." }
Write-Output "Stage $Stage generated. No scoring or release performed."
