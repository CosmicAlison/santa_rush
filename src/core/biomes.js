// Track types. Each match picks one: different scenery, obstacles and palette, same racing.
export const BIOMES = {
  town:   { id: "town", name: "Old Town" },
  forest: { id: "forest", name: "Snowy Forest", pal: { wall: "#8a5a36", wallDk: "#6a4026", roof: "#2d6a4a" }, palNight: { wall: "#5a3c2c", wallDk: "#40281c", roof: "#1f4a3a" } },
  lake:   { id: "lake", name: "Frozen Lake", pal: { wall: "#4d8fd6", wallDk: "#356aa8", roof: "#e8505b", ice: "#bfe6f5" }, palNight: { wall: "#3a5a9a", wallDk: "#2a4070", roof: "#a83a4a", ice: "#6f86c8" } },
};
export const BIOME_IDS = Object.keys(BIOMES);
// Host/practice choice: a biome id, or anything else ("random") for a random one.
export const pickBiome = (choice) => (BIOMES[choice] ? choice : randomBiome());
export const randomBiome = () => BIOME_IDS[Math.floor(Math.random() * BIOME_IDS.length)];
// Theme copy with the biome's colours and flag mixed in (the painter reads S.biome and C.ice).
export function themed(theme, biomeId) {
  const b = BIOMES[biomeId] || BIOMES.town;
  const pal = (theme.night ? b.palNight : b.pal) || {};
  return { ...theme, biome: b.id, biomeName: b.name, c: { ice: "#bfe6f5", ...theme.c, ...pal } };
}
