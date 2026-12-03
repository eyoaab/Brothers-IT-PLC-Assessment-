# Brothers IT PLC — Ticket Sales and Event Booking

Starter workspace for the full-stack developer assessment. The backend and
frontend each have their own Docker Compose file and environment template.

## Start the backend

In one terminal, from the repository root:

```sh
cd Backend
cp .env.example .env
docker compose up --build
```

The backend API is at <http://localhost:8000>, Swagger UI at
<http://localhost:8000/api/docs/>, and Django admin at
<http://localhost:8000/admin/>. Database migrations run when the backend
container starts.

Create an administrator in another terminal:

```sh
cd Backend
docker compose exec backend python manage.py createsuperuser
```

## Start the frontend

In a second terminal, from the repository root:

```sh
cd "Front End"
cp .env.example .env
docker compose up --build
```

The frontend is at <http://localhost:5173>. Keep the backend stack running so
the frontend can reach its API.

## Run tests

Run each command from its corresponding directory:

```sh
# In Backend/
docker compose exec backend python manage.py test

# In Front End/
docker compose exec frontend npm run test -- --run
```

This is the initial development scaffold; the assessment features, demo data,
and role test accounts are not implemented yet.
