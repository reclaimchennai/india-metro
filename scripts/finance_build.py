"""
Metro finances for /db: rebuilds the metro-financials dataset (github.com/reclaimchennai/metro-financials,
every figure read from the operators' audited annual reports with its page) and copies
data/finance.json to public/db/finance.json.

usage: python3 scripts/finance_build.py [path/to/metro-financials]
"""
import os, shutil, subprocess, sys

SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Desktop/projects/metro-financials')
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'db', 'finance.json')
subprocess.run([sys.executable, os.path.join(SRC, 'scripts', 'build.py')], check=True)
shutil.copyfile(os.path.join(SRC, 'data', 'finance.json'), OUT)
print('→', OUT)
