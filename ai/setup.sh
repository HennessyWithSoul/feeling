#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
rev=143d2cf67c7221d1d1606e946db692a72932a64f
mkdir -p .third-party
repo=.third-party/Cabo
if [ ! -d "$repo/.git" ]; then
 git init -q "$repo"
 git -C "$repo" remote add origin https://github.com/jiang-bo-yue/Cabo.git
fi
if ! git -C "$repo" cat-file -e "$rev^{commit}" 2>/dev/null; then
 git -C "$repo" fetch --depth=1 origin "$rev"
fi
git -C "$repo" checkout --detach "$rev"
python3 -c 'import sys;assert sys.version_info >= (3,11), "Python 3.11+ required"'
python3 -m venv .venv
.venv/bin/python -m pip install 'numpy>=1.26,<3'
if [ "$(uname)" = Linux ]; then
 .venv/bin/python -m pip install 'torch>=2.6,<3' --index-url https://download.pytorch.org/whl/cpu
else
 .venv/bin/python -m pip install 'torch>=2.6,<3'
fi
