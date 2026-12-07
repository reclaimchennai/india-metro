/**
 * Where each of the app's networks lies (station extent, lat/lon). A new map
 * started inside one borrows that city's rivers, lakes, parks and landmarks.
 */
export const CITY_BOXES: Record<string, [number, number, number, number]> = {"chennai":[12.823,80.082,13.184,80.309],"delhi":[28.34,76.919,28.745,77.415],"bengaluru":[12.819,77.449,13.198,77.758],"mumbai":[18.914,72.818,19.295,73.098],"pune":[18.447,73.688,18.663,73.909],"kolkata":[22.452,88.302,22.67,88.475],"hyderabad":[17.326,78.373,17.499,78.56],"ahmedabad":[22.997,72.507,23.239,72.686],"lucknow":[26.766,80.853,26.888,80.996],"kochi":[9.951,76.282,10.11,76.371],"jaipur":[26.879,75.746,26.927,75.844],"nagpur":[20.905,78.966,21.229,79.24],"kanpur":[26.402,80.248,26.509,80.36],"agra":[27.157,77.956,27.216,78.076],"meerut":[28.905,77.633,29.083,77.711],"patna":[25.576,85.034,25.63,85.19],"bhopal":[23.21,77.38,23.302,77.481],"indore":[22.719,75.798,22.79,75.903],"surat":[21.111,72.769,21.232,72.903]};

/** The network whose area (plus ~15 km) contains a point, if any. */
export const cityAt = (lat: number, lon: number): string | null => {
  const m = 0.14;
  let best: string | null = null, bd = Infinity;
  for (const [id, [la0, lo0, la1, lo1]] of Object.entries(CITY_BOXES)) {
    if (lat < la0 - m || lat > la1 + m || lon < lo0 - m || lon > lo1 + m) continue;
    const d = Math.hypot(lat - (la0 + la1) / 2, lon - (lo0 + lo1) / 2);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
};
