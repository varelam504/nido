/* ==========================================================================
   NIDO LIGHTWEIGHT SVG FINANCIAL CHARTS MODULE (ZERO DEPENDENCIES)
   ========================================================================== */

// Financial HSL Palette matching style.css
const CHART_COLORS = [
  'hsl(43, 96%, 56%)',   // Gold
  'hsl(162, 82%, 40%)',  // Emerald
  'hsl(343, 81%, 55%)',  // Ruby Red
  'hsl(200, 80%, 50%)',  // Info Blue
  'hsl(270, 70%, 60%)',  // Royal Amethyst
  'hsl(28, 90%, 55%)',   // Warm Orange
  'hsl(190, 90%, 40%)'   // Teal
];

// --- 1. RENDER EXPENSES PIE/DONUT CHART ---
export function renderExpensesChart(transactions) {
  const svg = document.getElementById('expenses-pie-chart');
  const legend = document.getElementById('chart-legend');
  if (!svg || !legend) return;

  // Filter current month expenses
  const today = new Date();
  const expenses = transactions.filter(t => {
    const d = new Date(t.date);
    return t.type === 'expense' && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
  });

  // Aggregate expenses by category
  const categoryTotals = {};
  let totalAmount = 0;

  expenses.forEach(e => {
    categoryTotals[e.category] = (categoryTotals[e.category] || 0) + Number(e.amount);
    totalAmount += Number(e.amount);
  });

  // If no expenses, show helper message
  if (totalAmount === 0) {
    svg.innerHTML = `
      <circle cx="100" cy="100" r="80" fill="transparent" stroke="hsl(224, 20%, 18%)" stroke-width="20"></circle>
      <text x="100" y="105" text-anchor="middle" fill="hsl(220, 12%, 65%)" font-size="10" font-weight="600">Sin Gastos</text>
    `;
    legend.innerHTML = `<div class="legend-item"><span class="legend-dot" style="background: hsl(220, 10%, 45%)"></span> Registrar gastos en Historial</div>`;
    return;
  }

  // Draw SVG Donut segments
  let cumulativePercent = 0;
  let svgContent = '';
  let legendContent = '';

  const categories = Object.keys(categoryTotals).map((cat, index) => ({
    name: cat,
    amount: categoryTotals[cat],
    percent: categoryTotals[cat] / totalAmount,
    color: CHART_COLORS[index % CHART_COLORS.length]
  }));

  // Sort largest first
  categories.sort((a, b) => b.amount - a.amount);

  categories.forEach((cat, index) => {
    const [startX, startY] = getCoordinatesForPercent(cumulativePercent);
    cumulativePercent += cat.percent;
    const [endX, endY] = getCoordinatesForPercent(cumulativePercent);

    // If slice is 100%, draw a complete circle
    if (cat.percent >= 0.999) {
      svgContent = `
        <circle cx="100" cy="100" r="70" fill="transparent" stroke="${cat.color}" stroke-width="24" class="chart-segment"></circle>
      `;
    } else {
      const largeArcFlag = cat.percent > 0.5 ? 1 : 0;
      const pathData = [
        `M 100 100`,
        `L ${startX} ${startY}`,
        `A 70 70 0 ${largeArcFlag} 1 ${endX} ${endY}`,
        `Z`
      ].join(' ');

      svgContent += `
        <path d="${pathData}" fill="${cat.color}" class="chart-segment" style="transform-origin: 100px 100px; transition: transform 0.2s ease;">
          <title>${cat.name}: ${formatCurrency(cat.amount)} (${Math.round(cat.percent * 100)}%)</title>
        </path>
      `;
    }

    legendContent += `
      <div class="legend-item">
        <span class="legend-dot" style="background: ${cat.color}"></span>
        <div class="row row-between" style="width: 100%">
          <span>${cat.name}</span>
          <span class="text-semibold" style="margin-left: auto;">${formatCurrency(cat.amount)} (${Math.round(cat.percent * 100)}%)</span>
        </div>
      </div>
    `;
  });

  // Inner cutout to make it a premium doughnut
  svgContent += `
    <circle cx="100" cy="100" r="55" fill="hsl(224 30% 7%)"></circle>
    <text x="100" y="95" text-anchor="middle" fill="hsl(220, 12%, 65%)" font-size="9" font-weight="600" letter-spacing="0.05em">GASTOS</text>
    <text x="100" y="115" text-anchor="middle" fill="#fff" font-size="14" font-weight="800">${formatCompact(totalAmount)}</text>
  `;

  svg.innerHTML = svgContent;
  legend.innerHTML = legendContent;
}

