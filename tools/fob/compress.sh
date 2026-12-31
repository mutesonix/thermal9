#!/bin/sh
# compress.sh <build dir>: meshopt + WebP into public/models/src/fob (keeps the variant nodes)
cd "$(dirname "$0")/../.." || exit 1
mkdir -p public/models/src/fob
for f in "$1"/*.glb; do
  node_modules/.bin/gltf-transform optimize "$f" "public/models/src/fob/$(basename "$f")" --compress meshopt \
    --texture-compress webp --texture-size 2048 --join false --flatten false --instance false --simplify false --palette false
done
