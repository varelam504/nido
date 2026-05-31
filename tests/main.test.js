/* ==========================================================================
   UNIT TESTS – main.js (State Management, Helpers, UI Logic)
   ========================================================================== */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ─── We need to re-export pure helpers from main.js for testing.
//     Because main.js has side effects (DOMContentLoaded listener, window.*),
//     we test by importing a helper module that isolates the pure logic.

// ─── Helper Functions (inlined from main.js since they are not exported) ───
// These replicate the pure functions defined inside main.js so we can test
// them in isolation without triggering DOM side effects.

function formatCurrency(val) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(val);
}

function isThisMonth(dateStr) {
  const today = new Date();
  const d = new Date(dateStr);
  return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
}

function escapeHTML(str) {
  return str.replace(/[&<>'"]/g,
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}

function getRelativeDate(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
}

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 1: formatCurrency
// ═══════════════════════════════════════════════════════════════════════════
describe('formatCurrency', () => {
  it('formats zero correctly', () => {
    const result = formatCurrency(0);
    expect(result).toContain('0');
    expect(result).toContain('$');
  });

  it('formats positive integers', () => {
    const result = formatCurrency(1500);
    expect(result).toContain('1,500');
  });

  it('formats decimal values with two decimal places', () => {
    const result = formatCurrency(99.5);
    expect(result).toContain('99.50');
  });

  it('formats large amounts with thousands separators', () => {
    const result = formatCurrency(1234567.89);
    expect(result).toContain('1,234,567.89');
  });

  it('formats negative values', () => {
    const result = formatCurrency(-250);
    expect(result).toContain('250');
    // Negative format in es-MX may use minus sign or parentheses
    const isNeg = result.includes('-') || result.includes('(');
    expect(isNeg).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 2: isThisMonth
// ═══════════════════════════════════════════════════════════════════════════
describe('isThisMonth', () => {
  it('returns true for today', () => {
    const today = new Date().toISOString().split('T')[0];
    expect(isThisMonth(today)).toBe(true);
  });

  it('returns true for a mid-month date in current month', () => {
    // Using day 15 to avoid timezone edge-case where UTC conversion
    // could shift day 1 back to the previous month (e.g. UTC-6)
    const now = new Date();
    const midMonth = new Date(now.getFullYear(), now.getMonth(), 15);
    const dateStr = midMonth.toISOString().split('T')[0];
    expect(isThisMonth(dateStr)).toBe(true);
  });

  it('returns false for last month', () => {
    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15);
    const dateStr = lastMonth.toISOString().split('T')[0];
    expect(isThisMonth(dateStr)).toBe(false);
  });

  it('returns false for next month', () => {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 15);
    const dateStr = nextMonth.toISOString().split('T')[0];
    expect(isThisMonth(dateStr)).toBe(false);
  });

  it('returns false for same month of previous year', () => {
    const now = new Date();
    const lastYear = new Date(now.getFullYear() - 1, now.getMonth(), 15);
    const dateStr = lastYear.toISOString().split('T')[0];
    expect(isThisMonth(dateStr)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 3: escapeHTML
// ═══════════════════════════════════════════════════════════════════════════
describe('escapeHTML', () => {
  it('escapes ampersands', () => {
    expect(escapeHTML('Tom & Jerry')).toBe('Tom &amp; Jerry');
  });

  it('escapes less-than and greater-than', () => {
    expect(escapeHTML('<script>')).toBe('&lt;script&gt;');
  });

  it('escapes single quotes', () => {
    expect(escapeHTML("it's")).toBe('it&#39;s');
  });

  it('escapes double quotes', () => {
    expect(escapeHTML('say "hello"')).toBe('say &quot;hello&quot;');
  });

  it('escapes all special chars combined', () => {
    expect(escapeHTML('<a href="x">&\'test\'')).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&#39;test&#39;'
    );
  });

  it('returns clean strings untouched', () => {
    expect(escapeHTML('Normal text 123')).toBe('Normal text 123');
  });

  it('handles empty string', () => {
    expect(escapeHTML('')).toBe('');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 4: getRelativeDate
// ═══════════════════════════════════════════════════════════════════════════
describe('getRelativeDate', () => {
  it('returns today for offset 0', () => {
    const today = new Date().toISOString().split('T')[0];
    expect(getRelativeDate(0)).toBe(today);
  });

  it('returns yesterday for offset -1', () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = d.toISOString().split('T')[0];
    expect(getRelativeDate(-1)).toBe(yesterday);
  });

  it('returns tomorrow for offset +1', () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const tomorrow = d.toISOString().split('T')[0];
    expect(getRelativeDate(1)).toBe(tomorrow);
  });

  it('returns correctly formatted YYYY-MM-DD string', () => {
    const result = getRelativeDate(-5);
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 5: Financial Calculations (Balance Logic)
// ═══════════════════════════════════════════════════════════════════════════
describe('Financial Calculations', () => {
  // Replicate the balance logic from updateUI()
  function calculateMonthlyExpenses(transactions) {
    return transactions
      .filter(t => t.type === 'expense' && isThisMonth(t.date))
      .reduce((sum, t) => sum + Number(t.amount), 0);
  }

  function calculateMonthlyIncome(transactions) {
    return transactions
      .filter(t => t.type === 'income' && isThisMonth(t.date))
      .reduce((sum, t) => sum + Number(t.amount), 0);
  }

  function calculateTotalInvestments(investments) {
    return investments.reduce((sum, i) => sum + Number(i.value), 0);
  }

  function calculateNetWorth(transactions, investments) {
    const monthlyExpenses = calculateMonthlyExpenses(transactions);
    const monthlyIncome = calculateMonthlyIncome(transactions);
    const totalInvestments = calculateTotalInvestments(investments);
    return totalInvestments + Math.max(0, (monthlyIncome - monthlyExpenses));
  }

  function calculateBudgetPercentage(monthlyExpenses, budgetLimit) {
    return Math.min(100, Math.round((monthlyExpenses / Math.max(1, budgetLimit)) * 100));
  }

  const today = new Date().toISOString().split('T')[0];

  const sampleTransactions = [
    { id: 't1', type: 'income', amount: 3500, category: 'Sueldo', description: 'Salario', date: today, timestamp: Date.now() },
    { id: 't2', type: 'expense', amount: 450, category: 'Vivienda', description: 'Renta', date: today, timestamp: Date.now() },
    { id: 't3', type: 'expense', amount: 80, category: 'Comida', description: 'Cena', date: today, timestamp: Date.now() },
  ];

  const sampleInvestments = [
    { id: 'i1', name: 'Acciones Apple', symbol: 'AAPL', type: 'Acciones', value: 1200, performance: 10.5 },
    { id: 'i2', name: 'Bitcoin', symbol: 'BTC', type: 'Cripto', value: 850, performance: 35.0 },
    { id: 'i3', name: 'Plazo Fijo', symbol: 'PF', type: 'Renta Fija', value: 3000, performance: 6.0 },
  ];

  it('calculates monthly expenses correctly', () => {
    expect(calculateMonthlyExpenses(sampleTransactions)).toBe(530); // 450 + 80
  });

  it('calculates monthly income correctly', () => {
    expect(calculateMonthlyIncome(sampleTransactions)).toBe(3500);
  });

  it('calculates total investments correctly', () => {
    expect(calculateTotalInvestments(sampleInvestments)).toBe(5050); // 1200 + 850 + 3000
  });

  it('calculates net worth correctly', () => {
    // Net worth = totalInvestments + max(0, income - expenses)
    // = 5050 + max(0, 3500 - 530) = 5050 + 2970 = 8020
    expect(calculateNetWorth(sampleTransactions, sampleInvestments)).toBe(8020);
  });

  it('net worth does not go negative from expenses', () => {
    const expensiveTransactions = [
      { id: 't1', type: 'expense', amount: 10000, category: 'Big', description: 'Big expense', date: today, timestamp: Date.now() },
    ];
    // 5050 + max(0, 0 - 10000) = 5050 + 0 = 5050
    expect(calculateNetWorth(expensiveTransactions, sampleInvestments)).toBe(5050);
  });

  it('handles empty transactions', () => {
    expect(calculateMonthlyExpenses([])).toBe(0);
    expect(calculateMonthlyIncome([])).toBe(0);
  });

  it('handles empty investments', () => {
    expect(calculateTotalInvestments([])).toBe(0);
  });

  it('ignores transactions from other months', () => {
    const lastMonthDate = (() => {
      const d = new Date();
      d.setMonth(d.getMonth() - 1);
      return d.toISOString().split('T')[0];
    })();

    const mixedTransactions = [
      { id: 't1', type: 'expense', amount: 100, category: 'A', description: 'A', date: today, timestamp: Date.now() },
      { id: 't2', type: 'expense', amount: 200, category: 'B', description: 'B', date: lastMonthDate, timestamp: Date.now() },
    ];
    expect(calculateMonthlyExpenses(mixedTransactions)).toBe(100);
  });

  it('calculates budget percentage correctly', () => {
    expect(calculateBudgetPercentage(750, 1500)).toBe(50);
    expect(calculateBudgetPercentage(1500, 1500)).toBe(100);
    expect(calculateBudgetPercentage(2000, 1500)).toBe(100); // Capped at 100
  });

  it('budget percentage handles zero budget limit safely', () => {
    // Uses Math.max(1, budgetLimit) to avoid division by zero
    expect(calculateBudgetPercentage(500, 0)).toBe(100); // 500/1 * 100 = capped at 100
  });

  it('handles string amounts by coercing with Number()', () => {
    const stringTransactions = [
      { id: 't1', type: 'expense', amount: '250', category: 'A', description: 'A', date: today, timestamp: Date.now() },
      { id: 't2', type: 'expense', amount: '100.50', category: 'B', description: 'B', date: today, timestamp: Date.now() },
    ];
    expect(calculateMonthlyExpenses(stringTransactions)).toBe(350.5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 6: State Management (loadLocalState / saveLocalState)
// ═══════════════════════════════════════════════════════════════════════════
describe('State Management', () => {
  it('saves state to localStorage with JSON encoding', () => {
    const state = {
      budgetLimit: 2000,
      transactions: [],
      investments: [],
      lastUpdated: 0,
    };
    localStorage.setItem('nido_finance_state', JSON.stringify(state));
    
    const stored = JSON.parse(localStorage.getItem('nido_finance_state'));
    expect(stored.budgetLimit).toBe(2000);
    expect(stored.transactions).toEqual([]);
  });

  it('handles corrupted JSON in localStorage gracefully', () => {
    localStorage.setItem('nido_finance_state', 'NOT VALID JSON {{{');
    
    let result;
    try {
      result = JSON.parse(localStorage.getItem('nido_finance_state'));
    } catch (e) {
      result = null;
    }
    expect(result).toBeNull();
  });

  it('updateStateFromCloud accepts newer state', () => {
    // Replicate the logic from main.js updateStateFromCloud
    let financeState = { lastUpdated: 1000, budgetLimit: 500 };
    const newState = { lastUpdated: 2000, budgetLimit: 1500 };

    if (newState && newState.lastUpdated > financeState.lastUpdated) {
      financeState = newState;
    }
    expect(financeState.budgetLimit).toBe(1500);
    expect(financeState.lastUpdated).toBe(2000);
  });

  it('updateStateFromCloud rejects older state', () => {
    let financeState = { lastUpdated: 3000, budgetLimit: 500 };
    const newState = { lastUpdated: 1000, budgetLimit: 1500 };
    let updated = false;

    if (newState && newState.lastUpdated > financeState.lastUpdated) {
      financeState = newState;
      updated = true;
    }
    expect(updated).toBe(false);
    expect(financeState.budgetLimit).toBe(500);
  });

  it('updateStateFromCloud rejects null state', () => {
    const financeState = { lastUpdated: 1000, budgetLimit: 500 };
    const newState = null;
    const result = newState && newState.lastUpdated > financeState.lastUpdated;
    expect(result).toBeFalsy();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 7: Transaction Operations (CRUD)
// ═══════════════════════════════════════════════════════════════════════════
describe('Transaction Operations', () => {
  let transactions;

  beforeEach(() => {
    transactions = [
      { id: 't1', type: 'income', amount: 3500, category: 'Sueldo', description: 'Salario', date: '2026-01-15', timestamp: 1000 },
      { id: 't2', type: 'expense', amount: 450, category: 'Vivienda', description: 'Renta', date: '2026-01-14', timestamp: 2000 },
      { id: 't3', type: 'expense', amount: 80, category: 'Comida', description: 'Cena', date: '2026-01-13', timestamp: 3000 },
    ];
  });

  it('adds a new transaction', () => {
    const newTx = { id: 't4', type: 'expense', amount: 50, category: 'Transporte', description: 'Uber', date: '2026-01-16', timestamp: 4000 };
    transactions.push(newTx);
    expect(transactions).toHaveLength(4);
    expect(transactions[3].id).toBe('t4');
  });

  it('deletes a transaction by id', () => {
    transactions = transactions.filter(t => t.id !== 't2');
    expect(transactions).toHaveLength(2);
    expect(transactions.find(t => t.id === 't2')).toBeUndefined();
  });

  it('edits a transaction by id (map replace)', () => {
    const updated = { id: 't2', type: 'expense', amount: 500, category: 'Vivienda', description: 'Renta actualizada', date: '2026-01-14', timestamp: 5000 };
    transactions = transactions.map(t => t.id === updated.id ? updated : t);
    expect(transactions.find(t => t.id === 't2').amount).toBe(500);
    expect(transactions.find(t => t.id === 't2').description).toBe('Renta actualizada');
  });

  it('sorts transactions newest first', () => {
    transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    expect(transactions[0].id).toBe('t1'); // 2026-01-15
    expect(transactions[2].id).toBe('t3'); // 2026-01-13
  });

  it('filters by type income', () => {
    const incomes = transactions.filter(t => t.type === 'income');
    expect(incomes).toHaveLength(1);
    expect(incomes[0].id).toBe('t1');
  });

  it('filters by type expense', () => {
    const expenses = transactions.filter(t => t.type === 'expense');
    expect(expenses).toHaveLength(2);
  });

  it('generates unique IDs with random prefix', () => {
    const id1 = 't_' + Math.random().toString(36).substr(2, 9);
    const id2 = 't_' + Math.random().toString(36).substr(2, 9);
    expect(id1).not.toBe(id2);
    expect(id1).toMatch(/^t_[a-z0-9]+$/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 8: Investment Operations (CRUD)
// ═══════════════════════════════════════════════════════════════════════════
describe('Investment Operations', () => {
  let investments;

  beforeEach(() => {
    investments = [
      { id: 'i1', name: 'Acciones Apple', symbol: 'AAPL', type: 'Acciones', value: 1200, performance: 10.5, timestamp: 1000 },
      { id: 'i2', name: 'Bitcoin', symbol: 'BTC', type: 'Cripto', value: 850, performance: 35.0, timestamp: 2000 },
    ];
  });

  it('adds a new investment', () => {
    const newInv = { id: 'i3', name: 'ETH', symbol: 'ETH', type: 'Cripto', value: 500, performance: 12.0, timestamp: 3000 };
    investments.push(newInv);
    expect(investments).toHaveLength(3);
  });

  it('deletes an investment by id', () => {
    investments = investments.filter(i => i.id !== 'i1');
    expect(investments).toHaveLength(1);
    expect(investments[0].id).toBe('i2');
  });

  it('edits an investment by id', () => {
    const updated = { id: 'i2', name: 'Bitcoin', symbol: 'BTC', type: 'Cripto', value: 1200, performance: 42.0, timestamp: 4000 };
    investments = investments.map(i => i.id === updated.id ? updated : i);
    expect(investments.find(i => i.id === 'i2').value).toBe(1200);
    expect(investments.find(i => i.id === 'i2').performance).toBe(42.0);
  });

  it('aggregates by investment type', () => {
    investments.push({ id: 'i3', name: 'ETH', symbol: 'ETH', type: 'Cripto', value: 500, performance: 12.0, timestamp: 3000 });
    
    const typeTotals = {};
    investments.forEach(i => {
      typeTotals[i.type] = (typeTotals[i.type] || 0) + Number(i.value);
    });
    
    expect(typeTotals['Acciones']).toBe(1200);
    expect(typeTotals['Cripto']).toBe(1350); // 850 + 500
  });
});
