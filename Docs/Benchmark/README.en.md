# Benchmark code

[العربية](README.md)

This is the code that produced the numbers in [why this is a layer on Bun and Hono and not a new framework](../Why-A-Layer-Not-A-Framework.md) (in Arabic). Read the limits of the measurement there before you rely on any number.

## Files

| File | What it holds |
|---|---|
| `app/bun-raw.ts` | `Bun.serve` with no framework |
| `app/hono.ts` | Hono on Bun |
| `app/elysia.ts` | Elysia on Bun |
| `app/uws.mjs` | uWebSockets.js on Node |
| `app/hono-node.mjs` | Hono on Node with `@hono/node-server` |
| `schema.sql` | The `users` table and 10,000 rows |
| `run.py` | Starts each server, loads it with `oha`, and writes the results |
| `results.json` | The raw results of the published measurement: 72 runs and their summary |

The five servers serve the same endpoints with the same queries. The two Bun files also have `/dbn` and `/listn`, which run the same queries through `Bun.sql` in place of postgres.js.

## Requirements

- Linux with at least 4 cores. The script pins the server to cores 0 and 1 and the load generator to cores 2 and 3 with `taskset`, and reads CPU and memory use from `/proc`.
- Bun 1.4.5 and Node.js 22.24.0 to repeat the same measurement, or the versions you want to measure.
- Python 3.
- PostgreSQL 16.
- [oha](https://github.com/hatoo/oha) 1.17.0 on the `PATH`, or its path in the `OHA` variable.
- `git`, because uWebSockets.js is installed from GitHub and not from npm.

## Running it

1. Create an empty database and load the schema into it:

```bash
createdb bench
```

```bash
psql bench -f schema.sql
```

2. Install the dependencies. `app/package.json` pins the versions that were measured:

```bash
cd app && npm install
```

3. Run the measurement from this folder with the address of your database. If your server needs a user and a password, add them to the address:

```bash
DATABASE_URL="postgres://127.0.0.1:5432/bench" python3 run.py
```

The script prints one line per run, and at the end the median, the lowest and the highest figure of each test.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | required | Address of the database that holds the `users` table |
| `REPS` | `3` | How many times each test runs |
| `DURATION` | `8s` | Length of each measured run |
| `WARMUP` | `2s` | Warm-up before each measured run |
| `CONNECTIONS` | `100` | Number of open connections |
| `OHA` | `oha` | Path of the load generator |
| `RESULTS` | `results.json` | Results file. Change it so a run does not overwrite the published results |

For a measurement that a decision will rest on, raise `REPS` and `DURATION`, and run the load generator and the database on a machine other than the server's.

## Format of `results.json`

- `runs`: one entry per run with `server`, `test`, `rep`, `rps`, `p50_ms`, `p99_ms`, `ok_ratio` (the share of responses that returned 200), `server_cpu` (how many cores the server used) and `other_cores_busy` (how busy the cores of the load generator and the database were).
- `summary`: for each server and test, the median, lowest and highest `rps`, and memory before and after the load.

## Differences from the original run

The code here is the code that was measured, with three changes that do not affect what is measured:

- The database address, the path of `oha` and the results file now come from the environment.
- uWebSockets.js is a dependency in `package.json`, where the original run used a copy placed next to the code.
- The name value in the request body was replaced by a value of the same length.

After these changes the script was run once, briefly, to confirm that the five servers and the 24 tests work. The published numbers are from the original run.
