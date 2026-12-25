import json
import os
import signal
import socket
import statistics
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "app")
OHA = os.environ.get("OHA", "oha")
RESULTS = os.environ.get("RESULTS", os.path.join(ROOT, "results.json"))
PORT = 3100
BASE = f"http://127.0.0.1:{PORT}"
REPS = int(os.environ.get("REPS", "3"))
DURATION = os.environ.get("DURATION", "8s")
WARMUP = os.environ.get("WARMUP", "2s")
CONNECTIONS = os.environ.get("CONNECTIONS", "100")
SERVER_CPUS = "0,1"
CLIENT_CPUS = "2,3"
BODY = '{"name":"guest","items":[1,2,3,4,5,6,7,8,9,10]}'
TICKS = os.sysconf("SC_CLK_TCK")

COMMON = ["json-get", "json-post", "db-get", "db-list"]
NATIVE = ["db-get-native", "db-list-native"]

SERVERS = [
    ("bun-raw", ["bun", "bun-raw.ts"], COMMON + NATIVE),
    ("hono-bun", ["bun", "hono.ts"], COMMON + NATIVE),
    ("elysia-bun", ["bun", "elysia.ts"], COMMON),
    ("uws-node", ["node", "uws.mjs"], COMMON),
    ("hono-node", ["node", "hono-node.mjs"], COMMON),
]

TESTS = {
    "json-get": [f"{BASE}/users/42?name=ali"],
    "json-post": ["-m", "POST", "-H", "content-type: application/json", "-d", BODY, f"{BASE}/json"],
    "db-get": ["--rand-regex-url", f"{BASE}/db/[1-9][0-9]{{3}}"],
    "db-list": ["--rand-regex-url", f"{BASE}/list/[1-9][0-9]{{3}}"],
    "db-get-native": ["--rand-regex-url", f"{BASE}/dbn/[1-9][0-9]{{3}}"],
    "db-list-native": ["--rand-regex-url", f"{BASE}/listn/[1-9][0-9]{{3}}"],
}

PROXY_VARS = ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy", "ALL_PROXY", "all_proxy")


def client_env():
    env = dict(os.environ)
    for name in PROXY_VARS:
        env.pop(name, None)
    return env


def server_env():
    env = dict(os.environ)
    env["PORT"] = str(PORT)
    env["NODE_ENV"] = "production"
    env["DATABASE_URL"] = os.environ["DATABASE_URL"]
    return env


