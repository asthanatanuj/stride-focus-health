"""Build Stride's redistributable food catalog. Python 3.11+, standard library only.

Raw downloads live outside the checkout. No provider keys or paid/live API data
are used here. See data/food-catalog/sources.json for pinned sources and hashes.
"""
import argparse
import collections
import csv
import datetime as dt
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
import re
import sqlite3
import unicodedata
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[2]
VERSION = "2026-12-07"
FIELDS = ["calories", "protein", "carbs", "fat"]
SOURCES = {
    "foundation": {"name": "USDA Foundation", "collection": "general", "license": "Public domain", "url": "https://fdc.nal.usda.gov/", "release": "2026-10-29"},
    "legacy": {"name": "USDA SR Legacy", "collection": "general", "license": "Public domain", "url": "https://fdc.nal.usda.gov/", "release": "2018-04"},
    "survey": {"name": "USDA FNDDS", "collection": "general", "license": "Public domain", "url": "https://fdc.nal.usda.gov/", "release": "2024-10-31", "note": "2021–2023 survey foods"},
    "indian": {"name": "TheBarbellCrew Indian foods", "collection": "indian", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0/", "url": "https://doi.org/10.5281/zenodo.24242844", "release": "2026-11-15", "attribution": "Challa, Surya / TheBarbellCrew (2026), 5,000+ Indian Foods Nutrition and Macronutrient Dataset, CC BY 4.0", "note": "Community compilation; regional recipes and brand estimates. Not independently laboratory verified. USDA-derived duplicates removed."},
    "katori": {"name": "Katori Indian recipes", "collection": "indian", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0/", "url": "https://getkatori.com/data", "release": "2026.11.17", "attribution": "Data: Katori Indian food nutrition dataset, getkatori.com/data (CC BY 4.0)", "note": "Recipe estimates for home, restaurant and dhaba preparations; not a specific restaurant's published menu."},
    "menustat": {"name": "MenuStat historical U.S. menus", "collection": "restaurant", "license": "CC0 1.0", "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/", "url": "https://doi.org/10.7910/DVN/K4NYTR", "release": "2008–2018", "attribution": "MenuStat, Annual Data, Harvard Dataverse, doi:10.7910/DVN/K4NYTR, CC0 1.0", "note": "Historical chain menus. Latest observation retained per chain/item; year shown on every entry. Not a current menu guarantee."},
    "branded": {"name": "USDA Branded foods", "collection": "grocery", "license": "Public domain", "url": "https://fdc.nal.usda.gov/", "release": "2026-10-29", "note": "Manufacturer label data. Latest record per barcode and market, including products no longer sold. Check the current package."},
}


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def text(value):
    value = str(value or "").strip()
    # Some older MenuStat files mix UTF-8 text with Windows-1252 punctuation.
    try:
        value = value.encode("cp1252").decode("utf8")
    except (UnicodeError, ValueError):
        pass
    return re.sub(r"\s+", " ", value)


def normalize(value):
    value = unicodedata.normalize("NFKD", str(value).lower())
    value = "".join(c for c in value if not unicodedata.category(c).startswith("M"))
    value = re.sub(r"['’]", "", value)
    return " ".join(re.findall(r"[^\W_]+", value, re.UNICODE))


def numeric(value):
    if value is None or isinstance(value, bool) or str(value).strip() in ("", ".", "NA", "N/A", "NULL"):
        return None
    try:
        n = float(value)
        return round(n, 4) if math.isfinite(n) and n >= 0 else None
    except (TypeError, ValueError):
        return None


def date(value):
    for fmt in ("%Y-%m-%d", "%m/%d/%Y"):
        try:
            return dt.datetime.strptime(str(value), fmt).date().isoformat()
        except (TypeError, ValueError):
            pass
    return str(value or "")


def stream_zip(path):
    """Incrementally decode a USDA top-level array without unpacking gigabytes."""
    decoder = json.JSONDecoder()
    with zipfile.ZipFile(path) as archive:
        member = next(n for n in archive.namelist() if n.endswith(".json"))
        with io.TextIOWrapper(archive.open(member), encoding="utf8") as stream:
            buf, pos, started, eof = "", 0, False, False
            while True:
                if not eof and (len(buf) - pos < 65536 or not started):
                    block = stream.read(1024 * 1024)
                    buf, pos, eof = buf[pos:] + block, 0, not block
                if not started:
                    at = buf.find("[")
                    if at < 0:
                        raise ValueError("USDA array not found")
                    pos, started = at + 1, True
                while pos < len(buf) and buf[pos] in " \n\r\t,":
                    pos += 1
                if pos < len(buf) and buf[pos] == "]":
                    return
                try:
                    record, end = decoder.raw_decode(buf, pos)
                except json.JSONDecodeError:
                    if eof:
                        raise
                    block = stream.read(1024 * 1024)
                    buf, pos, eof = buf[pos:] + block, 0, not block
                    continue
                yield record
                pos = end


def read_csv(path):
    raw = path.read_bytes()
    try:
        content = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        content = raw.decode("cp1252")
    yield from csv.DictReader(io.StringIO(content, newline=""))


def source_food(source, name, food_id, **extra):
    return {"id": food_id, "name": text(name), "sourceKey": source,
            "collection": SOURCES[source]["collection"], "country": "US",
            "unit": "g", "per": 100, "servings": [], **extra}


def app_food(food):
    """Project display fields for static hosting; full exports keep every field."""
    unused = {"fiber", "sugar", "sodium", "category", "published", "energyNutrient", "aliases", "sourceBuildId", "fdcIds", "preparation"}
    result = {k: v for k, v in food.items() if k not in unused}
    if len(result.get("description", "")) > 650:
        result["description"] = result["description"][:650] + "…"
    return result


def usda_food(x, source):
    amounts = {n.get("nutrient", {}).get("id"): numeric(n.get("amount")) for n in x.get("foodNutrients", [])}
    energy_id = next((k for k in [1008, 2048, 2047] if amounts.get(k) is not None), 1008)
    calories = amounts.get(energy_id)
    if calories is None and amounts.get(1062) is not None:
        calories, energy_id = round(amounts[1062] / 4.184, 4), 1062
    food = source_food(source, x.get("description"), "usda:" + str(x["fdcId"]),
        **dict(zip(FIELDS, [calories, amounts.get(1003), amounts.get(1005), amounts.get(1004)])),
        fiber=amounts.get(1079), sugar=amounts.get(2000), sodium=amounts.get(1093),
        category=text(x.get("brandedFoodCategory") or x.get("foodCategory", {}).get("description")),
        updated=date(x.get("modifiedDate") or x.get("publicationDate")),
        published=date(x.get("publicationDate")), energyNutrient=energy_id)
    if source == "branded":
        market = text(x.get("marketCountry"))
        food.update(brand=text(x.get("brandName") or x.get("brandOwner")),
            barcode=text(x.get("gtinUpc")), country={"United States": "US", "Canada": "CA", "New Zealand": "NZ", "Australia": "AU", "United Kingdom": "GB"}.get(market, market or "Unknown"))
        unit = str(x.get("servingSizeUnit") or "").lower()
        food["unit"] = "g" if unit in ("g", "grm", "gm", "gram", "grams") else "ml" if unit in ("ml", "mlt", "milliliter", "millilitre") else "label unit"
        if food["unit"] == "label unit":
            food["note"] = "The source does not specify grams or millilitres. Confirm nutrition manually before logging."
        size = numeric(x.get("servingSize"))
        if size and food["unit"] in ("g", "ml"):
            label = text(x.get("householdServingFullText")) or "Label serving"
            food["servings"] = [{"label": f"{label} ({size:g} {food['unit']})", "amount": size}]
        if x.get("discontinuedDate"):
            food["note"] = "Source marks this product discontinued. " + food.get("note", "")
    else:
        for p in x.get("foodPortions", []):
            weight = numeric(p.get("gramWeight"))
            amount = numeric(p.get("amount"))
            if not weight or amount is None:
                continue
            desc = text(p.get("portionDescription")) or text(p.get("modifier")) or text(p.get("measureUnit", {}).get("name"))
            if desc and desc.lower() not in ("undetermined", "unknown", "quantity not specified"):
                label = f"{amount:g} {desc} ({weight:g} g)"
                food["servings"].append({"label": label[:160], "amount": weight})
        food["servings"] = food["servings"][:8]
    return food


def menu_food(x):
    chain, item = text(x.get("Restaurant")), text(x.get("Item_Name"))
    item_id = text(x.get("Menu_Item_ID"))
    build_id = text(x.get("Customizable_Build_ID"))
    build_id = "" if build_id in ("", ".", "NA") else build_id
    # Menu_Item_ID identifies an item/size across years. Build IDs describe
    # parent combinations and repeat the same ingredient hundreds of times.
    description = text(x.get("Item_Description"))
    identity = chain + ":" + item_id
    food = source_food("menustat", item, "menustat:" + hashlib.sha256(identity.encode()).hexdigest()[:22],
        brand=chain, chain=chain, category=text(x.get("Food_Category")), year=int(x.get("Year") or 0),
        **dict(zip(FIELDS, [numeric(x.get(k)) for k in ("Calories", "Protein", "Carbohydrates", "Total_Fat")])),
        sodium=numeric(x.get("Sodium")), fiber=numeric(x.get("Dietary_Fiber")), sugar=numeric(x.get("Sugar")),
        unit="serving", per=1, description=description, sourceItemId=item_id, sourceBuildId=build_id)
    size = text(x.get("Serving_Size_household")) or text(x.get("Serving_Size_text"))
    if not size and numeric(x.get("Serving_Size")):
        size = f"{x['Serving_Size']} {text(x.get('Serving_Size_Unit'))}"
    food["servingLabel"] = size or "1 listed menu item (as described)"
    food["servings"] = [{"label": food["servingLabel"], "amount": 1}]
    reported = {k: text(x.get(v)) for k, v in zip(FIELDS, ("Calories_text", "Protein_text", "Carbohydrates_text", "Total_Fat_text")) if text(x.get(v))}
    if reported:
        food["reportedText"] = reported
    food["note"] = f"Historical {food['year']} menu. Sizes and recipes may have changed."
    return food


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw-dir", type=Path, required=True)
    parser.add_argument("--build-dir", type=Path, required=True)
    parser.add_argument("--assets-dir", type=Path, default=ROOT / "public" / "food-catalog")
    parser.add_argument("--download", action="store_true", help="Download missing pinned raw files and verify SHA-256")
    parser.add_argument("--export-only", action="store_true", help="Reuse normalized staging database")
    args = parser.parse_args()
    args.raw_dir.mkdir(parents=True, exist_ok=True)
    args.build_dir.mkdir(parents=True, exist_ok=True)
    manifest_sources = json.loads((ROOT / "data" / "food-catalog" / "sources.json").read_text(encoding="utf8"))
    for s in manifest_sources["downloads"]:
        path = args.raw_dir / s["file"]
        if not path.exists() and args.download:
            print("Downloading", s["file"], flush=True)
            req = urllib.request.Request(s["url"], headers={"User-Agent": "StrideFoodCatalog/3.0"})
            with urllib.request.urlopen(req, timeout=180) as response, path.open("wb") as out:
                while block := response.read(1024 * 1024):
                    out.write(block)
        if not path.exists() or hashlib.file_digest(path.open("rb"), "sha256").hexdigest() != s["sha256"]:
            raise ValueError("Missing or mismatched pinned download: " + str(path))
    db = sqlite3.connect(args.build_dir / "staging.sqlite")
    db.executescript("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA temp_store=MEMORY;")
    stats = collections.Counter()
    if not args.export_only:
        db.executescript("DROP TABLE IF EXISTS records; CREATE TABLE records (identity TEXT PRIMARY KEY, source TEXT, collection TEXT, sort_key TEXT, version TEXT, body TEXT);")
        def insert(food, identity=None, version=None):
            stats[food["sourceKey"] + ":read"] += 1
            if not food["name"] or all(food.get(k) is None for k in FIELDS):
                stats[food["sourceKey"] + ":no_nutrition"] += 1
                return
            # Reject implausible data, while retaining genuinely absent nutrients
            # as null. Macro/calorie agreement is advisory, not a rewrite rule.
            maximum = 1200 if food["per"] == 100 else 20000
            if (food.get("calories") or 0) > maximum or any((food.get(k) or 0) > (100 if food["per"] == 100 else 2000) for k in FIELDS[1:]):
                stats[food["sourceKey"] + ":invalid"] += 1
                return
            food["complete"] = all(food.get(k) is not None for k in FIELDS) and food["unit"] != "label unit"
            order = list(SOURCES).index(food["sourceKey"])
            sort = f"{order}:" + normalize((food.get("brand", "") + " ") if food["collection"] in ("restaurant", "grocery") else "") + " " + normalize(food["name"]) + ":" + food["id"]
            db.execute("INSERT INTO records VALUES (?,?,?,?,?,?) ON CONFLICT(identity) DO UPDATE SET source=excluded.source,collection=excluded.collection,sort_key=excluded.sort_key,version=excluded.version,body=excluded.body WHERE excluded.version>=records.version", (identity or food["id"], food["sourceKey"], food["collection"], sort, version or food.get("updated", ""), compact(food)))
        for source in ["foundation", "legacy", "survey", "branded"]:
            print("Importing", source, flush=True)
            for i, x in enumerate(stream_zip(args.raw_dir / (source + ".zip"))):
                f = usda_food(x, source)
                identity = "barcode:" + f["country"] + ":" + f["barcode"] if source == "branded" and f.get("barcode") else f["id"]
                insert(f, identity, f.get("updated", "") + ":" + f.get("published", "") + ":" + str(x["fdcId"]).zfill(10))
                if i and i % 25000 == 0:
                    db.commit()
                    print(source, i, flush=True)
            db.commit()
        known_ids = {x[0] for x in db.execute("SELECT json_extract(body,'$.id') FROM records WHERE source!='branded'")}
        print("Importing Indian foods", flush=True)
        for x in json.loads((args.raw_dir / "indian.json").read_text(encoding="utf8")):
            derived = re.search(r"-(\d{6,7})$", x["id"])
            if derived and "usda:" + derived[1] in known_ids:
                stats["indian:usda_duplicates_removed"] += 1
                continue
            f = source_food("indian", x["name"], "indian:" + x["id"], country="IN", **{k: numeric(x.get(k)) for k in FIELDS}, fiber=numeric(x.get("fiber")), category=x.get("category", ""),
                aliases=list(dict.fromkeys([x.get("hindiName", ""), *x.get("aliases", [])])),
                note="Community recipe / food estimate; confirm packaged foods against their label.")
            # Unverified household conversions in a community compilation stay
            # explicitly estimates; grams are never silently treated as ml.
            f["servings"] = [{"label": text(s["label"]), "amount": numeric(s["amount"])} for s in x.get("servings", []) if numeric(s.get("amount"))]
            insert(f)
        for x in read_csv(args.raw_dir / "katori.csv"):
            f = source_food("katori", x["dish"] + " · " + x["preparation"], "katori:" + x["slug"] + ":" + x["preparation"], country="IN",
                **dict(zip(FIELDS, [numeric(x[k]) for k in ("kcal_per_100g", "protein_g_per_100g", "carbs_g_per_100g", "fat_g_per_100g")])),
                category=x["family"], preparation=x["preparation"], updated=x["updated"], url=x["url"],
                note="Recipe estimate, not a specific restaurant's published nutrition.", fdcIds=x["fdc_ids"].split())
            if numeric(x["serving_g"]):
                f["servings"] = [{"label": x["serving"], "amount": numeric(x["serving_g"])}]
            elif numeric(x["serving_ml"]):
                # No density assumption: preserve the source's per-serving
                # values for a volume serving instead of using per-100g values.
                f.update(unit="ml", per=numeric(x["serving_ml"]), **dict(zip(FIELDS, [numeric(x[k]) for k in ("kcal", "protein_g", "carbs_g", "fat_g") ])))
                f["servings"] = [{"label": x["serving"], "amount": f["per"]}]
            insert(f)
        print("Importing historical U.S. menus", flush=True)
        for path in sorted(args.raw_dir.glob("Annual_Data*.csv")):
            for x in read_csv(path):
                f = menu_food(x)
                insert(f, version=str(f["year"]) + ":" + str(sum(f.get(k) is not None for k in FIELDS)))
            db.commit()
            print(path.name, flush=True)
        (args.build_dir / "import-stats.json").write_text(compact(dict(stats)), encoding="utf8")
    else:
        stats.update(json.loads((args.build_dir / "import-stats.json").read_text(encoding="utf8")))
    db.commit()
    export(db, args, stats, manifest_sources)
    db.close()


def export(staging, args, stats, manifest_sources):
    assets = args.assets_dir / VERSION
    assets.mkdir(parents=True, exist_ok=True)
    # Only replace files inside this exact, generated version directory. This
    # also prevents stale token shards from surviving a reproducible rebuild.
    expected = args.assets_dir.resolve() / VERSION
    if assets.resolve() != expected or not assets.resolve().is_relative_to(args.assets_dir.resolve()):
        raise ValueError("Generated asset directory escaped its root")
    for file in assets.rglob("*.json"):
        file.unlink()
    for name in ["docs", "index"]:
        (assets / name).mkdir(exist_ok=True)
    output = args.build_dir / "stride-foods.sqlite"
    if output.exists():
        output.unlink()
    db = sqlite3.connect(output)
    db.executescript("PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; CREATE TABLE foods (id TEXT PRIMARY KEY,name TEXT,brand TEXT,collection TEXT,source TEXT,country TEXT,year INTEGER,barcode TEXT,unit TEXT,basis REAL,calories REAL,protein REAL,carbs REAL,fat REAL,complete INTEGER,data TEXT); CREATE VIRTUAL TABLE search USING fts5(name,brand,aliases,barcode,content=''); CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT);")
    # Spill postings to SQLite to bound RAM even on machines with little memory.
    staging.executescript("DROP TABLE IF EXISTS tokens; CREATE TABLE tokens (shard TEXT, token TEXT, doc INTEGER, PRIMARY KEY(shard,token,doc)) WITHOUT ROWID;")
    sources, collections, countries, chains = collections_counter(), collections_counter(), collections_counter(), collections_counter()
    ranges, doc, blocks, count, incomplete = {}, [], 0, 0, 0
    with gzip.open(args.build_dir / "stride-foods.jsonl.gz", "wt", encoding="utf8", newline="\n", compresslevel=6) as jsonl:
        for i, (body,) in enumerate(staging.execute("SELECT body FROM records ORDER BY sort_key")):
            f = json.loads(body)
            source, collection = f["sourceKey"], f["collection"]
            sources[source] += 1
            collections[collection] += 1
            countries[f["country"]] += 1
            if f.get("chain"):
                chains[f["chain"]] += 1
            incomplete += not f["complete"]
            ranges.setdefault(collection, [i, i + 1])[1] = i + 1
            aliases = " ".join(f.get("aliases", []))
            # Match barcode and item names; descriptions are intentionally not
            # indexed because optional menu ingredients create false matches.
            tokens = set(normalize(" ".join([f["name"], f.get("brand", ""), aliases, f.get("barcode", "")])).split())
            for token in tokens:
                if len(token) >= 2:
                    shard = hashlib.sha256(token[:2].encode()).hexdigest()[:3]
                    staging.execute("INSERT OR IGNORE INTO tokens VALUES (?,?,?)", (shard, token, i))
            db.execute("INSERT INTO foods VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (f["id"], f["name"], f.get("brand", ""), collection, source, f["country"], f.get("year"), f.get("barcode", ""), f["unit"], f["per"], *[f.get(k) for k in FIELDS], int(f["complete"]), body))
            db.execute("INSERT INTO search(rowid,name,brand,aliases,barcode) VALUES (?,?,?,?,?)", (i + 1, f["name"], f.get("brand", ""), aliases, f.get("barcode", "")))
            jsonl.write(body + "\n")
            doc.append(app_food(f))
            count += 1
            if len(doc) == 500:
                (assets / "docs" / f"{blocks}.json").write_text(compact(doc), encoding="utf8")
                blocks += 1
                doc = []
            if count % 25000 == 0:
                staging.commit()
                db.commit()
                print("Indexed", count, flush=True)
    if doc:
        (assets / "docs" / f"{blocks}.json").write_text(compact(doc), encoding="utf8")
        blocks += 1
    staging.commit()
    print("Writing search shards", flush=True)
    shard, postings = None, {}
    for s, token, food_id in staging.execute("SELECT shard,token,doc FROM tokens ORDER BY shard,token,doc"):
        if shard is not None and shard != s:
            (assets / "index" / f"{shard}.json").write_text(compact(postings), encoding="utf8")
            postings = {}
        shard = s
        postings.setdefault(token, []).append(food_id)
    if shard:
        (assets / "index" / f"{shard}.json").write_text(compact(postings), encoding="utf8")
    manifest = {"version": VERSION, "total": count, "complete": count - incomplete, "incomplete": incomplete, "blockSize": 500, "blocks": blocks, "sources": {k: {**v, "count": sources[k]} for k, v in SOURCES.items()}, "collections": dict(collections), "ranges": ranges, "countries": dict(countries), "chains": dict(sorted(chains.items())), "importStats": dict(stats), "notes": ["A broad catalog, not every food or every restaurant item.", "Restaurant archive observations span 2008–2018. The latest observed item is retained, including discontinued items.", "Indian collection includes community recipes and staples; household measures and recipes vary.", "Missing nutrients remain null. Complete all four nutrients manually before logging an incomplete entry.", "No live-provider catalog data is redistributed in this snapshot."], "schema": "Each JSONL row and SQLite foods.data is a normalized record. Nutrients are per `per` of `unit`. Never assume every entry is per 100 g."}
    (assets / "manifest.json").write_text(compact(manifest), encoding="utf8")
    (args.assets_dir / "manifest.json").write_text(compact(manifest), encoding="utf8")
    (ROOT / "core" / "catalog-manifest.json").write_text(compact(manifest), encoding="utf8")
    for k, v in [("manifest", manifest), ("sources", manifest_sources)]:
        db.execute("INSERT INTO metadata VALUES (?,?)", (k, compact(v)))
    db.executescript("CREATE INDEX foods_collection ON foods(collection); CREATE INDEX foods_barcode ON foods(barcode); CREATE INDEX foods_brand ON foods(brand); INSERT INTO search(search) VALUES ('optimize');")
    db.commit()
    print("SQLite integrity", db.execute("PRAGMA integrity_check").fetchone()[0], flush=True)
    db.close()
    (args.build_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf8")
    print(compact({"total": count, "complete": count - incomplete, "sources": dict(sources), "chains": len(chains), "assetsBytes": sum(x.stat().st_size for x in assets.rglob("*.json")), "files": len(list(assets.rglob("*.json")))}), flush=True)


def collections_counter():
    return collections.Counter()


if __name__ == "__main__":
    main()
