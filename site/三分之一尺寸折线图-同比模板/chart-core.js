/*
 * 三分之一尺寸折线图-同比模板
 *
 * This module is the single source of truth for:
 * - chart dimensions and margins
 * - six-year seasonal lines
 * - current-year year-on-year bars
 * - axes, colors, legend and tooltip behavior
 * - the final cropped SVG viewBox
 */

import { isInteriorZero, zeroLineAttributes, zeroTickStyle } from '../value-axis-zero.js?v=20261202a';
import { isPriceAxisUnit, priceDataAxis, priceAxisTickLabel } from '../price-value-axis.js?v=20261216-global-price-axis';

export const CHART_TEMPLATE = Object.freeze({
  width: 520,
  height: 300,
  croppedViewBox: "0 18 520 274",
  visibleYears: 6,
  margin: Object.freeze({ top: 28, right: 48, bottom: 38, left: 42 }),
  colors: Object.freeze({
    2021: "#e7c8ab",
    2022: "#b7cbe1",
    2023: "#5e94bd",
    2024: "#2f8fa5",
    2025: "#6f2ca6",
    2026: "#ff1010",
  }),
  barColor: "#d5dadd",
});

// All page-level visibility decisions must use these shared rules.
export const CHART_VISIBILITY_RULES = Object.freeze({
  minCurrentYearAverageKt: 1,
  minCurrentYearYtdKt: 0.1,
  minOverviewCountryProductAverageKt: 0.1,
});

const TEMPLATE_STYLE_ID = "rubber-chart-template-style";

function svgElement(tag, attrs) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs || {}).forEach(([name, value]) => node.setAttribute(name, value));
  return node;
}

function yearColor(year) {
  return CHART_TEMPLATE.colors[year] || "#9aa1a8";
}

function niceStep(roughStep, minimumStep = 0.1) {
  const safeStep = Math.max(Number(roughStep) || 0, minimumStep);
  const power = Math.pow(10, Math.floor(Math.log10(safeStep)));
  const normalized = safeStep / power;
  const multiplier = normalized >= 5 ? 5 : normalized >= 2 ? 2 : 1;
  return multiplier * power;
}

function makeAxis(values, targetTicks, symmetric) {
  const clean = values.filter((value) => value !== null && Number.isFinite(value));
  if (!clean.length) return { min: 0, max: 1, step: 0.2 };

  const dataMin = Math.min(...clean);
  const dataMax = Math.max(...clean);
  // Small quantity series are commonly expressed in 万吨 and can be much
  // smaller than 0.1. Do not apply the normal absolute span/tick floor to
  // them; otherwise a 0.03-valued series is forced into a 0–0.1 axis.
  const isSmallValueAxis = !symmetric && dataMax < 0.1 && dataMin > -0.1;
  const minimumSpan = isSmallValueAxis ? 0.01 : 1;
  const minimumStep = isSmallValueAxis ? 0.01 : 0.1;
  const span = Math.max(dataMax - dataMin, Math.abs(dataMax) * 0.1, minimumSpan);

  if (symmetric) {
    const bound = Math.max(Math.abs(dataMin), Math.abs(dataMax), 1) * 1.05;
    const step = niceStep((bound * 2) / targetTicks, 1);
    const symmetricBound = Math.ceil(bound / step) * step;
    return { min: -symmetricBound, max: symmetricBound, step };
  }

  const padding = span * 0.05;
  let lower = dataMin >= 0 ? Math.max(0, dataMin - padding) : dataMin - padding;
  let upper = dataMax + padding;
  const step = niceStep((upper - lower) / targetTicks, minimumStep);
  lower = Math.floor(lower / step) * step;
  upper = Math.ceil(upper / step) * step;
  return { min: lower, max: upper, step };
}

function axisTicks(axis) {
  const count = Math.max(1, Math.round((axis.max - axis.min) / axis.step));
  return Array.from({ length: count + 1 }, (_, index) => Number((axis.min + axis.step * index).toFixed(6)));
}

function dailyValueAxis(values, bounds, mode) {
  const lower = Number.isFinite(bounds?.min) ? bounds.min : -Infinity;
  const upper = Number.isFinite(bounds?.max) ? bounds.max : Infinity;
  const fixed = [lower, upper].filter(Number.isFinite);
  const exact = fixed.length < 2 && mode === 'data' ? priceDataAxis(values, bounds) : null;
  if (exact) return exact;
  if (!fixed.length || lower >= upper) return makeAxis(values, 5, false);
  const auto = makeAxis([...values.filter(value => value >= lower && value <= upper), ...fixed], 5, false);
  const min = Number.isFinite(lower) ? lower : auto.min;
  const max = Number.isFinite(upper) ? upper : auto.max;
  return boundedDailyValueAxis(min, max, auto.step);
}

function boundedDailyValueAxis(min, max, step) {
  const ticks = [min];
  for (let index = Math.ceil(min / step); index * step < max; index += 1) {
    const tick = Number((index * step).toFixed(6));
    if (tick > min && tick < max && (tick === 0 || Math.min(tick - min, max - tick) >= step * 0.35)) ticks.push(tick);
  }
  ticks.push(max);
  return {min,max,step,ticks};
}

