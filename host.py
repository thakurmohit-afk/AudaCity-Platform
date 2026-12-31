"""Shared loopback and local workspace path guards."""
from pathlib import Path
import re
import stat

WORKSPACE = Path(__file__).absolute().parent
RESERVED = {"audacityhost", "arcrelaypilot", "audacityplayer"}
LOOPBACK = "127.0.0.1"


def check_parent(path):
    """Reject redirects before following any component, including NTFS junctions."""
    if not path.is_absolute() or path.drive.startswith("\\"):
        raise ValueError("A local checkout is required")
    for part in (*reversed(path.parents), path):
        if part.name.lower().rstrip(" .") in RESERVED or part.name == "..":
            raise ValueError("Reserved runtime path")
        try:
            info = part.lstat()
        except FileNotFoundError:
            if part == path:
                return False
            raise
        if (not stat.S_ISDIR(info.st_mode)
                or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
                or part.resolve(strict=True) != part):
            raise ValueError("Development requires ordinary directories without aliases")
    return True


def validate_profile(name):
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,39}", name) or name in RESERVED:
        raise ValueError("Choose a short lowercase profile name, never a path")
