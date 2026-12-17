import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface UsMetroCity {
  city: string;
  state: string;
  label: string;
  lat: number;
  lon: number;
}

export interface ResolvedUsPoint {
  label: string;
  city: string | null;
  stateCode: string | null;
  lat: number | null;
  lon: number | null;
  isRemoteUs: boolean;
}

export interface NearbyCityOption {
  label: string;
  city: string;
  state: string;
  distanceMiles: number;
}

export type GeoScopeMode =
  | 'us_plus_nearby'
  | 'nearby_25'
  | 'nearby_50'
  | 'nearby_100'
  | 'state_only'
  | 'remote_us'
  | 'all_us';

export type JobCategoryKey =
  | 'all'
  | 'operations'
  | 'engineering'
  | 'trades'
  | 'finance'
  | 'healthcare'
  | 'sales'
  | 'management';

export interface JobFilterPreferences {
  useAutoLocation: boolean;
  anchorLocation: string;
  geoScope: GeoScopeMode;
  workMode: 'all' | 'onsite' | 'hybrid' | 'remote';
  employmentType: 'all' | 'FULL_TIME' | 'PART_TIME' | 'CONTRACTOR';
  category: JobCategoryKey;
  minAnnualPay: number;
  postedWithinDays: number;
  directOnly: boolean;
  sortBy: 'closest_first' | 'newest' | 'pay_high';
}

export interface EmployerVaultFilterDefaults {
  stageFilter: string;
  jobFilter: string;
  minFitScore: number;
  sortBy: 'score_desc' | 'newest' | 'rating_desc';
}

export const DEFAULT_JOB_FILTER_PREFERENCES: JobFilterPreferences = {
  useAutoLocation: true,
  anchorLocation: '',
  geoScope: 'us_plus_nearby',
  workMode: 'all',
  employmentType: 'all',
  category: 'all',
  minAnnualPay: 0,
  postedWithinDays: 0,
  directOnly: false,
  sortBy: 'closest_first',
};

export const DEFAULT_EMPLOYER_VAULT_FILTERS: EmployerVaultFilterDefaults = {
  stageFilter: 'all',
  jobFilter: 'all',
  minFitScore: 0,
  sortBy: 'score_desc',
};

export const JOB_FILTER_STORAGE_KEY = 'ts_default_job_filters_v1';
export const EMPLOYER_FILTER_STORAGE_KEY = 'ts_default_employer_filters_v1';

// State names -> 2-letter US postal code
export const US_STATE_NAME_TO_CODE: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD',
  massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO',
  montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH',
  oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
  'district of columbia': 'DC', 'puerto rico': 'PR',
};

