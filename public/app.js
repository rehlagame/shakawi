(() => {
  const LOCAL_COMPLAINTS_KEY = 'shakawi_complaints_v1';

  const state = {
    activeTab: 'new',
    logScope: 'today',
    logQuery: '',
    isVercel: false,
    fetchedAddress: null,
    lastFetchedQuery: '',
    activeComplaint: null,
    complaints: []
  };

  // DOM Elements
  const el = {
    clockText: document.getElementById('clockText'),
    previewDay: document.getElementById('previewDay'),
    previewDate: document.getElementById('previewDate'),
    previewTime: document.getElementById('previewTime'),
    desktopTodayBadge: document.getElementById('desktopTodayBadge'),
    mobileTodayBadge: document.getElementById('mobileTodayBadge'),

    form: document.getElementById('complaintForm'),
    complaintNumber: document.getElementById('complaintNumber'),
    paciNumber: document.getElementById('paciNumber'),
    callerPhone: document.getElementById('callerPhone'),
    operatorName: document.getElementById('operatorName'),
    shiftName: document.getElementById('shiftName'),
    lookupBtn: document.getElementById('lookupBtn'),
    lookupSpinner: document.getElementById('lookupSpinner'),
    statusBanner: document.getElementById('statusBanner'),
    duplicateBanner: document.getElementById('duplicateBanner'),

    addressSummary: document.getElementById('addressSummary'),
    sumArea: document.getElementById('sumArea'),
    sumBlock: document.getElementById('sumBlock'),
    sumStreet: document.getElementById('sumStreet'),
    sumAvenue: document.getElementById('sumAvenue'),
    sumHouseParcel: document.getElementById('sumHouseParcel'),
    sumDetails: document.getElementById('sumDetails'),
    kfLink: document.getElementById('kfLink'),
    mapsLink: document.getElementById('mapsLink'),

    toggleManualBtn: document.getElementById('toggleManualBtn'),
    manualFields: document.getElementById('manualFields'),
    manualArea: document.getElementById('manualArea'),
    manualBlock: document.getElementById('manualBlock'),
    manualStreet: document.getElementById('manualStreet'),
    manualAvenue: document.getElementById('manualAvenue'),
    manualHouseParcel: document.getElementById('manualHouseParcel'),

    saveAndShowBtn: document.getElementById('saveAndShowBtn'),
    resetBtn: document.getElementById('resetBtn'),

    logStatsText: document.getElementById('logStatsText'),
    logSearchInput: document.getElementById('logSearchInput'),
    logTableBody: document.getElementById('logTableBody'),
    logMobileCards: document.getElementById('logMobileCards'),
    logEmptyState: document.getElementById('logEmptyState'),
    exportTodayBtn: document.getElementById('exportTodayBtn'),
    exportAllBtn: document.getElementById('exportAllBtn'),

    formModal: document.getElementById('formModal'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    printFormBtn: document.getElementById('printFormBtn'),
    newComplaintFromModalBtn: document.getElementById('newComplaintFromModalBtn'),
    modalTitle: document.getElementById('modalTitle'),
    modalSubtitle: document.getElementById('modalSubtitle'),
    modalKfLink: document.getElementById('modalKfLink'),
    previewViewport: document.getElementById('previewViewport'),
    sheetScaleFrame: document.getElementById('sheetScaleFrame'),
    sheetScaler: document.getElementById('sheetScaler'),

    // Official form value fields
    fComplaintNumber: document.getElementById('fComplaintNumber'),
    fDay: document.getElementById('fDay'),
    fDate: document.getElementById('fDate'),
    fTime: document.getElementById('fTime'),
    fArea: document.getElementById('fArea'),
    fBlock: document.getElementById('fBlock'),
    fStreet: document.getElementById('fStreet'),
    fAvenue: document.getElementById('fAvenue'),
    fHouseParcel: document.getElementById('fHouseParcel'),
    fPhone: document.getElementById('fPhone'),
    fOperator: document.getElementById('fOperator'),
    fShift: document.getElementById('fShift'),

    toast: document.getElementById('toast')
  };

  const KUWAIT_WEEKDAYS = {
    Sunday: 'الأحد',
    Monday: 'الإثنين',
    Tuesday: 'الثلاثاء',
    Wednesday: 'الأربعاء',
    Thursday: 'الخميس',
    Friday: 'الجمعة',
    Saturday: 'السبت'
  };

  function normalizeDigits(str) {
    return String(str || '')
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .trim();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getKuwaitNow() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kuwait',
      weekday: 'long',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).formatToParts(now);

    const map = {};
    for (const p of parts) map[p.type] = p.value;

    const day = KUWAIT_WEEKDAYS[map.weekday] || map.weekday;
    const date = `${map.day}/${map.month}/${map.year}`;
    const dateIso = `${map.year}-${map.month}-${map.day}`;
    const period = (map.dayPeriod || '').toLowerCase() === 'am' ? 'ص' : 'م';
    const time = `${map.hour}:${map.minute} ${period}`;

    return { day, date, dateIso, time, isoTimestamp: now.toISOString() };
  }

  function updateClock() {
    const kw = getKuwaitNow();
    el.clockText.textContent = `${kw.day} ${kw.date} • ${kw.time}`;
    el.previewDay.textContent = kw.day;
    el.previewDate.textContent = kw.date;
    el.previewTime.textContent = kw.time;
  }

  /* =========================================================
     LOCAL STORAGE BACKUP (Ensures persistence on Vercel)
     ========================================================= */
  function readLocalComplaints() {
    try {
      const raw = localStorage.getItem(LOCAL_COMPLAINTS_KEY);
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeLocalComplaints(items) {
    try {
      localStorage.setItem(LOCAL_COMPLAINTS_KEY, JSON.stringify(items));
    } catch {}
  }

  function filterComplaintItems(items, { scope = 'all', q = '' } = {}) {
    const todayIso = getKuwaitNow().dateIso;
    const qNorm = normalizeDigits(q).toLowerCase();

    return items.filter((item) => {
      if (scope === 'today' && item.dateIso !== todayIso) return false;
      if (!qNorm) return true;

      const haystack = [
        item.complaintNumber,
        item.paciNumber,
        item.buildingPaci,
        item.phone,
        item.operator,
        item.shift,
        item.area,
        item.block,
        item.street,
        item.avenue,
        item.houseParcel,
        item.governorate,
        item.detailsArabic,
        item.date,
        item.day
      ]
        .filter(Boolean)
        .map((v) => normalizeDigits(v).toLowerCase())
        .join(' ');

      return haystack.includes(qNorm);
    });
  }

  function findLocalDuplicateToday(paciNumber) {
    const cleanPaci = normalizeDigits(paciNumber).replace(/\D/g, '');
    if (!cleanPaci) return null;
    const todayIso = getKuwaitNow().dateIso;
    const list = readLocalComplaints();
    return (
      list.find(
        (c) =>
          c.dateIso === todayIso &&
          (normalizeDigits(c.paciNumber).replace(/\D/g, '') === cleanPaci ||
            normalizeDigits(c.buildingPaci || '').replace(/\D/g, '') === cleanPaci)
      ) || null
    );
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 3200);
  }

  function showBanner(type, message) {
    el.statusBanner.className = `banner banner-${type}`;
    el.statusBanner.textContent = message;
    el.statusBanner.classList.remove('hidden');
  }

  function hideBanners() {
    el.statusBanner.classList.add('hidden');
    el.duplicateBanner.classList.add('hidden');
  }

  function setTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tab}`);
    });
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    if (tab === 'log') {
      loadComplaints();
    }
  }

  function populateManualInputs(addr) {
    el.manualArea.value = addr.area || '';
    el.manualBlock.value = addr.block || '';
    el.manualStreet.value = addr.street || '';
    el.manualAvenue.value = addr.avenue || '';
    el.manualHouseParcel.value = addr.houseParcel || '';
  }

  function renderAddressSummary(addr) {
    el.sumArea.textContent = addr.area || '—';
    el.sumBlock.textContent = addr.block || '—';
    el.sumStreet.textContent = addr.street || '—';
    el.sumAvenue.textContent = addr.avenue || '—';
    el.sumHouseParcel.textContent = addr.houseParcel || '—';
    el.sumDetails.textContent = addr.detailsArabic || '';

    el.kfLink.href = addr.kuwaitFinderUrl || '#';
    if (addr.googleMapsUrl) {
      el.mapsLink.href = addr.googleMapsUrl;
      el.mapsLink.classList.remove('hidden');
    } else {
      el.mapsLink.classList.add('hidden');
    }

    el.addressSummary.classList.remove('hidden');
  }

  async function runPaciLookup() {
    const rawQuery = normalizeDigits(el.paciNumber.value).trim();
    hideBanners();

    if (!rawQuery) {
      showBanner('error', 'يرجى إدخال الرقم الآلي أو العنوان الكامل.');
      el.paciNumber.focus();
      return null;
    }

    el.lookupBtn.disabled = true;
    el.lookupSpinner.classList.remove('hidden');

    try {
      let data = null;
      let serverDup = null;

      // Primary: Direct browser lookup against Kuwait Finder (uses user's Kuwait IP, avoids Vercel geo-block)
      if (window.PaciClient && typeof window.PaciClient.lookupDirect === 'function') {
        try {
          data = await window.PaciClient.lookupDirect(rawQuery);
        } catch (directErr) {
          if (directErr && directErr.isNotFound) {
            state.fetchedAddress = null;
            state.lastFetchedQuery = '';
            el.addressSummary.classList.add('hidden');
            showBanner('error', directErr.message || 'يرجى التحقق من العنوان');
            return null;
          }
          // Network error on direct lookup: try backend proxy fallback if available
        }
      }

      if (!data) {
        const res = await fetch(`/api/lookup?q=${encodeURIComponent(rawQuery)}`);
        const json = await res.json();

        if (!res.ok || !json.ok) {
          state.fetchedAddress = null;
          state.lastFetchedQuery = '';
          el.addressSummary.classList.add('hidden');
          showBanner('error', json.error || 'يرجى التحقق من العنوان');
          return null;
        }
        data = json.data;
        serverDup = json.duplicates && json.duplicates.samePaciToday;
      }

      state.fetchedAddress = data;
      state.lastFetchedQuery = rawQuery;
      populateManualInputs(data);
      renderAddressSummary(data);

      const dup =
        serverDup ||
        findLocalDuplicateToday(data.inputPaci || data.buildingPaci);

      if (dup) {
        el.duplicateBanner.textContent = `تنبيه: يوجد بلاغ مسجل مسبقاً لهذا العنوان اليوم (شكوى رقم ${dup.complaintNumber} الساعة ${dup.time}).`;
        el.duplicateBanner.classList.remove('hidden');
      }

      return data;
    } catch {
      el.manualFields.classList.remove('hidden');
      showBanner('error', 'يرجى التحقق من العنوان أو إدخاله يدوياً أدناه.');
      return null;
    } finally {
      el.lookupBtn.disabled = false;
      el.lookupSpinner.classList.add('hidden');
    }
  }

  function loadSavedShiftDefaults() {
    try {
      const savedOp = localStorage.getItem('shakawi_operator') || '';
      const savedShift = localStorage.getItem('shakawi_shift') || '';
      if (savedOp) el.operatorName.value = savedOp;
      if (savedShift) el.shiftName.value = savedShift;
    } catch {}
  }

  function persistShiftDefaults() {
    try {
      localStorage.setItem('shakawi_operator', el.operatorName.value.trim());
      localStorage.setItem('shakawi_shift', normalizeDigits(el.shiftName.value).trim());
    } catch {}
  }

  function resetForm() {
    const keepOperator = el.operatorName.value.trim();
    const keepShift = normalizeDigits(el.shiftName.value).trim();
    el.form.reset();
    el.operatorName.value = keepOperator;
    el.shiftName.value = keepShift;
    state.fetchedAddress = null;
    state.lastFetchedQuery = '';
    hideBanners();
    el.addressSummary.classList.add('hidden');
    el.manualFields.classList.add('hidden');
    el.complaintNumber.focus();
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    hideBanners();

    const complaintNumber = normalizeDigits(el.complaintNumber.value).trim();
    const rawQuery = normalizeDigits(el.paciNumber.value).trim();
    el.complaintNumber.value = complaintNumber;

    if (!complaintNumber) {
      showBanner('error', 'يرجى إدخال رقم الشكوى أولاً.');
      el.complaintNumber.focus();
      return;
    }

    // Auto-lookup if user typed a PACI number or full address and didn't click Lookup yet
    if (rawQuery && (!state.fetchedAddress || state.lastFetchedQuery !== rawQuery)) {
      const hasManualArea = el.manualArea.value.trim().length > 0;
      if (!hasManualArea) {
        el.saveAndShowBtn.disabled = true;
        const found = await runPaciLookup();
        el.saveAndShowBtn.disabled = false;
        if (!found && !el.manualArea.value.trim()) {
          return;
        }
      }
    }

    const area = el.manualArea.value.trim() || state.fetchedAddress?.area || '';
    const block = normalizeDigits(el.manualBlock.value.trim() || state.fetchedAddress?.block || '');
    const street = normalizeDigits(el.manualStreet.value.trim() || state.fetchedAddress?.street || '');
    const avenue = normalizeDigits(el.manualAvenue.value.trim() || state.fetchedAddress?.avenue || '');
    const houseParcel = normalizeDigits(
      el.manualHouseParcel.value.trim() || state.fetchedAddress?.houseParcel || ''
    );
    const phone = normalizeDigits(el.callerPhone.value).trim();
    const operator = el.operatorName.value.trim();
    const shift = normalizeDigits(el.shiftName.value).trim();
    persistShiftDefaults();

    const resolvedPaci =
      state.fetchedAddress?.inputPaci ||
      state.fetchedAddress?.buildingPaci ||
      (/^\d{6,12}$/.test(rawQuery) ? rawQuery : '');

    if (!resolvedPaci && !area) {
      showBanner('error', 'يرجى التحقق من العنوان أو إدخال المنطقة يدوياً.');
      el.paciNumber.focus();
      return;
    }

    el.saveAndShowBtn.disabled = true;

    try {
      const payload = {
        complaintNumber,
        paciNumber: resolvedPaci,
        buildingPaci: state.fetchedAddress?.buildingPaci || resolvedPaci,
        governorate: state.fetchedAddress?.governorate || '',
        area,
        block,
        street,
        avenue,
        houseParcel,
        phone,
        operator,
        shift,
        detailsArabic:
          state.fetchedAddress?.detailsArabic ||
          [
            area,
            block ? `قطعة ${block}` : '',
            street ? `شارع ${street}` : '',
            avenue ? `جادة ${avenue}` : '',
            houseParcel
          ]
            .filter(Boolean)
            .join(' - '),
        lat: state.fetchedAddress?.lat ?? null,
        lng: state.fetchedAddress?.lng ?? null,
        kuwaitFinderUrl: state.fetchedAddress?.kuwaitFinderUrl || '',
        googleMapsUrl: state.fetchedAddress?.googleMapsUrl || ''
      };

      let savedRecord = null;
      try {
        const res = await fetch('/api/complaints', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (res.ok && json.ok && json.item) {
          savedRecord = json.item;
        } else if (!state.isVercel) {
          showBanner('error', json.error || 'حدث خطأ أثناء حفظ الشكوى.');
          return;
        }
      } catch {
        if (!state.isVercel) {
          showBanner('error', 'تعذر حفظ الشكوى. تحقق من الاتصال بالخادم.');
          return;
        }
      }

      if (!savedRecord) {
        const kw = getKuwaitNow();
        savedRecord = {
          id:
            typeof crypto !== 'undefined' && crypto.randomUUID
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          ...payload,
          day: kw.day,
          date: kw.date,
          dateIso: kw.dateIso,
          time: kw.time,
          createdAt: kw.isoTimestamp
        };
      }

      // Always mirror in localStorage for Vercel persistence
      const localList = readLocalComplaints().filter((c) => c.id !== savedRecord.id);
      localList.unshift(savedRecord);
      writeLocalComplaints(localList);

      showToast(`تم حفظ الشكوى رقم ${savedRecord.complaintNumber} بنجاح`);
      openFormModal(savedRecord);
      loadComplaints();
    } finally {
      el.saveAndShowBtn.disabled = false;
    }
  }

  /* =========================================================
     OFFICIAL FORM PREVIEW & RESPONSIVE SCALING FOR IPHONE
     ========================================================= */
  function fillOfficialForm(item) {
    el.fComplaintNumber.textContent = item.complaintNumber || '';
    el.fDay.textContent = item.day || '';
    el.fDate.textContent = item.date || '';
    el.fTime.textContent = item.time || '';
    el.fArea.textContent = item.area || '';
    el.fBlock.textContent = item.block || '';
    el.fStreet.textContent = item.street || '';
    el.fAvenue.textContent = item.avenue || '';
    el.fHouseParcel.textContent = item.houseParcel || '';
    el.fPhone.textContent = item.phone || '';
    el.fOperator.textContent = item.operator || '';
    el.fShift.textContent = item.shift || '';
  }

  function scaleSheetToViewport() {
    if (el.formModal.classList.contains('hidden')) return;
    const sheetWidth = 1122;
    const sheetHeight = 794;
    const availableWidth = Math.max(280, el.previewViewport.clientWidth - 24);
    const scale = Math.min(1, availableWidth / sheetWidth);

    el.sheetScaleFrame.style.width = `${Math.floor(sheetWidth * scale)}px`;
    el.sheetScaleFrame.style.height = `${Math.floor(sheetHeight * scale)}px`;
    el.sheetScaler.style.transform = `scale(${scale})`;
  }

  function openFormModal(item) {
    state.activeComplaint = item;
    fillOfficialForm(item);

    el.modalTitle.textContent = `نموذج شكوى رقم ${item.complaintNumber}`;
    el.modalSubtitle.textContent = `${item.area || ''} • ${item.day} ${item.date} - ${item.time}`;

    if (item.kuwaitFinderUrl) {
      el.modalKfLink.href = item.kuwaitFinderUrl;
      el.modalKfLink.classList.remove('hidden');
    } else {
      el.modalKfLink.classList.add('hidden');
    }

    el.formModal.classList.remove('hidden');
    el.formModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(scaleSheetToViewport);
  }

  function closeFormModal() {
    el.formModal.classList.add('hidden');
    el.formModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  /* =========================================================
     COMPLAINTS LOG & EXCEL EXPORT
     ========================================================= */
  async function loadComplaints() {
    if (state.isVercel) {
      const allLocal = readLocalComplaints();
      const todayCount = filterComplaintItems(allLocal, { scope: 'today' }).length;
      const filtered = filterComplaintItems(allLocal, {
        scope: state.logScope,
        q: state.logQuery
      });
      state.complaints = filtered;
      el.desktopTodayBadge.textContent = String(todayCount);
      el.mobileTodayBadge.textContent = String(todayCount);
      el.logStatsText.textContent = `شكاوى اليوم: ${todayCount}   •   الإجمالي المحفوظ: ${allLocal.length}`;
      renderComplaintsList(filtered);
      return;
    }

    const params = new URLSearchParams({
      scope: state.logScope,
      q: state.logQuery
    });

    try {
      const res = await fetch(`/api/complaints?${params.toString()}`);
      const json = await res.json();
      if (!json.ok) return;

      if (json.isVercel) {
        state.isVercel = true;
        return loadComplaints();
      }

      state.complaints = json.items || [];
      el.desktopTodayBadge.textContent = String(json.todayCount || 0);
      el.mobileTodayBadge.textContent = String(json.todayCount || 0);
      el.logStatsText.textContent = `شكاوى اليوم: ${json.todayCount || 0}   •   الإجمالي المحفوظ: ${json.totalCount || 0}`;

      renderComplaintsList(state.complaints);
    } catch {
      const allLocal = readLocalComplaints();
      const filtered = filterComplaintItems(allLocal, {
        scope: state.logScope,
        q: state.logQuery
      });
      state.complaints = filtered;
      renderComplaintsList(filtered);
    }
  }

  function formatShortAddress(item) {
    const parts = [
      item.area,
      item.block ? `ق ${item.block}` : '',
      item.street ? `ش ${item.street}` : '',
      item.avenue ? `جادة ${item.avenue}` : '',
      item.houseParcel
    ].filter(Boolean);
    return parts.join(' - ') || item.detailsArabic || '—';
  }

  function renderComplaintsList(items) {
    if (!items.length) {
      el.logTableBody.innerHTML = '';
      el.logMobileCards.innerHTML = '';
      el.logEmptyState.classList.remove('hidden');
      return;
    }

    el.logEmptyState.classList.add('hidden');

    el.logTableBody.innerHTML = items
      .map((item) => {
        const addr = escapeHtml(formatShortAddress(item));
        const extra = [
          item.phone ? `هاتف: ${item.phone}` : '',
          item.operator ? `البدالة: ${item.operator}` : '',
          item.shift ? `نوبة: ${item.shift}` : ''
        ]
          .filter(Boolean)
          .join(' • ');
        return `
          <tr>
            <td><strong>${escapeHtml(item.complaintNumber)}</strong></td>
            <td><span class="paci-tag">${escapeHtml(item.paciNumber || 'يدوي')}</span></td>
            <td>${escapeHtml(item.day)} ${escapeHtml(item.date)}<br/><small style="color:#64748b">${escapeHtml(item.time)}</small></td>
            <td>${addr}${extra ? `<br/><small style="color:#475569">${escapeHtml(extra)}</small>` : ''}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn btn-primary btn-sm" data-action="view" data-id="${escapeHtml(item.id)}">🖨️ طباعة / عرض</button>
                <button type="button" class="btn btn-danger-soft btn-sm" data-action="delete" data-id="${escapeHtml(item.id)}" title="حذف">حذف</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    el.logMobileCards.innerHTML = items
      .map((item) => {
        const addr = escapeHtml(formatShortAddress(item));
        const extra = [
          item.phone ? `هاتف: ${item.phone}` : '',
          item.operator ? `البدالة: ${item.operator}` : '',
          item.shift ? `نوبة: ${item.shift}` : ''
        ]
          .filter(Boolean)
          .join(' • ');
        return `
          <div class="complaint-item-card">
            <div class="item-card-top">
              <span class="comp-tag">شكوى رقم: ${escapeHtml(item.complaintNumber)}</span>
              <span class="paci-tag">آلي: ${escapeHtml(item.paciNumber || 'يدوي')}</span>
            </div>
            <div class="item-card-addr">${addr}</div>
            ${extra ? `<div class="item-card-meta">${escapeHtml(extra)}</div>` : ''}
            <div class="item-card-meta">${escapeHtml(item.day)} • ${escapeHtml(item.date)} • ${escapeHtml(item.time)}</div>
            <div class="item-card-actions">
              <button type="button" class="btn btn-primary btn-sm" data-action="view" data-id="${escapeHtml(item.id)}">🖨️ عرض وإعادة طباعة</button>
              <button type="button" class="btn btn-danger-soft btn-sm" data-action="delete" data-id="${escapeHtml(item.id)}">حذف</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  async function handleListAction(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    const item = state.complaints.find((c) => c.id === id);

    if (action === 'view' && item) {
      openFormModal(item);
      return;
    }

    if (action === 'delete' && item) {
      const ok = window.confirm(`هل تريد حذف الشكوى رقم (${item.complaintNumber}) من السجل؟`);
      if (!ok) return;

      // Remove from localStorage mirror
      writeLocalComplaints(readLocalComplaints().filter((c) => c.id !== id));

      if (!state.isVercel) {
        try {
          await fetch(`/api/complaints/${encodeURIComponent(id)}`, { method: 'DELETE' });
        } catch {}
      }

      showToast('تم حذف الشكوى من السجل');
      loadComplaints();
    }
  }

  async function triggerExcelDownload(scope) {
    showToast(scope === 'today' ? 'جاري تنزيل ملف Excel لسجل النوبة...' : 'جاري تنزيل ملف Excel الكامل...');

    if (!state.isVercel) {
      const params = new URLSearchParams({ scope });
      if (state.logQuery) params.set('q', state.logQuery);
      window.location.href = `/api/export/excel?${params.toString()}`;
      return;
    }

    // On Vercel, POST the persistent browser complaints so Excel always has the exact saved shift data
    try {
      const allLocal = readLocalComplaints();
      const itemsToExport = filterComplaintItems(allLocal, { scope, q: state.logQuery });
      const res = await fetch('/api/export/excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsToExport, scope })
      });
      if (!res.ok) throw new Error('Export error');

      const blob = await res.blob();
      const kw = getKuwaitNow();
      const filename =
        scope === 'today'
          ? `سجل_شكاوى_النوبة_${kw.dateIso}.xlsx`
          : `سجل_الشكاوى_الكامل_${kw.dateIso}.xlsx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      showToast('حدث خطأ أثناء إنشاء ملف Excel.');
    }
  }

  /* =========================================================
     EVENT LISTENERS & INIT
     ========================================================= */
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });

  el.lookupBtn.addEventListener('click', runPaciLookup);

  el.paciNumber.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runPaciLookup();
    }
  });

  el.paciNumber.addEventListener('input', () => {
    const clean = normalizeDigits(el.paciNumber.value).trim();
    if (clean !== state.lastFetchedQuery) {
      state.fetchedAddress = null;
      el.addressSummary.classList.add('hidden');
      el.duplicateBanner.classList.add('hidden');
    }
  });

  el.toggleManualBtn.addEventListener('click', () => {
    el.manualFields.classList.toggle('hidden');
  });

  el.form.addEventListener('submit', handleFormSubmit);
  el.resetBtn.addEventListener('click', resetForm);

  // Modal controls
  el.closeModalBtn.addEventListener('click', closeFormModal);
  el.printFormBtn.addEventListener('click', () => {
    window.print();
  });
  el.newComplaintFromModalBtn.addEventListener('click', () => {
    closeFormModal();
    resetForm();
    setTab('new');
  });

  window.addEventListener('resize', scaleSheetToViewport);
  window.addEventListener('orientationchange', () => setTimeout(scaleSheetToViewport, 200));

  // Log search & scope
  let searchTimer = null;
  el.logSearchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.logQuery = el.logSearchInput.value.trim();
      loadComplaints();
    }, 200);
  });

  document.querySelectorAll('.scope-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.logScope = btn.dataset.scope;
      document.querySelectorAll('.scope-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      loadComplaints();
    });
  });

  el.logTableBody.addEventListener('click', handleListAction);
  el.logMobileCards.addEventListener('click', handleListAction);

  el.exportTodayBtn.addEventListener('click', () => triggerExcelDownload('today'));
  el.exportAllBtn.addEventListener('click', () => triggerExcelDownload('all'));

  el.operatorName.addEventListener('input', persistShiftDefaults);
  el.shiftName.addEventListener('input', persistShiftDefaults);

  async function init() {
    loadSavedShiftDefaults();
    updateClock();
    setInterval(updateClock, 15000);
    try {
      const res = await fetch('/api/health');
      const json = await res.json();
      if (json && json.isVercel) {
        state.isVercel = true;
      }
    } catch {}
    loadComplaints();
  }

  init();
})();
