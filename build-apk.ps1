# Script para generar APK de SplitSmart
# Uso: .\build-apk.ps1 [-Copia]   (sin -Copia, pregunta si hacer la copia)
param([switch]$Copia, [ValidateSet('Prod','Dev')][string]$Ambiente)
. "$PSScriptRoot\build-env.ps1"

Write-Host "`n════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  🚀 GENERAR APK DE SPLITSMART" -ForegroundColor Green
Write-Host "════════════════════════════════════════`n" -ForegroundColor Cyan

# ─── Directorio de copia (backup) ────────────────────────────────────────────
$copiaDir = "C:\Users\cbalu\Dropbox\VsCode\SplitSmart APK"
# $copiaDir = "C:\APPs\SplitSmart-APP\app_aab_apk\apk" # Ruta alternativa para pruebas locales y se guarda en SplitSmart
# ─────────────────────────────────────────────────────────────────────────────

$amb = Select-Ambiente $Ambiente

# Sin -Copia en la llamada: preguntar
if (-not $PSBoundParameters.ContainsKey('Copia')) {
    do {
        $respuesta = "$(Read-Host "¿Crear copia de backup del APK? (S/N)")".Trim()
    } while ($respuesta -notmatch '^[SsNn]$')
    $Copia = $respuesta -match '^[Ss]$'
    Write-Host ""
}

# Leer versión actual
$appJson = Get-Content "app.json" | ConvertFrom-Json
$version = $appJson.expo.version
$versionCode = $appJson.expo.android.versionCode

Write-Host "📱 Generando APK versión:" -ForegroundColor Yellow
Write-Host "  versionName: $version" -ForegroundColor White
Write-Host "  versionCode: $versionCode`n" -ForegroundColor White

# ─── Sincronizar android/app/build.gradle con app.json ───────────────────────
Write-Host "⚙️  Sincronizando build.gradle..." -ForegroundColor Yellow
$buildGradlePath = "android\app\build.gradle"
$buildGradle = Get-Content $buildGradlePath -Raw
$buildGradle = $buildGradle -replace 'versionCode \d+', "versionCode $versionCode"
$buildGradle = $buildGradle -replace 'versionName "[^"]*"', "versionName `"$version`""
Set-Content $buildGradlePath $buildGradle -NoNewline
Write-Host "✅ build.gradle actualizado: versionCode=$versionCode, versionName=$version`n" -ForegroundColor Green
# ─────────────────────────────────────────────────────────────────────────────

Initialize-Staging $amb
$previo = Start-BuildEnv $amb

# Cambiar a directorio android
Push-Location android

Write-Host "⏱️  Esto tomará 3-5 minutos...`n" -ForegroundColor Gray

# Ejecutar build
.\gradlew.bat "assemble$($amb.Variant)" --no-daemon
$buildResult = $LASTEXITCODE

Pop-Location
Stop-BuildEnv $previo

if ($buildResult -eq 0) {
    
    Write-Host "`n✅ ¡APK generado exitosamente!`n" -ForegroundColor Green
    
    # Buscar el APK generado
    $apkPath = Get-Item "android\app\build\outputs\apk\$($amb.Carpeta)\app-$($amb.Carpeta).apk" -ErrorAction SilentlyContinue
    
    if ($apkPath) {
        if (-not (Test-BuildDatabase $apkPath.FullName $amb)) { exit 1 }
        # Generar nombre con versión, fecha y hora
        $now = Get-Date
        $fecha = $now.ToString("ddMMyyyy")
        $hora  = $now.ToString("HHmm")
        $newName = "$($amb.Prefijo)SplitSmart_v${version}_${fecha}_${hora}.apk"
        $newPath = Join-Path $apkPath.DirectoryName $newName
        
        Copy-Item -Path $apkPath.FullName -Destination $newPath
        
        $size = [math]::Round((Get-Item $newPath).Length / 1MB, 2)
        Write-Host "📦 APK generado:" -ForegroundColor Yellow
        Write-Host "  Archivo: $newName" -ForegroundColor White
        Write-Host "  Ubicación: $newPath" -ForegroundColor White
        Write-Host "  Tamaño: $size MB" -ForegroundColor White
        Write-Host "  Versión: v$version (build $versionCode)`n" -ForegroundColor White

        # Copia de backup en directorio configurado (solo si se pasa -Copia)
        if ($Copia) {
            if (-not (Test-Path $copiaDir)) {
                New-Item -ItemType Directory -Path $copiaDir | Out-Null
            }
            $copiaPath = Join-Path $copiaDir $newName
            Copy-Item -Path $newPath -Destination $copiaPath
            Write-Host "  Copia guardada en: $copiaPath`n" -ForegroundColor DarkCyan
        }
        
        Write-Host "📲 Siguiente paso:" -ForegroundColor Cyan
        Write-Host "  1. Transfiere el APK a tu dispositivo Android" -ForegroundColor White
        Write-Host "  2. Instala el APK" -ForegroundColor White
        Write-Host "  3. Prueba la aplicación`n" -ForegroundColor White
    }
} else {
    Write-Host "`n❌ Error al generar el APK" -ForegroundColor Red
    Write-Host "Revisa los logs arriba para más detalles`n" -ForegroundColor Yellow
}
