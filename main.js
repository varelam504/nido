/* ==========================================================================
   NIDO CENTRAL APPLICATION CONTROLLER
   ========================================================================== */

import { renderExpensesChart, renderInvestmentsChart } from './charts.js';
import { initSync, requestCloudSync } from './sync.js';
import { escapeHTML, generateId, validateFinanceState, formatCurrency } from './utils.js';

// --- State Manager (Reactive Local State with timestamps) ---
export let financeState = {
  budgetLimit: 2000,
  transactions: [],
  investments: [],
  isDemo: true,
  lastUpdated: 0
};

// Default seed data for a stunning initial experience!
const defaultSeedData = {
  budgetLimit: 1500,
  isDemo: true,
  transactions: [
    { id: 't1', type: 'income', amount: 3500, category: 'Sueldo', description: 'Salario mensual', date: getRelativeDate(0), timestamp: Date.now() - 500000 },
    { id: 't2', type: 'expense', amount: 450, category: 'Vivienda', description: 'Renta / Servicios', date: getRelativeDate(-2), timestamp: Date.now() - 400000 },
    { id: 't3', type: 'expense', amount: 80, category: 'Comida', description: 'Cena Restaurante', date: getRelativeDate(-1), timestamp: Date.now() - 300000 },
    { id: 't4', type: 'expense', amount: 15, category: 'Suscripciones', description: 'Netflix', date: getRelativeDate(0), timestamp: Date.now() - 200000 }
  ],
  investments: [
    { id: 'i1', name: 'Acciones Apple', symbol: 'AAPL', type: 'Acciones', value: 1200, performance: 10.5, timestamp: Date.now() - 100000 },
    { id: 'i2', name: 'Bitcoin', symbol: 'BTC', type: 'Cripto', value: 850, performance: 35.0, timestamp: Date.now() - 90000 },
    { id: 'i3', name: 'Plazo Fijo', symbol: 'PF', type: 'Renta Fija', value: 3000, performance: 6.0, timestamp: Date.now() - 80000 }
  ],
  lastUpdated: Date.now()
};

function getRelativeDate(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
}

// Load from LocalStorage
export function loadLocalState() {
  const stored = localStorage.getItem('nido_finance_state');
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      const { state: sanitized } = validateFinanceState(parsed);
      financeState = sanitized || defaultSeedData;
    } catch (e) {
      console.error('Error parsing stored state', e);
      financeState = defaultSeedData;
    }
  } else {
    financeState = defaultSeedData;
    saveLocalState(false); // Silent save
  }
}

// Save to LocalStorage and trigger updates
export function saveLocalState(triggerSync = true) {
  financeState.lastUpdated = Date.now();
  localStorage.setItem('nido_finance_state', JSON.stringify(financeState));
  updateUI();
  
  if (triggerSync) {
    requestCloudSync();
  }
}

// External update hook (used by Google Drive sync)
export function updateStateFromCloud(newState) {
  if (!newState || !newState.lastUpdated) return false;

  const { valid, state: sanitized, errors } = validateFinanceState(newState);
  if (!sanitized) {
    console.error('[Sync] Cloud state failed validation:', errors);
    return false;
  }
  if (errors.length > 0) {
    console.warn('[Sync] Cloud state had validation warnings:', errors);
  }

  if (sanitized.lastUpdated > financeState.lastUpdated) {
    financeState = sanitized;
    localStorage.setItem('nido_finance_state', JSON.stringify(financeState));
    updateUI();
    return true;
  }
  return false;
}

// --- Tab Router ---
function initNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const panels = document.querySelectorAll('.tab-panel');

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const tabId = item.getAttribute('data-tab');
      
      // Toggle nav active
      navItems.forEach(nav => nav.classList.remove('active'));
      item.classList.add('active');

      // Toggle panel active
      panels.forEach(panel => {
        if (panel.id === tabId) {
          panel.classList.add('active');
        } else {
          panel.classList.remove('active');
        }
      });
      
      // Re-render charts on view activation to animate
      if (tabId === 'tab-dashboard') {
        renderExpensesChart(financeState.transactions);
      } else if (tabId === 'tab-investments') {
        renderInvestmentsChart(financeState.investments);
      }
    });
  });
}

// --- UI Rendering ---
// --- Demo Mode Management ---
function updateDemoUI() {
  const banner = document.getElementById('demo-banner');
  const badge = document.getElementById('demo-badge');
  
  if (financeState.isDemo) {
    banner?.classList.remove('demo-hidden');
    badge?.classList.remove('demo-hidden');
  } else {
    if (banner && !banner.classList.contains('demo-exit')) {
      banner.classList.add('demo-hidden');
    }
    badge?.classList.add('demo-hidden');
  }
}

