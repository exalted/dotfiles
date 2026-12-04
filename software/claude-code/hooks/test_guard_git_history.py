#!/usr/bin/python3
"""Tests for guard-git-history.py against throwaway repositories.

Run:  /usr/bin/python3 -m unittest software/claude-code/hooks/test_guard_git_history.py
"""

from __future__ import annotations

import importlib.util
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HOOKS = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HOOKS)

_spec = importlib.util.spec_from_file_location("guard_git_history", os.path.join(HOOKS, "guard-git-history.py"))
assert _spec is not None and _spec.loader is not None
guard = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(guard)

# The user's own git config (hooks, signing, aliases) must not change what the tests see.
GIT_ENVIRONMENT = {
    "GIT_CONFIG_GLOBAL": os.devnull,
    "GIT_CONFIG_NOSYSTEM": "1",
    "GIT_AUTHOR_NAME": "Test",
    "GIT_AUTHOR_EMAIL": "test@example.invalid",
    "GIT_COMMITTER_NAME": "Test",
    "GIT_COMMITTER_EMAIL": "test@example.invalid",
}


class Rebase(unittest.TestCase):
    def setUp(self) -> None:
        patcher = mock.patch.dict(os.environ, GIT_ENVIRONMENT)
        patcher.start()
        self.addCleanup(patcher.stop)
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.remote = os.path.join(temporary.name, "remote.git")
        self.clone = os.path.join(temporary.name, "clone")
        self.clock = 1_700_000_000
        subprocess.run(["/usr/bin/git", "init", "--quiet", "--bare", "--initial-branch=main", self.remote], check=True)
        subprocess.run(["/usr/bin/git", "clone", "--quiet", self.remote, self.clone], check=True, capture_output=True)
        self.commit("first commit on main")
        self.git("push", "--quiet", "origin", "main")
        self.git("remote", "set-head", "origin", "main")

    def git(self, *arguments: str) -> str:
        return subprocess.run(
            ["/usr/bin/git", "-C", self.clone, *arguments], check=True, capture_output=True, text=True
        ).stdout.strip()

    def commit(self, message: str) -> None:
        # Distinct dates keep `rev-list` order fixed: each commit is newer than the one before.
        self.clock += 60
        date = f"@{self.clock} +0000"
        with mock.patch.dict(os.environ, {"GIT_AUTHOR_DATE": date, "GIT_COMMITTER_DATE": date}):
            self.git("commit", "--quiet", "--allow-empty", "-m", message)

    def push_unrelated_branch(self) -> None:
        """Push an old branch whose commits no default branch contains and the rebase does not touch."""
        self.git("switch", "--quiet", "-c", "old-feature", "main")
        self.commit("old work nobody merged")
        self.git("push", "--quiet", "origin", "old-feature")

    def test_ask_names_only_the_branch_that_holds_the_rewritten_commits(self) -> None:
        self.push_unrelated_branch()
        self.git("switch", "--quiet", "-c", "feature", "main")
        self.commit("feature one")
        self.commit("feature two")
        self.git("push", "--quiet", "origin", "feature")

        verdict, reason = guard.decide("git rebase origin/main", self.clone)

        self.assertEqual(verdict, "ask")
        self.assertIn("2 pushed commit(s) on origin/feature,", reason)
        self.assertNotIn("old-feature", reason)

    def test_ask_names_the_branch_when_only_part_of_the_range_is_pushed(self) -> None:
        self.push_unrelated_branch()
        self.git("switch", "--quiet", "-c", "feature", "main")
        self.commit("feature one")
        self.git("push", "--quiet", "origin", "feature")
        self.commit("feature two, local only")

        verdict, reason = guard.decide("git rebase origin/main", self.clone)

        self.assertEqual(verdict, "ask")
        self.assertIn("1 pushed commit(s) on origin/feature,", reason)
        self.assertNotIn("old-feature", reason)

    def test_rebase_of_local_commits_stays_silent(self) -> None:
        self.push_unrelated_branch()
        self.git("switch", "--quiet", "-c", "feature", "main")
        self.commit("feature one, local only")

        self.assertIsNone(guard.decide("git rebase origin/main", self.clone))


if __name__ == "__main__":
    unittest.main()
