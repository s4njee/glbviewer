#!/bin/sh
# Rebuild the desktop-safe Basis transcoder from upstream Basis Universal v1_50_0_2.
set -eu

if [ "$#" -ne 1 ]; then
  printf 'Usage: sh scripts/rebuild-basis.sh /path/to/basis_universal-1_50_0_2\n' >&2
  exit 2
fi

basis_src=$(cd "$1" && pwd)
repo=$(cd "$(dirname "$0")/.." && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

emcc -O3 -DNDEBUG -c "$basis_src/zstd/zstddeclib.c" -o "$out/zstd.o"
em++ -std=c++17 -O3 -fno-strict-aliasing -DNDEBUG \
  -DBASISD_SUPPORT_UASTC_HDR=1 -DBASISD_SUPPORT_UASTC=1 -DBASISD_SUPPORT_BC7=1 \
  -DBASISD_SUPPORT_ATC=0 -DBASISD_SUPPORT_ASTC_HIGHER_OPAQUE_QUALITY=0 -DBASISD_SUPPORT_PVRTC2=0 \
  -DBASISD_SUPPORT_FXT1=0 -DBASISD_SUPPORT_ETC2_EAC_RG11=0 -DBASISU_SUPPORT_ENCODING=0 \
  -DBASISD_ENABLE_DEBUG_FLAGS=1 -DBASISD_SUPPORT_KTX2=1 -DBASISD_SUPPORT_KTX2_ZSTD=1 \
  -I "$basis_src/transcoder" "$basis_src/transcoder/basisu_transcoder.cpp" \
  "$basis_src/webgl/transcoder/basis_wrappers.cpp" "$out/zstd.o" \
  --bind -sALLOW_MEMORY_GROWTH=1 -sASSERTIONS=0 -sMALLOC=emmalloc -sMODULARIZE=1 -sEXPORT_NAME=BASIS \
  -sDYNAMIC_EXECUTION=0 -sEXPORTED_RUNTIME_METHODS=HEAP8 \
  -sINCOMING_MODULE_JS_API=onRuntimeInitialized,wasmBinary,print,printErr \
  -o "$out/basis_transcoder.js"
cp "$out/basis_transcoder.js" "$out/basis_transcoder.wasm" "$repo/vendor/basis/"