function startRealMode(initialBudget) {
  // Animate out the banner
  const banner = document.getElementById('demo-banner');
  if (banner) {
    banner.classList.add('demo-exit');
    banner.addEventListener('animationend', () => {
      banner.classList.add('demo-hidden');
      banner.classList.remove('demo-exit');
    }, { once: true });
  }

  // Clear demo data and start fresh
  financeState.transactions = [];
  financeState.investments = [];
  financeState.budgetLimit = initialBudget || 0;
  financeState.isDemo = false;
  
  saveLocalState();
  updateDemoUI();
}

function resetToDemo() {
  financeState = { ...defaultSeedData, lastUpdated: Date.now() };
  saveLocalState();
  updateDemoUI();
}

// Expose for global access
window.startRealMode = startRealMode;
window.resetToDemo = resetToDemo;

export function updateUI() {
  // 1. Calculate Balances
  const monthlyExpenses = financeState.transactions
    .filter(t => t.type === 'expense' && isThisMonth(t.date))
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const monthlyIncome = financeState.transactions
    .filter(t => t.type === 'income' && isThisMonth(t.date))
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const totalInvestments = financeState.investments
    .reduce((sum, i) => sum + Number(i.value), 0);

  // Net worth = Investments + Current month income - expenses + savings (simplified)
  // Let's define Net Worth as Total Investments + (Income - Expenses) + cash assets
  const netWorth = totalInvestments + Math.max(0, (monthlyIncome - monthlyExpenses));

  // 2. Set Header/Overview Text
  document.getElementById('val-net-worth').textContent = formatCurrency(netWorth);
  document.getElementById('val-monthly-income').textContent = formatCurrency(monthlyIncome);
  document.getElementById('val-monthly-expenses').textContent = formatCurrency(monthlyExpenses);

  // Net worth change estimation (visual flair)
  const nwChange = document.getElementById('net-worth-change');
  if (monthlyIncome > monthlyExpenses) {
    const pct = ((monthlyIncome - monthlyExpenses) / Math.max(1, netWorth - (monthlyIncome - monthlyExpenses)) * 100).toFixed(1);
    nwChange.textContent = `+${pct}%`;
    nwChange.className = 'trend-indicator up';
  } else {
    const pct = ((monthlyExpenses - monthlyIncome) / Math.max(1, netWorth) * 100).toFixed(1);
    nwChange.textContent = `-${pct}%`;
    nwChange.className = 'trend-indicator down';
  }

  // 3. Render Budget
  const budgetProgressText = document.getElementById('budget-progress-text');
  const budgetPct = document.getElementById('budget-pct');
  const budgetProgressFill = document.getElementById('budget-progress-fill');
  
  budgetProgressText.textContent = `Gastado: ${formatCurrency(monthlyExpenses)} / Límite: ${formatCurrency(financeState.budgetLimit)}`;
  
  const pctUsed = Math.min(100, Math.round((monthlyExpenses / Math.max(1, financeState.budgetLimit)) * 100));
  budgetPct.textContent = `${pctUsed}%`;
  budgetProgressFill.style.width = `${pctUsed}%`;
  
  if (pctUsed > 85) {
    budgetProgressFill.classList.add('warning');
  } else {
    budgetProgressFill.classList.remove('warning');
  }

  // 4. Render Transaction List
  renderTransactionList();

  // 5. Render Asset List
  renderAssetList();

  // 6. Draw Dashboard Charts
  renderExpensesChart(financeState.transactions);

  // 7. Update Demo mode visibility
  updateDemoUI();
}

