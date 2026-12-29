/* Small single-worker adapter for Cubiomes. Each call samples one horizontal
 * block-Y plane. World seeds cross the WASM boundary as i64, never double.
 * All storage is fixed and private to this module instance. */
#include "biomenoise.h"
#include "layers.h"
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

enum { SIDE = 64, END_SIDE = 132, LIMIT = 29999984 };
static BiomeNoise overworld;
static NetherNoise nether;
static EndNoise end;
static uint64_t world_sha;
static int dimension, ready, exclusive_max;
static int results[SIDE * SIDE + 20 * 20 * 4];
static int end_map[END_SIDE * END_SIDE];
static uint8_t pixels[SIDE * SIDE];

#if defined(__wasm__)
/* Only mapEndBiome calls malloc in this subset. It allocates one height map
 * per call and frees it before returning. Reject larger or nested requests. */
static _Alignas(16) uint8_t scratch[65536];
static int in_use;
void *malloc(size_t n) {
    if (in_use || n > sizeof(scratch)) __builtin_trap();
    in_use = 1;
    return scratch;
}
void free(void *p) {
    if (p != scratch || !in_use) __builtin_trap();
    in_use = 0;
}
/* Cubiomes' error paths log and then exit. No browser I/O is required. */
int printf(const char *s, ...) { (void)s; __builtin_trap(); }
int puts(const char *s) { (void)s; __builtin_trap(); }
_Noreturn void exit(int status) { (void)status; __builtin_trap(); }
_Noreturn void abort(void) { __builtin_trap(); }
/* Only integral powers of two are used in octave initialization. */
double ldexp(double v, int n) {
    if (n < -1022 || n > 1023) __builtin_trap();
    union { uint64_t bits; double value; } k;
    k.bits = (uint64_t)(n + 1023) << 52;
    return v * k.value;
}
#endif

int configure(int version, int dim, int64_t seed) {
    ready = 0;
    int mc;
    switch (version) {
        case 11802: mc = MC_1_18_2; break;
        case 11902: mc = MC_1_19_2; break;
        case 11904: mc = MC_1_19_4; break;
        case 12006: mc = MC_1_20_6; break;
        case 12101: mc = MC_1_21_1; break;
        case 12103: mc = MC_1_21_3; break;
        case 12104: mc = MC_1_21_WD; break;
        case 12111: mc = MC_1_21_11; break;
        case 260102: mc = MC_26_1; break;
        case 260200: mc = MC_26_2; break;
        case 260300: mc = MC_26_3; break;
        case 260400: case 260401: mc = MC_26_4; break;
        default: return 0;
    }
    dimension = dim;
    exclusive_max = mc >= MC_26_4;
    uint64_t key = (uint64_t)seed;
    world_sha = getVoronoiSHA(key);
    if (dim == DIM_OVERWORLD) {
        initBiomeNoise(&overworld, mc);
        setBiomeSeed(&overworld, key, 0);
    } else if (dim == DIM_NETHER) {
        setNetherSeed(&nether, key);
    } else if (dim == DIM_END) {
        setEndSeed(&end, mc, key);
    } else return 0;
    ready = 1;
    return 1;
}

/* Modern Java quantizes climate parameters before comparing distances.
 * The older floating-point nearest-point path can flip a few edge cells. */
static int nether_point(int x, int z) {
    const int t = (int)((float)sampleDoublePerlin(&nether.temperature, x, 0, z) * 10000.f);
    const int h = (int)((float)sampleDoublePerlin(&nether.humidity, x, 0, z) * 10000.f);
    static const int climate[5][4] = {
        {0,0,0,nether_wastes}, {0,-5000,0,soul_sand_valley},
        {4000,0,0,crimson_forest}, {0,5000,3750,warped_forest},
        {-5000,0,1750,basalt_deltas}
    };
    int id = -1;
    int64_t best = INT64_MAX;
    for (int i=0; i<5; ++i) {
        int64_t dx = t - climate[i][0], dz = h - climate[i][1], bias = climate[i][2];
        /* Java 26.4 uses an exclusive upper climate bound (MC-262252). */
        if (exclusive_max) { dx += dx >= 0; dz += dz >= 0; }
        int64_t distance = dx*dx + dz*dz + bias*bias;
        if (distance < best) {best = distance; id = climate[i][3];}
    }
    return id;
}

/* Exposed to compare against the independent upstream quart-coordinate
 * reference vectors. This API is not used to approximate block samples. */
int quart(int x, int y, int z) {
    if (!ready || x < -7500000 || x > 7500000 || z < -7500000 || z > 7500000 ||
        y < -64 || y > 128) return -1;
    if (dimension == DIM_OVERWORLD) return sampleBiomeNoise(&overworld, NULL, x, y, z, 0, 0);
    if (dimension == DIM_NETHER) return nether_point(x, z);
    int result;
    return mapEndBiome(&end, &result, x >> 2, z >> 2, 1, 1) ? -1 : result;
}

static int midpoint(int first, int step, int last) {
    int width = last - first + 1;
    return first + ((width < step ? width : step) - 1) / 2;
}

/* Cells on the final row/column may be narrower than step. The sample is
 * the lower middle block of the actual cell, even across negative axes. */
uintptr_t tile(int x, int y, int z, int step, int w, int h, int max_x, int max_z) {
    if (!ready || w < 1 || h < 1 || w > SIDE || h > SIDE ||
        step < 1 || step > 2048 || (step & (step - 1)) ||
        x < -LIMIT || z < -LIMIT || x > LIMIT || z > LIMIT ||
        max_x > LIMIT || max_z > LIMIT || y < -64 || y > 319 ||
        x + (w - 1) * step > max_x || z + (h - 1) * step > max_z) return 0;

    if (step == 1 && dimension == DIM_OVERWORLD) {
        Range r = {1, x, z, w, h, y, 1};
        if (genBiomeNoiseScaled(&overworld, results, r, world_sha)) return 0;
        for (int i = 0; i < w*h; ++i) pixels[i] = (uint8_t)results[i];
        return (uintptr_t)pixels;
    }

    /* The End samples on a chunk lattice. Batch the expensive neighborhood
     * evaluation. Two padded chunks on either side cover Voronoi offsets. */
    int cx = (x >> 4) - 2, cz = (z >> 4) - 2;
    int cw = (midpoint(x + (w - 1)*step, step, max_x) >> 4) - cx + 3;
    int ch = (midpoint(z + (h - 1)*step, step, max_z) >> 4) - cz + 3;
    int batched = dimension == DIM_END && cw <= END_SIDE && ch <= END_SIDE;
    if (batched && mapEndBiome(&end, end_map, cx, cz, cw, ch)) return 0;
    for (int j = 0; j < h; ++j) {
        for (int i = 0; i < w; ++i) {
            int u = midpoint(x + i * step, step, max_x);
            int v = midpoint(z + j * step, step, max_z);
            int a, b, c, id;
            voronoiAccess3D(world_sha, u, y, v, &a, &b, &c);
            if (batched) {
                int dx = (a >> 2) - cx, dz = (c >> 2) - cz;
                if (dx < 0 || dx >= cw || dz < 0 || dz >= ch) return 0;
                id = end_map[dz*cw + dx];
            } else id = quart(a, b, c);
            if (id < 0 || id > 254) return 0;
            pixels[j*w+i] = (uint8_t)id;
        }
    }
    return (uintptr_t)pixels;
}
