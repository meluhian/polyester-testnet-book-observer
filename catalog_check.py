"""Compare common fields only, not vendor-private or transport-specific data."""
import argparse
import json
import re

DECIMALS = (
    "tickSize", "stepSize", "minQtyBase", "minNotionalQuote",
    "maxLimitQtyBase", "maxMarketQtyBase", "maxOrderNotionalQuote", "maxMarketNotionalQuote"
)
OPTIONAL = set(DECIMALS[4:])
STATUSES = {"UNSPECIFIED", "ENABLED", "DISABLED", "HALTED", "REMOVED", "PREVIEW", "DELISTED", "CANCEL_ONLY"}

def decimal(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", value):
        raise ValueError(f"Bad catalog decimal: {value!r}")
    base, _, remainder = value.partition(".")
    remainder = remainder.rstrip("0")
    return (base.lstrip("0") or "0") + (("." + remainder) if remainder else "")

def spot_id(value):
    if type(value) is not int or not 1 <= value <= 4294967295:
        raise ValueError("Invalid symbolId")
    return value

def index(rows, key, transform):
    result = {}
    for row in rows:
        name = key(row)
        if name in result:
            raise ValueError(f"Duplicate catalog key: {name!r}")
        result[name] = transform(row)
    return result

def pair(r):
    status = r.get("status")
    if isinstance(status, str) and status.startswith("PAIR_STATUS_") and status[12:] in STATUSES:
        status = status[12:]
    out = {k:r[k] for k in ("symbol", "baseAsset", "quoteAsset")}
    out["status"] = status
    for k in DECIMALS:
        out[k] = None if k in OPTIONAL and k not in r else decimal(r[k])
    return out

def asset(r):
    value = r.get("includedInEquity")
    if "includedInEquity" in r and type(value) is not bool:
        raise ValueError("Invalid includedInEquity")
    return {"includedInEquity":value, "quantityScale":r.get("quantityScale")}

def view(data):
    return {
        "pairs":index(data["pairs"], lambda r: spot_id(r["symbolId"]), pair),
        "assets":index(data["assets"], lambda r:r["asset"], asset),
        "maxOpenOrdersTotal":data.get("maxOpenOrdersTotal"),
    }

def compare(rest, rpc):
    t = [d["tsSec"] for d in (rest,rpc)]
    if not all(isinstance(x,str) and re.fullmatch(r"[0-9]+",x) and int(x)<2**64 for x in t):
        raise ValueError("Invalid catalog tsSec")
    a,b = view(rest),view(rpc)
    diffs = []
    for group in ("assets","pairs"):
        for key in sorted(set(a[group])|set(b[group])):
            left,right=a[group].get(key),b[group].get(key)
            if left != right:
                fields=sorted(k for k in (set(left)|set(right)) if left.get(k)!=right.get(k)) if left and right else ["presence"]
                diffs.append({"group":group,"key":key,"fields":fields})
    if a["maxOpenOrdersTotal"] != b["maxOpenOrdersTotal"]:
        diffs.append({"group":"limits","fields":["maxOpenOrdersTotal"]})
    skew=abs(int(t[0])-int(t[1]))
    result=("inconclusive_snapshot_skew" if skew>10 else "observed_differences") if diffs else ("inconclusive_snapshot_skew" if skew>10 else "selected_fields_match")
    return {"result":result,"snapshotSkewSeconds":skew,"restPairs":len(a["pairs"]),"connectPairs":len(b["pairs"]),"differences":diffs}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("rest", help="Saved successful REST JSON snapshot")
    parser.add_argument("connect", help="Saved successful ConnectRPC JSON snapshot")
    args = parser.parse_args()
    try:
        with open(args.rest, encoding="utf-8") as f:
            left = json.load(f)
        with open(args.connect, encoding="utf-8") as f:
            right = json.load(f)
        result = compare(left, right)
    except (OSError, ValueError, TypeError, KeyError):
        parser.exit(1, "catalog_check: expected two readable, valid catalog snapshots\n")
    print(json.dumps(result, indent=2, sort_keys=True))
