---
title: Database
description: Use SQLite, PostgreSQL or MySQL with Kanchi, with the database URL forms that work and what happens at start.
group: Run
order: 2
---

Kanchi stores each task event, the latest state of each task, workflows, actions and settings in one database. This page shows how to select SQLite, PostgreSQL or MySQL.

## Select a database

Set `DATABASE_URL`. Kanchi uses a synchronous SQLAlchemy engine.

| Database | URL | Driver |
| --- | --- | --- |
| SQLite | `sqlite:////data/kanchi.db` | Built into Python |
| PostgreSQL | `postgresql://user:password@host:5432/kanchi` | psycopg |
| MySQL | `mysql+pymysql://user:password@host:3306/kanchi` | PyMySQL |

These forms also work:

- `postgresql+psycopg://...` and `postgresql+psycopg2://...` select a PostgreSQL driver by name. The image contains both.
- `mysql://...` selects the mysqlclient driver. Only the Docker image contains it. A source install does not.

Do not use `postgresql+asyncpg://` or `mysql+aiomysql://`. These are drivers for asynchronous engines. Kanchi does not start with them.

## SQLite

SQLite is the default. It needs no server.

A SQLite URL has three slashes before a relative path and four before an absolute path.

| URL | File |
| --- | --- |
| `sqlite:///kanchi.db` | `kanchi.db` in the working folder. In the image, this is `/app/agent/kanchi.db`. |
| `sqlite:////data/kanchi.db` | `/data/kanchi.db` |

In the Docker image, the default URL puts the file inside the container. You lose the data when you remove the container. Mount a volume at `/data` and set `DATABASE_URL=sqlite:////data/kanchi.db`. The compose file on [Start](/docs/) does this.

Do not put the SQLite file on a network file system, such as NFS. SQLite needs file locks that these systems do not always give.

SQLite is good for one team and a moderate load. Under a high load, a slow query or a large cleanup can block the writes of new events.

## PostgreSQL and MySQL

1. Make an empty database and a user. Kanchi makes the tables, but not the database.
2. Give the user the right to make tables and indexes in the database.
3. Set `DATABASE_URL`.
4. Start Kanchi.

Kanchi opens up to 50 connections to PostgreSQL or MySQL: 20 in the pool and 30 more under load. Make sure that the database server allows this number.

### Passwords

In 2.1.0, Kanchi does not start when the database URL contains a `%` sign. A password with special characters must be percent-encoded in a URL, for example `@` as `%40`. So use a password with only letters, digits, `-`, `_`, `.` and `~`.

## Migrations at start

Kanchi updates the tables at each start. You do not run a command. The log shows:

```
Running database migrations for: postgresql://kanchi:******@db:5432/kanchi
Database migrations completed
```

Kanchi hides the password in the log. If a migration fails, Kanchi does not start. The log shows the error.

Migrations have no lock. Run only one Kanchi when you start a new version. [Upgrade](/docs/upgrade/) tells you more.

## One Kanchi for each broker

Run one Kanchi for each broker. Each Kanchi receives every event. Two Kanchi instances on one database store each event twice, count the statistics twice and run each workflow twice.

## Size

Kanchi stores one row for each event, with the arguments of the task. A task makes three or four events. On SQLite, one event takes about 1.25 KB, including the indexes. At 100 events per second, that is about 10 GB a day.

Kanchi does not delete old data by default. Turn on automatic cleanup in [Retention](/docs/retention/).

## Back up

- For SQLite, stop Kanchi, then copy the file.
- For PostgreSQL and MySQL, use the backup tools of the database, for example `pg_dump` or `mysqldump`.
