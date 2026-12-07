// Maps country names to ISO 3166-1 alpha-2 codes for flag rendering.
// Matches on normalized name; add entries as new countries are allocated.
const COUNTRY_CODES: Record<string, string> = {
  australia: 'AU',
  austria: 'AT',
  belgium: 'BE',
  brazil: 'BR',
  canada: 'CA',
  china: 'CN',
  france: 'FR',
  germany: 'DE',
  india: 'IN',
  ireland: 'IE',
  italy: 'IT',
  japan: 'JP',
  kenya: 'KE',
  mexico: 'MX',
  netherlands: 'NL',
  nigeria: 'NG',
  norway: 'NO',
  poland: 'PL',
  portugal: 'PT',
  'russian federation': 'RU',
  russia: 'RU',
  'south africa': 'ZA',
  'south korea': 'KR',
  spain: 'ES',
  sweden: 'SE',
  switzerland: 'CH',
  'united kingdom': 'GB',
  'united states': 'US',
  'united states of america': 'US',
};

export function countryCode(name: string | null | undefined): string | null {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  return COUNTRY_CODES[key] ?? (key.length === 2 ? key.toUpperCase() : null);
}
