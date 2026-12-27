/* =========================================================
   Direct Browser Kuwait Finder (PACI) Client
   - Uses standard FIPS 46-3 TripleDES-ECB (PKCS7) to call
     PACI's public CORS-enabled Kuwait Finder API directly
     from the user's Kuwait browser (avoids Vercel US-IP geo-blocking).
   - Supports BOTH PACI numbers (e.g. 92016869) AND full Arabic
     addresses (e.g. "النهضه ق1 ش118 م 27").
   ========================================================= */
(function (root) {
  'use strict';

  const PACI_API_BASE = 'https://kfappsrv.paci.gov.kw/kuwaitfinder/server/api/';
  const KEY_STR = 'should be 24 characters.';

  // ---- Pure JS FIPS 46-3 DES / TripleDES-ECB (PKCS7) ----
  const PC1 = [
    57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
    10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
    63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
    14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4
  ];
  const PC2 = [
    14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10,
    23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2,
    41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48,
    44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32
  ];
  const SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
  const IP = [
    58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
    62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
    57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
    61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7
  ];
  const FP = [
    40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
    38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
    36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
    34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25
  ];
  const E = [
    32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9,
    8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17,
    16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25,
    24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1
  ];
  const P = [
    16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
    2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25
  ];
  const S = [
    [
      14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
      0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
      4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
      15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13
    ],
    [
      15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
      3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
      0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
      13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9
    ],
    [
      10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
      13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
      13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
      1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12
    ],
    [
      7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
      13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
      10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
      3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14
    ],
    [
      2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
      14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
      4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
      11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3
    ],
    [
      12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
      10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
      9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
      4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13
    ],
    [
      4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
      13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
      1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
      6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12
    ],
    [
      13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
      1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
      7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
      2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11
    ]
  ];

  function bytesToBits(bytes) {
    const bits = new Uint8Array(bytes.length * 8);
    for (let i = 0; i < bytes.length; i++) {
      for (let b = 0; b < 8; b++) {
        bits[i * 8 + b] = (bytes[i] >> (7 - b)) & 1;
      }
    }
    return bits;
  }

  function bitsToBytes(bits) {
    const out = new Uint8Array(bits.length / 8);
    for (let i = 0; i < out.length; i++) {
      let v = 0;
      for (let b = 0; b < 8; b++) {
        v = (v << 1) | bits[i * 8 + b];
      }
      out[i] = v;
    }
    return out;
  }

  function permute(bits, table) {
    const out = new Uint8Array(table.length);
    for (let i = 0; i < table.length; i++) {
      out[i] = bits[table[i] - 1];
    }
    return out;
  }

  function leftShift(half, n) {
    const len = half.length;
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      out[i] = half[(i + n) % len];
    }
    return out;
  }

  function generateSubkeys(key8) {
    const keyBits = bytesToBits(key8);
    const perm = permute(keyBits, PC1);
    let C = perm.slice(0, 28);
    let D = perm.slice(28, 56);
    const subkeys = [];
    for (let r = 0; r < 16; r++) {
      C = leftShift(C, SHIFTS[r]);
      D = leftShift(D, SHIFTS[r]);
      const cd = new Uint8Array(56);
      cd.set(C, 0);
      cd.set(D, 28);
      subkeys.push(permute(cd, PC2));
    }
    return subkeys;
  }

  function desBlock(block8, subkeys, decrypt) {
    const bits = permute(bytesToBits(block8), IP);
    let L = bits.slice(0, 32);
    let R = bits.slice(32, 64);

    for (let r = 0; r < 16; r++) {
      const k = subkeys[decrypt ? 15 - r : r];
      const exp = permute(R, E);
      const sOut = new Uint8Array(32);
      for (let i = 0; i < 8; i++) {
        const off = i * 6;
        const b0 = exp[off] ^ k[off];
        const b1 = exp[off + 1] ^ k[off + 1];
        const b2 = exp[off + 2] ^ k[off + 2];
        const b3 = exp[off + 3] ^ k[off + 3];
        const b4 = exp[off + 4] ^ k[off + 4];
        const b5 = exp[off + 5] ^ k[off + 5];
        const row = (b0 << 1) | b5;
        const col = (b1 << 3) | (b2 << 2) | (b3 << 1) | b4;
        const val = S[i][row * 16 + col];
        const sOff = i * 4;
        sOut[sOff] = (val >> 3) & 1;
        sOut[sOff + 1] = (val >> 2) & 1;
        sOut[sOff + 2] = (val >> 1) & 1;
        sOut[sOff + 3] = val & 1;
      }
      const f = permute(sOut, P);
      const nextR = new Uint8Array(32);
      for (let i = 0; i < 32; i++) nextR[i] = L[i] ^ f[i];
      L = R;
      R = nextR;
    }

    const preFinal = new Uint8Array(64);
    preFinal.set(R, 0);
    preFinal.set(L, 32);
    return bitsToBytes(permute(preFinal, FP));
  }

  const keyBytes = new TextEncoder().encode(KEY_STR);
  const K1 = generateSubkeys(keyBytes.slice(0, 8));
  const K2 = generateSubkeys(keyBytes.slice(8, 16));
  const K3 = generateSubkeys(keyBytes.slice(16, 24));

  function encryptParams(plainText) {
    const raw = new TextEncoder().encode(plainText);
    const padLen = 8 - (raw.length % 8);
    const padded = new Uint8Array(raw.length + padLen);
    padded.set(raw, 0);
    padded.fill(padLen, raw.length);

    const out = new Uint8Array(padded.length);
    for (let i = 0; i < padded.length; i += 8) {
      const blk = padded.slice(i, i + 8);
      const s1 = desBlock(blk, K1, false);
      const s2 = desBlock(s1, K2, true);
      const s3 = desBlock(s2, K3, false);
      out.set(s3, i);
    }

    let bin = '';
    for (let i = 0; i < out.length; i++) bin += String.fromCharCode(out[i]);
    if (typeof btoa === 'function') return btoa(bin);
    return Buffer.from(out).toString('base64');
  }

  // ---- PACI Search & Smart Kuwait Address Parser ----
  let cachedNeighborhoods = null;

  function normalizeDigits(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .trim();
  }

  function normalizeArabicText(value) {
    return normalizeDigits(value)
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[-_،,/\\]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  async function callPaciApi(endpoint, queryBody) {
    const now = new Date();
    const requestTime = encodeURIComponent(now.toISOString().slice(0, 19) + '+03:00');
    const tail =
      `currentlocationx=&currentlocationy=` +
      `&userid=&username=&userlogintype=` +
      `&callerid=1610f82d-6ec0-4b01-a468-th373816b3a8` +
      `&callertype=Chrome&callerversion=3.0.0` +
      `&calleros=${encodeURIComponent(typeof navigator !== 'undefined' ? navigator.userAgent : 'Mozilla/5.0')}` +
      `&requesttime=${requestTime}`;

    const url = `${PACI_API_BASE}${endpoint}?params=${encodeURIComponent(encryptParams(`${queryBody}&${tail}`))}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      if (!res.ok) throw new Error('NETWORK_ERROR');
      const payload = await res.json();
      if (!payload || !payload.IsSuccessful) {
        const err = new Error('يرجى التحقق من العنوان');
        err.isNotFound = true;
        throw err;
      }
      return Array.isArray(payload.Result) ? payload.Result : [];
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
    const resolvedPaci = /^\d{6,12}$/.test(normalizeDigits(inputQuery))
      ? cleanDigitsQuery
      : buildingPaci;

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
    const exactUnit = results.find(
      (r) => typeof r.DetailsArabic === 'string' && r.DetailsArabic.includes(cleanNumber)
    );
    if (exactUnit) return exactUnit;
    return results.find((r) => r.FeatureType === 'Parcel') || results[0];
  }

  async function getNeighborhoodList() {
    if (cachedNeighborhoods) return cachedNeighborhoods;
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
      .sort((a, b) => b.norm.length - a.norm.length);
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

    let block = '';
    const blockMatch = remainder.match(/(?:قطعه|قطعة|ق|block|blk)\s*([0-9a-z]+)/i);
    if (blockMatch) {
      block = blockMatch[1].trim();
      remainder = remainder.replace(blockMatch[0], ' ');
    }

    let house = '';
    const houseMatch = remainder.match(/(?:منزل|بيت|م|house)\s*([0-9]+[a-z]?)/i);
    if (houseMatch) {
      house = houseMatch[1].trim();
      remainder = remainder.replace(houseMatch[0], ' ');
    }

    let parcel = '';
    const parcelMatch = remainder.match(/(?:قسيمه|قسيمة|قس|parcel)\s*([0-9]+[a-z]?)/i);
    if (parcelMatch) {
      parcel = parcelMatch[1].trim();
      remainder = remainder.replace(parcelMatch[0], ' ');
    }

    let avenue = '';
    const avenueMatch = remainder.match(/(?:جاده|جادة|ج|avenue|av)\s*([0-9]+[a-z]?)/i);
    if (avenueMatch) {
      avenue = avenueMatch[1].trim();
      remainder = remainder.replace(avenueMatch[0], ' ');
    }

    let street = '';
    const streetMatch = remainder.match(
      /(?:شارع|طريق|ش|street|st)\s*([^\s]+(?:\s+[^\s]+){0,3}?)(?=\s*(?:جاده|جادة|منزل|بيت|قسيمه|قسيمة|قطعه|قطعة|$))/i
    );
    if (streetMatch) {
      street = streetMatch[1].trim();
      remainder = remainder.replace(streetMatch[0], ' ');
    }

    return { area: matchedArea, block, street, avenue, house, parcel };
  }

  function matchStreetFromList(streets, requestedStreet, requestedAvenue) {
    if (!Array.isArray(streets) || streets.length === 0) return [];
    const target = requestedStreet || (requestedAvenue ? `جادة ${requestedAvenue}` : '');
    if (!target) return [];
    const targetNorm = normalizeArabicText(target);
    const isNum = /^\d+$/.test(targetNorm);

    return streets
      .filter((s) => {
        const sNorm = normalizeArabicText(s.StreetArabic || s.TitleArabic || '');
        if (sNorm === targetNorm) return true;
        if (isNum) {
          return (
            sNorm === `شارع ${targetNorm}` ||
            sNorm === `طريق ${targetNorm}` ||
            sNorm === `جاده ${targetNorm}` ||
            sNorm === targetNorm
          );
        }
        return sNorm.includes(targetNorm);
      })
      .map((s) => (s.StreetArabic || s.TitleArabic || '').trim());
  }

  function filterParcelMatch(parcels, { house, parcel, avenue }) {
    if (!Array.isArray(parcels) || parcels.length === 0) return null;
    const hNorm = house ? normalizeArabicText(house) : '';
    const pNorm = parcel ? normalizeArabicText(parcel) : '';
    const aNorm = avenue ? normalizeArabicText(avenue) : '';

    const byAv = aNorm
      ? parcels.filter((item) => normalizeArabicText(item.DetailsArabic || '').includes(`جاده ${aNorm}`))
      : parcels;
    const pool = byAv.length > 0 ? byAv : parcels;

    if (hNorm && pNorm) {
      return (
        pool.find(
          (i) =>
            normalizeArabicText(i.HouseArabic || '') === hNorm &&
            normalizeArabicText(i.ParcelArabic || '') === pNorm
        ) || null
      );
    }
    if (hNorm) return pool.find((i) => normalizeArabicText(i.HouseArabic || '') === hNorm) || null;
    if (pNorm) return pool.find((i) => normalizeArabicText(i.ParcelArabic || '') === pNorm) || null;
    return pool.length === 1 ? pool[0] : null;
  }

  function notFoundError() {
    const err = new Error('يرجى التحقق من العنوان');
    err.isNotFound = true;
    return err;
  }

  async function lookupDirect(rawInput) {
    const trimmed = normalizeDigits(rawInput).trim();
    if (!trimmed) {
      const err = new Error('يرجى إدخال الرقم الآلي أو العنوان الكامل.');
      err.isNotFound = true;
      throw err;
    }

    if (/^\d{6,12}$/.test(trimmed)) {
      const results = await callPaciApi(
        'search/search',
        `searchtext=${encodeURIComponent(trimmed)}&startindex=0&pagesize=10&xmin=46.5&ymin=28.5&xmax=48.5&ymax=30.2&nearby=false&language=ar`
      );
      const best = pickBestPaciResult(results, trimmed);
      if (!best) throw notFoundError();
      return parseAddressFields(best, trimmed);
    }

    const neighborhoods = await getNeighborhoodList();
    const parsed = parseFreeTextAddress(trimmed, neighborhoods);

    if (!parsed.area) {
      const fallback = await callPaciApi(
        'search/search',
        `searchtext=${encodeURIComponent(trimmed)}&startindex=0&pagesize=10&xmin=46.5&ymin=28.5&xmax=48.5&ymax=30.2&nearby=false&language=ar`
      );
      const parcel = fallback.find((r) => r.FeatureType === 'Parcel');
      if (parcel) return parseAddressFields(parcel, trimmed);
      throw notFoundError();
    }

    if (parsed.block && (parsed.street || parsed.avenue)) {
      const streetsList = await callPaciApi(
        'search/searchadvance',
        `governorate=&neighborhood=${encodeURIComponent(parsed.area)}&block=${encodeURIComponent(parsed.block)}&street=&featuretype=Street&xmin=0&ymin=0&xmax=0&ymax=0&language=ar`
      );

      let candidates = matchStreetFromList(streetsList, parsed.street, parsed.avenue);
      if (candidates.length === 0 && parsed.street) {
        candidates = /^\d+$/.test(parsed.street)
          ? [`شارع ${parsed.street}`, `طريق ${parsed.street}`, `جادة ${parsed.street}`]
          : [parsed.street, `شارع ${parsed.street}`];
      }

      for (const stName of candidates) {
        const parcels = await callPaciApi(
          'search/searchadvance',
          `governorate=&neighborhood=${encodeURIComponent(parsed.area)}&block=${encodeURIComponent(parsed.block)}&street=${encodeURIComponent(stName)}&featuretype=Parcel&xmin=0&ymin=0&xmax=0&ymax=0&language=ar`
        );
        if (!parcels.length) continue;

        if (parsed.house || parsed.parcel) {
          const exact = filterParcelMatch(parcels, parsed);
          if (exact) return parseAddressFields(exact, trimmed);
        } else {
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
      throw notFoundError();
    }

    if (parsed.block && (parsed.house || parsed.parcel)) {
      const blockParcels = await callPaciApi(
        'search/searchadvance',
        `governorate=&neighborhood=${encodeURIComponent(parsed.area)}&block=${encodeURIComponent(parsed.block)}&street=&featuretype=Parcel&xmin=0&ymin=0&xmax=0&ymax=0&language=ar`
      );
      const exact = filterParcelMatch(blockParcels, parsed);
      if (exact) return parseAddressFields(exact, trimmed);
    }

    throw notFoundError();
  }

  const exported = { lookupDirect, encryptParams };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.PaciClient = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
