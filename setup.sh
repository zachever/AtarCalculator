#!/usr/bin/env bash
# Server setup and maintenance for vceatarcalculator.com
#
#   ./setup.sh install   first-time setup on a fresh Ubuntu server
#   ./setup.sh update    pull the latest site from GitHub (restarts nginx only if nginx.conf changed)
#   ./setup.sh restart   test nginx.conf, then recreate the web container
#   ./setup.sh test      check nginx.conf for errors without touching the live site
#   ./setup.sh cert      show certificates and test that automatic renewal works
#
# SSL renews automatically: cron runs `certbot renew` twice a day, certbot answers
# Let's Encrypt through the running nginx (webroot), then reloads nginx. No manual
# renewing, and no downtime.

set -euo pipefail

# run everything as root
if [ "$(id -u)" -ne 0 ]; then
    exec sudo "$0" "$@"
fi

DOMAIN=vceatarcalculator.com
REPO="$(cd "$(dirname "$0")" && pwd)"
WEBROOT_CERTBOT=/var/www/certbot
CONTAINER=web
IMAGE=nginx

# the mounts nginx needs; the certbot one is what makes automatic renewal work
MOUNTS=(
    -v "$REPO:/var/www/$DOMAIN:ro"
    -v "$REPO/nginx.conf:/etc/nginx/conf.d/site.conf:ro"
    -v /etc/letsencrypt:/etc/letsencrypt:ro
    -v "$WEBROOT_CERTBOT:$WEBROOT_CERTBOT:ro"
)

CRON_LINE="0 0,12 * * * root /opt/certbot/bin/python -c 'import random; import time; time.sleep(random.random() * 3600)' && certbot renew -q"

test_config() {
    echo "Testing nginx.conf..."
    docker run --rm "${MOUNTS[@]}" "$IMAGE" nginx -t
}

start_web() {
    test_config
    mkdir -p "$WEBROOT_CERTBOT"
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
    docker run -d --restart=always -p 80:80 -p 443:443 --name "$CONTAINER" "${MOUNTS[@]}" "$IMAGE"
    echo "Web container started."
}

install() {
    apt update
    apt install -y git python3 python3-venv libaugeas0 docker.io
    systemctl enable --now docker

    # certbot, installed the way certbot recommends for pip
    if [ ! -x /opt/certbot/bin/certbot ]; then
        python3 -m venv /opt/certbot/
        /opt/certbot/bin/pip install --upgrade pip
        /opt/certbot/bin/pip install certbot
        ln -sf /opt/certbot/bin/certbot /usr/bin/certbot
    fi

    mkdir -p "$WEBROOT_CERTBOT"

    # first certificate: nginx can't start without one, so certbot briefly runs
    # its own server on port 80 for this one time only
    if [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
        docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
        certbot certonly --standalone --cert-name "$DOMAIN" -d "$DOMAIN" -d "www.$DOMAIN"
    fi

    start_web

    # from now on renew through the running nginx, and reload it after each renewal
    certbot reconfigure --cert-name "$DOMAIN" --webroot -w "$WEBROOT_CERTBOT" \
        --deploy-hook "docker exec $CONTAINER nginx -s reload"

    if ! grep -q "certbot renew" /etc/crontab; then
        echo "$CRON_LINE" >> /etc/crontab
    fi

    echo "Done. Check https://$DOMAIN"
}

update() {
    cd "$REPO"
    local before
    before="$(git rev-parse HEAD)"
    git pull
    # site files are mounted live, so a pull is enough for HTML/CSS/JS/JSON.
    # nginx.conf is mounted as a single file, which git replaces on pull, so the
    # container only sees a new one after it's recreated.
    if ! git diff --quiet "$before" HEAD -- nginx.conf; then
        echo "nginx.conf changed, restarting nginx..."
        start_web
    else
        echo "Site updated, no restart needed."
    fi
}

cert() {
    certbot certificates
    certbot renew --dry-run
}

case "${1:-}" in
    install) install ;;
    update)  update ;;
    restart) start_web ;;
    test)    test_config ;;
    cert)    cert ;;
    *)
        echo "Usage: $0 {install|update|restart|test|cert}"
        exit 1
        ;;
esac
