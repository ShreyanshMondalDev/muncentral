import { countryCode } from './countries';

// Flag via emoji regional indicator symbols — no image assets needed.
export function countryFlag(countryName: string | null | undefined): string {
  const code = countryCode(countryName);
  if (!code) return '🏳️';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