// 50 States + DC/PR geographic centroids (fallback when a small town isn't in the metro table)
export const US_STATE_CENTROIDS: Record<string, { lat: number; lon: number; name: string }> = {
  AL: { lat: 32.8067, lon: -86.7911, name: 'Alabama' },
  AK: { lat: 61.3707, lon: -152.4044, name: 'Alaska' },
  AZ: { lat: 33.7298, lon: -111.4312, name: 'Arizona' },
  AR: { lat: 34.9697, lon: -92.3731, name: 'Arkansas' },
  CA: { lat: 36.1162, lon: -119.6816, name: 'California' },
  CO: { lat: 39.0598, lon: -105.3111, name: 'Colorado' },
  CT: { lat: 41.5978, lon: -72.7554, name: 'Connecticut' },
  DE: { lat: 39.3185, lon: -75.5071, name: 'Delaware' },
  DC: { lat: 38.9072, lon: -77.0369, name: 'District of Columbia' },
  FL: { lat: 27.7663, lon: -81.6868, name: 'Florida' },
  GA: { lat: 33.0406, lon: -83.6431, name: 'Georgia' },
  HI: { lat: 21.0943, lon: -157.4983, name: 'Hawaii' },
  ID: { lat: 44.2405, lon: -114.4788, name: 'Idaho' },
  IL: { lat: 40.3495, lon: -88.9861, name: 'Illinois' },
  IN: { lat: 39.8494, lon: -86.2583, name: 'Indiana' },
  IA: { lat: 42.0115, lon: -93.2105, name: 'Iowa' },
  KS: { lat: 38.5266, lon: -96.7265, name: 'Kansas' },
  KY: { lat: 37.6681, lon: -84.6701, name: 'Kentucky' },
  LA: { lat: 31.1695, lon: -91.8678, name: 'Louisiana' },
  ME: { lat: 44.6939, lon: -69.3819, name: 'Maine' },
  MD: { lat: 39.0639, lon: -76.8021, name: 'Maryland' },
  MA: { lat: 42.2302, lon: -71.5301, name: 'Massachusetts' },
  MI: { lat: 43.3266, lon: -84.5361, name: 'Michigan' },
  MN: { lat: 45.6945, lon: -93.9002, name: 'Minnesota' },
  MS: { lat: 32.7416, lon: -89.6787, name: 'Mississippi' },
  MO: { lat: 38.4561, lon: -92.2884, name: 'Missouri' },
  MT: { lat: 46.9219, lon: -110.4544, name: 'Montana' },
  NE: { lat: 41.1254, lon: -98.2681, name: 'Nebraska' },
  NV: { lat: 38.3135, lon: -117.0554, name: 'Nevada' },
  NH: { lat: 43.4525, lon: -71.5639, name: 'New Hampshire' },
  NJ: { lat: 40.2989, lon: -74.5210, name: 'New Jersey' },
  NM: { lat: 34.8405, lon: -106.2485, name: 'New Mexico' },
  NY: { lat: 42.1657, lon: -74.9481, name: 'New York' },
  NC: { lat: 35.6301, lon: -79.8064, name: 'North Carolina' },
  ND: { lat: 47.5289, lon: -99.7840, name: 'North Dakota' },
  OH: { lat: 40.3888, lon: -82.7649, name: 'Ohio' },
  OK: { lat: 35.5653, lon: -96.9289, name: 'Oklahoma' },
  OR: { lat: 44.5720, lon: -122.0709, name: 'Oregon' },
  PA: { lat: 40.5908, lon: -77.2098, name: 'Pennsylvania' },
  PR: { lat: 18.2208, lon: -66.5901, name: 'Puerto Rico' },
  RI: { lat: 41.6809, lon: -71.5118, name: 'Rhode Island' },
  SC: { lat: 33.8569, lon: -80.9450, name: 'South Carolina' },
  SD: { lat: 44.2998, lon: -99.4388, name: 'South Dakota' },
  TN: { lat: 35.7478, lon: -86.6923, name: 'Tennessee' },
  TX: { lat: 31.0545, lon: -97.5635, name: 'Texas' },
  UT: { lat: 40.1500, lon: -111.8624, name: 'Utah' },
  VT: { lat: 44.0459, lon: -72.7107, name: 'Vermont' },
  VA: { lat: 37.7693, lon: -78.1700, name: 'Virginia' },
  WA: { lat: 47.4009, lon: -121.4905, name: 'Washington' },
  WV: { lat: 38.4912, lon: -80.9545, name: 'West Virginia' },
  WI: { lat: 44.2685, lon: -89.6165, name: 'Wisconsin' },
  WY: { lat: 42.7560, lon: -107.3025, name: 'Wyoming' },
};

