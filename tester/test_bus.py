"""python3 -m unittest tester/test_bus.py: the tester takes only the rows addressed to it (a throwaway bus home)."""
import json
import os
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))


class Take(unittest.TestCase):
    def test_only_its_own_rows(self):
        with tempfile.TemporaryDirectory() as d:
            os.environ["AGENT_BUS_HOME"] = d
            import bus
            rows = [{"id": "1", "to_agent": "nina-tester", "body": "{}"}, {"id": "2", "to_agent": "claudia", "body": "x"},
                    {"id": "3", "body": "shared by the host"}]
            (pathlib.Path(d) / "inbox.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows) + "not json\n")
            got = bus.take("nina-tester")
            self.assertEqual([r["id"] for r in got], ["1"])
            left = (pathlib.Path(d) / "inbox.jsonl").read_text().splitlines()
            # CONTROL: another agent's row, a host-shared row and an unreadable line all stay for their readers
            self.assertEqual(len(left), 3)
            self.assertIn("not json", left)
            self.assertEqual(json.loads((pathlib.Path(d) / "read.jsonl").read_text())["id"], "1")
            self.assertEqual(bus.take("nina-tester"), [])


if __name__ == "__main__":
    unittest.main()
