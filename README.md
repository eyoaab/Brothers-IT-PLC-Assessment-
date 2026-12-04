# Brothers IT PLC — Ticket Sales and Event Booking

Full-stack assessment project: a Django REST Framework API (`Backend/`) and a
React + TypeScript frontend (`Front End/`), backed by PostgreSQL and run with
Docker Compose. Nothing needs to be installed locally except Docker.

## Run the whole application

From the repository root:

```sh
cp Backend/.env.example Backend/.env      # optional; defaults work locally
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | <http://localhost:5173> |
| API | <http://localhost:8000/api/> |
| Swagger UI (API docs) | <http://localhost:8000/api/docs/> |
| Django admin | <http://localhost:8000/admin/> |

Database migrations are applied automatically when the backend starts. In a
second terminal:

```sh
# Load demo users for every role, events, bookings, tickets and payouts
docker compose exec backend python manage.py seed_demo_data

# Or create your own administrator
docker compose exec backend python manage.py createsuperuser
```

Demo accounts (password `Demo@12345`): `admin@demo.test`,
`organizer@demo.test`, `attendee@demo.test`, `pos@demo.test`,
`scanner@demo.test` — see the backend README for the full list.

## Run the tests

```sh
docker compose exec -e DJANGO_LOG_LEVEL=ERROR backend python manage.py test
docker compose exec frontend npm run test -- --run
```

Backend tests run against PostgreSQL, including the concurrency tests.

## Run services separately

`Backend/` and `Front End/` each have their own `docker-compose.yml` if you
prefer to start them independently (`cd Backend && docker compose up --build`,
then `cd "Front End" && docker compose up --build`).

## Documentation

* [Backend README](Backend/README.md): setup, architecture, database design,
  concurrency and financial design, API reference, known limitations.
* [Frontend README](Front%20End/README.md): screens per role, structure,
  how the UI defers to the API, tests, known limitations.