// Major US Target Cities across all 50 states + DC/PR
const RAW_US_TARGET_CITIES: Array<[string, string, number, number]> = [
  // Northeast & Tri-State
  ['Newark', 'NJ', 40.7357, -74.1724],
  ['Jersey City', 'NJ', 40.7178, -74.0431],
  ['Clark', 'NJ', 40.6207, -74.3113],
  ['Edison', 'NJ', 40.5187, -74.4121],
  ['Elizabeth', 'NJ', 40.6640, -74.2107],
  ['Morristown', 'NJ', 40.7968, -74.4815],
  ['Paramus', 'NJ', 40.9445, -74.0754],
  ['Princeton', 'NJ', 40.3573, -74.6672],
  ['Trenton', 'NJ', 40.2171, -74.7429],
  ['Cherry Hill', 'NJ', 39.9348, -75.0307],
  ['New York', 'NY', 40.7128, -74.0060],
  ['Brooklyn', 'NY', 40.6782, -73.9442],
  ['White Plains', 'NY', 41.0340, -73.7629],
  ['Melville', 'NY', 40.7934, -73.4151],
  ['Albany', 'NY', 42.6526, -73.7562],
  ['Syracuse', 'NY', 43.0481, -76.1474],
  ['Rochester', 'NY', 43.1566, -77.6088],
  ['Buffalo', 'NY', 42.8864, -78.8784],
  ['Philadelphia', 'PA', 39.9526, -75.1652],
  ['King of Prussia', 'PA', 40.0893, -75.3960],
  ['Allentown', 'PA', 40.6084, -75.4902],
  ['Harrisburg', 'PA', 40.2732, -76.8867],
  ['Pittsburgh', 'PA', 40.4406, -79.9959],
  ['Stamford', 'CT', 41.0534, -73.5387],
  ['New Haven', 'CT', 41.3083, -72.9279],
  ['Hartford', 'CT', 41.7658, -72.6734],
  ['Boston', 'MA', 42.3601, -71.0589],
  ['Cambridge', 'MA', 42.3736, -71.1097],
  ['Worcester', 'MA', 42.2626, -71.8023],
  ['Providence', 'RI', 41.8240, -71.4128],
  ['Manchester', 'NH', 42.9956, -71.4548],
  ['Portland', 'ME', 43.6591, -70.2568],
  ['Burlington', 'VT', 44.4759, -73.2121],
  ['Wilmington', 'DE', 39.7447, -75.5484],
  ['Baltimore', 'MD', 39.2904, -76.6122],
  ['Bethesda', 'MD', 38.9847, -77.0947],
  ['Washington', 'DC', 38.9072, -77.0369],
  ['Arlington', 'VA', 38.8816, -77.0910],
  ['Tysons', 'VA', 38.9187, -77.2311],
  ['Richmond', 'VA', 37.5407, -77.4360],
  ['Virginia Beach', 'VA', 36.8529, -75.9780],
  ['Charleston', 'WV', 38.3498, -81.6326],

  // Southeast
  ['Charlotte', 'NC', 35.2271, -80.8431],
  ['Raleigh', 'NC', 35.7796, -78.6382],
  ['Durham', 'NC', 35.9940, -78.8986],
  ['Greensboro', 'NC', 36.0726, -79.7920],
  ['Charleston', 'SC', 32.7765, -79.9311],
  ['Greenville', 'SC', 34.8526, -82.3940],
  ['Columbia', 'SC', 34.0007, -81.0348],
  ['Atlanta', 'GA', 33.7490, -84.3880],
  ['Savannah', 'GA', 32.0809, -81.0912],
  ['Jacksonville', 'FL', 30.3322, -81.6557],
  ['Orlando', 'FL', 28.5383, -81.3792],
  ['Tampa', 'FL', 27.9506, -82.4572],
  ['Miami', 'FL', 25.7617, -80.1918],
  ['Fort Lauderdale', 'FL', 26.1224, -80.1373],
  ['Birmingham', 'AL', 33.5186, -86.8104],
  ['Huntsville', 'AL', 34.7304, -86.5861],
  ['Nashville', 'TN', 36.1627, -86.7816],
  ['Memphis', 'TN', 35.1495, -90.0490],
  ['Knoxville', 'TN', 35.9606, -83.9207],
  ['Louisville', 'KY', 38.2527, -85.7585],
  ['Lexington', 'KY', 38.0406, -84.5037],
  ['Jackson', 'MS', 32.2988, -90.1848],
  ['New Orleans', 'LA', 29.9511, -90.0715],
  ['Baton Rouge', 'LA', 30.4515, -91.1871],
  ['Little Rock', 'AR', 34.7465, -92.2896],

  // Midwest
  ['Chicago', 'IL', 41.8781, -87.6298],
  ['Naperville', 'IL', 41.7508, -88.1535],
  ['Indianapolis', 'IN', 39.7684, -86.1581],
  ['Detroit', 'MI', 42.3314, -83.0458],
  ['Grand Rapids', 'MI', 42.9634, -85.6681],
  ['Columbus', 'OH', 39.9612, -82.9988],
  ['Cleveland', 'OH', 41.4993, -81.6944],
  ['Cincinnati', 'OH', 39.1031, -84.5120],
  ['Milwaukee', 'WI', 43.0389, -87.9065],
  ['Madison', 'WI', 43.0731, -89.4012],
  ['Minneapolis', 'MN', 44.9778, -93.2650],
  ['St. Paul', 'MN', 44.9537, -93.0900],
  ['Des Moines', 'IA', 41.5868, -93.6250],
  ['St. Louis', 'MO', 38.6270, -90.1994],
  ['Kansas City', 'MO', 39.0997, -94.5786],
  ['Omaha', 'NE', 41.2565, -95.9345],
  ['Wichita', 'KS', 37.6872, -97.3301],
  ['Sioux Falls', 'SD', 43.5446, -96.7311],
  ['Fargo', 'ND', 46.8772, -96.7898],

  // South Central & Southwest
  ['Dallas', 'TX', 32.7767, -96.7970],
  ['Fort Worth', 'TX', 32.7555, -97.3308],
  ['Plano', 'TX', 33.0198, -96.6989],
  ['Houston', 'TX', 29.7604, -95.3698],
  ['Austin', 'TX', 30.2672, -97.7431],
  ['San Antonio', 'TX', 29.4241, -98.4936],
  ['El Paso', 'TX', 31.7619, -106.4850],
  ['Oklahoma City', 'OK', 35.4676, -97.5164],
  ['Tulsa', 'OK', 36.1540, -95.9928],
  ['Albuquerque', 'NM', 35.0844, -106.6504],
  ['Phoenix', 'AZ', 33.4484, -112.0740],
  ['Scottsdale', 'AZ', 33.4942, -111.9261],
  ['Tucson', 'AZ', 32.2226, -110.9747],

  // Mountain & West
  ['Denver', 'CO', 39.7392, -104.9903],
  ['Colorado Springs', 'CO', 38.8339, -104.8214],
  ['Salt Lake City', 'UT', 40.7608, -111.8910],
  ['Las Vegas', 'NV', 36.1699, -115.1398],
  ['Reno', 'NV', 39.5296, -119.8138],
  ['Boise', 'ID', 43.6150, -116.2023],
  ['Billings', 'MT', 45.7833, -108.5007],
  ['Cheyenne', 'WY', 41.1400, -104.8202],
  ['Seattle', 'WA', 47.6062, -122.3321],
  ['Bellevue', 'WA', 47.6101, -122.2015],
  ['Portland', 'OR', 45.5152, -122.6784],
  ['San Francisco', 'CA', 37.7749, -122.4194],
  ['San Jose', 'CA', 37.3382, -121.8863],
  ['Oakland', 'CA', 37.8044, -122.2712],
  ['Sacramento', 'CA', 38.5816, -121.4944],
  ['Los Angeles', 'CA', 34.0522, -118.2437],
  ['Irvine', 'CA', 33.6846, -117.8265],
  ['San Diego', 'CA', 32.7157, -117.1611],
  ['Anchorage', 'AK', 61.2181, -149.9003],
  ['Honolulu', 'HI', 21.3069, -157.8583],
  ['San Juan', 'PR', 18.4655, -66.1057],
];

