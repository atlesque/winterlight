#!/bin/bash
# Runs on the Raspberry Pi (tools/pi/install.mjs uploads and starts it): unpacks the song page into the folder of the
# Falcon Player's web server, so it shows at http://fpp.local/winterlight/. It touches nothing else.
set -euo pipefail
page=/home/fpp/media/upload/winterlight.tgz
www=/opt/fpp/www
new=$(mktemp -d)
trap 'rm -rf "$new"' EXIT

tar -xzf "$page" -C "$new"
test -f "$new/winterlight/index.html"
chmod -R a+rX "$new/winterlight"
sudo rm -rf "$www/winterlight"
sudo mv "$new/winterlight" "$www/winterlight"
rm -f "$page"
# So the Falcon Player's own updates, which use git, don't see it as a change.
exclude=/opt/fpp/.git/info/exclude
if [ -f "$exclude" ] && ! grep -qx '/www/winterlight/' "$exclude"; then
  echo '/www/winterlight/' | sudo tee -a "$exclude" > /dev/null
fi
echo 'Song page installed'