function appendValueGrid(grid, valueAxis, margin, width, yValue) {
  const emphasize = isInteriorZero(valueAxis.min, valueAxis.max);
  (valueAxis.ticks || axisTicks(valueAxis)).forEach((tick) => {
    const zero = tick === 0 && emphasize;
    const yPos = yValue(tick);
    grid.appendChild(svgElement('line', {x1:margin.left,x2:width-margin.right,y1:yPos,y2:yPos,
      class:'chart-grid-line', ...(zero ? zeroLineAttributes() : {})}));
    const label = svgElement('text', {x:margin.left-8,y:yPos+3,'text-anchor':'end',class:'chart-axis-label',
      ...(zero ? {style:zeroTickStyle} : {})});
    label.textContent = valueAxis.exact ? priceAxisTickLabel(tick, valueAxis) : formatAxis(tick, valueAxis.step);
    grid.appendChild(label);
  });
}

function formatAxis(value, step = null) {
  if (Math.abs(value) >= 100) return String(Math.round(value));
  if (Math.abs(value) >= 10) return value.toFixed(0);
  if (Number.isFinite(Number(step)) && Math.abs(Number(step)) < 0.1) {
    const digits = Math.min(4, Math.max(2, Math.ceil(-Math.log10(Math.abs(Number(step))))));
    return value.toFixed(digits);
  }
  return value.toFixed(1);
}

function seriesValues(series, year) {
  const map = new Map(
    (series || [])
      .filter((item) => Number(item.year) === Number(year))
      .map((item) => {
        const rawValue = item?.valueKt;
        const value = rawValue === null || rawValue === undefined || rawValue === ""
          ? null
          : Number(rawValue);
        return [Number(item.monthNumber), Number.isFinite(value) ? value : null];
      })
  );
  return Array.from({ length: 12 }, (_, index) => {
    const value = map.get(index + 1);
    return value === undefined ? null : value;
  });
}

function currentYearFromLatestMonth(latestMonth) {
  const year = Number(String(latestMonth || "").slice(0, 4));
  return Number.isFinite(year) ? year : null;
}

export function currentYearAverage(series, latestMonth) {
  const year = currentYearFromLatestMonth(latestMonth);
  if (year === null) return 0;
  const values = (series || [])
    .filter((item) => Number(item.year) === year)
    .map((item) => item?.valueKt)
    .filter((value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)))
    .map(Number);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function shouldShowChartSeries(series, latestMonth, minAverageKt = CHART_VISIBILITY_RULES.minCurrentYearAverageKt) {
  return currentYearAverage(series, latestMonth) >= minAverageKt;
}

export function shouldShowTableSeries(series, latestMonth) {
  const metric = (series || []).find((item) => item.month === latestMonth);
  return Number(metric?.ytdKt) >= CHART_VISIBILITY_RULES.minCurrentYearYtdKt;
}

function linePath(values, x, y) {
  let path = "";
  let connected = false;
  values.forEach((value, index) => {
    if (value === null || !Number.isFinite(value)) {
      connected = false;
      return;
    }
    path += (connected ? " L " : " M ") + x(index).toFixed(1) + " " + y(value).toFixed(1);
    connected = true;
  });
  return path.trim();
}

function forecastFlags(series, year) {
  const flags = Array(12).fill(null);
  for (const point of series) {
    if (Number(point.year) === year) flags[Number(point.monthNumber)-1] = point.isForecast ?? null;
  }
  return flags;
}

function forecastPaths(values, flags, x, y) {
  const paths = {actual:"",forecast:""};
  const point = index => x(index).toFixed(1) + " " + y(values[index]).toFixed(1);
  let lastType;
  for (let i=1; i<values.length; i++) {
    if (!Number.isFinite(values[i-1]) || !Number.isFinite(values[i])) {
      lastType = undefined;
      continue;
    }
    const type = flags[i-1] === true || flags[i] === true ? "forecast" : "actual";
    paths[type] += (lastType===type ? "" : " M "+point(i-1))+" L "+point(i);
    lastType = type;
  }
  return paths;
}

export function renderSeasonalLegend(container, visibleYears, currentYear, showYoy = true, color = yearColor, balanceForecast = false) {
  if (!container) return;
  container.innerHTML = "";
  container.classList.toggle("balance-forecast-legend",balanceForecast);

  visibleYears.forEach((year) => {
    const item = document.createElement("span");
    item.className = "legend-item";
    item.innerHTML = '<i class="legend-swatch" style="background:' + color(year) + '"></i><span>' + year + "</span>";
    container.appendChild(item);
  });

  if (balanceForecast) {
    const item = document.createElement("span");
    item.className = "legend-item";
    item.innerHTML = '<i class="legend-swatch forecast-key"></i><span>预测</span>';
    container.appendChild(item);
  }
  if (!showYoy) return;
  const yoy = document.createElement("span");
  yoy.className = "legend-item";
  yoy.innerHTML = '<i class="legend-swatch bar"></i><span>' + currentYear + " " + String.fromCharCode(21516, 27604) + "</span>";
  container.appendChild(yoy);
}

