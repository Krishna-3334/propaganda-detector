# Database

PostgreSQL in production; SQLite for local runs and tests. The schema is defined once, in
`backend/app/db/models.py`, and versioned here with Alembic.

| Table | Holds |
|---|---|
| `users` | Accounts: email, Argon2id password hash, profile fields, role (`analyst` or `admin`) |
| `analyses` | One row per investigation: input, verdict, confidence, model version and the full result as JSON |
| `reports` | Generated PDF reports and the file they point to |

Run from the repository root. The connection comes from `PI_DATABASE_URL`.

    alembic -c database/alembic.ini upgrade head                       # apply migrations
    alembic -c database/alembic.ini revision --autogenerate -m "..."   # after changing models.py
    alembic -c database/alembic.ini check                              # fails if models and migrations differ

In development and tests the API creates the tables itself on start-up. In production it does not;
the backend container runs `alembic upgrade head` before starting.
