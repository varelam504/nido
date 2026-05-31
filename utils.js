/* ==========================================================================
   NIDO SHARED UTILITIES (SECURITY & HELPERS)
   ========================================================================== */

/**
 * Escapes HTML special characters to prevent XSS injection.
 * Must be used on ALL user-generated content before innerHTML insertion.
 */
export function escapeHTML(str) {
  if (typeof str !== 'string') return String(str ?? '');
  return str.replace(/[&<>'"]/g,
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}

/**
 * Generates a cryptographically secure unique ID.
 * Uses crypto.randomUUID when available, falls back to crypto.getRandomValues.
 */
export function generateId(prefix = 'id') {
  if (crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  // Fallback for older browsers
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  return `${prefix}_${Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').slice(0, 12)}`;
}

/**
 * Validates and sanitizes a finance state object imported from external sources.
 * Returns { valid: boolean, state: object|null, errors: string[] }
 */
export function validateFinanceState(state) {
  const errors = [];

  if (!state || typeof state !== 'object') {
    return { valid: false, state: null, errors: ['State is not a valid object'] };
  }

  // Validate top-level structure
  const sanitized = {
    budgetLimit: 0,
    transactions: [],
    investments: [],
    isDemo: typeof state.isDemo === 'boolean' ? state.isDemo : true,
    lastUpdated: 0
  };

  // Budget limit
  if (typeof state.budgetLimit === 'number' && Number.isFinite(state.budgetLimit) && state.budgetLimit >= 0) {
    sanitized.budgetLimit = state.budgetLimit;
  } else {
    errors.push(`Invalid budgetLimit: ${state.budgetLimit}`);
    sanitized.budgetLimit = 2000; // safe default
  }

  // lastUpdated
  if (typeof state.lastUpdated === 'number' && Number.isFinite(state.lastUpdated) && state.lastUpdated >= 0) {
    sanitized.lastUpdated = state.lastUpdated;
  } else {
    errors.push(`Invalid lastUpdated: ${state.lastUpdated}`);
  }

  // Validate transactions array
  if (Array.isArray(state.transactions)) {
    state.transactions.forEach((t, i) => {
      if (!t || typeof t !== 'object') {
        errors.push(`Transaction ${i}: not an object`);
        return;
      }
      if (typeof t.id !== 'string' || t.id.length === 0 || t.id.length > 64) {
        errors.push(`Transaction ${i}: invalid id`);
        return;
      }
      if (t.type !== 'income' && t.type !== 'expense') {
        errors.push(`Transaction ${i}: invalid type "${t.type}"`);
        return;
      }
      const amount = Number(t.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) {
        errors.push(`Transaction ${i}: invalid amount ${t.amount}`);
        return;
      }
      if (typeof t.category !== 'string' || t.category.length === 0 || t.category.length > 100) {
        errors.push(`Transaction ${i}: invalid category`);
        return;
      }
      if (typeof t.description !== 'string' || t.description.length > 500) {
        errors.push(`Transaction ${i}: invalid description`);
        return;
      }
      if (typeof t.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) {
        errors.push(`Transaction ${i}: invalid date format`);
        return;
      }

      sanitized.transactions.push({
        id: t.id.slice(0, 64),
        type: t.type,
        amount: amount,
        category: t.category.slice(0, 100),
        description: (t.description || '').slice(0, 500),
        date: t.date,
        timestamp: typeof t.timestamp === 'number' ? t.timestamp : 0
      });
    });
  } else {
    errors.push('transactions is not an array');
  }

  // Validate investments array
  if (Array.isArray(state.investments)) {
    state.investments.forEach((inv, i) => {
      if (!inv || typeof inv !== 'object') {
        errors.push(`Investment ${i}: not an object`);
        return;
      }
      if (typeof inv.id !== 'string' || inv.id.length === 0 || inv.id.length > 64) {
        errors.push(`Investment ${i}: invalid id`);
        return;
      }
      if (typeof inv.name !== 'string' || inv.name.length === 0 || inv.name.length > 200) {
        errors.push(`Investment ${i}: invalid name`);
        return;
      }
      const value = Number(inv.value);
      if (!Number.isFinite(value) || value < 0 || value > 1e15) {
        errors.push(`Investment ${i}: invalid value ${inv.value}`);
        return;
      }
      const performance = Number(inv.performance);
      if (!Number.isFinite(performance) || performance < -100 || performance > 10000) {
        errors.push(`Investment ${i}: invalid performance ${inv.performance}`);
        return;
      }

      sanitized.investments.push({
        id: inv.id.slice(0, 64),
        name: inv.name.slice(0, 200),
        symbol: (typeof inv.symbol === 'string' ? inv.symbol : '').slice(0, 20),
        type: (typeof inv.type === 'string' ? inv.type : 'Otros').slice(0, 50),
        value: value,
        performance: performance,
        timestamp: typeof inv.timestamp === 'number' ? inv.timestamp : 0
      });
    });
  } else {
    errors.push('investments is not an array');
  }

  return {
    valid: errors.length === 0,
    state: sanitized,
    errors
  };
}

/**
 * Computes a SHA-256 checksum of a JSON-serializable object.
 * Used for verifying integrity of cloud backup data.
 */
export async function computeChecksum(data) {
  const json = JSON.stringify(data);
  const buffer = new TextEncoder().encode(json);
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Format currency in MXN locale.
 */
export function formatCurrency(val) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(val);
}