function renderTransactionList() {
  const container = document.getElementById('transactions-list-container');
  const filter = document.querySelector('.filter-chip.active')?.getAttribute('data-filter') || 'all';
  
  let txs = [...financeState.transactions];
  txs.sort((a, b) => new Date(b.date) - new Date(a.date)); // Newest first

  if (filter === 'income') {
    txs = txs.filter(t => t.type === 'income');
  } else if (filter === 'expense') {
    txs = txs.filter(t => t.type === 'expense');
  }

  if (txs.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>No hay movimientos registrados.</p></div>`;
    return;
  }

  container.innerHTML = txs.map(t => {
    const symbol = t.type === 'income' ? '+' : '-';
    const classVal = t.type === 'income' ? 'income' : 'expense';
    const iconPath = t.type === 'income' 
      ? '<path fill="currentColor" d="M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z"/>' // Down arrow
      : '<path fill="currentColor" d="M4 12l1.41 1.41L11 7.83V20h-2V7.83l-5.58 5.59L4 12l8-8-8 8z"/>'; // Up arrow for money going out
    
    return `
      <div class="list-item" data-id="${escapeHTML(t.id)}">
        <div class="list-item-left">
          <div class="item-icon-wrapper ${t.type}">
            <svg class="icon" viewBox="0 0 24 24">${iconPath}</svg>
          </div>
          <div>
            <div class="text-semibold">${escapeHTML(t.description)}</div>
            <div class="sub-text">${escapeHTML(t.category)} • ${t.date}</div>
          </div>
        </div>
        <div class="list-item-right">
          <div class="item-value ${classVal}">${symbol}${formatCurrency(t.amount)}</div>
          <button class="btn-delete-item" data-delete-tx="${escapeHTML(t.id)}" aria-label="Eliminar">×</button>
        </div>
      </div>
    `;
  }).join('');

  // Event delegation for transaction delete buttons
  container.querySelectorAll('[data-delete-tx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-tx');
      if (confirm('¿Estás seguro de que deseas eliminar este movimiento?')) {
        financeState.transactions = financeState.transactions.filter(t => t.id !== id);
        saveLocalState();
      }
    });
  });
}

function renderAssetList() {
  const container = document.getElementById('investments-list-container');
  const assets = [...financeState.investments];
  
  if (assets.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>Agrega activos para rastrear tu portafolio.</p></div>`;
    renderInvestmentsChart(assets);
    return;
  }

  container.innerHTML = assets.map(a => `
    <div class="list-item" data-id="${escapeHTML(a.id)}">
      <div class="list-item-left">
        <div class="item-icon-wrapper investment">
          <svg class="icon" viewBox="0 0 24 24"><path fill="currentColor" d="M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>
        </div>
        <div>
          <div class="text-semibold">${escapeHTML(a.name)}</div>
          <div class="sub-text">${escapeHTML(a.symbol)} • ${escapeHTML(a.type)} (Rendimiento: ${a.performance}%)</div>
        </div>
      </div>
      <div class="list-item-right">
        <div class="item-value investment">${formatCurrency(a.value)}</div>
        <button class="btn-delete-item" data-delete-inv="${escapeHTML(a.id)}" aria-label="Eliminar">×</button>
      </div>
    </div>
  `).join('');

  // Event delegation for investment delete buttons
  container.querySelectorAll('[data-delete-inv]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-inv');
      if (confirm('¿Estás seguro de que deseas eliminar este activo de tu portafolio?')) {
        financeState.investments = financeState.investments.filter(i => i.id !== id);
        saveLocalState();
      }
    });
  });
  
  renderInvestmentsChart(assets);
}

// --- Helpers ---
function isThisMonth(dateStr) {
  const today = new Date();
  const d = new Date(dateStr);
  return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
}

