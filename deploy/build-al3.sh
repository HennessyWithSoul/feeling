#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
target=dist/al3
mkdir -p "$target"/wheels "$target"/cabo "$target"/ai
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o "$target/feeling-amd64" .
.venv/bin/python -m pip download --only-binary=:all: --python-version 3.11 --implementation cp --abi cp311 --platform manylinux_2_28_x86_64 --platform manylinux_2_27_x86_64 --platform manylinux_2_17_x86_64 --platform manylinux2014_x86_64 --dest "$target/wheels" onnxruntime==1.22.1 numpy==2.2.6
.venv/bin/python ai/export_v7.py "$target/champion_v7.onnx"
cp .third-party/Cabo/cabo/__init__.py .third-party/Cabo/cabo/ref_env.py .third-party/Cabo/cabo/rules.py "$target/cabo/"
cp ai/worker.py "$target/ai/"
cp deploy/install-al3.sh deploy/feeling.service deploy/feeling.env.example lucide-LICENSE ALINUX.md "$target/"
sed '/^\[Service\]/a\
Environment=CABO_ONNX=/opt/feeling/champion_v7.onnx\
Environment=OPENBLAS_NUM_THREADS=1\
Environment=OMP_NUM_THREADS=1\
MemoryMax=420M
' deploy/feeling-ai.service > "$target/feeling-ai.service"
cd "$target"
shasum -a 256 feeling-amd64 ai/*.py cabo/*.py wheels/*.whl champion_v7.onnx *.service feeling.env.example lucide-LICENSE > SHA256SUMS
COPYFILE_DISABLE=1 tar -czf ../feeling-alinux3-x86_64.tar.gz .