def wait_port(timeout=15.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        with socket.socket() as probe:
            probe.settimeout(0.2)
            if probe.connect_ex(("127.0.0.1", PORT)) == 0:
                return True
        time.sleep(0.1)
    return False


def wait_port_free(timeout=10.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        with socket.socket() as probe:
            probe.settimeout(0.2)
            if probe.connect_ex(("127.0.0.1", PORT)) != 0:
                return True
        time.sleep(0.1)
    return False


def cpu_seconds(pid):
    with open(f"/proc/{pid}/stat") as handle:
        fields = handle.read().rsplit(")", 1)[1].split()
    return (int(fields[11]) + int(fields[12])) / TICKS


def rss_mb(pid):
    with open(f"/proc/{pid}/status") as handle:
        for line in handle:
            if line.startswith("VmRSS:"):
                return int(line.split()[1]) / 1024
    return 0.0


def core_busy():
    busy = {}
    with open("/proc/stat") as handle:
        for line in handle:
            parts = line.split()
            if parts[0] in ("cpu2", "cpu3"):
                values = [int(v) for v in parts[1:]]
                idle = values[3] + values[4]
                busy[parts[0]] = (sum(values) - idle, sum(values))
    return busy


def oha(args, duration):
    command = [
        "taskset", "-c", CLIENT_CPUS, OHA,
        "--no-tui", "--output-format", "json",
        "-c", CONNECTIONS, "-z", duration,
    ] + args
    done = subprocess.run(command, env=client_env(), capture_output=True, text=True)
    return json.loads(done.stdout)


def measure(pid, args):
    oha(args, WARMUP)
    cpu_before = cpu_seconds(pid)
    cores_before = core_busy()
    report = oha(args, DURATION)
    cpu_after = cpu_seconds(pid)
    cores_after = core_busy()
    wall = report["summary"]["total"]
    codes = report["statusCodeDistribution"]
    ok = codes.get("200", 0)
    total = sum(codes.values())
    client_cores = 0.0
    for name in cores_before:
        used = cores_after[name][0] - cores_before[name][0]
        span = cores_after[name][1] - cores_before[name][1]
        client_cores += used / span if span else 0.0
    return {
        "rps": report["summary"]["requestsPerSec"],
        "p50_ms": report["latencyPercentiles"]["p50"] * 1000,
        "p99_ms": report["latencyPercentiles"]["p99"] * 1000,
        "ok_ratio": ok / total if total else 0.0,
        "server_cpu": (cpu_after - cpu_before) / wall,
        "other_cores_busy": client_cores,
    }


def main():
    if "DATABASE_URL" not in os.environ:
        sys.exit("Set DATABASE_URL to the benchmark database first")
    runs = []
    memory = {}
    for rep in range(1, REPS + 1):
        for name, command, tests in SERVERS:
            process = subprocess.Popen(
                ["taskset", "-c", SERVER_CPUS] + command,
                cwd=APP,
                env=server_env(),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            if not wait_port():
                print(f"FAILED to start {name}", flush=True)
                process.kill()
                continue
            idle_rss = rss_mb(process.pid)
            for test in tests:
                result = measure(process.pid, TESTS[test])
                result.update({"rep": rep, "server": name, "test": test})
                runs.append(result)
                print(
                    f"rep{rep} {name:11s} {test:14s} rps={result['rps']:9.0f} "
                    f"p50={result['p50_ms']:6.2f}ms p99={result['p99_ms']:6.2f}ms "
                    f"ok={result['ok_ratio']:.3f} srv_cpu={result['server_cpu']:.2f} "
                    f"cores23={result['other_cores_busy']:.2f}",
                    flush=True,
                )
            memory.setdefault(name, []).append((idle_rss, rss_mb(process.pid)))
            process.send_signal(signal.SIGTERM)
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
            wait_port_free()

    summary = {}
    for name, _, tests in SERVERS:
        summary[name] = {}
        for test in tests:
            rows = [r for r in runs if r["server"] == name and r["test"] == test]
            if not rows:
                continue
            rps = [r["rps"] for r in rows]
            summary[name][test] = {
                "rps_median": statistics.median(rps),
                "rps_min": min(rps),
                "rps_max": max(rps),
                "p50_ms": statistics.median(r["p50_ms"] for r in rows),
                "p99_ms": statistics.median(r["p99_ms"] for r in rows),
                "server_cpu": statistics.median(r["server_cpu"] for r in rows),
                "other_cores_busy": statistics.median(r["other_cores_busy"] for r in rows),
                "ok_ratio": min(r["ok_ratio"] for r in rows),
            }
        if name in memory:
            summary[name]["rss_idle_mb"] = statistics.median(m[0] for m in memory[name])
            summary[name]["rss_after_mb"] = statistics.median(m[1] for m in memory[name])

    with open(RESULTS, "w") as handle:
        json.dump({"runs": runs, "summary": summary}, handle, indent=2)

    print("\n=== medians ===", flush=True)
    for name, _, tests in SERVERS:
        for test in tests:
            row = summary[name].get(test)
            if not row:
                continue
            print(
                f"{name:11s} {test:14s} rps={row['rps_median']:9.0f} "
                f"(min {row['rps_min']:.0f} max {row['rps_max']:.0f}) "
                f"p50={row['p50_ms']:.2f} p99={row['p99_ms']:.2f} "
                f"srv_cpu={row['server_cpu']:.2f} cores23={row['other_cores_busy']:.2f} "
                f"ok={row['ok_ratio']:.3f}"
            )
        print(
            f"{name:11s} rss idle={summary[name].get('rss_idle_mb', 0):.0f}MB "
            f"after={summary[name].get('rss_after_mb', 0):.0f}MB"
        )


if __name__ == "__main__":
    sys.exit(main())
