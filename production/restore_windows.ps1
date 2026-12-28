# Restore to a new file. Run under the Windows account that protected the recovery key.
param(
    [Parameter(Mandatory)][string]$Archive,
    [Parameter(Mandatory)][string]$OutputFile
)
$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'ZjyCloudBackup'
if (-not (Get-Command openssl -ErrorAction SilentlyContinue)) {
    $env:Path = "$env:ProgramFiles\Git\usr\bin;$env:Path"
}
$protected = Get-Content -LiteralPath (Join-Path $folder 'recovery.dpapi') -Raw
$secret = ConvertTo-SecureString -String $protected.Trim()
try {
    [System.Net.NetworkCredential]::new('', $secret).Password |
        python -I -B "$PSScriptRoot\backup_db.py" restore --archive $Archive --output $OutputFile --key "$folder\recovery.pem" --passphrase-stdin
    if ($LASTEXITCODE -ne 0) { throw 'Recovery failed' }
} finally {
    $secret.Dispose()
}