function positionChartTooltip(tooltip, stage, event, fallbackWidth = 180, fallbackHeight = 96) {
  if (!tooltip || !stage || !event) return;
  const stageRect = stage.getBoundingClientRect();
  const stageWidth = Math.max(stage.clientWidth || stageRect.width, 1);
  const stageHeight = Math.max(stage.clientHeight || stageRect.height, 1);
  const pointerX = event.clientX - stageRect.left;
  const pointerY = event.clientY - stageRect.top;
  const gap = 12;
  const edge = 8;
  const measured = tooltip.getBoundingClientRect();
  const tooltipWidth = measured.width || fallbackWidth;
  const tooltipHeight = measured.height || fallbackHeight;
  const rightLeft = pointerX + gap;
  const leftLeft = pointerX - gap - tooltipWidth;
  const rightFits = rightLeft + tooltipWidth <= stageWidth - edge;
  const leftFits = leftLeft >= edge;
  const maxLeft = Math.max(edge, stageWidth - edge - tooltipWidth);
  let left = rightFits ? rightLeft : leftFits ? leftLeft : pointerX >= stageWidth / 2 ? leftLeft : rightLeft;
  left = Math.max(edge, Math.min(maxLeft, left));

  const aboveTop = pointerY - tooltipHeight - gap;
  const belowTop = pointerY + gap;
  const maxTop = Math.max(edge, stageHeight - edge - tooltipHeight);
  let top = aboveTop >= edge ? aboveTop : belowTop <= maxTop ? belowTop : aboveTop;
  top = Math.max(edge, Math.min(maxTop, top));

  tooltip.style.left = Math.round(left) + "px";
  tooltip.style.top = Math.round(top) + "px";
}
export function renderSeasonalChart({ svg, stage, tooltip, legend, series, comparisonSeries = [], tooltipUnit = "千吨", balanceForecast = false }) {
  if (!svg) return;

  const values = Array.isArray(series) ? series : [];
  const years = [...new Set(values.map((item) => Number(item.year)).filter(Number.isFinite))].sort((a, b) => a - b);
  const currentYear = years[years.length - 1];
  const firstForecastYear = currentYear - CHART_TEMPLATE.visibleYears;
  const visibleYears = balanceForecast ? years.filter(year=>year>=firstForecastYear) : years.slice(-CHART_TEMPLATE.visibleYears);
  const palette = Object.values(CHART_TEMPLATE.colors);
  const color = balanceForecast ? year=>palette[year-firstForecastYear] || "#000000" : yearColor;
  const comparisonYear = Number.isFinite(currentYear) ? currentYear - 1 : null;
  const currentValues = seriesValues(values, currentYear);
  const comparisonValues = seriesValues([...comparisonSeries, ...values], comparisonYear);
  const valuesByYear = new Map(visibleYears.map((year) => [year, seriesValues(values, year)]));
  const flagsByYear = balanceForecast ? new Map(visibleYears.map(year=>[year,forecastFlags(values,year)])) : null;
  const yoyYear = balanceForecast ? visibleYears.slice().reverse().find(year=>valuesByYear.get(year).some((v,i)=>
    Number.isFinite(v) && flagsByYear.get(year)[i] === false)) : currentYear;
  const yoyCurrent = balanceForecast ? (valuesByYear.get(yoyYear) || Array(12).fill(null)) : currentValues;
  const yoyPrevious = balanceForecast ? seriesValues([...comparisonSeries,...values],yoyYear-1) : comparisonValues;
  const yoyBaseFlags = balanceForecast ? forecastFlags([...comparisonSeries,...values],yoyYear-1) : null;
  const yoyValues = yoyCurrent.map((value, index) => {
    if (balanceForecast && (flagsByYear.get(yoyYear)?.[index] !== false || yoyBaseFlags[index] !== false)) return null;
    const base = yoyPrevious[index];
    return value !== null && base !== null && base ? (value / base - 1) * 100 : null;
  });
  const showYoy = !balanceForecast || yoyValues.some(Number.isFinite);
  const axisValues = visibleYears.flatMap((year) => valuesByYear.get(year) || []);
  const valueAxis = (isPriceAxisUnit(tooltipUnit) ? priceDataAxis(axisValues) : null) || makeAxis(axisValues, 5, false);
  const yoyAxis = makeAxis(yoyValues, 4, true);
  const margin = CHART_TEMPLATE.margin;
  const { width, height } = CHART_TEMPLATE;
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  const observedMonths = Array.from({ length: 12 }, (_, index) => index + 1)
    .filter((month) => visibleYears.some((year) => {
      const value = valuesByYear.get(year)?.[month - 1];
      return value !== null && Number.isFinite(value);
    }));
  const minMonth = observedMonths.length ? Math.min(...observedMonths) : 1;
  const maxMonth = observedMonths.length ? Math.max(...observedMonths) : 12;
  const monthCount = Math.max(1, maxMonth - minMonth + 1);
  const bucketWidth = innerWidth / monthCount;
  const x = (index) => margin.left + bucketWidth * (index - (minMonth - 1) + 0.5);
  const yValue = (value) => margin.top + innerHeight - ((value - valueAxis.min) / Math.max(valueAxis.max - valueAxis.min, 1e-9)) * innerHeight;
  const yYoy = (value) => margin.top + innerHeight - ((value - yoyAxis.min) / Math.max(yoyAxis.max - yoyAxis.min, 1e-9)) * innerHeight;

  renderSeasonalLegend(legend, visibleYears, yoyYear, showYoy, color, balanceForecast);
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);
  svg.innerHTML = "";

  const grid = svgElement("g", { "aria-hidden": "true" });
  appendValueGrid(grid, valueAxis, margin, width, yValue);

  for (let month = minMonth; month <= maxMonth; month += 1) {
    const xPos = x(month - 1);
    grid.appendChild(svgElement("line", { x1: xPos, x2: xPos, y1: margin.top, y2: height - margin.bottom, class: "chart-vertical-line" }));
    const label = svgElement("text", { x: xPos, y: height - 14, "text-anchor": month === minMonth ? "start" : month === maxMonth ? "end" : "middle", class: "chart-axis-label" });
    label.textContent = String(month).padStart(2, "0");
    grid.appendChild(label);
  }

  if (showYoy) axisTicks(yoyAxis).forEach((tick) => {
    const yPos = yYoy(tick);
    const label = svgElement("text", { x: width - margin.right + 8, y: yPos + 3, class: "chart-axis-label" });
    label.textContent = Math.round(tick) + "%";
    grid.appendChild(label);
  });
  if (showYoy) grid.appendChild(svgElement("line", { x1: width - margin.right, x2: width - margin.right, y1: margin.top, y2: height - margin.bottom, class: "chart-right-axis" }));
  if (showYoy && (!isInteriorZero(valueAxis.min, valueAxis.max) || Math.abs(yValue(0)-yYoy(0)) > 0.01)) {
    grid.appendChild(svgElement("line", { x1: margin.left, x2: width - margin.right, y1: yYoy(0), y2: yYoy(0), class: "chart-zero-line" }));
  }
  svg.appendChild(grid);

  const bars = svgElement("g", { "aria-hidden": "true" });
  yoyValues.forEach((value, index) => {
    const month = index + 1;
    if (value === null || month < minMonth || month > maxMonth) return;
    const yZero = yYoy(0);
    const yPos = yYoy(value);
    const barX = x(index) - bucketWidth / 2;
    bars.appendChild(svgElement("rect", { x: barX, y: Math.min(yZero, yPos), width: bucketWidth, height: Math.max(Math.abs(yPos - yZero), 1), class: "chart-yoy-bar" }));
  });
  svg.appendChild(bars);

  const lines = svgElement("g", { "aria-hidden": "true" });
  visibleYears.forEach((year) => {
    const yearValues = valuesByYear.get(year);
    const lineClass = year === currentYear ? "chart-series current" : year === comparisonYear ? "chart-series comparison" : "chart-series";
    if (!balanceForecast) {
      lines.appendChild(svgElement("path", {d:linePath(yearValues,x,yValue),fill:"none",stroke:color(year),class:lineClass}));
      return;
    }
    for (const [type,d] of Object.entries(forecastPaths(yearValues,flagsByYear.get(year),x,yValue))) {
      if (d) lines.appendChild(svgElement("path", {d:d.trim(),fill:"none",stroke:color(year),class:lineClass,
        "data-chart-year":year,"data-point-kind":type,...(type==="forecast" ? {"stroke-dasharray":"7 5"} : {})}));
    }
    yearValues.forEach((value,index)=>{
      if (Number.isFinite(value) && !Number.isFinite(yearValues[index-1]) && !Number.isFinite(yearValues[index+1])) {
        const forecast = flagsByYear.get(year)[index] === true;
        lines.appendChild(svgElement("circle", {cx:x(index),cy:yValue(value),r:2.5,stroke:color(year),
          fill:forecast?"white":color(year),"data-chart-year":year,"data-point-kind":forecast?"forecast":"actual"}));
      }
    });
  });
  svg.appendChild(lines);

  const crosshair = svgElement("line", { x1: x(minMonth - 1), x2: x(minMonth - 1), y1: margin.top, y2: height - margin.bottom, class: "chart-crosshair" });
  svg.appendChild(crosshair);

  svg.onpointermove = (event) => {
    if (!tooltip || !stage) return;
    const rect = svg.getBoundingClientRect();
    const chartX = ((event.clientX - rect.left) / rect.width) * width;
    const relativeMonth = (chartX - margin.left) / bucketWidth - 0.5;
    const month = Math.min(maxMonth, Math.max(minMonth, minMonth + Math.round(relativeMonth)));
    const index = month - 1;
    crosshair.setAttribute("x1", x(index));
    crosshair.setAttribute("x2", x(index));
    const current = currentValues[index];
    const comparison = comparisonValues[index];
    const yoy = yoyValues[index];
    if (balanceForecast) {
      tooltip.innerHTML = '<div class="tooltip-title">' + String(month).padStart(2,"0") + '月</div>' +
        visibleYears.slice().reverse().map(year=>{
          const value = valuesByYear.get(year)[index], flag = flagsByYear.get(year)[index];
          return '<div class="tooltip-row"><span style="color:'+color(year)+'">'+year+'</span><span class="tooltip-value">'+
            (!Number.isFinite(value) ? '—' : value.toFixed(1)+' '+tooltipUnit+(flag===true?'（预测）':flag===false?'（实报）':'（未标记）'))+'</span></div>';
        }).join("") +
        (showYoy && yoy!==null ? '<div class="tooltip-row"><span>'+yoyYear+' 同比</span><span class="tooltip-value">'+yoy.toFixed(1)+'%</span></div>' : '');
    } else tooltip.innerHTML = '<div class="tooltip-title">' + String(month).padStart(2, "0") + "月</div>" +
      '<div class="tooltip-row"><span style="color:#ff1010">' + currentYear + '</span><span class="tooltip-value">' + (current === null ? "-" : current.toFixed(1) + " " + tooltipUnit) + "</span></div>" +
      '<div class="tooltip-row"><span style="color:#88a7c4">' + comparisonYear + '</span><span class="tooltip-value">' + (comparison === null ? "-" : comparison.toFixed(1) + " " + tooltipUnit) + "</span></div>" +
      '<div class="tooltip-row"><span>同比</span><span class="tooltip-value">' + (yoy === null ? "-" : (yoy >= 0 ? "+" : "") + yoy.toFixed(1) + "%") + "</span></div>";
    tooltip.style.display = "block";
    positionChartTooltip(tooltip, stage, event, 150, 88);
  };

  svg.onpointerleave = () => {
    if (tooltip) tooltip.style.display = "none";
    crosshair.setAttribute("x1", x(minMonth - 1));
    crosshair.setAttribute("x2", x(minMonth - 1));
  };

  svg.setAttribute("viewBox", CHART_TEMPLATE.croppedViewBox);
}

