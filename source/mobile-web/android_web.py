"""Stage the prior official Android web client beside the new browser release."""

from hashlib import sha256
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

HERE = Path(__file__).parent
VERSION = "8.2.8"
COMMIT = "4c97bc9d21fb0fdbdf115e15b6bd97a072f4a739"
SHA256 = "767a1c636e8711af5d44d2aeb309eccb88156942ac11412bf1373a4d741d6f9a"


def stage_android_web(out):
    frozen = HERE / f"android-web-{VERSION}.zip"
    if sha256(frozen.read_bytes()).hexdigest() != SHA256:
        raise ValueError(f"Expected the pinned Android web snapshot from {COMMIT}")
    target = out / f"mobile-android-{VERSION}"
    with ZipFile(frozen) as snapshot:
        for info in snapshot.infolist():
            name = PurePosixPath(info.filename)
            if name.is_absolute() or any(p.startswith(".") or "\\" in p for p in name.parts):
                raise ValueError(f"Unexpected file in the Android snapshot: {name}")
            file = target.joinpath(*name.parts)
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(snapshot.read(info))
    if f'data-client-build="{VERSION}"' not in (target / "index.html").read_text(encoding="utf8"):
        raise ValueError("Unexpected Android web entry version")
    client = target / f"assets-{VERSION}/client"
    garden = client / "garden.js"
    script = garden.read_bytes()
    audience = b"/api/v640/workspace?client=mobile-web"
    if script.count(audience) != 2:
        raise ValueError("Unexpected Android account workspace routes")
    garden.write_bytes(script.replace(audience, audience+b"-8.2.8"))
    drawing = client / "drawing-party.js"
    script = drawing.read_text(encoding="utf8")
    state = 'p.revealed?"已经揭晓":p.deadline<=now?"等第一位好友猜过再揭晓":(new Date(p.deadline).toDateString()===new Date(now).toDateString()?"今天 ":"明天 ")+stamp(p.deadline)+" 揭晓"'
    if script.count(state) != 1:
        raise ValueError("Unexpected Android drawing status")
    drawing.write_bytes(script.replace(state, 'p.revealed?"已经揭晓":"等待揭晓"').encode("utf8"))
    social = client / "social-v8-api.js"
    script = social.read_bytes()
    returned = b"throw error}return data}"
    if script.count(returned) != 1:
        raise ValueError("Unexpected Android social response parser")
    social.write_bytes(script.replace(returned,
        b'throw error}if(params.view==="home"&&data.unread)data.unread.garden-=data.unread.drawing||0;return data}'))
    (out / "mobile/android-entry.html").write_bytes((HERE / "android-entry.html").read_bytes())
