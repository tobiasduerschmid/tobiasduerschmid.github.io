"""Runs several scripts in one editor: SG_CHAIN="a.py b.py" ./ue.sh chain.py <log name> [gpu]"""
import os, runpy, traceback
import unreal as ue
here = os.path.dirname(__file__)
for name in os.environ['SG_CHAIN'].split():
    try: runpy.run_path(os.path.join(here, name), run_name='__main__')
    except Exception: ue.log_error(traceback.format_exc())
ue.SystemLibrary.quit_editor()
