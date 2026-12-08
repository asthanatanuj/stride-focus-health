Stride food catalog · snapshot 2026-12-07

The imported snapshot contains 512,197 normalized records: 430,870 packaged
groceries, 13,633 USDA everyday foods, 1,543 entries in the Indian dishes/staples
collection, and 66,151 historical menu items from 96 U.S. chains. Of these,
494,862 have all four scoring nutrients and a confirmed unit. Missing values
remain null, and the interface asks for manual confirmation before logging.

This is a broad catalog, not every restaurant or every menu item. MenuStat
observations span 2008–2018. A retained item may have been renamed, changed or
discontinued. Independent restaurants are a major gap. The Indian collection
contains community recipes, ingredients and branded-food estimates; it is not
an independently verified laboratory dataset. Preparations, oil and portions
vary. Named chains and food brands do not endorse Stride.

Sources and rights

| Source | Imported records | Release | Rights / attribution |
| --- | ---: | --- | --- |
| [USDA Foundation](https://fdc.nal.usda.gov/download-datasets/) | 409 | October 2026 | Public domain |
| [USDA SR Legacy](https://fdc.nal.usda.gov/download-datasets/) | 7,793 | April 2018 | Public domain |
| [USDA FNDDS](https://fdc.nal.usda.gov/download-datasets/) | 5,431 | October 2024; 2021–2023 survey | Public domain |
| [USDA Branded](https://fdc.nal.usda.gov/download-datasets/) | 430,870 | October 2026 | Public domain; manufacturer label data |
| [Challa / TheBarbellCrew Indian foods](https://doi.org/10.5281/zenodo.24242844) | 1,415 | November 2026 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Katori Indian recipes](https://getkatori.com/data) | 128 | 2026.11.17 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [MenuStat Annual Data](https://doi.org/10.7910/DVN/K4NYTR) | 66,151 | 2008, 2010, 2012–2015, 2017, 2018 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

Required credits retained in the manifest and in-app source screen:

- Challa, Surya / TheBarbellCrew (2026), *5,000+ Indian Foods Nutrition and
  Macronutrient Dataset*, doi:10.5281/zenodo.24242844, CC BY 4.0.
- Data: Katori Indian food nutrition dataset, getkatori.com/data (CC BY 4.0).
  Verma, S. (2026), Version 2026.11.17.
- MenuStat, Annual Data, Harvard Dataverse, doi:10.7910/DVN/K4NYTR, CC0 1.0.
- USDA Agricultural Research Service, FoodData Central.

Stride's changes: normalized field names, explicit mass/volume/serving bases,
source IDs, date metadata, plausibility checks, search tokens and sharding.
3,605 USDA-derived rows in the Indian compilation were removed because their
USDA source IDs were already imported. This avoids presenting copied U.S.
staples as thousands of additional Indian recipes. MenuStat's repeated build
associations and years are collapsed by chain and stable Menu_Item_ID; the
latest observation is kept, preferring the most complete record within a year.
Ranges such as “400–800” are not converted to a made-up point estimate. Rows
with no numeric scoring nutrients and implausible values are excluded; counts
are in the manifest. Nutrient values are not rewritten to match 4-4-9 arithmetic.

Format and use

- Static app assets: `public/food-catalog/2026-12-07/`. The manifest gives the
  exact source counts, collection ranges, chain list and import statistics.
- Each food has `id`, `name`, `sourceKey`, `collection`, `unit`, `per`,
  `calories` (kcal), `protein`, `carbs`, `fat` (grams), `complete`, and optional
  brand, barcode, year, aliases, serving presets and source details.
- Nutrients are **per `per` of `unit`**. For example, per 100 g, per 100 ml,
  per 150 ml, or per 1 listed menu serving. Never assume all foods use 100 g.
  A preset's `amount` uses that same unit. No density is assumed between g/ml.
- `null` means not reported. Zero means the source reported zero.
- Restaurant menu items, toppings and components are separate entries; check
  the description and size. Adding a topping to a complete meal may double count.
- `year` is an observation year; a download date is not a verification date.
- Raw/cooked distinctions are preserved in names. Barcode matches identify
  source records, not a guarantee that today's formulation is identical.

The separately delivered SQLite database has `foods`, `search` (FTS5), and
`metadata` tables. The full normalized object is also in `foods.data`. Example:

```sql
SELECT f.name, f.brand, f.calories, f.protein, f.unit, f.basis, f.year
FROM search s JOIN foods f ON f.rowid = s.rowid
WHERE search MATCH 'chicken biryani'
LIMIT 25;
```

`stride-foods.jsonl.gz` contains the same normalized records, one JSON object
per line, without requiring SQLite. Both exports include attribution through
the accompanying manifest and source documentation. Dataset rights are the
per-source terms above; the app's code license does not replace those terms.

Rebuild

Python 3.11+, standard library only. Download URLs, bytes and SHA-256 hashes
are pinned in `sources.json`. Raw files and build intermediates belong outside
the repository. The branded source is streamed from its ZIP; it is never
expanded into a multi-gigabyte in-memory JSON object.

```text
python scripts/catalog/build.py --raw-dir ../food-data/raw --build-dir ../food-data/build --download
python scripts/catalog/test_build.py
npm test
```

The build verifies every source hash, imports and deduplicates records, creates
SQLite/JSONL exports, checks SQLite integrity, and generates bounded static
record/index shards. Pass `--export-only` to regenerate exports from the staging
database. Change `VERSION` for a new snapshot and retain its source manifest.

Hosting

The app uses a smaller projection of the catalog as versioned static assets;
the full SQLite and JSONL exports retain all imported fields. Display shards
omit unused extra nutrient, category and alias fields (aliases stay searchable
through the index), and shorten long menu descriptions. The Worker reads only the
shards needed for a search with a bounded cache. It is not bundled into the
Worker JavaScript and does not consume the app's D1 database allocation.
No database API key or always-on home PC is needed for local-catalog searches.
Large snapshots should remain static/object storage, rather than being seeded
through schema migrations. Personal meal records stay in D1.

Live sources are separate

- [HealthyFastFood](https://healthyfastfood.org/developers) supplies explicit
  live U.S. restaurant lookups. Attribution: “Nutrition data: HealthyFastFood”,
  linked to https://healthyfastfood.org. Its [free license](https://healthyfastfood.org/data-license)
  permits personal/noncommercial and eligible pre-revenue beta use up to 1,000
  MAU, with up to 30 days of caching. It does **not** permit permanently copying
  or redistributing its menu catalog for free. Stride stores no provider catalog
  or response cache; a user's individually logged meals/favorites can remain
  in their personal diary under the license. The connector requests only on
  explicit search, identifies Stride, and applies global/per-user rate limits.
  Set `ENABLE_LIVE_RESTAURANTS=false` to disable it. Before monetizing or growing
  beyond that tier, disable it or obtain the appropriate provider license.
- [Open Food Facts](https://world.openfoodfacts.org/) remains an explicit live
  product lookup, credited to Open Food Facts contributors, ODbL. It is not
  mixed into the redistributable snapshot. Product data and units need checking.

Neither live provider's catalog is included in the downloadable dataset or
generated static assets. Users can log meals manually if a provider is down.
