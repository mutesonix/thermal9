# Compress new/updated GLB models for the web (meshopt geometry + WebP textures).
# Usage (from D:\THERMAL):   powershell -File scripts\compress-models.ps1 path\to\model.glb [-TextureSize 1024]
# The original is kept in D:\THERMAL\models_original, the compressed file goes to public\models\src.
# Node structure is left alone (no join/flatten/instance) because glbWorld.ts picks props by node.
param(
  [Parameter(Mandatory = $true)][string]$Model,
  [int]$TextureSize = 1024
)
$root = Split-Path -Parent $PSScriptRoot
$name = Split-Path -Leaf $Model
$backup = Join-Path $root 'models_original'
New-Item -ItemType Directory -Force $backup | Out-Null
Copy-Item $Model (Join-Path $backup $name) -Force
$out = Join-Path $root "public\models\src\$name"
Push-Location $root
bun --bun x gltf-transform optimize (Join-Path $backup $name) $out `
  --compress meshopt --texture-compress webp --texture-size $TextureSize `
  --join false --flatten false --instance false --simplify false --palette false
Pop-Location
"{0}: {1:N2} MB -> {2:N2} MB" -f $name, ((Get-Item (Join-Path $backup $name)).Length / 1MB), ((Get-Item $out).Length / 1MB)
