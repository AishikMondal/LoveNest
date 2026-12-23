#!/bin/sh
# LoveNest backup: stop service, archive data + env, verify archive, restart.
# Run on the board in an interactive sudo session:
#   sudo sh /home/arduino/lovenest/deploy/backup-lovenest.sh [destination-dir]
# The archive contains lovenest.env (SECRET CREATE_KEY) - destination stays
# private; default /home/arduino/backups on the 17 GB data partition, mode 700.
set -e
DEST="${1:-/home/arduino/backups}"
STAMP=$(date +%F-%H%M%S)
ARCH="$DEST/lovenest-$STAMP.tar.gz"
mkdir -p "$DEST"
chmod 700 "$DEST"
systemctl stop lovenest
tar -czf "$ARCH" -C /home/arduino lovenest/data lovenest/lovenest.env
chown arduino:arduino "$ARCH"
chmod 600 "$ARCH"
tar -tzf "$ARCH" >/dev/null
echo "ARCHIVE_OK $ARCH"
ls -la "$ARCH"
systemctl start lovenest
sleep 2
curl -sf http://127.0.0.1:4310/api/health && echo " SERVICE_OK"