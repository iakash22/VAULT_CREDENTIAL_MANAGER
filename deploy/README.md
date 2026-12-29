# Deploy behind a Cloudflare Tunnel

For a server that already runs other apps. For a server of its own, with Let's Encrypt, see [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md).

```
visitor -> Cloudflare Tunnel -> nginx on the edge server -> Tailscale -> Vault on the app server (port 4402)
```

Vault has its own containers, network and database, so deploying it never touches the other apps. HTTPS ends at Cloudflare. The API and the database have no port of their own.

| On the app server | What it is |
|---|---|
| `/srv/apps/vault/app` | This repository |
| `/srv/apps/vault/.env.production` | Domain and random passwords. Made on the first run, never overwritten. **Keep a copy somewhere safe** |
| `/srv/apps/vault/backups` | The database before each update. The newest 14 are kept |

## First setup

You need Docker with Compose 2.20 or newer. Replace `vault.example.com` and `100.x.y.z` (the app server's address, from `tailscale ip -4`).

1. **App server: start Vault.**

   ```bash
   sudo mkdir -p /srv/apps/vault && sudo chown "$(id -un):" /srv/apps/vault
   git clone <repository-url> /srv/apps/vault/app
   cd /srv/apps/vault/app
   VAULT_DOMAIN=vault.example.com bash deploy/publish.sh
   ```

2. **Edge server: nginx.** Copy `deploy/nginx-edge.conf.template` there, then:

   ```bash
   sed -e 's/__VAULT_DOMAIN__/vault.example.com/' -e 's/__APP_SERVER_IP__/100.x.y.z/' nginx-edge.conf.template | sudo tee /etc/nginx/sites-available/vault
   sudo ln -s /etc/nginx/sites-available/vault /etc/nginx/sites-enabled/vault
   sudo nginx -t && sudo systemctl reload nginx
   ```

3. **Edge server: tunnel.** In `/etc/cloudflared/config.yml`, add this above the last rule (`http_status:404`). Edit by hand, because other hostnames use the same file.

   ```yaml
     - hostname: vault.example.com
       service: http://127.0.0.1:80
   ```

   ```bash
   sudo cloudflared tunnel --config /etc/cloudflared/config.yml ingress validate
   sudo systemctl restart cloudflared
   cloudflared tunnel route dns <tunnel-name> vault.example.com
   ```

4. **Create your vault straight away** at `https://vault.example.com/create`. The first person to sign up becomes the owner, and then sign-up closes.

## Update

```bash
cd /srv/apps/vault/app && git pull && bash deploy/publish.sh
```

The old version stays up while the new one builds. The database is backed up first, and if that fails nothing is changed.

## Restore a backup

This replaces everything in the vault. Secrets open with the master password you had when the backup was made.

```bash
cd /srv/apps/vault/app
docker compose -f deploy/docker-compose.yml --env-file ../.env.production stop api
docker exec -i vault-postgres pg_restore -U vault -d vault --clean --if-exists --single-transaction < ../backups/<file>.dump
docker compose -f deploy/docker-compose.yml --env-file ../.env.production start api
```

Backups sit on the same disk as the vault. Copy them to another machine too.

## Deploying from GitHub

A push can run `publish.sh` through a self-hosted runner. **Don't add one while this repository is public:** anyone can open a pull request, and a runner may then execute their code on the server. Make the repository private first.

## When something is wrong

| What you see | What to check |
|---|---|
| `publish.sh` says a setting is empty | `/srv/apps/vault/.env.production` |
| 502 | On the app server: `docker logs vault-web` and `docker logs vault-api`. After a reboot Tailscale may start after Docker: `docker start vault-web` |
| Cloudflare 404, or no such host | Step 3 |
| "This vault already has an owner" on your first visit | Someone signed up before you. Don't use that vault. Start again with an empty database |
