# Backend

Django REST Framework API scaffold for the ticket sales and event booking assessment.

## Stack

- Python 3.13 and Django 5.2
- Django REST Framework with JWT authentication
- PostgreSQL via psycopg
- OpenAPI schema and Swagger UI via drf-spectacular

## Run with Docker Compose

From the repository root:

```sh
cd Backend
cp .env.example .env
docker compose up --build
```

The backend runs at <http://localhost:8000>. Database migrations run when the
development container starts. API health check: `/api/health/`; Swagger UI:
`/api/docs/`; Django admin: `/admin/`.

Create an administrator:

```sh
docker compose exec backend python manage.py createsuperuser
```

Run backend tests:

```sh
docker compose exec backend python manage.py test
```

## Local development

Use Python 3.13 and install dependencies. Configure the variables from
`.env.example` in your shell and make sure PostgreSQL is available at the
configured host, then run:

```sh
python manage.py migrate
python manage.py runserver
```

This is a development scaffold. Replace `DJANGO_SECRET_KEY`, turn off debug
mode, and use a production-grade application server and deployment configuration
before deploying publicly.
