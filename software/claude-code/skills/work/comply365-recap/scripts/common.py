"""Shared by the recap scripts: configuration, workday arithmetic, note names and note properties.

The scripts run as `uv run --script`, which puts this directory on sys.path, so they import it directly.
"""

import json
import re
import subprocess
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import NoReturn

# Machine-local configuration, kept out of the public dotfiles repo this skill lives in.
CONFIG_DIR = Path.home() / ".config" / "dotfiles" / "recap"
VAULT_FOLDER_FILE = CONFIG_DIR / "vault-folder"
EXIT_SETUP_ERROR = 2
# comply365-recap.sh writes this file at each start it skips because of its pause flag, and trashes it after the next
# good recap. Without it, the first recap after a pause would tell the whole paused time.
SKIPPED_WHILE_PAUSED = Path.home() / ".local" / "state" / "recap" / "skipped-while-paused"

RECAP_SUFFIX = "Recap"
FAILED_SUFFIX = "Recap failed"
CATCH_UP_SUFFIX = "Catch-up"
CATCH_UP_THRESHOLD = 3
# Only the placeholder a run writes at its start has this property; the finished recap replaces it.
STARTED = "started"
# The weekday StartCalendarInterval of the launch agent (com.dotfiles.comply365-recap.plist): change both together.
RUN_TIME = time(19, 0)
# Fixed English month names: %b follows the locale, and note names must not change with it.
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
NOTE_DATE = re.compile(r"(\d{4}-\d{2}-\d{2}) \([^)]+\) ")

type Properties = dict[str, str | list[str]]


def setup_error(message: str) -> NoReturn:
    print(f"SETUP ERROR: {message}", file=sys.stderr)
    sys.exit(EXIT_SETUP_ERROR)


def read_folder() -> Path:
    if not VAULT_FOLDER_FILE.is_file():
        setup_error(f"{VAULT_FOLDER_FILE} is missing. It holds the absolute path of the vault folder for the notes.")
    folder = Path(VAULT_FOLDER_FILE.read_text().strip()).expanduser()
    if not any((parent / ".obsidian").is_dir() for parent in folder.parents):
        setup_error(f"{folder} is not inside an Obsidian vault (no .obsidian/ folder above it).")
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def previous_workday(day: date) -> date:
    day -= timedelta(days=1)
    while day.weekday() >= 5:
        day -= timedelta(days=1)
    return day


def last_run_slot(moment: datetime) -> datetime:
    """The newest weekday run time at or before `moment`: the recap a start at `moment` is due for."""
    day = moment.date() if moment.time() >= RUN_TIME else moment.date() - timedelta(days=1)
    while day.weekday() >= 5:
        day -= timedelta(days=1)
    return datetime.combine(day, RUN_TIME, tzinfo=moment.tzinfo)


def covered_workdays(*, start: datetime, end: datetime) -> tuple[date, ...]:
    """The workdays whose run time falls in the window: Monday's recap holds the weekend, a late one several days."""
    days = []
    slot = last_run_slot(end)
    while slot > start:
        days.append(slot.date())
        slot = last_run_slot(slot - timedelta(minutes=1))
    if not days:
        # A window with no run time in it would otherwise take, and overwrite, the name of the recap before it.
        day = last_run_slot(end).date() + timedelta(days=1)
        while day.weekday() >= 5:
            day += timedelta(days=1)
        days.append(day)
    return tuple(reversed(days))


def window_start(*, folder: Path, now: datetime) -> datetime:
    """Where the last recap ended, however long ago, so no commit is told twice or missed.

    Notes are named after the days they cover, not the day they were written, so this reads `window_end`.
    The very first run, with no recap yet, and the first run after a pause start at the run time one workday before
    the one they are due for: one workday, or the weekend on a Monday.
    """
    ends = []
    for recap in notes(folder=folder, suffix=RECAP_SUFFIX):
        window_end = read_properties(recap).get("window_end")
        if isinstance(window_end, str):
            ends.append(datetime.fromisoformat(window_end).replace(tzinfo=now.tzinfo))
    one_workday_back = datetime.combine(previous_workday(last_run_slot(now).date()), RUN_TIME, tzinfo=now.tzinfo)
    if not ends:
        return one_workday_back
    if SKIPPED_WHILE_PAUSED.exists():
        return max(max(ends), one_workday_back)
    return max(ends)


def short_day(day: date) -> str:
    return f"{MONTHS[day.month - 1]} {day.day}"


def note_name(*, first: date, last: date, suffix: str) -> str:
    if first == last:
        label = short_day(first)
    elif first.month == last.month:
        label = f"{short_day(first)}–{last.day}"
    else:
        label = f"{short_day(first)}–{short_day(last)}"
    return f"{first.isoformat()} ({label}) {suffix}"


def note_date(path: Path) -> date | None:
    match = NOTE_DATE.match(path.name)
    return date.fromisoformat(match.group(1)) if match else None


def notes(*, folder: Path, suffix: str) -> list[Path]:
    """The notes of one kind, oldest first."""
    return sorted(path for path in folder.glob(f"*) {suffix}.md") if note_date(path) is not None)


def _scalar(text: str) -> str:
    return json.loads(text) if text.startswith('"') else text


def read_properties(path: Path) -> Properties:
    """The frontmatter as the recap scripts write it: scalars, and lists of `  - ` lines."""
    text = path.read_text()
    if not text.startswith("---\n"):
        return {}
    properties: Properties = {}
    current: list[str] | None = None
    for line in text[4 : text.index("\n---", 3)].splitlines():
        if line.startswith("  - ") and current is not None:
            current.append(_scalar(line[4:]))
            continue
        key, _, value = line.partition(":")
        value = value.strip()
        if value:
            properties[key] = _scalar(value)
            current = None
        else:
            current = []
            properties[key] = current
    return properties


def remove_property(*, path: Path, key: str) -> None:
    """Drop a property, list entries included."""
    text = path.read_text()
    end = text.index("\n---", 3)
    frontmatter = re.sub(rf"^{re.escape(key)}:.*\n(  - .*\n)*", "", text[:end] + "\n", count=1, flags=re.MULTILINE)
    path.write_text(frontmatter.rstrip("\n") + text[end:])


def set_property(*, path: Path, key: str, raw_value: str) -> None:
    text = path.read_text()
    end = text.index("\n---", 3)
    frontmatter = re.sub(rf"^{re.escape(key)}: .*$", f"{key}: {raw_value}", text[:end], count=1, flags=re.MULTILINE)
    path.write_text(frontmatter + text[end:])


def is_read(properties: Properties) -> bool:
    return properties.get("read") == "true"


def is_in_progress(properties: Properties) -> bool:
    return STARTED in properties


def in_progress_recaps(folder: Path) -> list[Path]:
    return [path for path in notes(folder=folder, suffix=RECAP_SUFFIX) if is_in_progress(read_properties(path))]


def unread_recaps(folder: Path) -> list[Path]:
    return [
        path
        for path in notes(folder=folder, suffix=RECAP_SUFFIX)
        if not is_read(properties := read_properties(path)) and not is_in_progress(properties)
    ]


def unread_catch_ups(folder: Path) -> list[Path]:
    return [path for path in notes(folder=folder, suffix=CATCH_UP_SUFFIX) if not is_read(read_properties(path))]


def trash(path: Path) -> None:
    if path.exists():
        subprocess.run(["/usr/bin/trash", str(path)], check=True, capture_output=True)
