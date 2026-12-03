# Front End

React, TypeScript, and Tailwind CSS starter for the ticket sales and event
booking assessment.

## Stack

- React and TypeScript, built with Vite
- Tailwind CSS
- React Router for client-side routes
- TanStack Query for server state
- React Hook Form and Zod for forms and validation
- Vitest and React Testing Library

## Run with Docker Compose

First start the backend stack from `Backend/`. Then, from the repository root:

```sh
cd "Front End"
cp .env.example .env
docker compose up --build
```

Open the frontend at <http://localhost:5173>. Its API origin is configured by
`VITE_API_BASE_URL` in this folder's `.env`.

## Local development

Install Node.js 22.12 or later, then:

```sh
npm install
npm run dev
```

The frontend is a development scaffold; authorization, ticket pricing,
inventory, and financial decisions must be enforced by the backend.

## Checks

```sh
npm run lint
npm run test -- --run
npm run build
```
