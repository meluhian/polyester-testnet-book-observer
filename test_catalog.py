import copy
import unittest
from catalog_check import compare, decimal, view

def fixture():
    return {
        "tsSec":"1796792356",
        "maxOpenOrdersTotal":100,
        "assets":[{"asset":"BTC","includedInEquity":False,"quantityScale":8}],
        "pairs":[{"symbolId":4000000000,"symbol":"BTC-USDT","baseAsset":"BTC","quoteAsset":"USDT",
                  "status":"ENABLED","tickSize":"0.10","stepSize":"0.000100","minQtyBase":"0.0001",
                  "minNotionalQuote":"5","maxLimitQtyBase":"10"}],
    }

class CompareTests(unittest.TestCase):
    def test_wire_enum_and_decimal(self):
        a,b=fixture(),fixture()
        b["pairs"][0].update(status="PAIR_STATUS_ENABLED",tickSize="0.1",minNotionalQuote="5.0")
        self.assertEqual(compare(a,b)["result"],"selected_fields_match")
    def test_preserve_unknown_equity(self):
        a,b=fixture(),fixture()
        del b["assets"][0]["includedInEquity"]
        self.assertEqual(compare(a,b)["differences"][0]["fields"],["includedInEquity"])
    def test_absent_limit_not_zero(self):
        a,b=fixture(),fixture()
        b["pairs"][0]["maxMarketQtyBase"]="0"
        self.assertEqual(compare(a,b)["differences"][0]["fields"],["maxMarketQtyBase"])
    def test_cache_skew_not_a_bug(self):
        a,b=fixture(),fixture()
        b["tsSec"]="1796792370"
        b["pairs"][0]["tickSize"]="1"
        self.assertEqual(compare(a,b)["result"],"inconclusive_snapshot_skew")
    def test_dont_trust_large_number_coercion(self):
        self.assertEqual(decimal("999999999999999999.00000000001"),"999999999999999999.00000000001")
        with self.assertRaises(ValueError): decimal(0.1)
    def test_reject_duplicate_keys(self):
        a=fixture()
        a["pairs"].append(copy.deepcopy(a["pairs"][0]))
        with self.assertRaises(ValueError): view(a)
    def test_problem_document_not_compared(self):
        with self.assertRaises(KeyError): compare(fixture(),{"status":503,"code":"UNAVAILABLE"})
    def test_unknown_enum_not_collapsed(self):
        a,b=fixture(),fixture()
        a["pairs"][0]["status"]="SOME_FUTURE_STATE"
        b["pairs"][0]["status"]="PAIR_STATUS_SOME_FUTURE_STATE"
        self.assertEqual(compare(a,b)["result"],"observed_differences")
