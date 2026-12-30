(function () {
  'use strict';

  const STORAGE_KEY = 'controle_despesa_mirian_v1';
  const THEME_KEY = 'controle_despesa_theme_v1';
  const INSTALL_DISMISS_KEY = 'controle_despesa_install_dismissed';

  const STORE_COLORS = [
    '#c89628',
    '#e07a3f',
    '#3b82f6',
    '#14b8a6',
    '#ef4444',
    '#8b5cf6',
    '#ec4899',
    '#6b7280'
  ];

  function normalizeStoreKey(name) {
    return String(name || '').trim().toLocaleLowerCase('pt-BR') || 'sem-nome';
  }

  function getStoreColor(name) {
    const key = normalizeStoreKey(name);
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash) + key.charCodeAt(i);
      hash |= 0;
    }
    return STORE_COLORS[Math.abs(hash) % STORE_COLORS.length];
  }

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayISO = toISODate(now);

  function toISODate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatBRL(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function formatDateBR(iso) {
    if (!iso || !iso.includes('-')) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  function formatShortDate(d) {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function parseBRL(str) {
    if (typeof str === 'number') return str;
    if (!str) return NaN;
    let clean = String(str).replace(/[^\d.,-]/g, '').trim();
    if (!clean) return NaN;
    if (clean.includes(',') && clean.includes('.')) {
      if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
        clean = clean.replace(/\./g, '').replace(',', '.');
      } else {
        clean = clean.replace(/,/g, '');
      }
    } else if (clean.includes(',')) {
      clean = clean.replace(',', '.');
    }
    const n = parseFloat(clean);
    return Number.isFinite(n) ? n : NaN;
  }

  function formatMoneyMask(raw) {
    const digits = String(raw || '').replace(/\D/g, '').slice(0, 13);
    if (!digits) return '';
    const trimmed = digits.replace(/^0+/, '');
    if (!trimmed) return '';
    const padded = trimmed.padStart(3, '0');
    const intPart = padded.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const decPart = padded.slice(-2);
    return `${intPart},${decPart}`;
  }

  function formatAmountForInput(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return '';
    return formatMoneyMask(String(Math.round(num * 100)));
  }

  function attachMoneyMask(inputEl, onUpdate) {
    if (!inputEl) return;
    const apply = () => {
      const formatted = formatMoneyMask(inputEl.value);
      if (inputEl.value !== formatted) {
        inputEl.value = formatted;
      }
      try {
        if (document.activeElement === inputEl && typeof inputEl.setSelectionRange === 'function') {
          const len = formatted.length;
          inputEl.setSelectionRange(len, len);
        }
      } catch {
        // Alguns teclados/navegadores móveis não suportam setSelectionRange
      }
      if (typeof onUpdate === 'function') onUpdate();
    };
    inputEl.addEventListener('input', apply);
    inputEl.addEventListener('keyup', apply);
    inputEl.addEventListener('change', apply);
    inputEl.addEventListener('paste', () => setTimeout(apply, 0));
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getMonthMeta(refDate) {
    const year = refDate.getFullYear();
    const month = refDate.getMonth();
    const todayDate = refDate.getDate();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const daysLeft = Math.max(1, lastDay - todayDate + 1);
    const exactWeeks = daysLeft / 7;

    const calendarWeeks = [];
    let cursor = new Date(year, month, todayDate);
    let idx = 1;
    while (cursor.getMonth() === month && cursor.getDate() <= lastDay) {
      const start = new Date(cursor);
      const dayOfWeek = cursor.getDay();
      const daysUntilSat = 6 - dayOfWeek;
      let endDay = cursor.getDate() + daysUntilSat;
      if (endDay > lastDay) endDay = lastDay;
      const end = new Date(year, month, endDay);
      calendarWeeks.push({
        index: idx,
        isCurrent: idx === 1,
        start,
        end,
        startISO: toISODate(start),
        endISO: toISODate(end),
        days: endDay - start.getDate() + 1
      });
      cursor = new Date(year, month, endDay + 1);
      idx++;
    }

    const monthName = refDate.toLocaleDateString('pt-BR', { month: 'long' });
    const rawDateLabel = refDate.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    const fullDateLabel = rawDateLabel.charAt(0).toUpperCase() + rawDateLabel.slice(1);

    return {
      year,
      month,
      todayDate,
      lastDay,
      daysLeft,
      exactWeeks,
      calendarWeeks,
      calendarWeekCount: calendarWeeks.length,
      monthName,
      fullDateLabel
    };
  }

  const monthMeta = getMonthMeta(now);

  function defaultState() {
    return {
      monthKey: currentMonthKey,
      initialBalance: 0,
      initialNote: '',
      weekMode: 'calendar',
      transactions: []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaultState();
      return {
        monthKey: parsed.monthKey || currentMonthKey,
        initialBalance: Number(parsed.initialBalance) || 0,
        initialNote: parsed.initialNote || '',
        weekMode: parsed.weekMode === 'exact' ? 'exact' : 'calendar',
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
      };
    } catch {
      return defaultState();
    }
  }

  let state = loadState();
  let lastFocusedBeforeModal = null;
  let deferredInstallPrompt = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Aviso: não foi possível salvar no dispositivo.');
    }
  }

  function computeSummary(customInitial) {
    const initBal = customInitial !== undefined ? customInitial : state.initialBalance;
    let totalSpent = 0;
    let extraIncome = 0;
    let expenseCount = 0;
    let maxExpense = 0;
    const byStore = {};

    for (const tx of state.transactions) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        extraIncome += amt;
      } else {
        totalSpent += amt;
        expenseCount++;
        if (amt > maxExpense) maxExpense = amt;
        const displayName = String(tx.title || '').trim() || 'Sem nome';
        const storeKey = normalizeStoreKey(displayName);
        if (!byStore[storeKey]) {
          byStore[storeKey] = {
            key: storeKey,
            name: displayName,
            total: 0,
            count: 0,
            color: getStoreColor(displayName)
          };
        }
        byStore[storeKey].total += amt;
        byStore[storeKey].count += 1;
      }
    }

    const totalAvailableBudget = initBal + extraIncome;
    const currentBalance = totalAvailableBudget - totalSpent;
    const spentPct = totalAvailableBudget > 0 ? (totalSpent / totalAvailableBudget) * 100 : (totalSpent > 0 ? 100 : 0);
    const avgExpense = expenseCount > 0 ? totalSpent / expenseCount : 0;
    const divisor = state.weekMode === 'exact' ? Math.max(1, monthMeta.exactWeeks) : monthMeta.calendarWeekCount;
    const weeklyBudget = divisor > 0 ? currentBalance / divisor : currentBalance;
    const dailyBudget = monthMeta.daysLeft > 0 ? currentBalance / monthMeta.daysLeft : currentBalance;

    return {
      initBal,
      extraIncome,
      totalSpent,
      totalAvailableBudget,
      currentBalance,
      spentPct,
      expenseCount,
      avgExpense,
      maxExpense,
      byStore,
      divisor,
      weeklyBudget,
      dailyBudget
    };
  }

  function showToast(msg) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  // Tema Claro / Escuro
  function isDarkActive() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark') return true;
    if (attr === 'light') return false;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function applyTheme(theme) {
    if (theme === 'dark' || theme === 'light') {
      document.documentElement.setAttribute('data-theme', theme);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    const dark = isDarkActive();
    document.getElementById('iconSun').classList.toggle('hidden', !dark);
    document.getElementById('iconMoon').classList.toggle('hidden', dark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', dark ? '#13110d' : '#c89628');
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    applyTheme(saved);
    document.getElementById('btnThemeToggle').addEventListener('click', () => {
      const next = isDarkActive() ? 'light' : 'dark';
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
    });
  }

  // Filtro de estabelecimentos
  function populateStoreFilter(s) {
    const filterSel = document.getElementById('filterStore');
    const prev = filterSel.value;
    const stores = Object.values(s.byStore).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    filterSel.innerHTML = `<option value="all">Todos os estabelecimentos</option>` +
      stores.map((st) => `<option value="${escapeHtml(st.key)}">${escapeHtml(st.name)}</option>`).join('');
    filterSel.value = s.byStore[prev] ? prev : 'all';
  }

  // Renderização principal
  function render() {
    const s = computeSummary();

    document.getElementById('currentDateLabel').textContent = monthMeta.fullDateLabel;
    document.getElementById('monthProgressText').textContent =
      `Dia ${monthMeta.todayDate} de ${monthMeta.lastDay} • faltam ${monthMeta.daysLeft} ${monthMeta.daysLeft === 1 ? 'dia' : 'dias'}`;
    document.getElementById('monthNameHeading').textContent = monthMeta.monthName;

    // Card 1: Saldo
    const balEl = document.getElementById('balanceDisplay');
    balEl.textContent = formatBRL(s.currentBalance);
    balEl.className = 'kpi-value';

    const badge = document.getElementById('balanceStatusBadge');
    badge.className = 'badge';
    if (s.totalAvailableBudget === 0 && s.totalSpent === 0) {
      badge.textContent = 'Defina seu saldo';
    } else if (s.currentBalance < 0) {
      balEl.classList.add('text-error');
      badge.classList.add('badge-error');
      badge.textContent = 'Saldo negativo';
    } else if (s.spentPct >= 80) {
      badge.classList.add('badge-warning');
      badge.textContent = 'Atenção ao limite';
    } else {
      balEl.classList.add('text-success');
      badge.classList.add('badge-success');
      badge.textContent = 'Sob controle';
    }

    const pctClamped = Math.min(100, Math.max(0, s.spentPct));
    document.getElementById('spentPercentLabel').textContent = `${Math.round(s.spentPct)}%`;
    const bar = document.getElementById('budgetBar');
    bar.style.width = `${pctClamped}%`;
    if (s.currentBalance < 0) {
      bar.style.background = 'var(--error)';
    } else if (s.spentPct >= 80) {
      bar.style.background = 'var(--warning)';
    } else {
      bar.style.background = 'linear-gradient(90deg, #ecc968, #c89628)';
    }

    document.getElementById('initialBalanceDisplay').textContent = formatBRL(s.initBal);
    document.getElementById('extraIncomeDisplay').textContent = formatBRL(s.extraIncome);
    document.getElementById('totalSpentDisplay').textContent = formatBRL(s.totalSpent);

    // Card 2: Semanas restantes
    const weeklyEl = document.getElementById('weeklyBudgetDisplay');
    weeklyEl.textContent = formatBRL(s.weeklyBudget);
    weeklyEl.className = `kpi-value ${s.weeklyBudget < 0 ? 'text-error' : 'kpi-gold'}`;

    const weekBadgeLabel = state.weekMode === 'exact'
      ? (monthMeta.exactWeeks < 1
          ? 'Última sem.'
          : `${s.divisor.toFixed(1).replace('.', ',')} sem.`)
      : `${monthMeta.calendarWeekCount} ${monthMeta.calendarWeekCount === 1 ? 'semana' : 'semanas'}`;
    document.getElementById('weeksLeftBadge').textContent = weekBadgeLabel;
    document.getElementById('daysLeftText').textContent =
      `${monthMeta.daysLeft} ${monthMeta.daysLeft === 1 ? 'dia restante' : 'dias restantes'}`;

    document.getElementById('dailyBudgetDisplay').textContent = `${formatBRL(s.dailyBudget)} / dia`;
    const divText = state.weekMode === 'exact'
      ? (s.divisor === 1 ? '1' : s.divisor.toFixed(2).replace('.', ','))
      : String(monthMeta.calendarWeekCount);
    document.getElementById('formulaDisplay').textContent = `${formatBRL(s.currentBalance)} ÷ ${divText}`;

    document.getElementById('modeCalendar').classList.toggle('active', state.weekMode === 'calendar');
    document.getElementById('modeExact').classList.toggle('active', state.weekMode === 'exact');

    // Cards de semanas
    const timelineEl = document.getElementById('weeksTimeline');
    const equalShare = monthMeta.calendarWeekCount > 0 ? s.currentBalance / monthMeta.calendarWeekCount : 0;
    const proportionalNote = state.weekMode === 'exact';
    timelineEl.innerHTML = monthMeta.calendarWeeks.map((w) => {
      const share = proportionalNote
        ? s.currentBalance * (w.days / monthMeta.daysLeft)
        : equalShare;
      return `
        <div class="week-card ${w.isCurrent ? 'current' : ''}">
          <div>
            <div class="week-title-row">
              <span>Semana ${w.index}</span>
              ${w.isCurrent ? '<span class="badge badge-gold">Atual</span>' : '<span class="text-muted" style="font-weight:500;font-size:0.74rem;">Próxima</span>'}
            </div>
            <p class="week-range">${formatShortDate(w.start)} a ${formatShortDate(w.end)} • ${w.days} ${w.days === 1 ? 'dia' : 'dias'}</p>
          </div>
          <div class="week-value">
            <strong class="${share < 0 ? 'text-error' : ''}">${formatBRL(share)}</strong>
            <span>${proportionalNote ? 'proporcional' : 'cota igual'}</span>
          </div>
        </div>
      `;
    }).join('');

    populateStoreFilter(s);
    renderTransactions();
    renderStores(s);
  }

  function renderTransactions() {
    const q = document.getElementById('searchInput').value.trim().toLowerCase();
    const storeFilter = document.getElementById('filterStore').value;
    const typeFilter = document.getElementById('filterType').value;

    document.getElementById('btnClearStoreFilter').classList.toggle('hidden', storeFilter === 'all');

    const filtered = [...state.transactions]
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0))
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (storeFilter !== 'all') {
          if (tx.type === 'income') return false;
          if (normalizeStoreKey(tx.title) !== storeFilter) return false;
        }
        if (q) {
          const hay = `${tx.title || ''} ${tx.note || ''} ${tx.payment || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    document.getElementById('txCountBadge').textContent = `(${filtered.length})`;
    const listEl = document.getElementById('txList');

    if (state.transactions.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          </div>
          <h3>Nenhum lançamento registrado ainda</h3>
          <p>Toque em <strong>Novo lançamento</strong> para definir o saldo inicial e registrar suas compras.</p>
          <div class="empty-actions">
            <button id="btnEmptyAdd" type="button" class="btn btn-gold btn-sm">+ Começar agora</button>
            <button id="btnLoadDemo" type="button" class="btn btn-sm">Ver com exemplo</button>
          </div>
        </div>
      `;
      document.getElementById('btnEmptyAdd')?.addEventListener('click', () => openModal(state.initialBalance === 0 ? 'initial' : 'expense'));
      document.getElementById('btnLoadDemo')?.addEventListener('click', loadDemoData);
      return;
    }

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><p>Nenhum lançamento encontrado com os filtros atuais.</p></div>`;
      return;
    }

    listEl.innerHTML = filtered.map((tx) => {
      const isIncome = tx.type === 'income';
      const dotColor = isIncome ? 'var(--success)' : getStoreColor(tx.title);
      const metaParts = [formatDateBR(tx.date), isIncome ? 'Entrada extra' : (tx.payment || 'Despesa')];

      return `
        <div class="tx-item">
          <div class="tx-left">
            <span class="dot" style="background:${dotColor}"></span>
            <div class="tx-info">
              <p class="tx-title">${escapeHtml(tx.title)}</p>
              <p class="tx-meta">${escapeHtml(metaParts.join(' • '))}</p>
              ${tx.note ? `<p class="tx-note">${escapeHtml(tx.note)}</p>` : ''}
            </div>
          </div>
          <div class="tx-right">
            <span class="tx-amount ${isIncome ? 'text-success' : ''}">${isIncome ? '+' : '−'} ${formatBRL(tx.amount)}</span>
            <div class="icon-actions">
              <button type="button" class="icon-action-btn" data-edit="${tx.id}" title="Editar" aria-label="Editar">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button type="button" class="icon-action-btn del" data-del="${tx.id}" title="Excluir" aria-label="Excluir">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => editTransaction(btn.dataset.edit));
    });
    listEl.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteTransaction(btn.dataset.del));
    });
  }

  function renderStores(s) {
    const container = document.getElementById('storeBreakdown');
    const currentFilter = document.getElementById('filterStore').value;
    const entries = Object.values(s.byStore).sort((a, b) => b.total - a.total);

    if (entries.length === 0) {
      container.innerHTML = `<p class="text-muted" style="margin:0;font-size:0.8rem;">Seus estabelecimentos aparecerão aqui após a primeira compra.</p>`;
    } else {
      container.innerHTML = entries.map((st) => {
        const pct = s.totalSpent > 0 ? (st.total / s.totalSpent) * 100 : 0;
        const isSelected = currentFilter === st.key;
        const countLabel = st.count > 1 ? ` • ${st.count}x` : '';
        return `
          <button type="button" class="cat-row ${isSelected ? 'selected' : ''}" data-store-filter="${escapeHtml(st.key)}">
            <div class="cat-row-head">
              <span class="cat-name">
                <span class="cat-dot" style="background:${st.color}"></span>
                <span>${escapeHtml(st.name)}<span class="text-muted" style="font-weight:500;">${countLabel}</span></span>
              </span>
              <strong class="tabular">${formatBRL(st.total)} <span class="text-muted" style="font-weight:500;">(${Math.round(pct)}%)</span></strong>
            </div>
            <div class="cat-bar-track">
              <div class="cat-bar-fill" style="width:${Math.max(2, pct)}%;background:${st.color}"></div>
            </div>
          </button>
        `;
      }).join('');

      container.querySelectorAll('[data-store-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sel = document.getElementById('filterStore');
          sel.value = sel.value === btn.dataset.storeFilter ? 'all' : btn.dataset.storeFilter;
          renderTransactions();
          renderStores(computeSummary());
        });
      });
    }

    document.getElementById('avgExpenseLabel').textContent = formatBRL(s.avgExpense);
    document.getElementById('maxExpenseLabel').textContent = formatBRL(s.maxExpense);
    document.getElementById('expenseCountLabel').textContent = String(s.expenseCount);
  }

  // Modal & abas
  function setTab(tab) {
    const isEditing = Boolean(
      (tab === 'expense' && document.getElementById('expenseEditId').value) ||
      (tab === 'income' && document.getElementById('incomeEditId').value)
    );
    document.getElementById('dialogTitle').textContent =
      isEditing ? (tab === 'income' ? 'Editar entrada' : 'Editar compra') :
      tab === 'initial' ? 'Definir saldo inicial' :
      tab === 'income' ? 'Adicionar entrada extra' : 'Novo lançamento';

    document.querySelectorAll('.modal-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    document.getElementById('formExpense').classList.toggle('hidden', tab !== 'expense');
    document.getElementById('formInitial').classList.toggle('hidden', tab !== 'initial');
    document.getElementById('formIncome').classList.toggle('hidden', tab !== 'income');

    document.getElementById('expenseError').classList.add('hidden');
    document.getElementById('initialError').classList.add('hidden');
    document.getElementById('incomeError').classList.add('hidden');

    updateExpensePreview();
    updateInitialPreview();

    setTimeout(() => {
      if (tab === 'expense') document.getElementById('expenseStore').focus();
      else if (tab === 'initial') document.getElementById('initialAmount').focus();
      else document.getElementById('incomeSource').focus();
    }, 50);
  }

  function openModal(tab = 'expense', keepEdit = false) {
    lastFocusedBeforeModal = document.activeElement;
    if (!keepEdit) {
      document.getElementById('expenseEditId').value = '';
      document.getElementById('incomeEditId').value = '';
      document.getElementById('formExpense').reset();
      document.getElementById('formIncome').reset();
      document.getElementById('expenseDate').value = todayISO;
      document.getElementById('incomeDate').value = todayISO;
      document.getElementById('expensePayment').value = 'Débito';
      document.getElementById('btnSaveExpense').textContent = 'Salvar compra';
      document.getElementById('btnSaveIncome').textContent = 'Salvar entrada';
      document.getElementById('initialAmount').value = formatAmountForInput(state.initialBalance);
      document.getElementById('initialNote').value = state.initialNote || '';
    }
    document.getElementById('modalTabs').classList.toggle('hidden', keepEdit);
    document.getElementById('dialogOverlay').classList.remove('hidden');
    setTab(tab);
  }

  function closeModal() {
    document.getElementById('dialogOverlay').classList.add('hidden');
    document.getElementById('modalTabs').classList.remove('hidden');
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      lastFocusedBeforeModal.focus();
    }
  }

  function updateExpensePreview() {
    const s = computeSummary();
    const editId = document.getElementById('expenseEditId').value;
    const oldTx = editId ? state.transactions.find((t) => t.id === editId) : null;
    const oldAmt = oldTx ? (Number(oldTx.amount) || 0) : 0;
    const val = parseBRL(document.getElementById('expenseAmount').value);
    const newAmt = Number.isFinite(val) && val >= 0 ? val : 0;
    const preview = s.currentBalance + oldAmt - newAmt;
    const el = document.getElementById('expensePreviewBalance');
    el.textContent = formatBRL(preview);
    el.classList.toggle('text-error', preview < 0);
  }

  function updateInitialPreview() {
    const val = parseBRL(document.getElementById('initialAmount').value);
    const initCandidate = Number.isFinite(val) && val >= 0 ? val : 0;
    const s = computeSummary(initCandidate);
    const balEl = document.getElementById('initialPreviewBalance');
    balEl.textContent = formatBRL(s.currentBalance);
    balEl.classList.toggle('text-error', s.currentBalance < 0);
    document.getElementById('initialPreviewWeekly').textContent = formatBRL(s.weeklyBudget);
  }

  function editTransaction(id) {
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;
    if (tx.type === 'income') {
      document.getElementById('incomeEditId').value = tx.id;
      document.getElementById('incomeSource').value = tx.title || '';
      document.getElementById('incomeAmount').value = formatAmountForInput(tx.amount);
      document.getElementById('incomeDate').value = tx.date || todayISO;
      document.getElementById('incomeNote').value = tx.note || '';
      document.getElementById('btnSaveIncome').textContent = 'Atualizar entrada';
      openModal('income', true);
    } else {
      document.getElementById('expenseEditId').value = tx.id;
      document.getElementById('expenseStore').value = tx.title || '';
      document.getElementById('expenseAmount').value = formatAmountForInput(tx.amount);
      document.getElementById('expenseDate').value = tx.date || todayISO;
      document.getElementById('expensePayment').value = tx.payment || 'Débito';
      document.getElementById('expenseNote').value = tx.note || '';
      document.getElementById('btnSaveExpense').textContent = 'Atualizar compra';
      openModal('expense', true);
    }
  }

  function deleteTransaction(id) {
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;
    if (!confirm(`Excluir "${tx.title}" (${formatBRL(tx.amount)})?`)) return;
    state.transactions = state.transactions.filter((t) => t.id !== id);
    saveState();
    render();
    showToast('Lançamento excluído.');
  }

  function loadDemoData() {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = (offset) => `${y}-${m}-${String(Math.max(1, now.getDate() - offset)).padStart(2, '0')}`;
    state = {
      monthKey: currentMonthKey,
      initialBalance: 3200,
      initialNote: 'Orçamento mensal (exemplo)',
      weekMode: state.weekMode,
      transactions: [
        { id: 'demo1', type: 'expense', title: 'Supermercado Bom Preço', amount: 468.90, date: d(3), payment: 'Débito', note: 'Compras do mês', createdAt: Date.now() - 4000 },
        { id: 'demo2', type: 'expense', title: 'Farmácia Drogasil', amount: 89.50, date: d(2), payment: 'Pix', note: 'Medicamentos', createdAt: Date.now() - 3000 },
        { id: 'demo3', type: 'expense', title: 'Padaria Pão Dourado', amount: 42.30, date: d(1), payment: 'Crédito', note: 'Café da manhã', createdAt: Date.now() - 2000 },
        { id: 'demo4', type: 'expense', title: 'Posto Shell', amount: 180.00, date: d(0), payment: 'Débito', note: 'Combustível', createdAt: Date.now() - 1000 },
        { id: 'demo5', type: 'income', title: 'Reembolso / Extra', amount: 250.00, date: d(1), note: 'Exemplo de entrada', createdAt: Date.now() - 1500 }
      ]
    };
    saveState();
    render();
    showToast('Dados de exemplo carregados!');
  }

  // Exportações e Backup
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCSV() {
    if (state.transactions.length === 0) {
      showToast('Não há lançamentos para exportar.');
      return;
    }
    const header = ['Data', 'Tipo', 'Estabelecimento / Descrição', 'Pagamento', 'Valor (R$)', 'Observação'];
    const rows = state.transactions.map((tx) => [
      formatDateBR(tx.date),
      tx.type === 'income' ? 'Entrada' : 'Despesa',
      tx.title || '',
      tx.payment || '',
      (Number(tx.amount) || 0).toFixed(2).replace('.', ','),
      tx.note || ''
    ]);
    const csvLines = [header, ...rows].map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')
    );
    const s = computeSummary();
    csvLines.push('');
    csvLines.push(`"Saldo inicial";"";"";"";"${s.initBal.toFixed(2).replace('.', ',')}";""`);
    csvLines.push(`"Saldo atual";"";"";"";"${s.currentBalance.toFixed(2).replace('.', ',')}";""`);
    csvLines.push(`"Saldo por semana restante";"";"";"";"${s.weeklyBudget.toFixed(2).replace('.', ',')}";""`);

    triggerDownload(new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' }), `controle-de-despesa-${currentMonthKey}.csv`);
    showToast('CSV exportado!');
  }

  function exportBackupJSON() {
    const payload = {
      app: 'controle-de-despesa',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state
    };
    triggerDownload(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      `backup-controle-despesa-${todayISO}.json`
    );
    showToast('Backup JSON baixado!');
  }

  function handleRestoreFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        if (!incoming || !Array.isArray(incoming.transactions)) {
          showToast('Arquivo de backup inválido.');
          return;
        }
        if (!confirm('Restaurar backup substituirá os dados atuais neste aparelho. Continuar?')) return;
        state = {
          monthKey: incoming.monthKey || currentMonthKey,
          initialBalance: Number(incoming.initialBalance) || 0,
          initialNote: incoming.initialNote || '',
          weekMode: incoming.weekMode === 'exact' ? 'exact' : 'calendar',
          transactions: incoming.transactions
        };
        saveState();
        render();
        showToast('Backup restaurado com sucesso!');
      } catch {
        showToast('Não foi possível ler o arquivo JSON.');
      }
    };
    reader.readAsText(file);
  }

  // PWA: Instalação e Service Worker
  function isStandaloneMode() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function isIosSafari() {
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return isIos && isSafari;
  }

  function setupInstallUI() {
    const headerBtn = document.getElementById('btnInstallHeader');
    const banner = document.getElementById('installBanner');
    const bannerBtn = document.getElementById('btnInstallBanner');
    const bannerSub = document.getElementById('installBannerSub');
    const dismissBtn = document.getElementById('btnDismissInstall');

    const dismissed = localStorage.getItem(INSTALL_DISMISS_KEY) === '1';

    async function triggerInstall() {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice && choice.outcome === 'accepted') {
          headerBtn.classList.add('hidden');
          banner.classList.add('hidden');
          showToast('App instalado com sucesso!');
        }
      } else if (isIosSafari()) {
        document.getElementById('iosInstallModal').classList.remove('hidden');
      } else {
        showToast('Use o menu do navegador → "Adicionar à tela inicial".');
      }
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (!isStandaloneMode()) {
        headerBtn.classList.remove('hidden');
        if (!dismissed) banner.classList.remove('hidden');
      }
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      headerBtn.classList.add('hidden');
      banner.classList.add('hidden');
      showToast('Controle de Despesa instalado!');
    });

    if (!isStandaloneMode() && isIosSafari()) {
      headerBtn.classList.remove('hidden');
      bannerSub.textContent = 'Toque em "Instalar" para ver como adicionar à Tela de Início do iPhone.';
      if (!dismissed) banner.classList.remove('hidden');
    }

    headerBtn.addEventListener('click', triggerInstall);
    bannerBtn.addEventListener('click', triggerInstall);
    dismissBtn.addEventListener('click', () => {
      banner.classList.add('hidden');
      localStorage.setItem(INSTALL_DISMISS_KEY, '1');
    });
  }

  function updateOnlineStatus() {
    const el = document.getElementById('offlineStatusText');
    el.textContent = navigator.onLine
      ? 'Modo app pronto • funciona mesmo sem internet.'
      : 'Sem internet — operando 100% offline.';
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const isSecure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isSecure) return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });
    navigator.serviceWorker
      .register('./sw.js?v=6', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {
        // silent registration fallback
      });
  }

  function handleShortcuts() {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'new') openModal('expense');
    else if (action === 'initial') openModal('initial');
  }

  // Eventos
  initTheme();
  setupInstallUI();
  updateOnlineStatus();
  registerServiceWorker();

  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);

  document.getElementById('btnOpenModal').addEventListener('click', () => openModal('expense'));
  document.getElementById('fabAdd').addEventListener('click', () => openModal('expense'));
  document.getElementById('btnOpenSettings').addEventListener('click', () => openModal('initial'));
  document.getElementById('btnCloseModal').addEventListener('click', closeModal);
  document.querySelectorAll('[data-close-modal]').forEach((btn) => btn.addEventListener('click', closeModal));
  document.getElementById('dialogOverlay').addEventListener('click', (e) => {
    if (e.target.id === 'dialogOverlay') closeModal();
  });

  document.getElementById('btnLogoZoom').addEventListener('click', () => {
    document.getElementById('logoModal').classList.remove('hidden');
  });
  document.getElementById('btnCloseLogoModal').addEventListener('click', () => {
    document.getElementById('logoModal').classList.add('hidden');
  });
  document.getElementById('logoModal').addEventListener('click', (e) => {
    if (e.target.id === 'logoModal') document.getElementById('logoModal').classList.add('hidden');
  });

  document.getElementById('btnCloseIosModal').addEventListener('click', () => {
    document.getElementById('iosInstallModal').classList.add('hidden');
  });
  document.getElementById('iosInstallModal').addEventListener('click', (e) => {
    if (e.target.id === 'iosInstallModal') document.getElementById('iosInstallModal').classList.add('hidden');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!document.getElementById('iosInstallModal').classList.contains('hidden')) {
      document.getElementById('iosInstallModal').classList.add('hidden');
    } else if (!document.getElementById('logoModal').classList.contains('hidden')) {
      document.getElementById('logoModal').classList.add('hidden');
    } else if (!document.getElementById('dialogOverlay').classList.contains('hidden')) {
      closeModal();
    }
  });

  document.querySelectorAll('.modal-tab').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });

  attachMoneyMask(document.getElementById('expenseAmount'), updateExpensePreview);
  attachMoneyMask(document.getElementById('initialAmount'), updateInitialPreview);
  attachMoneyMask(document.getElementById('incomeAmount'));

  document.getElementById('modeCalendar').addEventListener('click', () => {
    state.weekMode = 'calendar';
    saveState();
    render();
  });
  document.getElementById('modeExact').addEventListener('click', () => {
    state.weekMode = 'exact';
    saveState();
    render();
  });

  document.getElementById('searchInput').addEventListener('input', renderTransactions);
  document.getElementById('filterStore').addEventListener('change', () => {
    renderTransactions();
    renderStores(computeSummary());
  });
  document.getElementById('filterType').addEventListener('change', renderTransactions);
  document.getElementById('btnClearStoreFilter').addEventListener('click', () => {
    document.getElementById('filterStore').value = 'all';
    renderTransactions();
    renderStores(computeSummary());
  });

  document.getElementById('btnExportCsv').addEventListener('click', exportCSV);
  document.getElementById('btnBackupJson').addEventListener('click', exportBackupJSON);
  document.getElementById('btnRestoreJson').addEventListener('click', () => {
    document.getElementById('restoreFileInput').click();
  });
  document.getElementById('restoreFileInput').addEventListener('change', (e) => {
    handleRestoreFile(e.target.files[0]);
    e.target.value = '';
  });

  document.getElementById('btnClearAll').addEventListener('click', () => {
    if (state.initialBalance === 0 && state.transactions.length === 0) return;
    if (!confirm('Deseja zerar o saldo inicial e apagar todos os lançamentos salvos?')) return;
    state = defaultState();
    saveState();
    render();
    showToast('Todos os dados foram limpos.');
  });

  // Submit: Nova Compra
  document.getElementById('formExpense').addEventListener('submit', (e) => {
    e.preventDefault();
    const errEl = document.getElementById('expenseError');
    const store = document.getElementById('expenseStore').value.trim();
    const amount = parseBRL(document.getElementById('expenseAmount').value);
    const date = document.getElementById('expenseDate').value || todayISO;
    const payment = document.getElementById('expensePayment').value || 'Débito';
    const note = document.getElementById('expenseNote').value.trim();
    const editId = document.getElementById('expenseEditId').value;

    if (!store) {
      errEl.textContent = 'Informe o nome do estabelecimento.';
      errEl.classList.remove('hidden');
      document.getElementById('expenseStore').focus();
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      errEl.textContent = 'Informe um valor de compra maior que zero.';
      errEl.classList.remove('hidden');
      document.getElementById('expenseAmount').focus();
      return;
    }

    if (editId) {
      const idx = state.transactions.findIndex((t) => t.id === editId);
      if (idx !== -1) {
        state.transactions[idx] = { ...state.transactions[idx], title: store, amount, date, payment, note };
      }
      showToast('Compra atualizada!');
    } else {
      state.transactions.push({
        id: 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        type: 'expense',
        title: store,
        amount,
        date,
        payment,
        note,
        createdAt: Date.now()
      });
      showToast('Compra registrada!');
    }
    saveState();
    closeModal();
    render();
  });

  // Submit: Saldo Inicial
  document.getElementById('formInitial').addEventListener('submit', (e) => {
    e.preventDefault();
    const errEl = document.getElementById('initialError');
    const amount = parseBRL(document.getElementById('initialAmount').value);
    const note = document.getElementById('initialNote').value.trim();

    if (!Number.isFinite(amount) || amount < 0) {
      errEl.textContent = 'Informe um valor de saldo inicial válido (zero ou positivo).';
      errEl.classList.remove('hidden');
      document.getElementById('initialAmount').focus();
      return;
    }

    state.initialBalance = amount;
    state.initialNote = note;
    state.monthKey = currentMonthKey;
    saveState();
    closeModal();
    render();
    showToast('Saldo inicial atualizado!');
  });

  // Submit: Entrada Extra
  document.getElementById('formIncome').addEventListener('submit', (e) => {
    e.preventDefault();
    const errEl = document.getElementById('incomeError');
    const source = document.getElementById('incomeSource').value.trim();
    const amount = parseBRL(document.getElementById('incomeAmount').value);
    const date = document.getElementById('incomeDate').value || todayISO;
    const note = document.getElementById('incomeNote').value.trim();
    const editId = document.getElementById('incomeEditId').value;

    if (!source) {
      errEl.textContent = 'Informe a descrição da entrada.';
      errEl.classList.remove('hidden');
      document.getElementById('incomeSource').focus();
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      errEl.textContent = 'Informe um valor maior que zero.';
      errEl.classList.remove('hidden');
      document.getElementById('incomeAmount').focus();
      return;
    }

    if (editId) {
      const idx = state.transactions.findIndex((t) => t.id === editId);
      if (idx !== -1) {
        state.transactions[idx] = { ...state.transactions[idx], title: source, amount, date, note };
      }
      showToast('Entrada atualizada!');
    } else {
      state.transactions.push({
        id: 'in_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        type: 'income',
        title: source,
        amount,
        date,
        note,
        createdAt: Date.now()
      });
      showToast('Entrada registrada!');
    }
    saveState();
    closeModal();
    render();
  });

  render();
  handleShortcuts();
})();
