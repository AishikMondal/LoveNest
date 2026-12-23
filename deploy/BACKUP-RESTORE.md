# LoveNest backup, restore, and rollback — Arduino UNO Q

Board SSH: `ssh arduino@192.168.1.3` (LAN) or `ssh arduino@100.117.192.79` /
`arduino@aishikboard.tail88fdac.ts.net` (Tailscale). Sudo prompts for the
arduino password **in your terminal only** — never paste it into chat.

## What lives where

| What | Path |
|---|---|
| App | `/home/arduino/lovenest` (server/, dist/, node_modules/, deploy/) |
| Database (SQLite + WAL) | `/home/arduino/lovenest/data` — **this is the backup unit** |
| Secrets (CREATE_KEY, PUBLIC_ORIGIN) | `/home/arduino/lovenest/lovenest.env` (mode 600) |
| Service | `lovenest.service` (systemd; auto-restart, boot start) |
| Public access | Tailscale Funnel proxying `127.0.0.1:4310` |

## Backup (service down ~2 seconds)

On the board, interactive sudo session:

```sh
sudo sh /home/arduino/lovenest/deploy/backup-lovenest.sh
```

Writes `/home/arduino/backups/lovenest-<date>.tar.gz` (mode 600; contains
`lovenest/data` + `lovenest/lovenest.env`). Copy it off the board:

```powershell
scp arduino@192.168.1.3:"/home/arduino/backups/lovenest-*.tar.gz" .
```

The archive contains the CREATE_KEY secret — keep copies private, never commit
them to any repository.

## Restore

```sh
sudo systemctl stop lovenest
sudo -u arduino mv /home/arduino/lovenest/data /home/arduino/lovenest/data.broken
sudo -u arduino tar -xzf /path/to/lovenest-<date>.tar.gz -C /home/arduino
sudo systemctl start lovenest
curl -sf http://127.0.0.1:4310/api/health   # expect {"ok":true,"locked":true}
```

To restore only the database without touching the current env file, extract
with a path filter: `tar -xzf <archive> -C /home/arduino lovenest/data`.

## Rollback public access (make the app private again)

On the board (no sudo needed — operator rights):

```sh
tailscale funnel --https=443 off    # stop the public proxy (command Funnel printed)
tailscale funnel reset              # full reset of funnel state, if needed
tailscale funnel status             # must say "No serve config"
```

Re-enable later: `tailscale funnel --bg 4310`.

## Service management

```sh
systemctl status lovenest           # active? since when?
sudo systemctl restart lovenest
journalctl -u lovenest -f           # live logs
tailscale funnel status             # public endpoint state
```

## Rotation

- **CREATE_KEY**: generate a new one on the board
  (`node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`),
  edit `lovenest.env`, `sudo systemctl restart lovenest`. Existing spaces keep
  working; only new space creation needs the new key.
- **Board SSH password**: rotate with `passwd` (the setup password was shared
  during deployment — treat it as exposed).