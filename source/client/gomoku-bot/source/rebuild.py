"""Rebuild the bundled classic, single-threaded Rapfi from the supplied source tree.
Use the Emscripten 3.1.64 environment, CMake 3.31.6 and Ninja on PATH.
"""
import argparse
from pathlib import Path
import os
import shutil
import subprocess
import zipfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('tree', type=Path, help='Directory with Rapfi/ and Networks/, or new folder to extract the supplied archive into')
parser.add_argument('build', type=Path, help='Temporary CMake build directory')
parser.add_argument('output', type=Path, help='Destination for rapfi-single.js, rapfi-single.wasm, rapfi.data')
args = parser.parse_args()
tree = args.tree.resolve()
if not (tree/'Rapfi'/'CMakeLists.txt').is_file():
    if tree.exists() and any(tree.iterdir()):
        parser.error('Choose an empty directory for extraction.')
    with zipfile.ZipFile(Path(__file__).with_name('rapfi-source.zip')) as archive:
        archive.extractall(tree)
net = tree/'Networks'
source_config = (net/'config-example'/'config-gomocalc.toml').read_text(encoding='utf8')
# Use the engine's original hand-tuned evaluator and table; omit all NNUE sections and weights.
keep = True
lines = []
for line in source_config.splitlines():
    if line.lstrip().startswith('['):
        keep = not line.lstrip().lstrip('[').startswith('model.evaluator')
    if keep:
        lines.append(line)
(net/'config-classical.toml').write_bytes(('\n'.join(lines)+'\n').encode())
(net/'wasm_preloads.txt').write_bytes(b'config-classical.toml@config.toml\nclassical/model210901.bin@model210901.bin\n')
cmake = os.environ.get('RAPFI_CMAKE') or shutil.which('cmake')
toolchain = os.environ.get('RAPFI_CMAKE_TOOLCHAIN')
if not toolchain:
    emcc = shutil.which('emcc') or shutil.which('emcc.bat')
    if not emcc:
        parser.error('Activate Emscripten 3.1.64 first.')
    toolchain = str(Path(emcc).parent/'cmake/Modules/Platform/Emscripten.cmake')
if not cmake or not shutil.which('ninja'):
    parser.error('CMake and Ninja are required.')
env = dict(os.environ, SOURCE_DATE_EPOCH='1728656909', PYTHONUTF8='1')
build = args.build.resolve()
opts = ['-DCMAKE_BUILD_TYPE=Release','-DNO_COMMAND_MODULES=ON','-DNO_MULTI_THREADING=ON',
        '-DUSE_SSE=OFF','-DUSE_AVX2=OFF','-DUSE_AVX512=OFF','-DUSE_BMI2=OFF','-DUSE_VNNI=OFF',
        '-DUSE_WASM_SIMD=OFF','-DUSE_WASM_SIMD_RELAXED=OFF']
subprocess.run([cmake,'-S',str(tree/'Rapfi'),'-B',str(build),'-G','Ninja','-DCMAKE_MAKE_PROGRAM='+shutil.which('ninja'),'-DCMAKE_TOOLCHAIN_FILE='+toolchain,*opts],env=env,check=True)
subprocess.run([cmake,'--build',str(build),'--parallel','6'],env=env,check=True)
args.output.mkdir(parents=True,exist_ok=True)
for src,dst in [('rapfi-single.js','rapfi-single.js'),('rapfi-single.wasm','rapfi-single.wasm'),('rapfi-single.data','rapfi.data')]:
    shutil.copyfile(build/src, args.output/dst)
