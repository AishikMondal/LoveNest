# Share across networks

Run one copy of the site, API, database and WebSocket process on a persistent Linux VM. The same HTTPS URL works in Electron and the phone browser. This guide targets an Ubuntu VM on Azure or another provider. No resources are provisioned by these files.

1. Check [Azure for Students](https://azure.microsoft.com/en-in/free/students/) eligibility, remaining credit, expiry and available regions. Use the provider cost estimate for the VM, public IP, disk and backups. Set a budget alert. Credits do not guarantee permanent free hosting.
2. Use a small VM with a persistent OS disk. Point a DNS name you control at its public IP. Allow TCP 80 and 443, and restrict SSH to your administrative IP. Keep port 4310 private. Use SSH keys. Install Node 24 LTS, npm and Caddy with systemd. Confirm /usr/bin/node is the intended binary or adjust ExecStart in the supplied unit.
3. On the development machine run `npm ci` and `npm run build`. Transfer only server/, dist/, deploy/, package.json and package-lock.json to /opt/lovenest. Copy the contents of dist/ as a folder. No node_modules or local database is required. A new host starts empty. To migrate an existing space, stop both instances, transfer the entire data directory securely, and plan for new browser sessions. Cookies are host-specific. For a first deployment create the space on the hosted URL instead.
4. On a fresh VM run the following from /opt/lovenest.

```sh
sudo useradd --system --home-dir /opt/lovenest --shell /usr/sbin/nologin lovenest
sudo install -d -o lovenest -g lovenest -m 700 /opt/lovenest/data
sudo npm ci --omit=dev --include=optional --ignore-scripts
sudo install -m 600 /dev/null /etc/lovenest.env
sudoedit /etc/lovenest.env
```

Set these values, using your own bare HTTPS URL and a random private creation key of at least 20 characters generated in a password manager. Share a partner invite, never the creation key.

```dotenv
PUBLIC_ORIGIN=https://nest.example.com
CREATE_KEY=REPLACE_WITH_A_RANDOM_SECRET
PORT=4310
BIND=127.0.0.1
```

5. Install the service. Merge the site block from deploy/Caddyfile into /etc/caddy/Caddyfile with your real hostname. Do not overwrite other sites. Caddy terminates TLS and proxies both HTTP and WebSocket upgrades.

```sh
sudo install -m 644 deploy/lovenest.service /etc/systemd/system/lovenest.service
sudo systemctl daemon-reload
sudo systemctl enable --now lovenest
sudoedit /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
sudo systemctl status lovenest
```

6. Visit https://YOUR-HOST/api/health and verify ok and locked are both true. Open the HTTPS site in desktop and phone browsers. Create a space on the hosted origin, pair the second person, and verify a note arrives without a reload. Set Electron's server from the tray. If you already created a profile in the browser, use Link device. A WebSocket connection should return HTTP 101 at /live.
7. Back up /opt/lovenest/data to encrypted storage and test restoration before relying on it. Stop the service before filesystem copies, then restart it. For updates preserve data/ and /etc/lovenest.env. Stop the service, replace application files, install production dependencies and start it again. Keep the last working build for rollback.

If the host shows 502, inspect `sudo journalctl -u lovenest -n 50`. An origin error usually means PUBLIC_ORIGIN differs from the browser's scheme, hostname or port. The website has to run at the root of its own origin. Do not expose the local demo service.
