import * as topojson from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, Geometry, MultiPolygon } from "geojson";
import type { CountryFeature } from "@/types";
import { COUNTRY_NAMES } from "./countryNames";

let cached: CountryFeature[] | null = null;
let cachedOther: CountryFeature[] = [];

// Full names for the territories the map data abbreviates
const OTHER_LAND_NAMES: Record<string, string> = {
  "W. Sahara": "Western Sahara",
  "N. Cyprus": "Northern Cyprus",
  "N. Mariana Is.": "the Northern Mariana Islands",
  "U.S. Virgin Is.": "the U.S. Virgin Islands",
  "British Virgin Is.": "the British Virgin Islands",
  "S. Geo. and the Is.": "South Georgia and the South Sandwich Islands",
  "Br. Indian Ocean Ter.": "the British Indian Ocean Territory",
  "Indian Ocean Ter.": "the Australian Indian Ocean Territories",
  "Fr. S. Antarctic Lands": "the French Southern and Antarctic Lands",
  "Fr. Polynesia": "French Polynesia",
  "Heard I. and McDonald Is.": "Heard Island and McDonald Islands",
  "St. Pierre and Miquelon": "Saint Pierre and Miquelon",
  "Wallis and Futuna Is.": "Wallis and Futuna",
  "St-Martin": "Saint Martin",
  "St-Barthélemy": "Saint Barthélemy",
  "St. Vin. and Gren.": "Saint Vincent and the Grenadines",
  "St. Kitts and Nevis": "Saint Kitts and Nevis",
  "Antigua and Barb.": "Antigua and Barbuda",
  "Marshall Is.": "the Marshall Islands",
  "Solomon Is.": "the Solomon Islands",
  "Cayman Is.": "the Cayman Islands",
  "Cook Is.": "the Cook Islands",
  "Falkland Is.": "the Falkland Islands",
  "Pitcairn Is.": "the Pitcairn Islands",
  "Turks and Caicos Is.": "the Turks and Caicos Islands",
  "Faeroe Is.": "the Faroe Islands",
  "Bahamas": "the Bahamas",
  "Maldives": "the Maldives",
  "Seychelles": "the Seychelles",
  "Siachen Glacier": "the Siachen Glacier",
};

function toMultiPolygonCoords(geometry: Geometry): number[][][][] {
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  if (geometry.type === "Polygon") return [geometry.coordinates];
  return [];
}

function mergeFeatures(a: CountryFeature, b: CountryFeature): CountryFeature {
  const merged: MultiPolygon = {
    type: "MultiPolygon",
    coordinates: [
      ...toMultiPolygonCoords(a.feature.geometry),
      ...toMultiPolygonCoords(b.feature.geometry),
    ],
  };
  return { ...a, feature: { ...a.feature, geometry: merged } as Feature<Geometry> };
}

// The map data splits Western Sahara oddly: its coastal belt is part of Morocco and only the
// inland part is "W. Sahara". The two are merged and split again along their real border,
// the 27°40'N parallel, so each gets the land on its own side, coast included.
const MOROCCO_ID = 504;
const WESTERN_SAHARA_ID = 732;
const WESTERN_SAHARA_NORTH = 27.667;

// Keep the part of a ring on one side of a parallel (Sutherland–Hodgman against one edge)
function clipRing(ring: number[][], lat: number, north: boolean): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    const aIn = north ? a[1] >= lat : a[1] <= lat;
    const bIn = north ? b[1] >= lat : b[1] <= lat;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (lat - a[1]) / (b[1] - a[1]);
      out.push([a[0] + t * (b[0] - a[0]), lat]);
    }
  }
  if (out.length < 3) return [];
  out.push(out[0]);
  return out;
}

function clip(geometry: Geometry, lat: number, north: boolean): Geometry {
  const polygons = toMultiPolygonCoords(geometry)
    .map((poly) => poly.map((ring) => clipRing(ring, lat, north)).filter((ring) => ring.length > 0))
    .filter((poly) => poly.length > 0);
  return { type: "MultiPolygon", coordinates: polygons };
}

export async function loadCountries(): Promise<CountryFeature[]> {
  if (cached) return cached;

  const res = await fetch("/countries-50m.json");
  const topology = (await res.json()) as Topology<{
    countries: GeometryCollection<Record<string, never>>;
  }>;

  const collection = topojson.feature(topology, topology.objects.countries);

  // Morocco and Western Sahara as one shape, with the arcs they share dissolved
  const moroccoAndSahara = topojson.merge(
    topology,
    topology.objects.countries.geometries.filter((g) =>
      [MOROCCO_ID, WESTERN_SAHARA_ID].includes(Number(g.id))
    ) as Parameters<typeof topojson.merge>[1]
  );

  const all = collection.features
    .filter((f) => f.geometry !== null)
    .map((f) => {
      const id = f.id === undefined || f.id === null ? NaN : Number(f.id);
      let feature = f as CountryFeature["feature"];
      if (id === MOROCCO_ID || id === WESTERN_SAHARA_ID) {
        const geometry = clip(moroccoAndSahara, WESTERN_SAHARA_NORTH, id === MOROCCO_ID);
        feature = { ...feature, geometry };
      }
      return {
        id,
        name: COUNTRY_NAMES[id],
        mapName: (f.properties as { name?: string } | null)?.name ?? "",
        feature,
      };
    });
  const raw: CountryFeature[] = all
    .filter((c) => c.name !== undefined)
    .map(({ id, name, feature }) => ({ id, name, feature }));

  // Territories never asked about (Western Sahara, Antarctica, Taiwan, Puerto Rico…).
  // They're still drawn, so the sea doesn't show through, and still named on a wrong click.
  // Negative ids keep them apart from playable countries and give shapes without an ISO code (Kosovo…) one.
  cachedOther = all
    .filter((c) => c.name === undefined)
    .map((c, i) => ({ id: -1 - i, name: OTHER_LAND_NAMES[c.mapName] ?? c.mapName, feature: c.feature }));

  // Merge duplicate IDs (e.g. Australia has two separate features in the dataset)
  const byId = new Map<number, CountryFeature>();
  for (const c of raw) {
    byId.set(c.id, byId.has(c.id) ? mergeFeatures(byId.get(c.id)!, c) : c);
  }

  cached = Array.from(byId.values());
  return cached;
}

// Land on the world map that can't be guessed; call after loadCountries
export function otherLand(): CountryFeature[] {
  return cachedOther;
}
