#!/bin/sh
# Les réglages viennent de l'environnement : ils sont lus une fois, au démarrage.
set -e
cd /app
php artisan optimize --quiet
exec "$@"
