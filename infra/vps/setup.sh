#!/usr/bin/env bash
# First-time setup of a fresh Ubuntu 24.04 or 26.04 server. Safe to run again.
#
#   scp infra/vps/setup.sh root@SERVER:
#   ssh root@SERVER 'bash setup.sh "ssh-ed25519 AAAA... you@laptop"'
#
# Keep that root session open until `ssh deploy@SERVER` works from a second window:
# password and root sign-in are switched off at the end.
set -euo pipefail

key="${1:?Pass your SSH public key as the first argument}"
[ "$(id -u)" = 0 ] || { echo "Run as root" >&2; exit 1; }
ssh-keygen -l -f /dev/stdin <<<"$key" > /dev/null || { echo "Not a valid public key" >&2; exit 1; }
. /etc/os-release
[ "$ID" = ubuntu ] || { echo "Ubuntu only" >&2; exit 1; }

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -y upgrade
apt-get -y install ca-certificates curl ufw fail2ban unattended-upgrades

# Docker from its own repository.
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Deploy user. Being in the docker group is equal to root, so its keys matter.
id deploy > /dev/null 2>&1 || adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys
grep -qxF "$key" /home/deploy/.ssh/authorized_keys || echo "$key" >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys
install -d -o deploy -g deploy /opt/almafarms
echo 'deploy ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/90-deploy
chmod 440 /etc/sudoers.d/90-deploy
visudo -cf /etc/sudoers.d/90-deploy

# Firewall. Docker opens ports past ufw, so compose.yaml publishes only Caddy's 80 and 443.
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# Security updates every day, with a reboot at 03:30 when one needs it.
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
CONF
cat > /etc/apt/apt.conf.d/52almafarms <<'CONF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "03:30";
CONF
systemctl enable --now unattended-upgrades fail2ban

# Key-only SSH, last, after the deploy key is in place. 00- wins over cloud-init's file.
cat > /etc/ssh/sshd_config.d/00-almafarms.conf <<'CONF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
CONF
sshd -t
systemctl reload ssh

echo "Done. Now check from another window: ssh deploy@$(hostname -I | cut -d' ' -f1)"