export const US_TARGET_CITIES: UsMetroCity[] = RAW_US_TARGET_CITIES.map(
  ([city, state, lat, lon]) => ({
    city,
    state,
    label: `${city}, ${state}`,
    lat,
    lon,
  })
);

export function haversineMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8; // Earth radius in miles
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Resolves any US location string ("Clark, NJ", "New York, NY", "Texas", "Remote (United States)")
 * into approximate US coordinates and state code.
 */
export function resolveUsLocationCoordinates(
  rawLocation: string | null | undefined
): ResolvedUsPoint {
  const raw = typeof rawLocation === 'string' ? rawLocation.trim() : '';
  if (!raw) {
    return {
      label: 'United States',
      city: null,
      stateCode: null,
      lat: null,
      lon: null,
      isRemoteUs: true,
    };
  }

  const isRemote = /\b(remote|telecommute|work from home|wfh)\b/i.test(raw);
  const cleaned = raw
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(us remote|remote|united states|usa|u\.s\.a\.|u\.s\.)\b/gi, ' ')
    .replace(/\d{5}(-\d{4})?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return {
      label: isRemote ? 'Remote (United States)' : 'United States',
      city: null,
      stateCode: null,
      lat: null,
      lon: null,
      isRemoteUs: true,
    };
  }

  // Extract 2-letter state code if present
  let stateCode: string | null = null;
  const codeMatch = raw.match(/(?:,\s*|\(\s*|\b-\s*|^)([A-Z]{2})(?:\s+\d{5}|\s*\)|$|[,\s/])/);
  if (codeMatch && US_STATE_CENTROIDS[codeMatch[1]]) {
    stateCode = codeMatch[1];
  } else {
    const lowerRaw = raw.toLowerCase();
    for (const [sName, sCode] of Object.entries(US_STATE_NAME_TO_CODE)) {
      if (new RegExp(`\\b${sName}\\b`, 'i').test(lowerRaw)) {
        stateCode = sCode;
        break;
      }
    }
  }

  const cityPart = cleaned.split(',')[0]?.replace(/[-/]+$/, '').trim() || '';
  const cityLower = cityPart.toLowerCase();

  // 1. Exact City + State match
  if (cityLower && stateCode) {
    const exact = US_TARGET_CITIES.find(
      (c) => c.state === stateCode && c.city.toLowerCase() === cityLower
    );
    if (exact) {
      return {
        label: exact.label,
        city: exact.city,
        stateCode: exact.state,
        lat: exact.lat,
        lon: exact.lon,
        isRemoteUs: isRemote,
      };
    }
  }

  // 2. Substring match on known US Target Cities with matching state (or unambiguous city name)
  const rawLower = raw.toLowerCase();
  const matchedMetro = US_TARGET_CITIES.find(
    (c) =>
      (!stateCode || c.state === stateCode) &&
      (c.city.toLowerCase() === cityLower ||
        rawLower.includes(`${c.city.toLowerCase()}, ${c.state.toLowerCase()}`))
  );
  if (matchedMetro) {
    return {
      label: matchedMetro.label,
      city: matchedMetro.city,
      stateCode: matchedMetro.state,
      lat: matchedMetro.lat,
      lon: matchedMetro.lon,
      isRemoteUs: isRemote,
    };
  }

  // 3. Fallback to US State centroid so EVERY town in all 50 states resolves to real state coordinates
  if (stateCode && US_STATE_CENTROIDS[stateCode]) {
    const centroid = US_STATE_CENTROIDS[stateCode];
    const displayCity =
      cityPart && cityPart.toLowerCase() !== centroid.name.toLowerCase() && cityPart.length > 1
        ? cityPart
        : null;
    return {
      label: displayCity ? `${displayCity}, ${stateCode}` : centroid.name,
      city: displayCity,
      stateCode,
      lat: centroid.lat,
      lon: centroid.lon,
      isRemoteUs: isRemote,
    };
  }

  return {
    label: raw,
    city: null,
    stateCode: null,
    lat: null,
    lon: null,
    isRemoteUs: isRemote,
  };
}