export function installChartTemplateStyles() {
  if (document.getElementById(TEMPLATE_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = TEMPLATE_STYLE_ID;
  style.textContent = `
    .chart-grid-line { stroke: #dfe3e7; stroke-width: 1; }
    .chart-vertical-line { stroke: #eef1f3; stroke-width: 1; }
    .chart-axis-label { fill: #707880; font-family: "Cascadia Mono", Consolas, monospace; font-size: 10px; }
    .chart-right-axis { stroke: #cdd3d8; stroke-width: 1; }
    .chart-zero-line { stroke: #c8ced4; stroke-width: 1; stroke-dasharray: 3 5; }
    .chart-yoy-bar { fill: #d5dadd; opacity: .88; }
    .chart-series { stroke-width: 1.8; stroke-linecap: square; stroke-linejoin: bevel; vector-effect: non-scaling-stroke; opacity: .58; }
    .chart-series.current { stroke-width: 3.8; opacity: 1; }
    .chart-series.comparison { stroke-width: 2.5; opacity: .82; }
    .chart-crosshair { stroke: #89939d; stroke-dasharray: 3 5; stroke-width: 1; opacity: .65; pointer-events: none; }

    .country-chart-header { display: flex !important; align-items: baseline !important; flex-wrap: nowrap !important; gap: 8px !important; min-height: 0 !important; height: auto !important; padding: 8px 14px 3px !important; border-bottom: 0 !important; }
    .country-chart-header h2 { flex: 1 1 auto !important; min-width: 0 !important; padding-right: 0 !important; line-height: 1.15 !important; }
    .country-chart-meta { display: flex !important; flex: 0 0 auto !important; flex-wrap: nowrap !important; align-items: baseline !important; gap: 10px !important; margin: 0 !important; white-space: nowrap !important; line-height: 1 !important; }
    .country-chart-legend { display: flex !important; flex-wrap: nowrap !important; align-items: center !important; gap: 6px 12px !important; min-height: 0 !important; height: 20px !important; overflow: hidden !important; padding: 0 14px 4px !important; border-bottom: 0 !important; white-space: nowrap !important; }
    .country-chart-legend .legend-item { flex: 0 0 auto !important; }
    .country-chart-legend.balance-forecast-legend { flex-wrap:wrap !important; height:auto !important; min-height:20px !important; gap:3px 9px !important; }
    .balance-forecast-legend .forecast-key { background:transparent !important; height:0 !important; border-top:2px dashed currentColor; }
    .country-chart .chart-stage { min-height: 252px !important; height: 252px !important; padding: 2px 4px 4px !important; }
    .country-chart .seasonal-chart { height: 246px !important; }
    .overview-section-heading { gap: 0 !important; padding: 0 !important; border-bottom: 0 !important; }
    .overview-section-heading > span { display: none !important; }
    .overview-chart-section { gap: 8px !important; }
    .overview-chart-card .country-chart-header, .overview-chart-card .country-chart-legend { min-height: 0 !important; }

    .chart-panel .chart-header { align-items: baseline; gap: 12px; padding: 9px 14px 3px; border-bottom: 0; }
    .chart-panel .chart-header > h2 { min-width: 0; flex: 1 1 auto; }
    .chart-panel .chart-header-meta { display: flex; flex: 0 0 auto; flex-wrap: nowrap; align-items: baseline; gap: 10px; white-space: nowrap; }
    .chart-panel .legend { display: flex; flex-wrap: nowrap; align-items: center; gap: 6px 12px; min-height: 0; overflow: hidden; padding: 0 14px 4px; border-bottom: 0; white-space: nowrap; }
    .chart-panel .legend-item { flex: 0 0 auto; }
    .chart-panel .chart-stage { min-height: 252px; padding: 2px 4px 4px; }
    .chart-panel .line-chart { height: 246px; }
  `;
  document.head.appendChild(style);
}


export const DAILY_CHART_TEMPLATES = Object.freeze({
  small: Object.freeze({
    width: 520,
    height: 300,
    margin: Object.freeze({ top: 28, right: 28, bottom: 38, left: 42 }),
  }),
  large: Object.freeze({
    width: 1200,
    height: 420,
    margin: Object.freeze({ top: 34, right: 34, bottom: 48, left: 62 }),
  }),
});

function dailyTemplateConfig(template) {
  return DAILY_CHART_TEMPLATES[template] || DAILY_CHART_TEMPLATES.small;
}

function dailyCalendarCoordinate(month, day) {
  const start = Date.UTC(2020, 0, 1);
  const date = Date.UTC(2020, Number(month) - 1, Number(day));
  return (date - start) / (Date.UTC(2021, 0, 1) - start);
}

function dailyPointValue(item) {
  const value = item?.value ?? item?.valueKt;
  return value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Number(value);
}



function dailyTimelineCoordinate(year, month, day, startYear, startMonth, endYear, endMonth) {
  const baseYear = 2000;
  const start = Date.UTC(baseYear, Number(startMonth) - 1, 1);
  const date = Date.UTC(baseYear + Number(year) - Number(startYear), Number(month) - 1, Number(day));
  const end = Date.UTC(baseYear + Number(endYear) - Number(startYear), Number(endMonth), 1);
  return (date - start) / Math.max(end - start, 1);
}

function dailyPointDate(item, dayOfMonth) {
  const date = String(item?.date || "");
  const parts = date.split("-");
  const timelineCoordinate = Number(item?.timelineCoordinate);
  const coordinate = (month, day) => dayOfMonth ? (Number(day) - 1) / 30
    : Number.isFinite(timelineCoordinate) ? timelineCoordinate : dailyCalendarCoordinate(month, day);
  if (parts.length === 3) {
    return {
      date,
      year: Number(parts[0]),
      month: Number(parts[1]),
      day: Number(parts[2]),
      coordinate: coordinate(parts[1], parts[2]),
    };
  }
  return {
    date: "",
    year: Number(item?.year),
    month: Number(item?.month),
    day: Number(item?.day),
    coordinate: coordinate(item?.month, item?.day),
  };
}

function dailyFormatValue(value, digits) {
  if (value === null || !Number.isFinite(Number(value))) return "-";
  return Number(value).toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

let dailyPlotClipSequence = 0;

function dailyLinePath(points, x, y, valueFloor, markIsolatedPoint) {
  let started = false;
  return points
    .filter((point) => Number.isFinite(point.value))
    .sort((left, right) => left.coordinate - right.coordinate)
    .map((point, index, sorted) => {
      if (point.value < valueFloor) {
        started = false;
        return "";
      }
      if (!started && !(sorted[index + 1]?.value >= valueFloor)) markIsolatedPoint?.(point);
      const command = (started ? " L " : " M ") + x(point.coordinate).toFixed(1) + " " + y(point.value).toFixed(1);
      started = true;
      return command;
    })
    .join("").trimStart();
}

function renderDailyLegend(container, groups) {
  if (!container) return;
  container.classList.remove("balance-forecast-legend");
  container.innerHTML = "";
  groups.forEach((group) => {
    const item = document.createElement("span");
    item.className = "legend-item";
    item.innerHTML = '<i class="legend-swatch" style="background:' + yearColor(group.colorYear) + '"></i><span>' + String(group.label) + "</span>";
    container.appendChild(item);
  });
}

export function renderDailySeasonalChart({
  svg,
  stage,
  tooltip,
  legend,
  series,
  template = "small",
  tooltipUnit = "",
  valueDigits = 0,
  fullYear = false,
  crossYear = false,
  axisStartYear = null,
  axisStartMonth = null,
  axisEndYear = null,
  axisEndMonth = null,
  dayOfMonth = false,
  visibleGroupCount = CHART_TEMPLATE.visibleYears,
  valueFloor = -Infinity,
  trimToValuesAbove,
  valueAxisBounds,
  valueAxisMode,
}) {
  if (!svg) return;
  const values = Array.isArray(series) ? series : [];
  const hasTimeline = values.some((item) => Number.isFinite(Number(item?.timelineCoordinate)));
  const useCrossYear = Boolean(crossYear || hasTimeline);
  const groupMap = new Map();

  values.forEach((item) => {
    const fallbackYear = Number(item?.year);
    const key = item?.groupKey ?? String(fallbackYear);
    if (!groupMap.has(key)) {
      const order = Number(item?.groupOrder);
      const groupYear = Number(item?.groupYear);
      groupMap.set(key, {
        key,
        label: item?.groupLabel ?? String(item?.year ?? ""),
        order: Number.isFinite(order) ? order : fallbackYear,
        colorYear: Number.isFinite(groupYear) ? groupYear : fallbackYear,
        items: [],
      });
    }
    groupMap.get(key).items.push(item);
  });

  const groups = [...groupMap.values()].sort((left, right) => {
    if (left.order !== right.order) return left.order - right.order;
    return String(left.key).localeCompare(String(right.key));
  });
  let visibleGroups = groups.slice(-visibleGroupCount);
  if (dayOfMonth) {
    const paletteYears = Object.keys(CHART_TEMPLATE.colors).slice(-visibleGroups.length);
    visibleGroups.forEach((group, index) => { group.colorYear = paletteYears[index]; });
  }
  const config = dailyTemplateConfig(template);
  const margin = config.margin;
  const { width, height } = config;
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const pointsByGroup = new Map();

  visibleGroups.forEach((group) => {
    pointsByGroup.set(
      group.key,
      group.items
        .map((item) => {
          const date = dailyPointDate(item, dayOfMonth);
          return { ...date, value: dailyPointValue(item) };
        })
        .filter((item) => Number.isFinite(item.coordinate)),
    );
  });

  const trimDomain = Number.isFinite(trimToValuesAbove);
  let observedPoints = [...pointsByGroup.values()].flat().filter((point) => Number.isFinite(point.value));
  const domainPoints = trimDomain ? observedPoints.filter((point) => point.value > trimToValuesAbove) : observedPoints;
  const rawMinCoordinate = domainPoints.length ? Math.min(...domainPoints.map((point) => point.coordinate)) : 0;
  const rawMaxCoordinate = domainPoints.length ? Math.max(...domainPoints.map((point) => point.coordinate)) : 1;
  if (trimDomain) {
    for (const group of visibleGroups) {
      pointsByGroup.set(group.key, pointsByGroup.get(group.key).filter((point) =>
        point.coordinate >= rawMinCoordinate && point.coordinate <= rawMaxCoordinate));
    }
    visibleGroups = visibleGroups.filter((group) => pointsByGroup.get(group.key).some((point) =>
      Number.isFinite(point.value) && point.value >= valueFloor));
    observedPoints = visibleGroups.flatMap((group) => pointsByGroup.get(group.key))
      .filter((point) => Number.isFinite(point.value) && point.value >= valueFloor);
  }
  const minimumSpan = 1 / 366;
  const useFullDomain = !trimDomain && (dayOfMonth || fullYear || useCrossYear);
  let domainMin = useFullDomain ? 0 : rawMinCoordinate;
  let domainMax = useFullDomain ? 1 : rawMaxCoordinate;
  if (trimDomain && domainMax === domainMin) {
    domainMin -= minimumSpan / 2;
    domainMax += minimumSpan / 2;
  } else if (!trimDomain && domainMax - domainMin < minimumSpan) {
    const center = (domainMin + domainMax) / 2;
    domainMin = Math.max(0, center - minimumSpan / 2);
    domainMax = Math.min(1, center + minimumSpan / 2);
    if (domainMax - domainMin < minimumSpan) {
      domainMin = 0;
      domainMax = 1;
    }
  }
  const domainSpan = Math.max(domainMax - domainMin, 1e-9);
  // A chart-only cutoff: use reported dates and retain the raw value in hover.
  const axisValues = observedPoints.filter((point) => point.value >= valueFloor).map((point) => point.value);
  const valueAxis = dailyValueAxis(axisValues, valueAxisBounds, valueAxisMode ?? (isPriceAxisUnit(tooltipUnit) ? 'data' : undefined));
  const x = (coordinate) => margin.left + Math.max(0, Math.min(1, (coordinate - domainMin) / domainSpan)) * innerWidth;
  const yValue = (value) => margin.top + innerHeight - ((value - valueAxis.min) / Math.max(valueAxis.max - valueAxis.min, 1e-9)) * innerHeight;

  renderDailyLegend(legend, visibleGroups);
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);
  svg.innerHTML = "";
  if (trimDomain && !domainPoints.length) {
    if (legend) legend.replaceChildren();
    if (tooltip) tooltip.style.display = "none";
    svg.onpointermove = svg.onpointerleave = null;
    const label = svgElement("text", { x: width / 2, y: height / 2, "text-anchor": "middle", class: "chart-axis-label" });
    label.textContent = "暂无超过 " + trimToValuesAbove + (tooltipUnit ? " " + tooltipUnit : "") + "的持仓数据";
    svg.appendChild(label);
    return;
  }

  const grid = svgElement("g", { "aria-hidden": "true" });
  appendValueGrid(grid, valueAxis, margin, width, yValue);

  const timelineMeta = values.find((item) => Number.isFinite(Number(item?.timelineAxisStartYear)));
  const latestGroup = groups[groups.length - 1];
  const latestPoint = [...(latestGroup?.items || [])].sort((left, right) => String(left.date).localeCompare(String(right.date)))[0];
  const latestParts = String(latestPoint?.date || "").split("-").map(Number);
  const latestLabelMatch = String(latestGroup?.label || "").match(/(\d{2})$/);
  const inferredStartYear = Number(latestParts[0]);
  const inferredStartMonth = Number(latestParts[1]);
  const inferredEndYear = Number(latestGroup?.colorYear);
  const inferredEndMonth = latestLabelMatch ? Number(latestLabelMatch[1]) : inferredStartMonth;
  const effectiveAxisStartYear = Number.isFinite(Number(axisStartYear)) ? Number(axisStartYear) : Number.isFinite(Number(timelineMeta?.timelineAxisStartYear)) ? Number(timelineMeta.timelineAxisStartYear) : inferredStartYear;
  const effectiveAxisStartMonth = Number.isFinite(Number(axisStartMonth)) ? Number(axisStartMonth) : Number.isFinite(Number(timelineMeta?.timelineAxisStartMonth)) ? Number(timelineMeta.timelineAxisStartMonth) : inferredStartMonth;
  const effectiveAxisEndYear = Number.isFinite(Number(axisEndYear)) ? Number(axisEndYear) : Number.isFinite(Number(timelineMeta?.timelineAxisEndYear)) ? Number(timelineMeta.timelineAxisEndYear) : inferredEndYear;
  const effectiveAxisEndMonth = Number.isFinite(Number(axisEndMonth)) ? Number(axisEndMonth) : Number.isFinite(Number(timelineMeta?.timelineAxisEndMonth)) ? Number(timelineMeta.timelineAxisEndMonth) : inferredEndMonth;
  const calendarTicks = [];
  if (dayOfMonth) {
    for (let day = 1; day <= 31; day += 1) {
      calendarTicks.push({ coordinate: (day - 1) / 30, label: String(day) });
    }
  } else if (
    useCrossYear &&
    [effectiveAxisStartYear, effectiveAxisStartMonth, effectiveAxisEndYear, effectiveAxisEndMonth].every((value) => Number.isFinite(Number(value)))
  ) {
    let year = effectiveAxisStartYear;
    let month = effectiveAxisStartMonth;
    const endYear = effectiveAxisEndYear;
    const endMonth = effectiveAxisEndMonth;
    while (year < endYear || (year === endYear && month <= endMonth)) {
      calendarTicks.push({
        year,
        month,
        coordinate: dailyTimelineCoordinate(year, month, 1, effectiveAxisStartYear, effectiveAxisStartMonth, effectiveAxisEndYear, effectiveAxisEndMonth),
        label: String(year) + "-" + String(month).padStart(2, "0"),
      });
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
  } else {
    for (let month = 1; month <= 12; month += 1) {
      calendarTicks.push({
        month,
        coordinate: dailyCalendarCoordinate(month, 1),
        label: String(month).padStart(2, "0"),
      });
    }
  }

  calendarTicks.forEach((tick, index) => {
    const monthStart = tick.coordinate;
    const monthEnd = index + 1 < calendarTicks.length ? calendarTicks[index + 1].coordinate : domainMax;
    if ((trimDomain ? monthEnd <= domainMin : monthEnd < domainMin) || monthStart > domainMax) return;
    const tickCoordinate = Math.max(domainMin, Math.min(domainMax, monthStart));
    const xPos = x(tickCoordinate);
    grid.appendChild(svgElement("line", { x1: xPos, x2: xPos, y1: margin.top, y2: height - margin.bottom, class: "chart-vertical-line" }));
    const label = svgElement("text", { x: xPos, y: height - 15, "text-anchor": Math.abs(tickCoordinate - domainMin) < 1e-8 ? "start" : Math.abs(tickCoordinate - domainMax) < 1e-8 ? "end" : "middle", class: "chart-axis-label" });
    label.textContent = tick.label;
    grid.appendChild(label);
  });
  svg.appendChild(grid);

  const lines = svgElement("g", { "aria-hidden": "true" });
  if (valueAxis.ticks) {
    const clipId = `rubber-daily-plot-${++dailyPlotClipSequence}`;
    const defs = svgElement("defs");
    const clip = svgElement("clipPath", {id:clipId});
    clip.appendChild(svgElement("rect", {x:margin.left,y:margin.top,width:innerWidth,height:innerHeight}));
    defs.appendChild(clip);
    svg.appendChild(defs);
    lines.setAttribute("clip-path", `url(#${clipId})`);
  }
  visibleGroups.forEach((group, index) => {
    const className = index === visibleGroups.length - 1 ? "chart-series current" : index === visibleGroups.length - 2 ? "chart-series comparison" : "chart-series";
    const groupPoints = pointsByGroup.get(group.key) || [];
    const markPoint = (point) => lines.appendChild(svgElement("circle", {
      cx: x(point.coordinate), cy: yValue(point.value), r: 3.5, fill: yearColor(group.colorYear), class: className,
    }));
    if (dayOfMonth && !trimDomain) {
      const observed = groupPoints.filter(point => Number.isFinite(point.value) && point.value >= valueFloor);
      if (observed.length === 1) markPoint(observed[0]);
    }
    lines.appendChild(svgElement("path", {
      d: dailyLinePath(groupPoints, x, yValue, valueFloor, trimDomain ? markPoint : undefined),
      fill: "none",
      stroke: yearColor(group.colorYear),
      class: className,
    }));
  });
  svg.appendChild(lines);

  const initialCoordinate = observedPoints.length ? Math.min(...observedPoints.map((point) => point.coordinate)) : domainMin;
  const crosshair = svgElement("line", {
    x1: x(initialCoordinate),
    x2: x(initialCoordinate),
    y1: margin.top,
    y2: height - margin.bottom,
    class: "chart-crosshair",
  });
  svg.appendChild(crosshair);

  svg.onpointermove = (event) => {
    if (!tooltip || !stage || !observedPoints.length) return;
    const rect = svg.getBoundingClientRect();
    const chartX = ((event.clientX - rect.left) / rect.width) * width;
    const coordinate = domainMin + Math.max(0, Math.min(1, (chartX - margin.left) / innerWidth)) * domainSpan;
    const nearest = observedPoints.reduce(
      (best, point) => Math.abs(point.coordinate - coordinate) < Math.abs(best.coordinate - coordinate) ? point : best,
      observedPoints[0],
    );
    crosshair.setAttribute("x1", x(nearest.coordinate));
    crosshair.setAttribute("x2", x(nearest.coordinate));
    const rows = visibleGroups.slice().reverse().map((group) => {
      const yearPoints = pointsByGroup.get(group.key) || [];
      const groupPoint = yearPoints.reduce(
        (best, point) => !best || Math.abs(point.coordinate - nearest.coordinate) < Math.abs(best.coordinate - nearest.coordinate) ? point : best,
        null,
      );
      const sameDay = groupPoint && groupPoint.value !== null && (!trimDomain || groupPoint.value >= valueFloor)
        && Math.abs(groupPoint.coordinate - nearest.coordinate) < 0.004;
      return '<div class="tooltip-row"><span style="color:' + yearColor(group.colorYear) + '">' + String(group.label) + '</span><span class="tooltip-value">' +
        (sameDay ? dailyFormatValue(groupPoint.value, valueDigits) + (tooltipUnit ? " " + tooltipUnit : "") +
          (groupPoint.value < valueFloor ? "（未绘制）" :
            valueAxis.ticks && (groupPoint.value < valueAxis.min || groupPoint.value > valueAxis.max) ? "（超出纵轴）" : "") : "-") +
        "</span></div>";
    }).join("");
    const tooltipDate = dayOfMonth ? `${nearest.day} 日`
      : nearest.date || (String(nearest.year) + "-" + String(nearest.month).padStart(2, "0") + "-" + String(nearest.day).padStart(2, "0"));
    tooltip.innerHTML = '<div class="tooltip-title">' + tooltipDate + "</div>" + rows;
    tooltip.style.display = "block";
    positionChartTooltip(tooltip, stage, event, dayOfMonth ? 280 : 210, 118);
  };

  svg.onpointerleave = () => {
    if (tooltip) tooltip.style.display = "none";
    crosshair.setAttribute("x1", x(initialCoordinate));
    crosshair.setAttribute("x2", x(initialCoordinate));
  };
}

installChartTemplateStyles();
