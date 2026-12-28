#!/bin/bash
# Run as root with a verified copy of oss_upload.py. Never install recovery keys here.
set -euo pipefail
umask 077
tool=$1
bucket=$2
[[ "$bucket" =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]]
test -s /run/zjyc-sms/role.json
test -d /var/backups/zjyc-account
systemctl is-active --quiet zjyc-db-backup.timer
systemctl is-active --quiet zjyc-sms-refresh.timer
install -m600 "$tool" /etc/zjyc-backup/oss_upload.py
cd /etc/systemd/system
cat >zjyc-oss-upload.service <<UNIT
[Unit]
Description=Upload encrypted account snapshot to Beijing OSS
Wants=network-online.target zjyc-sms-refresh.timer
After=network-online.target zjyc-sms-refresh.service zjyc-db-backup.service
StartLimitIntervalSec=3600
StartLimitBurst=4

[Service]
Type=oneshot
UMask=0077
ExecStart=/usr/bin/python3 -I -B /etc/zjyc-backup/oss_upload.py --bucket $bucket --region cn-beijing
NoNewPrivileges=true
CapabilityBoundingSet=
ProtectSystem=strict
ReadWritePaths=/var/backups/zjyc-account
InaccessiblePaths=/var/lib/zjyc-account /etc/zjyc-mail
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
TimeoutStartSec=3min
Restart=on-failure
RestartSec=5min
UNIT
chmod 644 zjyc-oss-upload.service
systemctl daemon-reload
systemctl reset-failed zjyc-oss-upload.service || true
if ! systemctl start zjyc-oss-upload.service; then
    systemctl stop zjyc-oss-upload.service
    journalctl -u zjyc-oss-upload.service -n 10 --no-pager
    exit 1
fi
# Hook only after a successful real upload. A failed network transfer does not
# affect the local backup result or its daily schedule.
install -d -m755 zjyc-db-backup.service.d
printf '[Unit]\nOnSuccess=zjyc-oss-upload.service\n' >zjyc-db-backup.service.d/oss.conf
chmod 644 zjyc-db-backup.service.d/oss.conf
systemctl daemon-reload
systemctl show zjyc-db-backup.service -p OnSuccess
systemctl show zjyc-oss-upload.service -p Result -p ExecMainStatus
cat /var/backups/zjyc-account/.oss-uploaded
echo
systemctl show zjyc-db-backup.timer -p NextElapseUSecRealtime
