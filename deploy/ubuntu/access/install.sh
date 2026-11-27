#!/bin/bash
set -euo pipefail
umask 022

[[ $(id -u) == 0 ]]
bundle=$(cd "$(dirname "$0")" && pwd -P)
account=snark-deploy
home_dir=/var/lib/snark-deploy
settings=/etc/snark-deploy
template=$settings/template
current=$(readlink -f /srv/snark/current)
[[ $(dirname "$current") == /srv/snark/releases && -d "$current" ]]

read -r key_type key_data _ < "$bundle/deploy.pub"
[[ "$key_type" == ssh-ed25519 && "$key_data" =~ ^[a-zA-Z0-9+/=]+$ ]]
ssh-keygen -l -f "$bundle/deploy.pub" >/dev/null
openssl x509 -in "$bundle/backup-recipient.crt" -noout -checkend 86400 >/dev/null

if ! getent passwd "$account" >/dev/null; then
  useradd --system --user-group --home-dir "$home_dir" --shell /bin/sh "$account"
fi
[[ "$(getent passwd "$account" | cut -d: -f6-7)" == "$home_dir:/bin/sh" ]]
[[ "$(id -Gn "$account")" == "$account" ]]
[[ "$(passwd -S "$account" | awk '{print $2}')" == L ]]

install -d -m 0755 -o root -g root "$home_dir" "$home_dir/.ssh" "$settings" "$template"
install -d -m 0755 -o root -g root /usr/local/libexec /usr/local/sbin "$template/deploy" "$template/deploy/ubuntu"
install -m 0755 -o root -g root "$bundle/dispatch.sh" /usr/local/libexec/snark-deploy-dispatch
install -m 0755 -o root -g root "$bundle/gateway.py" /usr/local/sbin/snark-deploy-gateway
install -m 0644 -o root -g root "$bundle/backup-recipient.crt" "$settings/backup-recipient.crt"

for file in Dockerfile .dockerignore .npmrc compose.ubuntu.yml compose.ubuntu.ip.yml; do
  install -m 0644 -o root -g root "$current/$file" "$template/$file"
done
for file in Caddyfile Caddyfile.ip s3-init.sh; do
  install -m 0644 -o root -g root "$current/deploy/ubuntu/$file" "$template/deploy/ubuntu/$file"
done
install -m 0755 -o root -g root "$current/deploy/ubuntu/postgres-init.sh" "$template/deploy/ubuntu/postgres-init.sh"

rule=$(mktemp)
trap 'rm -f "$rule"' EXIT
printf '%s\n' 'snark-deploy ALL=(root) NOPASSWD: /usr/local/sbin/snark-deploy-gateway ""' > "$rule"
chmod 0440 "$rule"
/usr/sbin/visudo -c -f "$rule"
install -m 0440 -o root -g root "$rule" /etc/sudoers.d/90-snark-deploy
/usr/sbin/visudo -c >/dev/null
printf 'restrict,command="/usr/local/libexec/snark-deploy-dispatch" %s %s SNARK-release\n' "$key_type" "$key_data" > "$rule"
install -m 0644 -o root -g root "$rule" "$home_dir/.ssh/authorized_keys"
printf '%s\n' 'SNARK deployment account installed'
