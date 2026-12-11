# Free self-hosting: Oracle Cloud Always Free VM

One small virtual machine runs the whole app (API + website) in Docker, with automatic HTTPS from Caddy.
Cost: 0 USD while you stay inside Oracle's Always Free limits. Oracle reportedly cut the Ampere A1 allowance to
2 OCPU / 12 GB in June 2026; this app needs about 4 GB. Check the current limits in the Oracle console before you start.

## 1. Create the VM
1. Sign up at cloud.oracle.com (a card is needed for identity checks). Pick your home region carefully: it cannot be changed.
2. Compute > Instances > Create instance. Image: Ubuntu 24.04 (aarch64). Shape: VM.Standard.A1.Flex with 2 OCPU and
   12 GB RAM (or whatever the Always Free label allows). Download the SSH key. If you get "out of capacity", retry later
   or try another availability domain.
3. In the instance's subnet > Security List, add ingress rules for TCP 80 and 443 from 0.0.0.0/0.
4. Note the public IP.

## 2. Free domain name (needed for HTTPS)
Make a free sub-domain at duckdns.org, point it at the VM's public IP. Example: `pathshala.duckdns.org`.

## 3. Prepare the VM
```bash
ssh ubuntu@<public-ip>
curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker $USER   # log out and in again
# Ubuntu images on Oracle ship with firewall rules that block web traffic; open 80 and 443:
sudo iptables -I INPUT 6 -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -p tcp --dport 443 -j ACCEPT
sudo apt-get install -y iptables-persistent && sudo netfilter-persistent save
git clone https://github.com/aroyy007/Pathshala-SSC-HSC-learning-workspace.git pathshala && cd pathshala
git checkout feat/studio-exam-mode-railway-deploy      # or main once merged
```

## 4. Configure
```bash
cp .env.prod.example .env.prod && nano .env.prod       # GEMINI_API_KEY and PUBLIC_HOSTS=<your domain>
echo "DOMAIN=pathshala.duckdns.org" > .env             # same domain; read by docker compose / Caddy
mkdir -p seed data
```

## 5. Load the books and study material
On your Mac, build the seed and copy it up:
```bash
python backend/scripts/export_seed.py seed.tar.gz
scp seed.tar.gz ubuntu@<public-ip>:~/pathshala/
```
On the VM:
```bash
tar xzf seed.tar.gz -C seed
```

## 6. Start
```bash
docker compose up -d --build        # first build takes 15 to 30 minutes (model download)
docker compose logs -f app          # look for: seed: 4 book index(es) copied
curl https://<your-domain>/health/ready
```

## Updating
- New code: `git pull && docker compose up -d --build`.
- New study material: run `make_studio.py` on your Mac, export a new seed, `scp`, extract into `seed/`, `docker compose restart app`.

## Backups
Chat history is deleted after 24 hours anyway. The things worth keeping are `data/app.sqlite3` and `data/studio_audio/`;
copy them off the VM now and then (`scp -r ubuntu@<ip>:~/pathshala/data/app.sqlite3 .`).

Not tested on a real Oracle VM or with `docker build` on this machine: expect to fix small things on the first run.
