import unittest

from analyze import comparison, score_pair


def sample(*times):
    return [{"time": t, "clean": t != 2050} for t in times]


class AnalysisTest(unittest.TestCase):
    def test_controls(self):
        p = sample(1000, 900, 750)
        ab = sample(900, 800, 650)
        self.assertTrue(score_pair([p, p, p, ab], True)["qualifies"])
        self.assertFalse(score_pair([p, p, p, ab], False)["qualifies"])
        self.assertFalse(score_pair([p, p, ab, ab], True)["qualifies"])
        self.assertFalse(
            score_pair([p, p, ab, sample(100, 100, 100)], True)["qualifies"]
        )
        self.assertFalse(score_pair([p, p, p, sample(50, 50, 2050)], True)["qualifies"])

    def test_sign_test_excludes_ties(self):
        p = sample(100, 200, 300, 400, 500)
        self.assertEqual(comparison(p, p)["p"], 1)
        result = comparison(sample(50, 200, 400, 300, 300), p)
        self.assertEqual(result["p"], 5 / 16)
        self.assertEqual(result["ties"], 1)
        self.assertEqual(result["saved"], 50)


if __name__ == "__main__":
    unittest.main()
