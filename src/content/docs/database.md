---
title: Database
description: Use SQLite, PostgreSQL or MySQL with Kanchi, with the URL forms that work, what each database needs, and what happens at start.
group: Run
order: 2
---

Kanchi stores each task event, the latest state of each task, workflows, reruns and settings in one database. This page shows how to select SQLite, PostgreSQL or MySQL, and what each one needs.

## Select a database

Set `DATABASE_URL`. Kanchi uses a synchronous SQLAlchemy engine.

| Database | URL | Driver |
| --- | --- | --- |
| SQLite | `sqlite:////data/kanchi.db` | Built into Python |
| PostgreSQL | `postgresql://user:password@host:5432/kanchi` | psycopg2 |
| PostgreSQL | `postgresql+psycopg://user:password@host:5432/kanchi` | psycopg 3 |
| MySQL | `mysql+pymysql://user:password@host:3306/kanchi` | PyMySQL |

These forms also work:

- `postgresql+psycopg2://...` selects psycopg2 by name.
- `mysql://...` selects the mysqlclient driver. Only the Docker image contains it. A source install does not. Kanchi is tested with `mysql+pymysql://`, so use that form.

Do not use `postgresql+asyncpg://` or `mysql+aiomysql://`. These are drivers for asynchronous engines. When the URL names an asynchronous driver, or a driver that is not installed, Kanchi stops at start with one line, for example:

```
DATABASE_URL uses mysql+aiomysql://, an async driver, which Kanchi cannot use. Use sqlite:///path, postgresql:// (psycopg2), postgresql+psycopg:// (psycopg 3) or mysql+pymysql:// (PyMySQL). For MySQL write mysql+pymysql:// instead.
```

A password with special characters must be percent-encoded in the URL, for example `@` as `%40`. Kanchi hides the password in its log.

## SQLite

SQLite is the default. It needs no server.

A SQLite URL has three slashes before a relative path and four before an absolute path.

| URL | File |
| --- | --- |
| `sqlite:///kanchi.db` | `kanchi.db` in the working folder. In the image, this is `/app/agent/kanchi.db`. |
| `sqlite:////data/kanchi.db` | `/data/kanchi.db` |

In the Docker image, the default URL puts the file inside the container. You lose the data when you remove the container. Mount a volume at `/data` and set `DATABASE_URL=sqlite:////data/kanchi.db`. The compose file on [Start](/docs/) does this.

Kanchi puts SQLite in write-ahead-log (WAL) mode. Reads and the writing of new events then do not block each other. In WAL mode, SQLite keeps two more files next to the database: `kanchi.db-wal` and `kanchi.db-shm`. Kanchi also makes a file `kanchi.db.migration-lock` for its migrations.

Do not put the SQLite file on a network file system, such as NFS or SMB. WAL mode needs shared memory between the processes that open the file, and network file systems do not give it. Use a local disk or a block volume.

SQLite is good for one Kanchi process and a moderate load. Only one Kanchi process can use a SQLite file.

## PostgreSQL

1. Make an empty database and a user. Kanchi makes the tables, but not the database.
2. Give the user the right to make tables and indexes in the database.
3. Set `DATABASE_URL`.
4. Start Kanchi.

Kanchi sets the time zone of each of its sessions to UTC. The time zone of the server does not change what Kanchi stores or shows.

## MySQL

Kanchi needs MySQL 8.0.17 or later. Its tables use the collation `utf8mb4_0900_bin`, which MySQL added in 8.0.17.

1. Make an empty database with the character set `utf8mb4`, and a user.
2. Give the user the right to make and change tables and indexes in the database.
3. Set `DATABASE_URL`.
4. Start Kanchi.

Kanchi sets the time zone of each of its sessions to UTC.

### Exact names on MySQL

MySQL usually compares text without regard to upper and lower case or accents, so `SendEmail` and `sendemail` are equal. SQLite and PostgreSQL do not do this. Kanchi stores identifiers with a binary collation on MySQL: task IDs and names, host names, queues, states and keys. So these compare exactly on all three databases:

- Filters with `is`, `not`, `in` and `not_in` compare with upper and lower case.
- In the task list and on the **Dashboard**, environment patterns compare with upper and lower case. [Environments](/docs/environments/#upper-and-lower-case) tells you more.
- The search box, and filters with `contains` and `starts`, still ignore upper and lower case.

Text for people, such as exceptions, tracebacks and descriptions, keeps the default collation of the table.

### MariaDB

The code has a branch for MariaDB, but Kanchi was not tested on MariaDB. Use MySQL if you can.

## Connections

Kanchi opens up to 50 connections to PostgreSQL or MySQL: 20 in the pool and 30 more under load. Make sure that the database server allows this number for each Kanchi process.

## Migrations at start

Kanchi updates the tables at each start. You do not run a command. The log shows:

```
Running database migrations for: postgresql://kanchi:******@db:5432/kanchi
Database migrations completed
```

If a migration fails, Kanchi does not start. The log shows the error.

Migrations run under a lock: an advisory lock on PostgreSQL, a named lock (`GET_LOCK`) on MySQL, and a lock on the file `<database>.migration-lock` on SQLite. When two processes start at the same time, the second one waits for the first.

[Upgrade](/docs/upgrade/) tells you what the migrations of 2.2 change, and how long they take on a large database.

## One process ingests

Two Kanchi processes that both read the broker would store each event twice and run each workflow twice. So only one process reads events:

- On PostgreSQL and MySQL, the process that holds a database lock reads events. Other processes serve the API and take over within 15 seconds when the first one stops.
- On SQLite, each process reads events. Run only one process on a SQLite file.

Scheduled retention cleanups follow the same rule: only the process that reads events runs them.

[Ingest and health](/docs/ingest/) tells you what a process that does not read events can show.

## Size

Kanchi stores one row for each event, with the arguments of the task. A task makes three or four events. Large arguments, results and tracebacks make the rows larger.

Kanchi does not delete old data by default. Turn on automatic cleanup in [Retention](/docs/retention/).

## Back up

- For SQLite, stop Kanchi, then copy the file. Copy `kanchi.db-wal` too, if it exists.
- For PostgreSQL and MySQL, use the backup tools of the database, for example `pg_dump` or `mysqldump`.
