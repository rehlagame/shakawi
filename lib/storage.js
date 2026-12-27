const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { normalizeDigits } = require('./paci');

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'shakawi-data')
  : path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'complaints.json');

const KUWAIT_WEEKDAYS = {
  Sunday: 'الأحد',
  Monday: 'الإثنين',
  Tuesday: 'الثلاثاء',
  Wednesday: 'الأربعاء',
  Thursday: 'الخميس',
  Friday: 'الجمعة',
  Saturday: 'السبت'
};

function getKuwaitDateTime(dateInput = new Date()) {
  const dateObj = dateInput instanceof Date ? dateInput : new Date(dateInput);

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuwait',
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).formatToParts(dateObj);

  const map = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }

  const day = KUWAIT_WEEKDAYS[map.weekday] || map.weekday;
  const date = `${map.day}/${map.month}/${map.year}`;
  const dateIso = `${map.year}-${map.month}-${map.day}`;
  const period = (map.dayPeriod || '').toLowerCase() === 'am' ? 'ص' : 'م';
  const time = `${map.hour}:${map.minute} ${period}`;

  return {
    day,
    date,
    dateIso,
    time,
    isoTimestamp: dateObj.toISOString()
  };
}

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, '[]', 'utf8');
  }
}

function readAll() {
  ensureStorage();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(items) {
  ensureStorage();
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(items, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function listComplaints({ q = '', scope = 'all', date = '' } = {}) {
  const all = readAll();
  const todayIso = getKuwaitDateTime().dateIso;
  const queryNorm = normalizeDigits(q).toLowerCase();

  return all.filter((item) => {
    if (scope === 'today' && item.dateIso !== todayIso) {
      return false;
    }
    if (date && item.dateIso !== date) {
      return false;
    }
    if (!queryNorm) return true;

    const haystack = [
      item.complaintNumber,
      item.paciNumber,
      item.buildingPaci,
      item.phone,
      item.area,
      item.block,
      item.street,
      item.avenue,
      item.houseParcel,
      item.governorate,
      item.operator,
      item.shift,
      item.detailsArabic,
      item.date,
      item.day
    ]
      .filter(Boolean)
      .map((v) => normalizeDigits(v).toLowerCase())
      .join(' ');

    return haystack.includes(queryNorm);
  });
}

function checkDuplicates({ complaintNumber = '', paciNumber = '' }) {
  const all = readAll();
  const todayIso = getKuwaitDateTime().dateIso;
  const compNorm = normalizeDigits(complaintNumber).trim();
  const paciNorm = normalizeDigits(paciNumber).replace(/\D/g, '');

  const sameComplaint = compNorm
    ? all.find((c) => normalizeDigits(c.complaintNumber).trim() === compNorm)
    : null;

  const samePaciToday = paciNorm
    ? all.find(
        (c) =>
          c.dateIso === todayIso &&
          (normalizeDigits(c.paciNumber).replace(/\D/g, '') === paciNorm ||
            normalizeDigits(c.buildingPaci || '').replace(/\D/g, '') === paciNorm)
      )
    : null;

  return {
    sameComplaint: sameComplaint || null,
    samePaciToday: samePaciToday || null
  };
}

function addComplaint(input) {
  const kw = getKuwaitDateTime();
  const complaintNumber = normalizeDigits(input.complaintNumber || '').trim();
  const paciNumber = normalizeDigits(input.paciNumber || '').replace(/\D/g, '');

  const record = {
    id: crypto.randomUUID(),
    complaintNumber,
    paciNumber,
    buildingPaci: normalizeDigits(input.buildingPaci || paciNumber),
    day: kw.day,
    date: kw.date,
    dateIso: kw.dateIso,
    time: kw.time,
    createdAt: kw.isoTimestamp,
    governorate: (input.governorate || '').trim(),
    area: (input.area || '').trim(),
    block: normalizeDigits(input.block || '').trim(),
    street: normalizeDigits(input.street || '').trim(),
    avenue: normalizeDigits(input.avenue || '').trim(),
    houseParcel: normalizeDigits(input.houseParcel || '').trim(),
    phone: normalizeDigits(input.phone || '').trim(),
    operator: (input.operator || '').trim(),
    shift: normalizeDigits(input.shift || '').trim(),
    detailsArabic: (input.detailsArabic || '').trim(),
    lat: typeof input.lat === 'number' ? input.lat : null,
    lng: typeof input.lng === 'number' ? input.lng : null,
    kuwaitFinderUrl:
      input.kuwaitFinderUrl ||
      (paciNumber ? `https://gis.paci.gov.kw/Search/${encodeURIComponent(paciNumber)}` : ''),
    googleMapsUrl:
      input.googleMapsUrl ||
      (typeof input.lat === 'number' && typeof input.lng === 'number'
        ? `https://www.google.com/maps?q=${input.lat},${input.lng}`
        : '')
  };

  const all = readAll();
  all.unshift(record);
  writeAll(all);
  return record;
}

function getComplaintById(id) {
  return readAll().find((item) => item.id === id) || null;
}

function deleteComplaint(id) {
  const all = readAll();
  const next = all.filter((item) => item.id !== id);
  if (next.length === all.length) return false;
  writeAll(next);
  return true;
}

module.exports = {
  getKuwaitDateTime,
  listComplaints,
  checkDuplicates,
  addComplaint,
  getComplaintById,
  deleteComplaint
};
