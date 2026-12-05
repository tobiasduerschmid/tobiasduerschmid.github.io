"""Tests of the handler checks' harness, `studio_checks.py`: a failed check names the difference in the words of the
specification, and a check runs the code as it is on disk now. Run with `npm run check:architecture-studio-code`.
"""
from __future__ import annotations

import os
import py_compile
import shutil
import subprocess
import sys
import tempfile
import textwrap
import unittest
from dataclasses import dataclass
from importlib.util import cache_from_source
from pathlib import Path

FOLDER = Path(__file__).resolve().parents[3] / "js" / "architecture-studio" / "code-frameworks" / "python"
sys.path.insert(0, str(FOLDER))

from studio_checks import check_handler  # noqa: E402
from studio_framework import Component, Output  # noqa: E402


@dataclass(eq=False)
class Frame:
    request_id: str | None = None
    request_class: str | None = None


class Decoder(Component):
    """Sends on retry where its specification sends on decoded."""

    def __init__(self) -> None:
        super().__init__()
        self.decoded: Output[Frame] = Output(self)
        self.retry: Output[Frame] = Output(self)

    async def on_decode(self, frame: Frame) -> None:
        await self.work(820)
        await self.retry.send(frame)


class Messages(unittest.TestCase):
    def test_a_failed_check_names_the_difference_as_the_specification_says_it(self) -> None:
        expected = {"works_ms": 820, "draws": None, "sends": [("decoded", "decoded", "Frame")], "timers": [],
                    "ports": {"decoded": "decoded", "retry": "retry", "on_decode": "decode"}}
        with self.assertRaises(AssertionError) as failed:
            check_handler(Decoder, "on_decode", state=None, request_class=None, alternative=0, expected=expected,
                          event=Frame)
        self.assertEqual(str(failed.exception), "Sent on retry; the specification sends on decoded.")


class Freshness(unittest.TestCase):
    def test_a_check_runs_an_edit_that_keeps_the_size_and_the_time_of_the_file(self) -> None:
        # The edit keeps the file's size and modification time, which is all a cached bytecode file is checked by:
        # the check must still run the edited source, not a stale cache.
        with tempfile.TemporaryDirectory() as folder:
            for name in ("studio_framework.py", "studio_platform.py", "studio_checks.py"):
                shutil.copy(FOLDER / name, folder)
            source = Path(folder) / "decoder.py"
            source.write_text("VALUE = 1\n")
            stamp = os.stat(source).st_mtime_ns
            py_compile.compile(str(source), cfile=cache_from_source(str(source)))
            script = textwrap.dedent("""
                import sys
                from studio_checks import fresh
                first, = fresh("decoder.VALUE")
                with open("decoder.py", "w") as file:
                    file.write("VALUE = 2\\n")
                import os
                os.utime("decoder.py", ns=(%d, %d))
                second, = fresh("decoder.VALUE")
                print(first, second)
            """ % (stamp, stamp))
            environment = {key: value for key, value in os.environ.items() if key != "PYTHONDONTWRITEBYTECODE"}
            run = subprocess.run([sys.executable, "-c", script], cwd=folder, capture_output=True, text=True,
                                 env=environment, check=False)
            self.assertEqual(run.stdout.split(), ["1", "2"], run.stderr)

    def test_a_check_leaves_bytecode_writing_as_it_found_it(self) -> None:
        # The tutorial runs a check in the same interpreter as the student's other scripts: whether Python writes
        # bytecode afterwards is theirs to decide, not the check's.
        with tempfile.TemporaryDirectory() as folder:
            for name in ("studio_framework.py", "studio_platform.py", "studio_checks.py"):
                shutil.copy(FOLDER / name, folder)
            (Path(folder) / "decoder.py").write_text("VALUE = 1\n")
            script = textwrap.dedent("""
                import sys
                from studio_checks import fresh
                for setting in (False, True):
                    sys.dont_write_bytecode = setting
                    fresh("decoder.VALUE")
                    print(sys.dont_write_bytecode)
            """)
            run = subprocess.run([sys.executable, "-c", script], cwd=folder, capture_output=True, text=True,
                                 check=False)
            self.assertEqual(run.stdout.split(), ["False", "True"], run.stderr)


if __name__ == "__main__":
    unittest.main()
