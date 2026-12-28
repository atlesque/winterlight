#!/bin/bash
# Runs on the Raspberry Pi: puts the song page in the folder of the Falcon Player's web server, so it shows at
# http://fpp.local/winterlight/. tools/pi/install.mjs uploads this script and the page and starts it.
#
# An upgrade of the Pi's system empties that folder but keeps /home. So the page also stays in /home/fpp/media, and a
# small hook that the Falcon Player calls when the Pi starts runs this script again if the page is gone.
set -euo pipefail
media=/home/fpp/media
www=/opt/fpp/www
exec > "$media/logs/winterlight-page.log" 2>&1

page=$media/winterlight/winterlight.tgz
if [ -f "$media/upload/winterlight.tgz" ]; then
  mkdir -p "$media/winterlight"
  mv "$media/upload/winterlight.tgz" "$page"
fi

new=$(mktemp -d)
trap 'rm -rf "$new"' EXIT
tar -xzf "$page" -C "$new" --no-same-owner
test -f "$new/winterlight/index.html"
chmod -R a+rX "$new/winterlight"
sudo rm -rf "$www/winterlight"
sudo mv "$new/winterlight" "$www/winterlight"

# So the Falcon Player's own updates, which use git, don't see the page as a change.
exclude=/opt/fpp/.git/info/exclude
if [ -f "$exclude" ] && ! grep -qx '/www/winterlight/' "$exclude"; then
  echo '/www/winterlight/' | sudo tee -a "$exclude" > /dev/null
fi

hook=$media/scripts/UserCallbackHook.sh
if [ -f "$hook" ] && ! grep -q winterlight-page.sh "$hook"; then
  echo "There is another $hook, so the page won't come back by itself after a system upgrade"
else
  cat > "$new/hook" << 'HOOK'
#!/bin/bash
# The Falcon Player calls this when the Pi starts, among other moments. Written by winterlight-page.sh: it puts the
# Winterlight song page back when an upgrade of the system has removed it.
if [ "${1:-}" = boot ] && [ ! -f /opt/fpp/www/winterlight/index.html ]; then
  timeout 30 /bin/bash /home/fpp/media/scripts/winterlight-page.sh
fi
exit 0
HOOK
  chmod 755 "$new/hook"
  sudo mv "$new/hook" "$hook"
fi
echo 'Song page installed'
