import { Link } from 'react-router-dom'

const setupItems = [
  'Browse events and ticket types',
  'Manage bookings and e-tickets',
  'Support organizer, admin, POS, and scanner workflows',
]

function App() {
  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100 sm:px-10">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-5xl flex-col">
        <header className="flex items-center justify-between">
          <Link className="text-sm font-bold tracking-[0.2em] text-cyan-300" to="/">
            BROTHERS TICKETS
          </Link>
          <a
            className="rounded-full border border-slate-700 px-4 py-2 text-sm text-slate-300 transition hover:border-cyan-300 hover:text-cyan-200"
            href="http://localhost:8000/api/docs/"
            target="_blank"
            rel="noreferrer"
          >
            API documentation
          </a>
        </header>

        <section className="my-auto grid gap-10 py-20 md:grid-cols-[1.2fr_0.8fr] md:items-center">
          <div>
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.25em] text-cyan-300">
              Event booking platform
            </p>
            <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
              Your next great event starts here.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-400">
              The React and TypeScript application is ready for the event
              discovery, ticketing, and role-based dashboards in the assessment.
            </p>
          </div>

          <aside className="rounded-3xl border border-slate-800 bg-slate-900 p-7 shadow-2xl shadow-cyan-950/20">
            <h2 className="text-lg font-semibold">Project starting points</h2>
            <ul className="mt-5 space-y-4">
              {setupItems.map((item) => (
                <li
                  className="flex gap-3 text-sm leading-6 text-slate-300"
                  key={item}
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 size-2 shrink-0 rounded-full bg-cyan-300"
                  />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-7 border-t border-slate-800 pt-5 text-xs leading-5 text-slate-500">
              Initial scaffold only. Ticket sales, authentication, and dashboards
              will be added in subsequent implementation steps.
            </p>
          </aside>
        </section>

        <footer className="border-t border-slate-800 pt-5 text-xs text-slate-500">
          Brothers IT PLC · Full-Stack Developer Assessment
        </footer>
      </div>
    </main>
  )
}

export default App
