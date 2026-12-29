# Minecraft Seed Master

A browser-based Minecraft Java seed toolkit. [Open Seed Master](https://luna-hook.github.io/minecraft-seed-master/).

- **Seed Map** explores biomes and supported structures across Minecraft Java versions and dimensions.
- **Seed Locator** searches for biome areas, combinations and supported structures.
- **Seed File Lookup** converts block, chunk and Anvil region coordinates, including negative coordinates.

The application is static and runs locally in the browser, including the supplied WebAssembly biome and feature engines. Use any HTTP static file server (for example, `python3 -m http.server 8000`) from this directory; the file:// protocol is not recommended because web workers and WebAssembly require HTTP loading. All asset paths are relative so the same files work on GitHub Pages.

The prebuilt WebAssembly engines use Cubiomes; its pinned upstream source and license are identified in `CUBIOMES-LICENSE.txt`. Workbench-derived code retains its license in `WORKBENCH-LICENSE.txt`. Supported versions, dimensions, and approximation limitations are described in the application; structure markers are predictions, not proof of generated blocks.
