# Seed tools review

Reviewed the [Seed Map](https://www.chunkbase.com/apps/seed-map) and [Seed Finder](https://www.chunkbase.com/apps/seed-finder) webpages, including their usage notes and troubleshooting sections. Inspected a randomized Java world and the finder controls in an isolated browser. No proprietary source, graphics or private services are used.

The reference uses a light blue page with a game-themed banner, a form above a large map and compact controls below it. Its rendered map emphasizes saturated biome boundaries and square pixel-art feature symbols. A small scale and coordinates provide orientation. Map tools live near the edges. Its Finder separates the target from the surrounding area and offers distinct dimension conditions. The new site keeps the map visible alongside one dark tool panel, with an independent palette, circular, original markers and a touch layout.

| Capability | Seed Master review build |
| --- | --- |
| World setup | Numeric and text seeds, random generation, local Java level.dat, 13 exact version choices, three dimensions, height, optional square border |
| Explore | Mouse drag, keys, touchscreen pan, pinch and twist, wheel and double-click zoom, coordinate jump, rotation, grid, expanded map, hover and click metadata |
| Layers | Two biome palettes, multi-biome highlight, slime chunks, predicted structures, five climate channels, depth and solid-column estimates, Overworld and Nether density slices |
| Seed File Lookup | Block, chunk, region and file conversion, inclusive ranges, slot grid, vertical sections, modern and legacy vanilla dimension paths for terrain, entities and points of interest. |
| Find | Basic biome and structure search, up to five independently sized patches, any/all boundary constraints and near gaps, presets, structure counts, estimated height range, flatness checks, biome variety, linked Nether biome, nearest edge, previous/next, random and consecutive multi-seed runs, ocean-bounded island estimates |
| Personal tools | Named seeds, saved markers, polygon notes, completion state, Euclidean and Manhattan paths, JSON backups, view and query links, PNG download |
| Accuracy gaps | No Bedrock, no legacy generation, no full cross-dimension condition builder, no ore or carver simulation, no exact loot or portal-frame eye counts. No promise that a candidate start generates in-game. |
| Interaction differences | Original UI, independent icons and presets. Completed features, user annotations and saved names remain local. Areas can be renamed, recolored and deleted. Area corners can be dragged in Reshape mode. There is no edge snapping. |

The reference itself warns of discrepancies in spawn, geodes, dungeons, coordinates and occasional structure generation. Here each search result also distinguishes sampled patch sizes, clipped edges and feature predictions.

## Verification notes

- All 27 inherited geometry and WebAssembly regression tests passed, along with two new 26.4 version suites.
- Vanilla Java 26.3 supplied 3,072 slime-chunk flags, 1,536 density signs at cell-aligned positions and 768 six-channel climate probes. All matched within one quantization unit for climate and exactly for the flags and signs.
- Checked 17 random-spread structure sets against the vanilla placement API. End inner exclusion and the additional outpost frequency gate are treated separately. Placement checks cover region offsets only. Map generation smoke-tested all 39 version/dimension combinations. Stronghold portal room bounds matched 144 Minecraft piece-builder cases per release on Java 26.3, 26.4 and 26.4.1. This checks room geometry at supplied chunks independently of the algorithm that locates strongholds.
- Independent local biome probes on 1.21.11, 26.1.2, 26.2 and 26.3 agreed on 36,863 of 36,864 coordinates. The 26.3 seed 3515201313347228787 gives a known tied biome classification at X 12796 Y 288 Z -2584. The inherited suite also records three far-coordinate ties. Both 26.4 and 26.4.1 matched all 9,216 biome probes, including 13 ice cave samples each. After accounting for the exclusive upper bound of newer climate intervals, 120,000 additional 26.4.1 Nether probes matched vanilla.
- Local entry point tested in headless Chromium at desktop and phone sizes, including touch pinch/rotation, local file loading, drawing, saved state, advanced searches, cancellation, PNG and JSON downloads. The browser made no third-party requests. Browser simulation does not establish real-device performance. The owner-only hosted entry point returned HTTP 200 under authenticated QA. Anonymous requests returned HTTP 401 for the root document, app script and both WebAssembly modules.

## How the reference workflows fit together

**Exploring an existing world.** [Chunkbase Seed Map](https://www.chunkbase.com/apps/seed-map) keeps the seed, version and dimension above a feature chooser. Zoom affects which symbols fit on the map. Map search returns positions in the selected world. Its advanced form combines a target with requirements such as a nearby biome, a second structure or level terrain. A map selection exposes location metadata and can become a named marker or a completed stop. Saved areas and routes serve different purposes. The former persist, while the distance tool is for a temporary path. Local data can be backed up before changing browsers.

**Reading terrain.** The reference can switch between biome and height displays, climate channels and underground views. Its terrain setting helps distinguish surface coastlines from biome boundaries. There are additional terrain simulation options for carved passages, ores and caves. Seed Master keeps the biome Y plane explicit. An estimated solid-height layer and an open-density slice each have a dedicated explanation, since water, sky and excavated space can share a density sign. The underlying structure prediction stays independent from how colors are drawn.

**Looking for a new seed.** [Chunkbase Seed Finder](https://www.chunkbase.com/apps/seed-finder) distinguishes conditions at spawn or another anchor from surroundings. It offers presets and target-specific criteria, proximity counts, patch and diversity tests, cross-dimension constraints and configurable sampling. A run can be stopped, extended or restarted with changed criteria. Results can be explored, saved or copied. Seed Master offers nearest patches, arbitrary shared edge fractions, structure counts, terrain spread, island estimates and a Nether check at a matching Overworld point. Its Search more button extends a bounded batch. Saved seeds become persistent bookmarks. It does not duplicate the reference's full filter builder, independent thread-count control, search undo or restored result list.
