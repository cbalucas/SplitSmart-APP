# Une los scripts necesarios para una base NUEVA en un solo archivo para pegar
# en el SQL Editor del proyecto DEV: supabase/_dev-setup-all.sql
# Uso (desde la raiz del repo):  .\supabase\build-dev-setup.ps1
$orden = @('01-schema.sql','02-rls.sql','07-lww-sync.sql','08-shared-collaboration.sql','09-receipts-storage.sql','11-delete-account.sql','12-add-activity-icon.sql','13-activity-templates.sql','14-event-members.sql')
$salida = Join-Path $PSScriptRoot '_dev-setup-all.sql'
$txt = foreach ($f in $orden) {
    "-- ===== $f =====`n" + (Get-Content (Join-Path $PSScriptRoot $f) -Raw -Encoding UTF8) + "`n"
}
[System.IO.File]::WriteAllText($salida, ($txt -join "`n"), (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Generado: $salida" -ForegroundColor Green
Write-Host "Pegalo completo en el SQL Editor del proyecto DEV (NO en produccion)." -ForegroundColor Yellow
