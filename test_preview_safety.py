"""Safety checks for the public local preview; standard library only."""

import io
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
from unittest.mock import Mock, patch

import control


class PreviewWorkspaceTests(unittest.TestCase):
    def test_named_workspace_is_confined_and_reopens_its_own_files(self):
        with tempfile.TemporaryDirectory(prefix=".isolation-test-", dir=Path(__file__).parent) as folder:
            root = Path(folder)
            with patch.object(control, "WORKSPACE", root):
                database = control.database("local")
                self.assertEqual(database, root / ".platform-dev" / "control-local" / "control.sqlite3")
                self.assertEqual(control.database("local"), database)
                self.assertEqual((database.parent / "format").read_bytes(), b"AudaCity-Control-1")
                self.assertTrue(database.is_file())

    def test_preexisting_workspace_files_are_refused_and_preserved(self):
        with tempfile.TemporaryDirectory(prefix=".isolation-test-", dir=Path(__file__).parent) as folder:
            root = Path(folder)
            profile = root / ".platform-dev" / "control-local"
            profile.mkdir(parents=True)
            sentinel = profile / "unrecognized.bin"
            sentinel.write_bytes(b"keep")
            with patch.object(control, "WORKSPACE", root):
                with self.assertRaises(control.Refused):
                    control.database("local")
            self.assertEqual(sentinel.read_bytes(), b"keep")

    def test_profile_name_cannot_select_an_arbitrary_path(self):
        with tempfile.TemporaryDirectory(prefix=".isolation-test-", dir=Path(__file__).parent) as folder:
            root = Path(folder)
            with patch.object(control, "WORKSPACE", root):
                with self.assertRaises(ValueError):
                    control.database("../outside")
            self.assertEqual(list(root.iterdir()), [])


class PreviewHttpBoundaryTests(unittest.TestCase):
    @staticmethod
    def request(path="/", authority="127.0.0.1:52000", headers=""):
        server = SimpleNamespace(server_address=("127.0.0.1", 52000), assets={})
        incoming = io.BytesIO(f"GET {path} HTTP/1.0\r\nHost: {authority}\r\n{headers}\r\n".encode())
        sock = Mock()
        sock.makefile.return_value = incoming
        control.Handler(sock, ("127.0.0.1", 1), server)
        return b"".join(call.args[0] for call in sock.sendall.call_args_list)

    def test_only_same_origin_requests_are_accepted(self):
        self.assertTrue(self.request().startswith(b"HTTP/1.0 404"))
        self.assertTrue(self.request(authority="example.invalid").startswith(b"HTTP/1.0 403"))
        self.assertTrue(self.request(headers="Forwarded: for=other\r\n").startswith(b"HTTP/1.0 403"))
        self.assertTrue(self.request(headers="X-Forwarded-For: 203.0.113.8\r\n").startswith(b"HTTP/1.0 403"))

    def test_static_asset_names_are_allowlisted(self):
        with tempfile.TemporaryDirectory(prefix=".isolation-test-", dir=Path(__file__).parent) as folder:
            root = Path(folder)
            allowed = root / "main.js"
            allowed.touch()
            other = root / "private.js"
            other.touch()
            self.assertTrue(control.is_asset(allowed))
            self.assertFalse(control.is_asset(other))
            linked = root / "main.css"
            linked.hardlink_to(other)
            self.assertFalse(control.is_asset(linked))


if __name__ == "__main__":
    unittest.main()
