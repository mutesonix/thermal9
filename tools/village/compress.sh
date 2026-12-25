#!/bin/sh
# compress.sh <build dir>: meshopt + WebP into public/models/src/village, or districts for the sets of districts.py
# (keeps the prop nodes)
cd "$(dirname "$0")/../.." || exit 1
for f in "$1"/*.glb; do
  case "$(basename "$f" .glb)" in
    modules|roofs|vehicles|market|industrial|harbor|hospital|downtown|hive|river) dir=districts ;;
    *) dir=village ;;
  esac
  [ "$(basename "$f" .glb)" = signs ] && dir=districts # from signs.py
  mkdir -p "public/models/src/$dir"
  node_modules/.bin/gltf-transform optimize "$f" "public/models/src/$dir/$(basename "$f")" --compress meshopt \
    --texture-compress webp --texture-size 2048 --join false --flatten false --instance false --simplify false --palette false
done