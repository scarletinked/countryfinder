// Which Bird Training group each playable country belongs to (ISO numeric ids, as in countryNames.ts).
// All the Americas are one group, and Oceania goes with Asia. Borderline calls: Russia, Türkiye and
// Kazakhstan are in Asia/Oceania; Georgia, Armenia, Azerbaijan and Cyprus in Europe; Greenland in the Americas.
export type Continent = "europe" | "americas" | "africa" | "asia";

const GROUPS: Record<Continent, number[]> = {
  europe: [
    8, 40, 56, 70, 100, 191, 196, 203, 208, 233, 246, 250, 276, 300,
    348, 352, 372, 380, 428, 440, 442, 807, 498, 499, 528, 578, 616, 620,
    642, 688, 703, 705, 724, 752, 756, 804, 826, 51, 31, 112, 268,
  ],
  americas: [
    32, 84, 68, 76, 124, 152, 170, 188, 192, 214, 218, 222, 320, 328,
    332, 340, 388, 484, 558, 591, 600, 604, 740, 780, 840, 858, 862, 304,
  ],
  africa: [
    12, 24, 204, 72, 854, 108, 120, 140, 148, 174, 178, 180, 262, 818,
    226, 232, 231, 266, 270, 288, 324, 624, 384, 404, 426, 430, 434, 450,
    454, 466, 478, 504, 508, 516, 562, 566, 646, 686, 694, 706, 710, 728,
    729, 748, 768, 788, 800, 834, 894, 716,
  ],
  asia: [
    398, 417, 643, 762, 795, 860, 48, 368, 364, 376, 400, 414, 422, 512,
    634, 682, 760, 792, 784, 887, 4, 50, 64, 356, 524, 586, 144, 116,
    360, 418, 458, 104, 608, 764, 626, 704, 156, 392, 408, 410, 496, 36,
    242, 554, 598,
  ],
};

const CONTINENT_OF = new Map<number, Continent>(
  (Object.keys(GROUPS) as Continent[]).flatMap((c) => GROUPS[c].map((id) => [id, c] as const))
);

export function continentOf(countryId: number): Continent | undefined {
  return CONTINENT_OF.get(countryId);
}