/**
 * Returns the closest major US target cities around an anchor coordinate.
 */
export function getClosestTargetUsCities(
  lat: number,
  lon: number,
  limit = 8,
  maxMiles = 220
): NearbyCityOption[] {
  const scored = US_TARGET_CITIES.map((c) => ({
    label: c.label,
    city: c.city,
    state: c.state,
    distanceMiles: haversineMiles(lat, lon, c.lat, c.lon),
  })).sort((a, b) => a.distanceMiles - b.distanceMiles);

  const withinMax = scored.filter((c) => c.distanceMiles <= maxMiles);
  if (withinMax.length >= 3) {
    return withinMax.slice(0, limit);
  }
  return scored.slice(0, limit);
}

/**
 * Reads Cloudflare Worker edge geolocation (ctx.cf + headers) without requiring browser GPS permission.
 */
export async function extractCloudflareEdgeUsLocation(
  hdrs?: Headers | null
): Promise<{
  locationLabel: string | null;
  city: string | null;
  stateCode: string | null;
  lat: number | null;
  lon: number | null;
  isUsEdge: boolean;
}> {
  let cfCountry = '';
  let cfCity = '';
  let cfRegionCode = '';
  let cfRegionName = '';
  let cfLat: number | null = null;
  let cfLon: number | null = null;

  try {
    const ctx = await getCloudflareContext({ async: true });
    const cf = (ctx as unknown as { cf?: Record<string, unknown> })?.cf;
    if (cf) {
      cfCountry = typeof cf.country === 'string' ? cf.country.toUpperCase() : '';
      cfCity = typeof cf.city === 'string' ? cf.city.trim() : '';
      cfRegionCode = typeof cf.regionCode === 'string' ? cf.regionCode.toUpperCase().trim() : '';
      cfRegionName = typeof cf.region === 'string' ? cf.region.trim() : '';
      const parsedLat = Number(cf.latitude);
      const parsedLon = Number(cf.longitude);
      if (!Number.isNaN(parsedLat) && !Number.isNaN(parsedLon) && parsedLat !== 0) {
        cfLat = parsedLat;
        cfLon = parsedLon;
      }
    }
  } catch {
    // Fallback to HTTP headers below
  }

  if (hdrs) {
    if (!cfCountry) {
      cfCountry = (hdrs.get('cf-ipcountry') || hdrs.get('x-vercel-ip-country') || '').toUpperCase();
    }
    if (!cfCity) {
      cfCity = (hdrs.get('cf-ipcity') || hdrs.get('x-vercel-ip-city') || '').trim();
    }
    if (!cfRegionCode) {
      cfRegionCode = (
        hdrs.get('cf-region-code') ||
        hdrs.get('x-vercel-ip-country-region') ||
        ''
      )
        .toUpperCase()
        .trim();
    }
    if (!cfRegionName) {
      cfRegionName = (hdrs.get('cf-region') || '').trim();
    }
    if (cfLat === null || cfLon === null) {
      const hLat = Number(hdrs.get('cf-latitude') || hdrs.get('x-vercel-ip-latitude') || '');
      const hLon = Number(hdrs.get('cf-longitude') || hdrs.get('x-vercel-ip-longitude') || '');
      if (!Number.isNaN(hLat) && !Number.isNaN(hLon) && hLat !== 0) {
        cfLat = hLat;
        cfLon = hLon;
      }
    }
  }

  if (cfCountry && cfCountry !== 'US' && cfCountry !== 'PR') {
    return {
      locationLabel: null,
      city: null,
      stateCode: null,
      lat: null,
      lon: null,
      isUsEdge: false,
    };
  }

  let validState = cfRegionCode && US_STATE_CENTROIDS[cfRegionCode] ? cfRegionCode : null;
  if (!validState && cfRegionName) {
    validState = US_STATE_NAME_TO_CODE[cfRegionName.toLowerCase()] || null;
  }

  // If coordinates exist without city/state, snap to nearest US metro city
  if ((cfLat !== null && cfLon !== null) && (!cfCity || !validState)) {
    const nearest = getClosestTargetUsCities(cfLat, cfLon, 1, 500)[0];
    if (nearest) {
      return {
        locationLabel: nearest.label,
        city: nearest.city,
        stateCode: nearest.state,
        lat: cfLat,
        lon: cfLon,
        isUsEdge: true,
      };
    }
  }

  if (cfCity && validState) {
    const label = `${cfCity}, ${validState}`;
    const resolved = resolveUsLocationCoordinates(label);
    return {
      locationLabel: label,
      city: cfCity,
      stateCode: validState,
      lat: cfLat ?? resolved.lat,
      lon: cfLon ?? resolved.lon,
      isUsEdge: true,
    };
  }

  if (validState && US_STATE_CENTROIDS[validState]) {
    const c = US_STATE_CENTROIDS[validState];
    return {
      locationLabel: c.name,
      city: null,
      stateCode: validState,
      lat: cfLat ?? c.lat,
      lon: cfLon ?? c.lon,
      isUsEdge: true,
    };
  }

  return {
    locationLabel: null,
    city: null,
    stateCode: null,
    lat: null,
    lon: null,
    isUsEdge: false,
  };
}

