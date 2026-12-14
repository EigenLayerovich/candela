/* Baizak Charts desktop app — the Mac update script. The app isn't signed with an Apple Developer ID, so
 * macOS's own updater won't replace it; instead, once the app has quit, this script copies the new version
 * (from the downloaded .dmg) over the old one and opens it again. If anything fails, the old version stays.
 * Plain Node, so it can be tested on its own. */
'use strict';

const q = (x) => `'${String(x).replace(/'/g, `'\\''`)}'`; // a shell word, whatever is in it

// pid: the app to wait for; dmg: the new version; app: …/Baizak Charts.app to replace; log: update.log;
// relaunch: open it again afterwards (hidden: in the tray / menu bar only)
function script({ pid, dmg, app, log, version, relaunch = true, hidden = false }) {
  const reopen = relaunch ? `open ${hidden ? '-g -j ' : ''}"$APP"${hidden ? ' --args --hidden' : ''}` : ':';
  return `#!/bin/bash
# Baizak Charts update (written by the app): wait for it to quit, then copy the new version over the old one
PID=${Number(pid) || 0}; DMG=${q(dmg)}; APP=${q(app)}; LOG=${q(log)}
say() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) mac update: $*" >> "$LOG"; }
for i in $(seq 1 600); do kill -0 $PID 2>/dev/null || break; sleep 0.2; done
MNT=$(mktemp -d /tmp/baizak-update.XXXXXX)
if ! hdiutil attach -nobrowse -readonly -noautoopen -mountpoint "$MNT" "$DMG" >> "$LOG" 2>&1; then say "could not open $DMG"; ${reopen}; exit 1; fi
SRC=$(find "$MNT" -maxdepth 1 -name '*.app' -print -quit)
if [ -n "$SRC" ] && rm -rf "$APP.new" && ditto "$SRC" "$APP.new"; then
  xattr -dr com.apple.quarantine "$APP.new" 2>/dev/null
  if rm -rf "$APP.old" && mv "$APP" "$APP.old" && mv "$APP.new" "$APP"; then rm -rf "$APP.old"; say "installed ${String(version).replace(/[^\d.]/g, '')}"
  else [ -d "$APP" ] || mv "$APP.old" "$APP"; rm -rf "$APP.new"; say "could not replace $APP"; fi
else rm -rf "$APP.new"; say "could not copy the new version"; fi
hdiutil detach "$MNT" -quiet || hdiutil detach "$MNT" -force -quiet
rm -f "$DMG"; rmdir "$MNT" 2>/dev/null
${reopen}
`;
}

module.exports = { script };
