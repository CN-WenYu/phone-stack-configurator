"""Check the assembled joint in the plane of the split arms (dimensions in mm)."""

import unittest

from shapely.affinity import scale, translate
from shapely.geometry import Polygon

from src.stack_locks import PIN_BASE, PIN_BITES, PIN_GAPS, PIN_SOCKET, PIN_THROAT, separate_pin_outline


class PinFitTests(unittest.TestCase):
    def test_mirrored_pin_fits_at_both_axial_limits(self):
        wall = [(w, d) for d, w, _ in PIN_SOCKET]
        half = Polygon(wall + [(-x, y) for x, y in reversed(wall)])
        cavity = half.union(scale(half, 1, -1, origin=(0, 0)))
        travel = PIN_SOCKET[-1][0] - PIN_BASE
        self.assertAlmostEqual(travel, .15)
        for gap in PIN_GAPS:
            for bite in PIN_BITES:
                with self.subTest(gap=gap, bite=bite):
                    pin = separate_pin_outline(gap, bite)
                    mirror = scale(pin, 1, -1, origin=(0, 0))
                    self.assertLess(pin.symmetric_difference(mirror).area, 1e-10)
                    self.assertAlmostEqual(pin.bounds[2] - PIN_THROAT, bite)
                    for offset in (-travel, 0, travel):
                        seated = translate(pin, yoff=offset)
                        self.assertLess(seated.difference(cavity).area, 1e-10, offset)
