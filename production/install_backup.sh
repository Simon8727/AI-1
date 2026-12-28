#!/bin/bash
# Install as root with the reviewed Python tool and the PUBLIC certificate.
set -euo pipefail
umask 077
tool=$1
cert=$2
test -s /var/lib/zjyc-account/users.sqlite3
test "$(stat -f -c %T /run)" = tmpfs
openssl x509 -in "$cert" -checkend 86400 -noout
openssl version | grep -E '^OpenSSL 3\.'
if test -f /etc/zjyc-backup/public.pem; then
    cmp /etc/zjyc-backup/public.pem "$cert"
fi
install -d -m700 /etc/zjyc-backup /var/backups/zjyc-account
install -m600 "$cert" /etc/zjyc-backup/public.pem
install -m600 "$tool" /etc/zjyc-backup/backup_db.py
cd /etc/systemd/system
cat >zjyc-db-backup.service <<'UNIT'
[Unit]
Description=Encrypted ZJYC SQLite snapshot
After=local-fs.target

[Service]
Type=oneshot
UMask=0077
RuntimeDirectory=zjyc-db-backup
RuntimeDirectoryMode=0700
Environment=TMPDIR=/run/zjyc-db-backup
ExecStart=/usr/bin/python3 -I -B /etc/zjyc-backup/backup_db.py backup --db /var/lib/zjyc-account/users.sqlite3 --directory /var/backups/zjyc-account --cert /etc/zjyc-backup/public.pem --keep 14
ProtectSystem=strict
ReadWritePaths=/var/backups/zjyc-account
ProtectHome=yes
PrivateNetwork=yes
PrivateDevices=yes
NoNewPrivileges=yes
CapabilityBoundingSet=CAP_DAC_READ_SEARCH
RestrictAddressFamilies=AF_UNIX
ProtectKernelTunables=yes
ProtectControlGroups=yes
TimeoutStartSec=10min
UNIT
cat >zjyc-db-backup.timer <<'UNIT'
[Unit]
Description=Daily encrypted ZJYC database backup
[Timer]
OnCalendar=*-*-* 03:15:00 Asia/Shanghai
AccuracySec=1s
Persistent=true
[Install]
WantedBy=timers.target
UNIT
chmod 644 zjyc-db-backup.service zjyc-db-backup.timer
systemctl daemon-reload
systemctl start zjyc-db-backup.service || { journalctl -u zjyc-db-backup.service -n 12 --no-pager; exit 1; }
cd /var/backups/zjyc-account
archive=$(ls -1t zjyc-v1-*.cms | head -1)
sum=$(sha256sum "$archive" | cut -d' ' -f1)
[[ "$archive" == *-"$sum".cms ]]
openssl cms -cmsout -inform DER -in "$archive" -print | grep -i 'aes-256-gcm' > /dev/null
stat -c 'CMS_OK %s bytes %a %U %n' "$archive"
systemctl enable --now zjyc-db-backup.timer
systemctl is-enabled zjyc-db-backup.timer
systemctl is-active zjyc-db-backup.timer
systemctl show zjyc-db-backup.timer -p NextElapseUSecRealtime -p TimersCalendar
