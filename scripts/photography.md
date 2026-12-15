# Refresh the photography collection

Photography is a single page at `/photography/`: an interactive map, year filters, and a continuous image list. Old annual URLs redirect to the same page with `?year=YYYY`; undated images use `?year=undated`. No annual entry pages or gallery pagination remain.

## Import photographs

Original JPG, HEIC, RAF and DNG files remain outside the public repository. Importing is a manual local action, not a background sync or deployment.

1. Wait for iCloud originals to download. Dataless files are skipped and reported.
2. Visually review new photos and add descriptive `alt` text to the private curation JSON, keyed by relative filename. Optional fields: `caption`, `order`, `position`, and a capture `date` verified from original EXIF or by the owner. File modification time is never a capture date.
3. Run with Python + Pillow and native macOS `sips`:

```sh
python3 scripts/import_photography.py --source "/path/to/Photos of the year" --curation "/private/path/curation.json" --report "/private/path/import-report.json" --previous-report "/private/path/previous-report.json"
```

The importer creates 1600 px sRGB WebP display copies and 240 px map thumbnails, stripping EXIF/ICC/XMP. It retains stable IDs and uses source hashes, normalized pixels and rendered bytes to avoid exact duplicates. Visually verified alternate exports can use `duplicate_of`. Similar but distinct frames must not be discarded automatically. Previous imported photos remain if originals are offloaded. Errors fail before applying gallery changes. Source hashes, exact names and provenance stay in private reports outside the repository.

## Refresh city-level positions

The owner requested city-level privacy. `_data/photo_locations.json` contains only a stable photo ID and a reviewed `place_id`. `_data/photo_places.json` contains public city/area representative points, rounded to two decimals. Photos assigned to the same city share that point; it is not a capture location. The map stops at city-scale zoom and labels positions as approximate.

City representatives come from the GeoNames cities1000 directory (https://download.geonames.org/export/dump/), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Each catalog entry links its public source. The map visibly attributes GeoNames. Rural travel photographs use a reviewed nearby city/area; do not treat a nearest-city lookup as proof of administrative membership.

```sh
swift scripts/photo_metadata.swift "/path/to/Photos of the year" "/private/path/original-metadata.json"
python3 scripts/import_photo_locations.py --audit "/private/path/original-metadata.json"
```

Existing city assignments are retained. A new GPS-bearing photo without an assignment fails the import before any output is written. Review the city/area, add a representative to the city catalog if necessary, then provide private JSON mapping the photo ID to its `place_id`:

```sh
python3 scripts/import_photo_locations.py --audit "/private/path/original-metadata.json" --assignments "/private/path/reviewed-city-assignments.json"
```

The raw audit stays outside the public repository. Exact GPS is used only for local validation and city review, never copied to the output or browser. The **Without location** filter shows photographs that have no assigned place. Their captions contain only the available date and caption text. Duplicate identities, invalid GPS, source errors, incomplete coverage, unknown cities and fine-grained city coordinates fail instead of silently changing data. Public image derivatives remain free of embedded metadata. Never use per-photo rounding or a street-level point as a substitute for a shared city representative.

Earlier public commits contained original coordinates. Updating the current files does not remove public Git history or previously downloaded copies; any history rewrite requires separate authorization.

## Map and gallery behavior

Leaflet 1.9.4 and Leaflet.markercluster 1.5.3 are vendored under `assets/lib/`, with licenses and source/hash manifest. The interactive map loads a local Natural Earth relief layer in the active theme. At zoom 4.5 and above, or if that layer fails, it requests OpenStreetMap tiles over the network with visible attribution; no tile prefetch or offline tile archive. If tiles fail, markers and the gallery remain. If map code fails, gallery and year filters remain; without JavaScript, all image links still work.

Clicking a group of cities zooms to its bounds. A single city's stack opens the album strip and a second click opens the cover. On narrow screens the horizontal photo shortcuts below the map select the same cities as Places. **Clear place selection** restores the list; **Reset map** restores the current year's located photos. Year and missing-location filters combine. The full-size viewer's next/previous controls follow the visible selection. Touch zoom, keyboard controls and reduced-motion settings are supported.

The collection budget is 64 MiB (separate from the research site's 160 MiB budget); thumbnails are at most 32 KiB each and 2 MiB per year. Full-size gallery images load lazily. Review limits explicitly rather than raising them silently. Annual redirect sources are regenerated by `scripts/photography_pages.py`; custom page edits fail with a conflict instead of being overwritten.

Run `make check`, verify desktop/mobile map, clustering, filters, no-location photographs, filtered lightbox navigation, and the old annual redirects. Inspect a network-failure case. All changes remain local until the owner separately approves deployment.

## Map artwork

The two Web Mercator plates in `images/atlas` use [Natural Earth Gray Earth with shaded relief and ocean bottom](https://www.naturalearthdata.com/downloads/10m-raster-data/10m-gray-earth/) and 1:50m land and lake outlines. The [data are public domain](https://www.naturalearthdata.com/about/terms-of-use/). The displayed extent includes 256 px beyond each side of a 3584 px world. Keep the extent in `createAtlas` in sync with the compiler. Labels, thumbnails and city positions stay separate from the relief.

For an optional rebuild on macOS, extract the [gridded relief](https://naturalearth.s3.amazonaws.com/10m_raster/GRAY_LR_SR_OB.zip), [land](https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_land.zip) and [lakes](https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_lakes.zip) together outside the repository. Run the following in that directory using the existing Homebrew libtiff and libwebp development libraries. The compiler expects a new directory with no existing output files. Review both plates before copying them to `images/atlas`. Jekyll only needs the finished files.

```sh
clang++ -std=c++17 -O3 -framework CoreGraphics /path/to/repo/scripts/photo_atlas.cpp \
  -I/opt/homebrew/opt/libtiff/include -L/opt/homebrew/opt/libtiff/lib -ltiff \
  -I/opt/homebrew/opt/webp/include -L/opt/homebrew/opt/webp/lib -lwebp -o atlas
./atlas
```
