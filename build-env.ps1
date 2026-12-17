# Ambiente (PROD / DEV) compartido por los scripts de build.
# PROD usa .env y la app de produccion. DEV usa .env.development y la app "SplitSmart DEV".

function Get-EnvVars($file) {
    $vars = @{}
    if (Test-Path $file) {
        foreach ($line in Get-Content $file) {
            if ($line -match '^\s*(EXPO_PUBLIC_\w+)\s*=(.*)$') {
                $vars[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
            }
        }
    }
    return $vars
}

# Pregunta el ambiente (si no vino por parametro) y muestra la base que se va a usar
function Select-Ambiente([string]$Ambiente, [switch]$SinConfirmar) {
    if (-not $Ambiente) {
        Write-Host "En que ambiente queres compilar?" -ForegroundColor Yellow
        Write-Host "  [1] PROD (produccion)" -ForegroundColor White
        Write-Host "  [2] DEV  (desarrollo)" -ForegroundColor White
        Write-Host "  [0] Cancelar" -ForegroundColor White
        do { $op = "$(Read-Host "Elegi [1/2/0]")".Trim() } while ($op -notmatch '^[012]$')
        if ($op -eq '0') { Write-Host "Cancelado." -ForegroundColor Yellow; exit 0 }
        $Ambiente = if ($op -eq '1') { 'Prod' } else { 'Dev' }
    }
    $esDev = $Ambiente -eq 'Dev'

    $prod = Get-EnvVars ".env"
    $dev  = Get-EnvVars ".env.development"
    $urlProd = $prod['EXPO_PUBLIC_SUPABASE_URL']
    $urlDev  = $dev['EXPO_PUBLIC_SUPABASE_URL']
    if (-not $urlProd -or -not $urlDev) {
        Write-Host "ERROR: falta EXPO_PUBLIC_SUPABASE_URL en .env o en .env.development." -ForegroundColor Red
        exit 1
    }
    if ($urlProd -eq $urlDev) {
        Write-Host "ERROR: .env y .env.development apuntan a la misma base." -ForegroundColor Red
        exit 1
    }

    $vars = $prod
    if ($esDev) { foreach ($k in $dev.Keys) { $vars[$k] = $dev[$k] } }

    $amb = [pscustomobject]@{
        Nombre  = $Ambiente.ToUpper()
        EsDev   = $esDev
        Variant = if ($esDev) { 'Staging' } else { 'Release' }
        Carpeta = if ($esDev) { 'staging' } else { 'release' }
        Prefijo = if ($esDev) { 'DEV_' } else { '' }
        Url     = if ($esDev) { $urlDev } else { $urlProd }
        OtraUrl = if ($esDev) { $urlProd } else { $urlDev }
        Vars    = $vars
    }

    Write-Host "`nAmbiente        : $($amb.Nombre)" -ForegroundColor Cyan
    Write-Host "Base (Supabase) : $($amb.Url)`n" -ForegroundColor Cyan
    if (-not $SinConfirmar) {
        if ("$(Read-Host "Confirmas? (s/n)")" -notmatch '^[sSyY]') { Write-Host "Cancelado." -ForegroundColor Yellow; exit 1 }
        Write-Host ""
    }
    return $amb
}

# DEV: nombre e icono propios, y cache de CMake limpia al cambiar de variante
function Initialize-Staging($amb) {
    if (-not $amb.EsDev) { return }
    $res = "android\app\src\staging\res"
    New-Item -ItemType Directory -Force -Path $res | Out-Null
    Copy-Item -Path "dev-res\*" -Destination $res -Recurse -Force
    if (Test-Path "android\app\.cxx") { Remove-Item -Recurse -Force "android\app\.cxx" }
}

# Carga las variables del ambiente y borra lo compilado antes: ni Gradle ni Metro
# detectan un cambio de variables, y podrian reusar el JS con la otra base
function Start-BuildEnv($amb) {
    $previo = @{ NODE_ENV = $env:NODE_ENV }
    foreach ($v in Get-ChildItem Env: | Where-Object { $_.Name -like 'EXPO_PUBLIC_*' }) { $previo[$v.Name] = $v.Value }
    foreach ($k in @($previo.Keys)) { if ($k -ne 'NODE_ENV') { Remove-Item "Env:$k" } }
    foreach ($k in $amb.Vars.Keys) { Set-Item "Env:$k" $amb.Vars[$k] }
    $env:NODE_ENV = 'production'

    foreach ($tipo in 'assets', 'res') {
        $dir = "android\app\build\generated\$tipo\createBundle$($amb.Variant)JsAndAssets"
        if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
    }
    $metro = Join-Path $env:TEMP "metro-cache"
    if (Test-Path $metro) { Remove-Item -Recurse -Force $metro -ErrorAction SilentlyContinue }
    return $previo
}

# Deja la terminal como estaba: si no, el proximo "expo start" heredaria estas variables
function Stop-BuildEnv($previo) {
    foreach ($v in Get-ChildItem Env: | Where-Object { $_.Name -like 'EXPO_PUBLIC_*' }) { Remove-Item "Env:$($v.Name)" }
    foreach ($k in $previo.Keys) { if ($k -ne 'NODE_ENV') { Set-Item "Env:$k" $previo[$k] } }
    $env:NODE_ENV = $previo['NODE_ENV']
}

# Revisa dentro del APK/AAB que haya quedado la base elegida y no la otra
function Test-BuildDatabase($archivo, $amb) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path $archivo).Path)
    try {
        $entry = $zip.Entries | Where-Object { $_.Name -eq 'index.android.bundle' } | Select-Object -First 1
        $texto = ""
        if ($entry) {
            $ms = New-Object System.IO.MemoryStream
            $stream = $entry.Open()
            $stream.CopyTo($ms)
            $stream.Dispose()
            $texto = [System.Text.Encoding]::GetEncoding(28591).GetString($ms.ToArray())
        }
    } finally { $zip.Dispose() }

    $ok = $texto.Contains(([uri]$amb.Url).Host) -and -not $texto.Contains(([uri]$amb.OtraUrl).Host)
    if ($ok) {
        Write-Host "Verificado: el archivo usa la base de $($amb.Nombre)." -ForegroundColor Green
    } else {
        Write-Host "`nERROR: el archivo NO quedo con la base de $($amb.Nombre). No lo uses ni lo subas." -ForegroundColor Red
    }
    return $ok
}
