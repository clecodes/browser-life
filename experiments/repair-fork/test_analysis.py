import unittest
from analyze import sign_tail, holm, compare, analyze, ARMS


class PairedTests(unittest.TestCase):
    def test_tail(self):
        self.assertEqual(sign_tail(0,0),1)
        self.assertEqual(sign_tail(4,1),6/32)
        self.assertEqual(sign_tail(10,0),1/1024)
        t=[dict(p=v) for v in [0.9,0.01,0.011,0.03]]
        holm(t)
        self.assertEqual([i["holm"] for i in t],[.9,.04,.04,.06])

    def test_clean_and_censored(self):
        r=compare([dict(P=p,AB=a,clean_P=int(p<2050),clean_AB=int(a<2050))
                   for p,a in [(2050,500),(300,200),(2050,2050),(500,2050)]],"P")
        self.assertEqual((r["rescued"],r["lost"],r["ties"],r["median"],r["median_all"]),(1,1,1,50,0))
        self.assertEqual(r["median_both_clean"],100)

    def test_single_edit_is_sufficient(self):
        rows=[]
        for p in range(1,10):
            for seed in range(74301,74333):
                r=dict(path=p,cluster=4,seed=seed,silent=1,eligible=1,P=350,A=350,B=200,AB=200,intact_P=500,intact_AB=500)
                for a in ARMS:
                    r["clean_"+a]=r["light_"+a]=1
                rows.append(r)
        for item in analyze(rows):
            self.assertTrue(item["supported_vs_parent"])
            self.assertFalse(item["practical_two_edit"])
        with self.assertRaises(ValueError):
            analyze(rows[1:])


if __name__ == "__main__":
    unittest.main()
