export type MapProvider = 'google' | 'naver' | 'kakao';

export interface MapStop {
  title: string;
  location?: string;
}

export function isDomesticTrip(country?: string, currency?: string): boolean {
  const c = (country ?? '').trim().toLowerCase();
  if (currency?.toUpperCase() === 'KRW') return true;
  return /한국|대한민국|국내|korea/.test(c);
}

export function buildPlaceQuery(destination: string, place: string, location?: string): string {
  const parts = [destination.trim(), location?.trim(), place.trim()].filter(
    (p): p is string => Boolean(p)
  );
  // Deduplicate repeated tokens (e.g. destination already inside location)
  const unique: string[] = [];
  for (const part of parts) {
    if (!unique.some((u) => u.includes(part) || part.includes(u))) {
      unique.push(part);
    } else if (unique.length > 0 && part.length > unique[unique.length - 1].length) {
      unique[unique.length - 1] = part;
    }
  }
  return unique.join(' ').trim();
}

export function buildMapSearchUrl(provider: MapProvider, query: string): string {
  const q = encodeURIComponent(query.trim());
  switch (provider) {
    case 'google':
      return `https://www.google.com/maps/search/?api=1&query=${q}`;
    case 'naver':
      return `https://map.naver.com/p/search/${q}`;
    case 'kakao':
      return `https://map.kakao.com/link/search/${q}`;
  }
}

/**
 * Builds a Google Maps multi-stop route URL for a day's itinerary items.
 * Returns null if fewer than 2 stops are provided (use single search instead).
 */
export function buildGoogleMapsDayRouteUrl(
  destination: string,
  stops: MapStop[]
): string | null {
  const queries = stops
    .map((s) => buildPlaceQuery(destination, s.title, s.location))
    .filter(Boolean)
    .slice(0, 10);

  if (queries.length === 0) return null;
  if (queries.length === 1) {
    return buildMapSearchUrl('google', queries[0]);
  }

  const origin = encodeURIComponent(queries[0]);
  const dest = encodeURIComponent(queries[queries.length - 1]);
  const middle = queries.slice(1, -1);
  const waypointsParam =
    middle.length > 0 ? `&waypoints=${encodeURIComponent(middle.join('|'))}` : '';

  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}${waypointsParam}&travelmode=transit`;
}