// --- Form & Dialog Event Listeners ---
function initForms() {
  // Dialog references
  const txDialog = document.getElementById('dialog-transaction');
  const invDialog = document.getElementById('dialog-investment');
  const budgetDialog = document.getElementById('dialog-budget');

  // Trigger buttons
  document.getElementById('btn-add-transaction').addEventListener('click', () => {
    document.getElementById('form-transaction').reset();
    document.getElementById('tx-id').value = '';
    document.getElementById('tx-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('transaction-modal-title').textContent = 'Nuevo Movimiento';
    txDialog.showModal();
  });

  document.getElementById('btn-add-investment').addEventListener('click', () => {
    document.getElementById('form-investment').reset();
    document.getElementById('inv-id').value = '';
    document.getElementById('investment-modal-title').textContent = 'Agregar Activo';
    invDialog.showModal();
  });

  document.getElementById('btn-edit-budget').addEventListener('click', () => {
    document.getElementById('budget-limit-input').value = financeState.budgetLimit;
    budgetDialog.showModal();
  });

  // Closing listeners
  document.getElementById('btn-close-transaction-dialog').addEventListener('click', () => txDialog.close());
  document.getElementById('btn-close-investment-dialog').addEventListener('click', () => invDialog.close());
  document.getElementById('btn-close-budget-dialog').addEventListener('click', () => budgetDialog.close());
  
  document.getElementById('btn-cancel-tx').addEventListener('click', () => txDialog.close());
  document.getElementById('btn-cancel-inv').addEventListener('click', () => invDialog.close());
  document.getElementById('btn-cancel-budget').addEventListener('click', () => budgetDialog.close());

  // Form Submits
  document.getElementById('form-transaction').addEventListener('submit', (e) => {
    e.preventDefault();
    const type = document.querySelector('input[name="type"]:checked').value;
    const amount = Number(document.getElementById('tx-amount').value);
    if (!Number.isFinite(amount) || amount <= 0) {
      alert('Por favor ingresa un monto válido mayor a cero.');
      return;
    }
    const category = document.getElementById('tx-category').value;
    const description = document.getElementById('tx-description').value;
    const date = document.getElementById('tx-date').value;
    
    const newTx = {
      id: document.getElementById('tx-id').value || generateId('t'),
      type,
      amount,
      category,
      description,
      date,
      timestamp: Date.now()
    };

    if (document.getElementById('tx-id').value) {
      // Edit
      financeState.transactions = financeState.transactions.map(t => t.id === newTx.id ? newTx : t);
    } else {
      // Add new
      financeState.transactions.push(newTx);
    }

    saveLocalState();
    txDialog.close();
  });

  document.getElementById('form-investment').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('inv-name').value;
    const symbol = document.getElementById('inv-symbol').value;
    const type = document.getElementById('inv-type').value;
    const value = Number(document.getElementById('inv-value').value);
    if (!Number.isFinite(value) || value <= 0) {
      alert('Por favor ingresa un monto válido mayor a cero.');
      return;
    }
    const performance = Number(document.getElementById('inv-performance').value || 5);

    const newInv = {
      id: document.getElementById('inv-id').value || generateId('i'),
      name,
      symbol,
      type,
      value,
      performance,
      timestamp: Date.now()
    };

    if (document.getElementById('inv-id').value) {
      financeState.investments = financeState.investments.map(i => i.id === newInv.id ? newInv : i);
    } else {
      financeState.investments.push(newInv);
    }

    saveLocalState();
    invDialog.close();
  });

  document.getElementById('form-budget').addEventListener('submit', (e) => {
    e.preventDefault();
    const limit = Number(document.getElementById('budget-limit-input').value);
    if (!Number.isFinite(limit) || limit <= 0) {
      alert('Por favor ingresa un límite de presupuesto válido mayor a cero.');
      return;
    }
    financeState.budgetLimit = limit;
    saveLocalState();
    budgetDialog.close();
  });

  // Filter Chips listeners
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      renderTransactionList();
    });
  });

  // Transaction toggle dynamic categories
  const expenseRadios = document.querySelectorAll('input[name="type"]');
  const catSelect = document.getElementById('tx-category');
  
  expenseRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      if (radio.value === 'income') {
        catSelect.innerHTML = `
          <option value="Sueldo">Sueldo / Salario</option>
          <option value="Inversiones">Inversión (Rendimiento/Dividendos)</option>
          <option value="Ventas">Ventas</option>
          <option value="Otros">Otros Ingresos</option>
        `;
      } else {
        catSelect.innerHTML = `
          <option value="Comida">Comida y Restaurantes</option>
          <option value="Vivienda">Vivienda y Servicios</option>
          <option value="Transporte">Transporte</option>
          <option value="Suscripciones">Suscripciones / Apps</option>
          <option value="Entretenimiento">Entretenimiento / Ocio</option>
          <option value="Salud">Salud y Cuidado</option>
          <option value="Otros">Otros</option>
        `;
      }
    });
  });
}

// Delete functions are now handled via event delegation in renderTransactionList/renderAssetList

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
  loadLocalState();
  initNavigation();
  initForms();
  initOnboarding();
  updateUI();
  initSync(); // Setup cloud synchronization
  
  // Register Service Worker for PWA (Offline capability)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js')
        .then(reg => console.log('[PWA] Service Worker registrado con éxito:', reg.scope))
        .catch(err => console.error('[PWA] Fallo al registrar el Service Worker:', err));
    });
  }
});

// --- Onboarding Dialog Logic ---
function initOnboarding() {
  const onboardingDialog = document.getElementById('dialog-onboarding');
  const btnStartReal = document.getElementById('btn-start-real');
  const btnConfirmOnboarding = document.getElementById('btn-confirm-onboarding');
  const btnCancelOnboarding = document.getElementById('btn-cancel-onboarding');
  const btnCloseOnboarding = document.getElementById('btn-close-onboarding-dialog');

  if (!onboardingDialog || !btnStartReal) return;

  // Open onboarding dialog when clicking the banner CTA
  btnStartReal.addEventListener('click', () => {
    document.getElementById('onboarding-budget-input').value = '';
    onboardingDialog.showModal();
  });

  // Confirm: start real mode
  btnConfirmOnboarding.addEventListener('click', () => {
    const budget = Number(document.getElementById('onboarding-budget-input').value) || 0;
    startRealMode(budget);
    onboardingDialog.close();
  });

  // Cancel / close
  btnCancelOnboarding.addEventListener('click', () => onboardingDialog.close());
  btnCloseOnboarding.addEventListener('click', () => onboardingDialog.close());
}
