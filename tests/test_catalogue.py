# SPDX-License-Identifier: MPL-2.0
import unittest

from src.catalogue import Catalogue


class Access(unittest.TestCase):
    def setUp(self):
        self.catalogue = Catalogue()
        self.addCleanup(self.catalogue.close)
        self.catalogue.apply(1)

    def ids(self, term, audience="public"):
        return [row["id"] for row in self.catalogue.search(audience, term)]

    def test_baseline(self):
        self.assertEqual(self.ids("Hall"), ["S42", "V02"])
        self.assertEqual(self.ids("bass"), ["C04", "E09", "F17", "S42", "T08"])
        self.assertEqual(len(self.ids("Quartet")), 7)

    def test_update(self):
        self.catalogue.apply(2)
        self.assertEqual(self.ids("Quartet"), ["P21", "V02"])
        self.assertEqual(self.ids("Hall"), ["V02"])
        self.assertEqual(self.ids("bass"), [])
        self.assertEqual(self.ids("Quartet", "staff"),
                         ["C04", "E09", "F17", "P21", "S42", "T08", "V02"])
