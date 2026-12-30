import { findRanges } from "../../../apps/desktop/src/Find";

let missed = 0;
for (const [source, query] of [
  ["東京 إلى 京都", "東京 إلى 京都"],
  ["東京  إلى   京都", "東京 إلى 京都"],
  ["東京 إلى 京都", "東京   إلى  京都"],
  ["東京\t  إلى 京都", "東京 إلى 京都"],
] as const) {
  const hits = findRanges(source, query);
  console.log({source, query, hits, expected: [[0,source.length]]});
  if (hits.length!==1 || hits[0]?.[0]!==0 || hits[0]?.[1]!==source.length) missed++;
}
if (missed) throw Error("Find misses "+missed+" equivalent spacings [D81]");
