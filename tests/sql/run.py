"""Run signup migrations in a new private Unix-socket-only PostgreSQL cluster."""

import os
import subprocess
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory(prefix="buy-db-", dir="/tmp") as directory:
    data = directory + "/data"
    env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}

    def run(*args):
        subprocess.run(args, check=True, env=env)

    run("initdb", "-D", data, "-U", "postgres", "--no-locale", "-E", "UTF8", "-A", "trust")
    run(
        "pg_ctl",
        "-D",
        data,
        "-l",
        directory + "/log",
        "-o",
        f"-c listen_addresses='' -k {directory}",
        "-w",
        "start",
    )
    try:
        run(
            "psql",
            "-X",
            "-h",
            directory,
            "-U",
            "postgres",
            "-d",
            "postgres",
            "-v",
            "ON_ERROR_STOP=1",
            "-f",
            str(Path(__file__).with_name("signup.sql")),
            "-f",
            str(Path(__file__).resolve().parents[2] / "supabase" / "006_positions.sql"),
            "-f",
            str(Path(__file__).with_name("positions.sql")),
            "-f",
            str(Path(__file__).resolve().parents[2] / "supabase" / "012_group_invite.sql"),
            "-f",
            str(Path(__file__).with_name("group_invite.sql")),
            "-f",
            str(Path(__file__).resolve().parents[2] / "supabase" / "013_premium.sql"),
            "-f",
            str(Path(__file__).with_name("premium.sql")),
            "-f",
            str(Path(__file__).resolve().parents[2] / "supabase" / "014_research_ideas.sql"),
            "-f",
            str(Path(__file__).with_name("research_ideas.sql")),
        )
    finally:
        run("pg_ctl", "-D", data, "-m", "fast", "-w", "stop")
