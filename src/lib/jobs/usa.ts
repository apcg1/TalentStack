const US_STATE_CODES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
  'DC', 'PR',
]);

const US_STATE_NAMES_PATTERN =
  /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|district of columbia|puerto rico)\b/i;

const EXPLICIT_US_ONLY_PATTERN =
  /^(us|usa|u\.s\.|u\.s\.a\.|united states|united states of america|us only|usa only|us-only|us remote|remote us|remote - us|remote - usa|remote \(us\)|remote \(usa\)|remote \(united states\)|remote,?\s*us|remote,?\s*usa|remote,?\s*united states|nationwide us)$/i;

const MULTI_REGION_OR_GLOBAL_PATTERN =
  /\b(worldwide|anywhere|global|international|emea|latam|apac|europe|eu\b|uk\b|united kingdom|england|london|canada|toronto|vancouver|montreal|australia|sydney|india|germany|france|spain|brazil|singapore|japan)\b/i;

const NON_USD_CURRENCY_PATTERN =
  /(€|£|₹|¥|\bEUR\b|\bGBP\b|\bCAD\b|\bAUD\b|\bINR\b|\bPLN\b|\bCHF\b|\bSEK\b|\bSGD\b|\bNZD\b)/;

/**
 * Positive 50-State + DC/PR allowlist validator.
 * Accepts ONLY verified United States locations in USD; rejects global, multi-country,
 * or non-US listings automatically.
 */
export function isStrictUsLocation(
  rawLocation: string | null | undefined,
  rawSalary?: string | null
): boolean {
  if (typeof rawLocation !== 'string') return false;
  const loc = rawLocation.trim();
  if (!loc) return false;

  if (rawSalary && NON_USD_CURRENCY_PATTERN.test(rawSalary)) return false;
  if (NON_USD_CURRENCY_PATTERN.test(loc)) return false;

  const masked = loc.replace(/new\s+mexico/gi, 'NM_STATE').replace(/new\s+england/gi, 'NE_REGION');
  if (MULTI_REGION_OR_GLOBAL_PATTERN.test(masked) || /\bmexico\b/i.test(masked)) {
    return false;
  }

  if (EXPLICIT_US_ONLY_PATTERN.test(loc)) {
    return true;
  }

  if (US_STATE_NAMES_PATTERN.test(loc)) {
    return true;
  }

  // Match "City, ST", "City, ST 07066", or "(ST)" with uppercase 2-letter US state abbreviation
  const codeSegments = loc.match(/(?:,\s*|\(\s*|\b-\s*)([A-Z]{2})(?:\s+\d{5}|\s*\)|$|[,\s/])/g);
  if (codeSegments) {
    for (const seg of codeSegments) {
      const m = seg.match(/([A-Z]{2})/);
      if (m && (US_STATE_CODES.has(m[1]) || m[1] === 'US')) {
        return true;
      }
    }
  }

  // Also reject if "USA" was combined with another region via slash/comma (e.g. "USA / Remote Global")
  if (/\b(united states|usa)\b/i.test(loc) && !/[;/]/.test(loc)) {
    return true;
  }

  return false;
}

export function normalizeUsJobLocation(
  rawLocation: string | null | undefined,
  allowBareRemoteAsUs = false,
  rawSalary?: string | null
): string | null {
  if (typeof rawLocation !== 'string') return null;
  const trimmed = rawLocation.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;

  if (
    allowBareRemoteAsUs &&
    /^(remote|work from home|wfh|telecommute|flexible\s*\/\s*remote)$/i.test(trimmed)
  ) {
    if (rawSalary && NON_USD_CURRENCY_PATTERN.test(rawSalary)) return null;
    return 'Remote (United States)';
  }

  if (!isStrictUsLocation(trimmed, rawSalary)) {
    return null;
  }

  if (/^(us|usa|u\.s\.|u\.s\.a\.|united states|usa only|us only)$/i.test(trimmed)) {
    return 'Remote (United States)';
  }

  return trimmed;
}

export function stripHtmlToText(rawHtml: string | null | undefined): string {
  if (!rawHtml) return '';
  return rawHtml
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/(p|div|h1|h2|h3|h4|section|article|tr)>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
