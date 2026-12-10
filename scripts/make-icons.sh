#!/bin/sh
# Regenera los iconos de la app desde scripts/icon.html (necesita Google Chrome).
# Chrome no hace ventanas de menos de ~500 px: se renderiza a 512 y se reduce.
cd "$(dirname "$0")/.." || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=512,512 --virtual-time-budget=3000 --screenshot="$PWD/icon-512.png" "file://$PWD/scripts/icon.html" >/dev/null 2>&1
sips -z 192 192 icon-512.png --out icon-192.png >/dev/null
sips -z 180 180 icon-512.png --out apple-touch-icon.png >/dev/null
