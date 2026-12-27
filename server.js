const express = require('express');
const os = require('os');
const path = require('path');
const { lookupPaciNumber } = require('./lib/paci');
const {
  getKuwaitDateTime,
  listComplaints,
  checkDuplicates,
  addComplaint,
  getComplaintById,
  deleteComplaint
} = require('./lib/storage');
const { buildComplaintsWorkbook } = require('./lib/excel');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/favicon.ico', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'assets', 'mew-logo.png'));
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    isVercel: IS_VERCEL,
    kuwaitTime: getKuwaitDateTime()
  });
});

app.get('/api/kuwait-time', (req, res) => {
  res.json(getKuwaitDateTime());
});

async function handleLookup(queryText, res) {
  try {
    const data = await lookupPaciNumber(queryText);
    const duplicates = data.inputPaci
      ? checkDuplicates({ paciNumber: data.inputPaci })
      : { sameComplaint: null, samePaciToday: null };
    res.json({ ok: true, data, duplicates });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      ok: false,
      error: err.message || 'يرجى التحقق من العنوان'
    });
  }
}

app.get('/api/lookup', async (req, res) => {
  await handleLookup(req.query.q || '', res);
});

app.get('/api/paci/:number', async (req, res) => {
  await handleLookup(req.params.number, res);
});

app.get('/api/complaints', (req, res) => {
  const { q = '', scope = 'all', date = '' } = req.query;
  const items = listComplaints({ q, scope, date });
  const todayCount = listComplaints({ scope: 'today' }).length;
  const totalCount = listComplaints({ scope: 'all' }).length;
  res.json({
    ok: true,
    isVercel: IS_VERCEL,
    items,
    todayCount,
    totalCount,
    kuwaitTime: getKuwaitDateTime()
  });
});

app.post('/api/complaints', (req, res) => {
  const { complaintNumber, paciNumber, area } = req.body || {};

  if (!complaintNumber || !String(complaintNumber).trim()) {
    return res.status(400).json({ ok: false, error: 'يرجى إدخال رقم الشكوى.' });
  }
  if (!paciNumber && !area) {
    return res.status(400).json({
      ok: false,
      error: 'يرجى إدخال الرقم الآلي أو العنوان.'
    });
  }

  const record = addComplaint(req.body);
  res.status(201).json({ ok: true, item: record });
});

app.get('/api/complaints/:id', (req, res) => {
  const item = getComplaintById(req.params.id);
  if (!item) {
    return res.status(404).json({ ok: false, error: 'الشكوى غير موجودة.' });
  }
  res.json({ ok: true, item });
});

app.delete('/api/complaints/:id', (req, res) => {
  const removed = deleteComplaint(req.params.id);
  if (!removed) {
    return res.status(404).json({ ok: false, error: 'الشكوى غير موجودة.' });
  }
  res.json({ ok: true });
});

async function sendExcelBuffer(res, items, scope) {
  const buffer = await buildComplaintsWorkbook(items, { scope });
  const kwNow = getKuwaitDateTime();
  const fileLabel = scope === 'today' ? `shakawi_shift_${kwNow.dateIso}` : `shakawi_all_${kwNow.dateIso}`;
  const arabicFilename =
    scope === 'today'
      ? `سجل_شكاوى_النوبة_${kwNow.dateIso}.xlsx`
      : `سجل_الشكاوى_الكامل_${kwNow.dateIso}.xlsx`;

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${fileLabel}.xlsx"; filename*=UTF-8''${encodeURIComponent(arabicFilename)}`
  );
  res.send(Buffer.from(buffer));
}

app.get('/api/export/excel', async (req, res) => {
  try {
    const { q = '', scope = 'today', date = '' } = req.query;
    const items = listComplaints({ q, scope, date });
    await sendExcelBuffer(res, items, scope);
  } catch (err) {
    console.error('Excel export failed:', err);
    res.status(500).json({ ok: false, error: 'حدث خطأ أثناء إنشاء ملف Excel.' });
  }
});

app.post('/api/export/excel', async (req, res) => {
  try {
    const { items = [], scope = 'today' } = req.body || {};
    const safeItems = Array.isArray(items) ? items : [];
    await sendExcelBuffer(res, safeItems, scope);
  } catch (err) {
    console.error('Excel POST export failed:', err);
    res.status(500).json({ ok: false, error: 'حدث خطأ أثناء إنشاء ملف Excel.' });
  }
});

function getLocalNetworkIps() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n================================================`);
    console.log(`نظام شكاوى مركز طوارئ مياه الدوحة يعمل الآن!`);
    console.log(`على هذا الجهاز: http://localhost:${PORT}`);
    const lanIps = getLocalNetworkIps();
    for (const ip of lanIps) {
      console.log(`من الآيفون / التابلت (نفس الشبكة): http://${ip}:${PORT}`);
    }
    console.log(`================================================\n`);
  });
}

module.exports = app;
