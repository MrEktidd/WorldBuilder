// Categorical map colors, not literal pigment. Start from World Sim's natural
// resource palette (393486c0) and adjust near-neighbors within each group.
// Keys are stable resource IDs; adding or reordering species does not recolor others.
export const SPECIES_MAP_COLORS=Object.freeze({
 // Trees: keep a few land tones but make the other hues do real work.
 oak:'#79f865',pine:'#7e62f8',birch:'#f2dfb7',spruce:'#44deb5',cedar:'#cf41c7',
 maple:'#fa6351',willow:'#5491f2',acacia:'#f4bf50',palm:'#c1df42',mahogany:'#b77aab',
 // Plants: grains and ripe produce get natural cues where they don't collide.
 wheat:'#dbb943',barley:'#41c3d2',rice:'#e6ebcf',maize:'#f2e44e',potatoes:'#b58a62',
 tomatoes:'#f1574f',flax:'#76a6f5',cotton:'#cc9fdf',blueberries:'#625de8',
 strawberries:'#f554a6',apples:'#87e34f',grapes:'#a85ae3',dates:'#f7ac7c',
 olives:'#a7c28a',carrots:'#f18a39',
 // Wildlife: small-multiples style categorical contrast, with warm accents.
 'wild-cattle':'#d943bc','wild-goats':'#e1e3bc','wild-sheep':'#5c85f6',
 'wild-boar':'#f9736b',deer:'#e69e56',elk:'#aa48e6',bison:'#9ea965',
 'wild-horses':'#43b8dc','wild-chickens':'#ed90ba',rabbits:'#81f75f',
 'wild-ducks':'#52d9a5',bees:'#f4d24c',
 // Water: warm species colors keep the map readable on the dark ocean.
 salmon:'#fc986e',trout:'#c841ce',pike:'#b4df44',perch:'#5098ef',carp:'#f8637d',
 cod:'#c3dfed',tuna:'#9651f0',herring:'#e0b245',mackerel:'#41cacc',
 sardines:'#e146b0',crab:'#f15764',lobster:'#6679f8',oysters:'#d4af88',
 mussels:'#4fee9a',shrimp:'#fb8fbe',
});