/**
 * Parses annualized USD minimum pay from strings like "$75,000–$95,000/yr", "$85k", or "$42/hr".
 */
export function parseAnnualizedSalaryMin(salaryText: string | null | undefined): number | null {
  if (!salaryText) return null;
  const lower = salaryText.toLowerCase();
  const isHourly = /\b(hr|hour|hourly)\b|\/hr\b/.test(lower);

  const match = lower.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k)?/);
  if (!match) return null;

  let num = Number(match[1].replace(/,/g, ''));
  if (Number.isNaN(num) || num <= 0) return null;

  if (match[2] === 'k') {
    num *= 1000;
  } else if (isHourly || num < 250) {
    num = Math.round(num * 2080);
  }

  return num;
}

/**
 * Classifies a job into standard listing filter categories.
 */
export function inferJobCategory(
  title: string,
  skills: string[]
): Exclude<JobCategoryKey, 'all'> {
  const hay = `${title} ${skills.join(' ')}`.toLowerCase();

  if (
    /\b(nurse|rn\b|lpn|clinical|medical|patient|pharmacy|pharmacist|healthcare|dental|therapist|caregiver)\b/.test(
      hay
    )
  ) {
    return 'healthcare';
  }
  if (
    /\b(hvac|electrician|plumber|welder|mechanic|carpenter|cdl|driver|maintenance|field service|installer|technician|plc|construction)\b/.test(
      hay
    )
  ) {
    return 'trades';
  }
  if (
    /\b(accountant|accounting|finance|financial|controller|bookkeeper|audit|tax|payroll|ap\/ar|underwriter|billing)\b/.test(
      hay
    )
  ) {
    return 'finance';
  }
  if (
    /\b(software|developer|frontend|backend|fullstack|full-stack|devops|cloud|cyber|security|data|engineer|it\b|sysadmin|network)\b/.test(
      hay
    )
  ) {
    return 'engineering';
  }
  if (
    /\b(sales|account executive|bdr|sdr|business development|customer success|client|retail|marketing|recruiter)\b/.test(
      hay
    )
  ) {
    return 'sales';
  }
  if (
    /\b(operations|logistics|supply chain|warehouse|dispatch|dispatcher|fleet|inventory|procurement|fulfillment|shipping|production)\b/.test(
      hay
    )
  ) {
    return 'operations';
  }
  return 'management';
}

