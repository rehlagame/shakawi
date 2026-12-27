const crypto = require('crypto');

const PACI_API_BASE = 'https://kfappsrv.paci.gov.kw/kuwaitfinder/server/api/';
const PACI_TRIPLE_DES_KEY = Buffer.from('should be 24 characters.', 'utf8');

let cachedNeighborhoods = null;
let neighborhoodsCachedAt = 0;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function normalizeDigits(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .trim();
}

function normalizeArabicText(value) {
  return normalizeDigits(value)
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip diacritics
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[-_،,/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function encryptParams(rawQuery) {
  const cipher = crypto.createCipheriv('des-ede3', PACI_TRIPLE_DES_KEY, null);
  cipher.setAutoPadding(true);
  let encrypted = cipher.update(rawQuery, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  return encrypted;
}

async function callPaciApi(endpoint, queryBody) {
  const now = new Date();
  const requestTime = encodeURIComponent(now.toISOString().slice(0, 19) + '+03:00');
  const tail =
    `currentlocationx=&currentlocationy=` +
    `&userid=&username=&userlogintype=` +
    `&callerid=1610f82d-6ec0-4b01-a468-th373816b3a8` +
    `&callertype=Chrome&callerversion=3.0.0` +
    `&calleros=Mozilla%2F5.0` +
    `&requesttime=${requestTime}`;

  const url = `${PACI_API_BASE}${endpoint}?params=${encodeURIComponent(encryptParams(`${queryBody}&${tail}`))}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Origin: 'https://gis.paci.gov.kw',
        Referer: 'https://gis.paci.gov.kw/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      signal: controller.signal
    });

    if (!response.ok) {
      const err = new Error('تعذر الاتصال بخدمة كويت فايندر. يرجى المحاولة مرة أخرى.');
      err.statusCode = 502;
      throw err;
    }

    const payload = await response.json();
    if (!payload || !payload.IsSuccessful) {
      const err = new Error('يرجى التحقق من العنوان');
      err.statusCode = 404;
      throw err;
    }

    return Array.isArray(payload.Result) ? payload.Result : [];
  } catch (error) {
    if (error.name === 'AbortError') {
      const err = new Error('انتهت مهلة الاتصال بموقع كويت فايندر. يرجى المحاولة مجدداً.');
      err.statusCode = 504;
      throw err;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function parseAddressFields(item, inputQuery) {
  const detailsArabic = item.DetailsArabic || '';
  const area = (item.NeighborhoodArabic || '').trim();
  const block = normalizeDigits(item.BlockArabic || '');
  const governorate = (item.GovernorateArabic || '').trim();

  let street = (item.StreetArabic || '').trim();
  let avenue = '';

  const detailsAvenueMatch = detailsArabic.match(/جادة\s*([^\s\-،]+)/);
  if (detailsAvenueMatch && detailsAvenueMatch[1]) {
    avenue = normalizeDigits(detailsAvenueMatch[1]);
  }

  if (/^جادة\s*/.test(street)) {
    const cleanedAv = normalizeDigits(street.replace(/^جادة\s*/, ''));
    if (!avenue) avenue = cleanedAv;
    const detailsStreetMatch = detailsArabic.match(/شارع\s*([^-\n،]+)/);
    street = detailsStreetMatch ? detailsStreetMatch[1].trim() : '';
  } else {
    street = street.replace(/^شارع\s+/, '').trim();
  }

  const house = normalizeDigits(item.HouseArabic || '');
  const parcel = normalizeDigits(item.ParcelArabic || '');
  let houseParcel = '';
  if (house && parcel) {
    houseParcel = `منزل ${house} / قسيمة ${parcel}`;
  } else if (house) {
    houseParcel = `منزل ${house}`;
  } else if (parcel) {
    houseParcel = `قسيمة ${parcel}`;
  }

  const buildingPaci = item.CivilID ? String(item.CivilID) : '';
  const cleanDigitsQuery = normalizeDigits(inputQuery).replace(/\D/g, '');
  const resolvedPaci =
    /^\d{6,12}$/.test(normalizeDigits(inputQuery)) ? cleanDigitsQuery : buildingPaci;

  const lat = typeof item.Y === 'number' ? item.Y : null;
  const lng = typeof item.X === 'number' ? item.X : null;

  return {
    inputPaci: resolvedPaci,
    buildingPaci: buildingPaci || resolvedPaci,
    governorate,
    area,
    block,
    street: normalizeDigits(street),
    avenue,
    house,
    parcel,
    houseParcel,
    titleArabic: item.TitleArabic || '',
    detailsArabic,
    detailsEnglish: item.DetailsEnglish || '',
    featureType: item.FeatureType || '',
    lat,
    lng,
    kuwaitFinderUrl: `https://gis.paci.gov.kw/Search/${encodeURIComponent(resolvedPaci || inputQuery)}`,
    googleMapsUrl: lat && lng ? `https://www.google.com/maps?q=${lat},${lng}` : ''
  };
}

function pickBestPaciResult(results, cleanNumber) {
  if (!Array.isArray(results) || results.length === 0) return null;

  const exactBuilding = results.find((r) => String(r.CivilID || '') === cleanNumber);
  if (exactBuilding) return exactBuilding;

  const exactUnitOrDetails = results.find(
    (r) => typeof r.DetailsArabic === 'string' && r.DetailsArabic.includes(cleanNumber)
  );
  if (exactUnitOrDetails) return exactUnitOrDetails;

  const parcel = results.find((r) => r.FeatureType === 'Parcel');
  return parcel || results[0];
}

async function getNeighborhoodList() {
  if (cachedNeighborhoods && Date.now() - neighborhoodsCachedAt < CACHE_TTL_MS) {
    return cachedNeighborhoods;
  }
  const results = await callPaciApi(
    'search/searchadvance',
    'governorate=&neighborhood=&block=&street=&featuretype=Neighborhood&xmin=0&ymin=0&xmax=0&ymax=0&language=ar'
  );
  cachedNeighborhoods = results
    .map((r) => ({
      arabic: (r.NeighborhoodArabic || r.TitleArabic || '').trim(),
      norm: normalizeArabicText(r.NeighborhoodArabic || r.TitleArabic || ''),
      english: (r.NeighborhoodEnglish || r.TitleEnglish || '').trim().toLowerCase()
    }))
    .filter((n) => n.arabic)
    // Match longer names first (e.g. "صباح الناصر" before "صباح", "جنوب السرة" before "السرة")
    .sort((a, b) => b.norm.length - a.norm.length);
  neighborhoodsCachedAt = Date.now();
  return cachedNeighborhoods;
}

function parseFreeTextAddress(rawQuery, neighborhoods) {
  const norm = normalizeArabicText(rawQuery);
  let matchedArea = null;
  let remainder = norm;

  for (const nb of neighborhoods) {
    if (nb.norm && norm.includes(nb.norm)) {
      matchedArea = nb.arabic;
      remainder = norm.replace(nb.norm, ' ').replace(/\s+/g, ' ').trim();
      break;
    }
    if (nb.english && norm.includes(nb.english)) {
      matchedArea = nb.arabic;
      remainder = norm.replace(nb.english, ' ').replace(/\s+/g, ' ').trim();
      break;
    }
  }

  // Extract block: قطعة / قطعه / ق / block
  let block = '';
  const blockMatch = remainder.match(/(?:قطعه|قطعة|ق|block|blk)\s*([0-9a-z]+)/i);
  if (blockMatch) {
    block = blockMatch[1].trim();
    remainder = remainder.replace(blockMatch[0], ' ');
  }

  // Extract house: منزل / بيت / م / house
  let house = '';
  const houseMatch = remainder.match(/(?:منزل|بيت|م|house)\s*([0-9]+[a-z]?)/i);
  if (houseMatch) {
    house = houseMatch[1].trim();
    remainder = remainder.replace(houseMatch[0], ' ');
  }

  // Extract parcel: قسيمة / قسيمه / قس / parcel
  let parcel = '';
  const parcelMatch = remainder.match(/(?:قسيمه|قسيمة|قس|parcel)\s*([0-9]+[a-z]?)/i);
  if (parcelMatch) {
    parcel = parcelMatch[1].trim();
    remainder = remainder.replace(parcelMatch[0], ' ');
  }

  // Extract avenue: جادة / جاده / ج / avenue / av
  let avenue = '';
  const avenueMatch = remainder.match(/(?:جاده|جادة|ج|avenue|av)\s*([0-9]+[a-z]?)/i);
  if (avenueMatch) {
    avenue = avenueMatch[1].trim();
    remainder = remainder.replace(avenueMatch[0], ' ');
  }

  // Extract street: شارع / طريق / ش / street / st
  let street = '';
  const streetMatch = remainder.match(/(?:شارع|طريق|ش|street|st)\s*([^\s]+(?:\s+[^\s]+){0,3}?)(?=\s*(?:جاده|جادة|منزل|بيت|قسيمه|قسيمة|قطعه|قطعة|$))/i);
  if (streetMatch) {
    street = streetMatch[1].trim();
    remainder = remainder.replace(streetMatch[0], ' ');
  }

  return {
    area: matchedArea,
    block,
    street,
    avenue,
    house,
    parcel
  };
}

function matchStreetFromList(streets, requestedStreet, requestedAvenue) {
  if (!Array.isArray(streets) || streets.length === 0) return [];

  const target = requestedStreet || (requestedAvenue ? `جادة ${requestedAvenue}` : '');
  if (!target) return [];

  const targetNorm = normalizeArabicText(target);
  const targetNumMatch = targetNorm.match(/^\d+$/);

  const exact = streets.filter((s) => {
    const rawName = (s.StreetArabic || s.TitleArabic || '').trim();
    const sNorm = normalizeArabicText(rawName);
    if (sNorm === targetNorm) return true;
    if (targetNumMatch) {
      return (
        sNorm === `شارع ${targetNorm}` ||
        sNorm === `طريق ${targetNorm}` ||
        sNorm === `جاده ${targetNorm}` ||
        sNorm === targetNorm
      );
    }
    return sNorm.includes(targetNorm);
  });

  return exact.map((s) => (s.StreetArabic || s.TitleArabic || '').trim());
}

function filterParcelMatch(parcels, { house, parcel, avenue }) {
  if (!Array.isArray(parcels) || parcels.length === 0) return null;

  const hNorm = house ? normalizeArabicText(house) : '';
  const pNorm = parcel ? normalizeArabicText(parcel) : '';
  const aNorm = avenue ? normalizeArabicText(avenue) : '';

  const filteredByAv = aNorm
    ? parcels.filter((item) => {
        const det = normalizeArabicText(item.DetailsArabic || '');
        return det.includes(`جاده ${aNorm}`);
      })
    : parcels;

  const pool = filteredByAv.length > 0 ? filteredByAv : parcels;

  if (hNorm && pNorm) {
    return (
      pool.find(
        (item) =>
          normalizeArabicText(item.HouseArabic || '') === hNorm &&
          normalizeArabicText(item.ParcelArabic || '') === pNorm
      ) || null
    );
  }

  if (hNorm) {
    return (
      pool.find((item) => normalizeArabicText(item.HouseArabic || '') === hNorm) || null
    );
  }

  if (pNorm) {
    return (
      pool.find((item) => normalizeArabicText(item.ParcelArabic || '') === pNorm) || null
    );
  }

  return pool.length === 1 ? pool[0] : null;
}

async function lookupByFreeTextAddress(rawQuery) {
  const neighborhoods = await getNeighborhoodList();
  const parsed = parseFreeTextAddress(rawQuery, neighborhoods);

  if (!parsed.area) {
    // Fallback to PACI direct text search if user entered a known landmark/place name
    const fallbackResults = await callPaciApi(
      'search/search',
      `searchtext=${encodeURIComponent(rawQuery)}&startindex=0&pagesize=10&xmin=46.5&ymin=28.5&xmax=48.5&ymax=30.2&nearby=false&language=ar`
    );
    const parcel = fallbackResults.find((r) => r.FeatureType === 'Parcel');
    if (parcel) {
      return parseAddressFields(parcel, rawQuery);
    }
    const err = new Error('يرجى التحقق من العنوان');
    err.statusCode = 404;
    throw err;
  }

  // Case 1: Area + Block + Street (or Avenue)
  if (parsed.block && (parsed.street || parsed.avenue)) {
    const streetsList = await callPaciApi(
      'search/searchadvance',
      `governorate=&neighborhood=${encodeURIComponent(parsed.area)}&block=${encodeURIComponent(parsed.block)}&street=&featuretype=Street&xmin=0&ymin=0&xmax=0&ymax=0&language=ar`
    );

    let candidateStreets = matchStreetFromList(streetsList, parsed.street, parsed.avenue);
    if (candidateStreets.length === 0 && parsed.street) {
      candidateStreets = /^\d+$/.test(parsed.street)
        ? [`شارع ${parsed.street}`, `طريق ${parsed.street}`, `جادة ${parsed.street}`]
        : [parsed.street, `شارع ${parsed.street}`];
    }

    for (const stName of candidateStreets) {
      const parcels = await callPaciApi(
        'search/searchadvance',
        `governorate=&neighborhood=${encodeURIComponent(parsed.area)}&block=${encodeURIComponent(parsed.block)}&street=${encodeURIComponent(stName)}&featuretype=Parcel&xmin=0&ymin=0&xmax=0&ymax=0&language=ar`
      );
      if (parcels.length === 0) continue;

      if (parsed.house || parsed.parcel) {
        const exact = filterParcelMatch(parcels, parsed);
        if (exact) {
          return parseAddressFields(exact, rawQuery);
        }
      } else {
        // User entered Area + Block + Street without house/parcel: return street-level info if single or structured
        return {
          inputPaci: '',
          buildingPaci: '',
          governorate: (parcels[0].GovernorateArabic || '').trim(),
          area: parsed.area,
          block: parsed.block,
          street: stName.replace(/^شارع\s+/, '').trim(),
          avenue: parsed.avenue || '',
          house: '',
          parcel: '',
          houseParcel: '',
          titleArabic: `${parsed.area} - قطعة ${parsed.block} - ${stName}`,
          detailsArabic: `${parsed.area} - قطعة ${parsed.block} - ${stName}`,
          detailsEnglish: '',
          featureType: 'Street',
          lat: parcels[0].Y ?? null,
          lng: parcels[0].X ?? null,
          kuwaitFinderUrl: `https://gis.paci.gov.kw/Search/${encodeURIComponent(`${parsed.area} قطعة ${parsed.block} ${stName}`)}`,
          googleMapsUrl:
            parcels[0].Y && parcels[0].X
              ? `https://www.google.com/maps?q=${parcels[0].Y},${parcels[0].X}`
              : ''
        };
      }
    }

    const err = new Error('يرجى التحقق من العنوان');
    err.statusCode = 404;
    throw err;
  }

  // Case 2: Area + Block + House/Parcel (without Street)
  if (parsed.block && (parsed.house || parsed.parcel)) {
    const blockParcels = await callPaciApi(
      'search/searchadvance',
      `governorate=&neighborhood=${encodeURIComponent(parsed.area)}&block=${encodeURIComponent(parsed.block)}&street=&featuretype=Parcel&xmin=0&ymin=0&xmax=0&ymax=0&language=ar`
    );
    const exact = filterParcelMatch(blockParcels, parsed);
    if (exact) {
      return parseAddressFields(exact, rawQuery);
    }
  }

  const err = new Error('يرجى التحقق من العنوان');
  err.statusCode = 404;
  throw err;
}

async function lookupPaciNumber(rawInput) {
  const trimmed = normalizeDigits(rawInput).trim();
  if (!trimmed) {
    const err = new Error('يرجى إدخال الرقم الآلي أو العنوان الكامل.');
    err.statusCode = 400;
    throw err;
  }

  const isPurePaciNumber = /^\d{6,12}$/.test(trimmed);

  if (isPurePaciNumber) {
    const results = await callPaciApi(
      'search/search',
      `searchtext=${encodeURIComponent(trimmed)}&startindex=0&pagesize=10&xmin=46.5&ymin=28.5&xmax=48.5&ymax=30.2&nearby=false&language=ar`
    );
    const best = pickBestPaciResult(results, trimmed);
    if (!best) {
      const err = new Error('يرجى التحقق من العنوان');
      err.statusCode = 404;
      throw err;
    }
    return parseAddressFields(best, trimmed);
  }

  return lookupByFreeTextAddress(trimmed);
}

module.exports = {
  lookupPaciNumber,
  normalizeDigits
};
