"""Build the trial using the same checked asset inputs as the mobile website."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
trial = root / '.trial'
# A changed client gets a separate directory, keeping in-use previews readable.
inputs = [root / 'source/public-build.json', root / 'source/mobile-web/build.py',
          root / 'source/local-trial/prepare-drawing.py']
fingerprint = sha256(b''.join(p.read_bytes() for p in inputs)).hexdigest()[:16]
site = trial / ('client-' + fingerprint)
if not (site / 'mobile/index.html').is_file() or not (site / '.complete').is_file():
    from tempfile import TemporaryDirectory
    trial.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=trial, prefix='prepare-') as work:
        output = Path(work) / 'site'
        subprocess.run([sys.executable, root / 'source/mobile-web/build.py', output], check=True)
        (output / '.complete').write_text(fingerprint, encoding='ascii')
        if site.exists():
            raise RuntimeError('The trial directory already exists without a completed build receipt.')
        output.rename(site)
(trial / 'drawing-client.txt').write_text(site.name, encoding='ascii')
print('Drawing trial:', site)