export function sanitizeJobFilterPreferences(
  raw?: Partial<JobFilterPreferences> | null
): JobFilterPreferences {
  const src = raw || {};
  const allowedScopes = new Set<GeoScopeMode>([
    'us_plus_nearby',
    'nearby_25',
    'nearby_50',
    'nearby_100',
    'state_only',
    'remote_us',
    'all_us',
  ]);
  const allowedModes = new Set(['all', 'onsite', 'hybrid', 'remote']);
  const allowedTypes = new Set(['all', 'FULL_TIME', 'PART_TIME', 'CONTRACTOR']);
  const allowedCats = new Set<JobCategoryKey>([
    'all',
    'operations',
    'engineering',
    'trades',
    'finance',
    'healthcare',
    'sales',
    'management',
  ]);
  const allowedSorts = new Set(['closest_first', 'newest', 'pay_high']);

  return {
    useAutoLocation: src.useAutoLocation !== false,
    anchorLocation: typeof src.anchorLocation === 'string' ? src.anchorLocation.trim().slice(0, 100) : '',
    geoScope:
      src.geoScope && allowedScopes.has(src.geoScope)
        ? src.geoScope
        : DEFAULT_JOB_FILTER_PREFERENCES.geoScope,
    workMode:
      src.workMode && allowedModes.has(src.workMode)
        ? src.workMode
        : DEFAULT_JOB_FILTER_PREFERENCES.workMode,
    employmentType:
      src.employmentType && allowedTypes.has(src.employmentType)
        ? src.employmentType
        : DEFAULT_JOB_FILTER_PREFERENCES.employmentType,
    category:
      src.category && allowedCats.has(src.category)
        ? src.category
        : DEFAULT_JOB_FILTER_PREFERENCES.category,
    minAnnualPay: Math.max(0, Math.min(300000, Math.round(Number(src.minAnnualPay || 0)))),
    postedWithinDays: [0, 1, 7, 14, 30].includes(Number(src.postedWithinDays || 0))
      ? Number(src.postedWithinDays || 0)
      : 0,
    directOnly: Boolean(src.directOnly),
    sortBy:
      src.sortBy && allowedSorts.has(src.sortBy)
        ? src.sortBy
        : DEFAULT_JOB_FILTER_PREFERENCES.sortBy,
  };
}