// --- 2. RENDER INVESTMENTS DOUGHNUT CHART ---
export function renderInvestmentsChart(investments) {
  const svg = document.getElementById('investments-doughnut-chart');
  const legend = document.getElementById('investments-legend');
  if (!svg || !legend) return;

  let totalValue = 0;
  const typeTotals = {};

  investments.forEach(i => {
    typeTotals[i.type] = (typeTotals[i.type] || 0) + Number(i.value);
    totalValue += Number(i.value);
  });

  if (totalValue === 0) {
    svg.innerHTML = `
      <circle cx="100" cy="100" r="80" fill="transparent" stroke="hsl(224, 20%, 18%)" stroke-width="20"></circle>
    `;
    legend.innerHTML = `<div class="legend-item"><span class="legend-dot" style="background: hsl(220, 10%, 45%)"></span> Agrega activos para ver la distribución</div>`;
    return;
  }

  let cumulativePercent = 0;
  let svgContent = '';
  let legendContent = '';

  const assetTypes = Object.keys(typeTotals).map((type, index) => ({
    name: type,
    amount: typeTotals[type],
    percent: typeTotals[type] / totalValue,
    color: CHART_COLORS[(index + 3) % CHART_COLORS.length] // Shift color sequence slightly for visual difference
  }));

  assetTypes.sort((a, b) => b.amount - a.amount);

  assetTypes.forEach((type, index) => {
    const [startX, startY] = getCoordinatesForPercent(cumulativePercent);
    cumulativePercent += type.percent;
    const [endX, endY] = getCoordinatesForPercent(cumulativePercent);

    if (type.percent >= 0.999) {
      svgContent = `
        <circle cx="100" cy="100" r="70" fill="transparent" stroke="${type.color}" stroke-width="24"></circle>
      `;
    } else {
      const largeArcFlag = type.percent > 0.5 ? 1 : 0;
      const pathData = [
        `M 100 100`,
        `L ${startX} ${startY}`,
        `A 70 70 0 ${largeArcFlag} 1 ${endX} ${endY}`,
        `Z`
      ].join(' ');

      svgContent += `
        <path d="${pathData}" fill="${type.color}">
          <title>${type.name}: ${formatCurrency(type.amount)} (${Math.round(type.percent * 100)}%)</title>
        </path>
      `;
    }

    legendContent += `
      <div class="legend-item">
        <span class="legend-dot" style="background: ${type.color}"></span>
        <div class="row row-between" style="width: 100%">
          <span>${type.name}</span>
          <span class="text-semibold" style="margin-left: auto">${formatCurrency(type.amount)} (${Math.round(type.percent * 100)}%)</span>
        </div>
      </div>
    `;
  });

  svgContent += `
    <circle cx="100" cy="100" r="55" fill="hsl(224 30% 7%)"></circle>
    <text x="100" y="95" text-anchor="middle" fill="hsl(220, 12%, 65%)" font-size="9" font-weight="600" letter-spacing="0.05em">PORTAFOLIO</text>
    <text x="100" y="115" text-anchor="middle" fill="#fff" font-size="14" font-weight="800">${formatCompact(totalValue)}</text>
  `;

  svg.innerHTML = svgContent;
  legend.innerHTML = legendContent;
}

// --- Coordinate Generator for SVG slices ---
function getCoordinatesForPercent(percent) {
  // SVG arcs starts at 3 o'clock, we shift -0.25 (to start at 12 o'clock)
  const x = Math.cos(2 * Math.PI * (percent - 0.25));
  const y = Math.sin(2 * Math.PI * (percent - 0.25));
  
  // Radius is 70, center is 100
  return [100 + x * 70, 100 + y * 70];
}

// --- Formatter Utilities ---
function formatCurrency(val) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(val);
}

function formatCompact(val) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact' }).format(val);
}
