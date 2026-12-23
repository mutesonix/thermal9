#!/bin/sh
# compress.sh <build dir>: meshopt + WebP into public/models/src/infected (keeps nodes, extras and _PIECE)
cd "$(dirname "$0")/../.." || exit 1
mkdir -p public/models/src/infected
for f in "$1"/*.glb; do
  node_modules/.bin/gltf-transform optimize "$f" "public/models/src/infected/$(basename "$f")" --compress meshopt \
    --texture-compress webp --texture-size 2048 --join false --flatten false --instance false --simplify false --palette false
done
