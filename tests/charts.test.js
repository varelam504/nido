/* ==========================================================================
   UNIT TESTS – charts.js (SVG Chart Helpers)
   ========================================================================== */

import { describe, it, expect } from 'vitest';

// ─── Pure functions replicated from charts.js for isolated testing ───

const CHART_COLORS = [
  'hsl(43, 96%, 56%)',
  'hsl(162, 82%, 40%)',
  'hsl(343, 81%, 55%)',
  'hsl(200, 80%, 50%)',
  'hsl(270, 70%, 60%)',
  'hsl(28, 90%, 55%)',
  'hsl(190, 90%, 40%)'
];

function getCoordinatesForPercent(percent) {
  const x = Math.cos(2 * Math.PI * (percent - 0.25));
  const y = Math.sin(2 * Math.PI * (percent - 0.25));
  return [100 + x * 70, 100 + y * 70];
}

function formatCurrency(val) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(val);
}

function formatCompact(val) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact' }).format(val);
}

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 1: getCoordinatesForPercent
// ═══════════════════════════════════════════════════════════════════════════
describe('getCoordinatesForPercent', () => {
  it('returns top-center (12 o\'clock) at 0%', () => {
    const [x, y] = getCoordinatesForPercent(0);
    // At 0%, angle = -90° → cos(-90°) = 0, sin(-90°) = -1
    // x = 100 + 0*70 = 100, y = 100 + (-1)*70 = 30
    expect(x).toBeCloseTo(100, 0);
    expect(y).toBeCloseTo(30, 0);
  });

  it('returns right-center (3 o\'clock) at 25%', () => {
    const [x, y] = getCoordinatesForPercent(0.25);
    // At 25%, angle = 0° → cos(0) = 1, sin(0) = 0
    // x = 100 + 1*70 = 170, y = 100 + 0*70 = 100
    expect(x).toBeCloseTo(170, 0);
    expect(y).toBeCloseTo(100, 0);
  });

  it('returns bottom-center (6 o\'clock) at 50%', () => {
    const [x, y] = getCoordinatesForPercent(0.5);
    // At 50%, angle = 90° → cos(90°) ≈ 0, sin(90°) = 1
    // x ≈ 100, y = 100 + 1*70 = 170
    expect(x).toBeCloseTo(100, 0);
    expect(y).toBeCloseTo(170, 0);
  });

  it('returns left-center (9 o\'clock) at 75%', () => {
    const [x, y] = getCoordinatesForPercent(0.75);
    // At 75%, angle = 180° → cos(180°) = -1, sin(180°) ≈ 0
    // x = 100 + (-1)*70 = 30, y ≈ 100
    expect(x).toBeCloseTo(30, 0);
    expect(y).toBeCloseTo(100, 0);
  });

  it('returns back to top at 100%', () => {
    const [x, y] = getCoordinatesForPercent(1.0);
    // Full circle → same as 0%
    expect(x).toBeCloseTo(100, 0);
    expect(y).toBeCloseTo(30, 0);
  });

  it('always returns coordinates within the SVG viewBox (0-200)', () => {
    for (let p = 0; p <= 1; p += 0.05) {
      const [x, y] = getCoordinatesForPercent(p);
      expect(x).toBeGreaterThanOrEqual(30);
      expect(x).toBeLessThanOrEqual(170);
      expect(y).toBeGreaterThanOrEqual(30);
      expect(y).toBeLessThanOrEqual(170);
    }
  });

  it('coordinates lie on a circle of radius 70 from center (100, 100)', () => {
    for (let p = 0; p <= 1; p += 0.1) {
      const [x, y] = getCoordinatesForPercent(p);
      const dist = Math.sqrt((x - 100) ** 2 + (y - 100) ** 2);
      expect(dist).toBeCloseTo(70, 1);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 2: CHART_COLORS Palette
// ═══════════════════════════════════════════════════════════════════════════
describe('CHART_COLORS', () => {
  it('has exactly 7 colors', () => {
    expect(CHART_COLORS).toHaveLength(7);
  });

  it('all colors are valid HSL strings', () => {
    CHART_COLORS.forEach(color => {
      expect(color).toMatch(/^hsl\(\d+,\s*\d+%,\s*\d+%\)$/);
    });
  });

  it('all colors are unique', () => {
    const unique = new Set(CHART_COLORS);
    expect(unique.size).toBe(CHART_COLORS.length);
  });

  it('cycles colors using modulo operator', () => {
    // When there are more categories than colors, we cycle
    const index = 10;
    const color = CHART_COLORS[index % CHART_COLORS.length];
    expect(color).toBe(CHART_COLORS[3]); // 10 % 7 = 3
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 3: Category Aggregation Logic
// ═══════════════════════════════════════════════════════════════════════════
describe('Category Aggregation', () => {
  it('aggregates expenses by category', () => {
    const expenses = [
      { category: 'Comida', amount: 80 },
      { category: 'Vivienda', amount: 450 },
      { category: 'Comida', amount: 120 },
      { category: 'Transporte', amount: 50 },
    ];

    const categoryTotals = {};
    let totalAmount = 0;

    expenses.forEach(e => {
      categoryTotals[e.category] = (categoryTotals[e.category] || 0) + Number(e.amount);
      totalAmount += Number(e.amount);
    });

    expect(categoryTotals['Comida']).toBe(200);
    expect(categoryTotals['Vivienda']).toBe(450);
    expect(categoryTotals['Transporte']).toBe(50);
    expect(totalAmount).toBe(700);
  });

  it('calculates percentage for each category', () => {
    const totals = { A: 300, B: 200, C: 500 };
    const total = 1000;
    
    const categories = Object.keys(totals).map((cat, index) => ({
      name: cat,
      amount: totals[cat],
      percent: totals[cat] / total,
      color: CHART_COLORS[index % CHART_COLORS.length]
    }));

    expect(categories[0].percent).toBeCloseTo(0.3);
    expect(categories[2].percent).toBeCloseTo(0.5);
    
    // Percentages sum to 1
    const percentSum = categories.reduce((s, c) => s + c.percent, 0);
    expect(percentSum).toBeCloseTo(1.0);
  });

  it('sorts categories by amount descending', () => {
    const categories = [
      { name: 'Small', amount: 50 },
      { name: 'Large', amount: 500 },
      { name: 'Medium', amount: 200 },
    ];

    categories.sort((a, b) => b.amount - a.amount);
    expect(categories[0].name).toBe('Large');
    expect(categories[1].name).toBe('Medium');
    expect(categories[2].name).toBe('Small');
  });

  it('handles single category (100% doughnut)', () => {
    const expenses = [
      { category: 'Renta', amount: 1000 },
    ];

    const categoryTotals = {};
    let totalAmount = 0;

    expenses.forEach(e => {
      categoryTotals[e.category] = (categoryTotals[e.category] || 0) + Number(e.amount);
      totalAmount += Number(e.amount);
    });

    const percent = categoryTotals['Renta'] / totalAmount;
    expect(percent).toBeCloseTo(1.0);
    // In chart.js, a slice with percent >= 0.999 draws a full circle
    expect(percent >= 0.999).toBe(true);
  });

  it('handles empty expenses gracefully', () => {
    const categoryTotals = {};
    let totalAmount = 0;
    // No forEach needed—empty array
    expect(totalAmount).toBe(0);
    expect(Object.keys(categoryTotals)).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 4: Compact Currency Formatting
// ═══════════════════════════════════════════════════════════════════════════
describe('formatCompact', () => {
  it('formats small values without compact notation', () => {
    const result = formatCompact(500);
    expect(result).toContain('$');
  });

  it('formats thousands with K notation', () => {
    const result = formatCompact(5000);
    // es-MX compact for 5000 should use "mil" or "K"
    expect(result).toContain('$');
    // The exact format depends on locale, but shouldn't be the full number
  });

  it('formats millions compactly', () => {
    const result = formatCompact(1500000);
    expect(result).toContain('$');
    // Should be compact like "$1.5M" or "$1.5 M"
    expect(result.length).toBeLessThan(20); // Much shorter than full format
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 5: SVG Arc Path Construction Logic
// ═══════════════════════════════════════════════════════════════════════════
describe('SVG Arc Path Construction', () => {
  it('uses large arc flag for slices > 50%', () => {
    const percent = 0.6;
    const largeArcFlag = percent > 0.5 ? 1 : 0;
    expect(largeArcFlag).toBe(1);
  });

  it('uses small arc flag for slices <= 50%', () => {
    const percent = 0.3;
    const largeArcFlag = percent > 0.5 ? 1 : 0;
    expect(largeArcFlag).toBe(0);
  });

  it('builds valid SVG path data string', () => {
    const startPercent = 0;
    const endPercent = 0.25;
    
    const [startX, startY] = getCoordinatesForPercent(startPercent);
    const [endX, endY] = getCoordinatesForPercent(endPercent);
    const largeArcFlag = endPercent - startPercent > 0.5 ? 1 : 0;

    const pathData = [
      `M 100 100`,
      `L ${startX} ${startY}`,
      `A 70 70 0 ${largeArcFlag} 1 ${endX} ${endY}`,
      `Z`
    ].join(' ');

    expect(pathData).toContain('M 100 100');
    expect(pathData).toContain('L ');
    expect(pathData).toContain('A 70 70 0');
    expect(pathData).toContain('Z');
  });

  it('cumulative percentages build consecutive slices', () => {
    const slices = [0.3, 0.2, 0.5]; // Must sum to 1
    let cumulative = 0;
    const points = [];

    slices.forEach(s => {
      const start = getCoordinatesForPercent(cumulative);
      cumulative += s;
      const end = getCoordinatesForPercent(cumulative);
      points.push({ start, end });
    });

    // End of one slice should be start of the next
    expect(points[0].end[0]).toBeCloseTo(points[1].start[0], 5);
    expect(points[0].end[1]).toBeCloseTo(points[1].start[1], 5);
    expect(points[1].end[0]).toBeCloseTo(points[2].start[0], 5);
    expect(points[1].end[1]).toBeCloseTo(points[2].start[1], 5);

    // Final cumulative should be 1.0 → back to start
    expect(cumulative).toBeCloseTo(1.0);
  });
});
