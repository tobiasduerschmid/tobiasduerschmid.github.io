"""Build the offline command-line adapter with Epic's locally installed SDK."""
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
ENGINE = Path(os.environ.get('UE_ENGINE','/Users/Shared/Epic Games/UE_5.9/Engine'))
DNA = Path(os.environ.get('CREW_HEAD_DNA',
            ENGINE/'Plugins/MetaHuman/MetaHumanCoreTechLib/Content/ArchetypeDNA/SKM_Face.dna'))
SDK = ENGINE/'Plugins/Animation/RigLogic/Source/RigLogicLib'
CACHE = HERE.parents[3]/'study/keylight/contact'
TOOL = CACHE/'evaluate'
FLAGS = ['-std=c++20','-O1','-DRL_BUILD_WITH_XYZ_ROTATION_ORDER','-DRL_BUILD_WITH_HALF_FLOATS',
         '-DTRIO_MMAP_AVAILABLE','-DRL_AUTODETECT_SSE','-DRL_AUTODETECT_HALF_FLOATS',
         '-I'+str(SDK/'Public'),'-I'+str(SDK/'Private')]


def compile_unit(source):
    path = CACHE/'objects'/('_'.join(source.relative_to(SDK).parts)+'.o')
    if not path.exists() or path.stat().st_mtime < source.stat().st_mtime:
        subprocess.run(['clang++',*FLAGS,'-c',source,'-o',path],check=True)
    return path


def build():
    if not (SDK/'Public/riglogic/RigLogic.h').is_file():
        raise FileNotFoundError('Set UE_ENGINE to the installed Unreal Engine directory.')
    (CACHE/'objects').mkdir(exist_ok=True,parents=True)
    units = sorted(p for p in (SDK/'Private').rglob('*.cpp') if p.parent!=SDK/'Private')
    with ThreadPoolExecutor(max_workers=2) as workers:
        compiled = list(workers.map(compile_unit,units))
    sources = [HERE/'riglogic.cpp',*compiled]
    if not TOOL.exists() or any(p.stat().st_mtime>TOOL.stat().st_mtime for p in sources):
        subprocess.run(['clang++',*FLAGS,*sources,'-o',TOOL],check=True)


if __name__=='__main__':
    build()
