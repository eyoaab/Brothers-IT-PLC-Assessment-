#!/bin/sh
# Container entrypoint: apply migrations (unless disabled), collect static files,
# then hand over to the CMD (gunicorn in production, runserver in development).
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
    echo "Applying database migrations..."
    python manage.py migrate --noinput
fi

if [ "${DJANGO_DEBUG:-true}" != "true" ]; then
    python manage.py collectstatic --noinput
fi

exec "$@"
