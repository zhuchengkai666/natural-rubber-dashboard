import { registerEditableChart } from "./dashboard-editable-chart-runtime-v1.js?v=20261216-global-price-axis";
import { availableRankDates, availableRankContracts, rankDateAfterLoad } from "./dashboard-position-rank-dates-v1.js?v=20261130a";
import { isInteriorZero, zeroLineAttributes, zeroTickStyle } from "./value-axis-zero.js?v=20261202a";
import { priceDataAxis, priceAxisTickLabel } from "./price-value-axis.js?v=20261216-global-price-axis";

const rankApp = document.querySelector("#app");
let rankData = null;
let rankLoadPromise = null;
let rankRefreshPromise = null;
const rankCaptureParams = new URLSearchParams(window.location.search);
const rankHashQueryIndex = window.location.hash.indexOf("?");
const rankHashParams = new URLSearchParams(rankHashQueryIndex >= 0 ? window.location.hash.slice(rankHashQueryIndex + 1) : "");
const rankCaptureParam = (name, fallback = "") => rankCaptureParams.get(name) || rankHashParams.get(name) || fallback;
const rankCapturedState = rankCaptureParams.get("native-export") === "1" ? {
  productCode: rankCaptureParam("rank-product", "NR"),
  date: rankCaptureParam("rank-date"),
  contractCode: rankCaptureParam("rank-contract", "MAIN"),
  member: rankCaptureParam("rank-member"),
  aggregateExpanded: rankCaptureParam("rank-aggregate-expanded") === "1",
} : null;
let rankState = {
  productCode: rankCapturedState?.productCode || "NR",
  date: rankCapturedState?.date || "",
  contractCode: rankCapturedState?.contractCode || "MAIN",
  member: rankCapturedState?.member || "",
  memberSearch: "",
  aggregateExpanded: Boolean(rankCapturedState?.aggregateExpanded),
};

const rankStyle = document.createElement("style");
rankStyle.textContent = `
.futures-position-rank-page { display: grid; gap: 22px; }
.position-rank-toolbar {
  display: flex; flex-wrap: wrap; align-items: end; gap: 12px 16px;
  padding: 12px 14px; border: 1px solid var(--line); background: #fff;
}
.position-rank-control { display: grid; gap: 5px; min-width: 160px; }
.position-rank-member-control { min-width: 220px; }
.position-rank-control label { color: var(--muted-2); font-family: var(--font-mono); font-size: 9px; letter-spacing: .06em; }
.position-rank-member-picker { position: relative; }
.position-rank-member-picker input {
  width: 100%; height: 31px; min-width: 0; padding: 0 28px 0 9px; border: 1px solid var(--line);
  border-radius: 3px; color: var(--ink); background: #fff; font-family: var(--font-sans); font-size: 11px;
}
.position-rank-member-picker::after {
  position: absolute; top: 8px; right: 9px; color: var(--muted-2); content: "⌄"; pointer-events: none;
}
.position-rank-member-options {
  position: absolute; z-index: 20; top: calc(100% + 3px); right: 0; left: 0; max-height: 240px; overflow-y: auto;
  padding: 3px; border: 1px solid var(--line); border-radius: 3px; background: #fff; box-shadow: 0 8px 18px rgba(24, 32, 38, .10);
}
.position-rank-member-option {
  display: block; width: 100%; padding: 6px 8px; border: 0; border-radius: 2px; color: var(--ink); background: transparent;
  font-family: var(--font-sans); font-size: 11px; line-height: 16px; text-align: left; cursor: pointer;
}
.position-rank-member-option:hover, .position-rank-member-option[aria-selected="true"] { background: #f0f4f5; }
.position-rank-table-layout {
  display: grid; grid-template-columns: repeat(2, max-content); align-items: start; justify-content: start; gap: 18px;
}
.position-rank-control select {
  height: 31px; min-width: 160px; padding: 0 26px 0 9px; border: 1px solid var(--line);
  border-radius: 3px; color: var(--ink); background: #fff; font-family: var(--font-mono); font-size: 11px;
}
.position-rank-status {
  flex: 1 1 300px; min-height: 31px; padding: 7px 0 0; color: var(--muted-2);
  font-family: var(--font-sans); font-size: 11px; line-height: 17px;
}
.position-rank-status strong { color: var(--ink); font-weight: 600; }
.position-rank-status.is-error strong { color: #a33d3d; }
.position-rank-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; }
.position-rank-table-card { width: max-content; max-width: 100%; }
.position-rank-table-card .dashboard-data-table { width: max-content; min-width: 0; table-layout: auto; }
.position-rank-table th, .position-rank-table td { font-size: 11px; font-weight: 500; }
.position-rank-expand-row td { padding-top: 8px; text-align: left; }
.position-rank-expand { padding: 0; border: 0; color: var(--muted-2); background: transparent; font-family: var(--font-mono); font-size: 10px; cursor: pointer; }
.position-rank-expand:hover { color: var(--ink); text-decoration: underline; }
.position-rank-table td.member-cell { text-align: left; font-family: var(--font-sans); }
.position-rank-table td.number-cell, .position-rank-table th.number-cell { text-align: right; }
.position-rank-table td.change-cell.is-positive { color: var(--red); }
.position-rank-table td.change-cell.is-negative { color: #3f8b61; }
.position-rank-table .muted-cell { color: #707b84; }
.futures-position-rank-chart-card {
  width: min(100%, 1120px); border: 1px solid var(--line); background: #fff;
}
.position-rank-chart-header {
  display: flex; justify-content: space-between; gap: 18px; align-items: end;
  padding: 14px 16px 10px; border-bottom: 1px solid var(--line-soft);
}
.position-rank-chart-header h2 { margin: 0; color: var(--ink); font-size: 17px; font-weight: 600; letter-spacing: -.03em; }
.position-rank-chart-header p { margin: 5px 0 0; color: var(--muted-2); font-family: var(--font-mono); font-size: 9px; letter-spacing: .04em; }
.position-rank-chart-meta { color: var(--muted-2); font-family: var(--font-mono); font-size: 9px; white-space: nowrap; }
.position-rank-chart-legend { display: flex; flex-wrap: wrap; gap: 7px 15px; padding: 8px 16px 2px; color: var(--muted-2); font-family: var(--font-mono); font-size: 9px; }
.position-rank-chart-legend span { display: inline-flex; align-items: center; gap: 5px; }
.position-rank-chart-legend span[hidden] { display: none; }
.position-rank-chart-legend i { display: inline-block; width: 18px; height: 2px; }
.position-rank-chart-legend .price-swatch { height: 8px; border-top: 1px solid #a4b4ca; background: #e8eef6; }
.position-rank-chart-stage { height: 390px; min-height: 330px; padding: 5px 10px 10px; }
.position-rank-chart-stage { position: relative; }
.position-rank-chart-stage svg { display: block; width: 100%; height: 100%; overflow: visible; }
.position-rank-chart-tooltip {
  position: absolute; z-index: 2; display: none; pointer-events: none; min-width: 168px;
  padding: 9px 10px; border: 1px solid #c7cdd3; background: #fff;
  box-shadow: 0 8px 22px rgb(35 43 50 / 12%); font-family: var(--font-mono); font-size: 10px;
}
.position-rank-chart-tooltip .tooltip-title { margin-bottom: 6px; color: var(--ink); font-weight: 600; }
.position-rank-chart-tooltip .tooltip-row { display: flex; justify-content: space-between; gap: 16px; padding: 2px 0; color: var(--muted); }
.position-rank-chart-tooltip .tooltip-value { color: var(--ink); }
.position-rank-chart-stage text { fill: #7b858e; font-family: var(--font-mono); font-size: 10px; }
.position-rank-chart-stage .grid-line { stroke: #e9edef; stroke-width: 1; }
.position-rank-chart-stage .axis-line { stroke: #cdd3d7; stroke-width: 1; }
.position-rank-chart-stage .crosshair { stroke: #89939d; stroke-dasharray: 3 5; stroke-width: 1; opacity: .65; pointer-events: none; }
.position-rank-chart-stage .series-line { fill: none; stroke-width: 2; vector-effect: non-scaling-stroke; }
.position-rank-chart-stage .price-area { fill: #e8eef6; }
.position-rank-chart-stage .price-outline { fill: none; stroke: #a4b4ca; stroke-width: 1; vector-effect: non-scaling-stroke; }
.position-rank-chart-stage .price-axis-text { fill: #58708e; }
.position-rank-chart-stage .series-point { stroke: #fff; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.position-rank-chart-stage .empty-chart { fill: #7b858e; font-family: var(--font-sans); font-size: 13px; }
.position-rank-note { margin: 0; color: var(--muted-2); font-size: 11px; line-height: 18px; }
@media (max-width: 760px) {
  .position-rank-control, .position-rank-control select, .position-rank-control input { width: 100%; min-width: 0; }
  .position-rank-table-layout { grid-template-columns: minmax(0, max-content); }
  .position-rank-status { flex-basis: 100%; }
  .position-rank-chart-header { align-items: start; flex-direction: column; }
  .position-rank-chart-stage { height: 320px; }
}
`;
document.head.appendChild(rankStyle);

const rankColors = { long: "#c74949", short: "#3f8b61", net: "#365f87", price: "#58708e" };
const rankPriceLabel = (productCode) => productCode + " 主连收盘价";

function rankEscape(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function rankRoute() { return (window.location.hash.replace(/^#/, "").split("/")[0] || "overview"); }
function rankIsRoute() { return rankRoute() === "futures_position_rank"; }
function rankProducts() { return Array.isArray(rankData?.products) ? rankData.products : []; }
function rankProduct(code) { return rankProducts().find((item) => item.code === code) || rankProducts()[0] || null; }
function rankGroups(productCode, date, contractCode = "ALL") {
  const resolvedContract = rankResolvedContract(productCode, date, contractCode);
  return (rankData?.groups || []).filter((group) => group.productCode === productCode && (!date || group.date === date) && (resolvedContract === "ALL" || group.contractCode === resolvedContract));
}
function rankCoverage(productCode, date) {
  return (rankData?.coverage || []).find((item) => item.productCode === productCode && item.date === date) || null;
}
function rankFormat(value) {
  return value === null || value === undefined || !Number.isFinite(Number(value)) ? "—" : Number(value).toLocaleString("zh-CN");
}
function rankValueClass(value) { return Number(value) > 0 ? "is-positive" : Number(value) < 0 ? "is-negative" : ""; }
function rankRowValues(row) {
  return { rank: row[0], longMember: row[1] || null, long: row[2], longChange: row[3], shortMember: row[4] || null, short: row[5], shortChange: row[6] };
}
function rankGroupRows(group) { return (group?.rows || []).map(rankRowValues); }

function rankMainContract(productCode, date) {
  const targetDate = date || rankData?.latestDate;
  return rankData?.mainContracts?.[productCode]?.[targetDate] ?? null;
}

function rankResolvedContract(productCode, date, contractCode) {
  return contractCode === "MAIN" ? rankMainContract(productCode, date) : contractCode;
}

function rankContractOptions(product, date) {
  const mainContract = rankMainContract(product?.code, date);
  return [
    ...(product?.exchange === "CZCE" ? [] : [
      { value: "MAIN", label: mainContract ? "主力合约（" + mainContract + "）" : "主力合约" },
    ]),
    { value: "ALL", label: "全部已披露合约" },
    ...availableRankContracts(rankData, product?.code).map((code) => ({ value: code, label: code })),
  ];
}

function rankAvailableDates(productCode, contractCode = "ALL") {
  return availableRankDates(rankData, productCode, contractCode);
}

function rankMembers(productCode, date, contractCode = "ALL") {
  const ordered = rankAllRows(productCode, date, "", contractCode).map((row) => row.member);
  if (ordered.length && ["MAIN", "ALL"].includes(contractCode)) return ordered;
  const set = new Set(ordered);
  for (const group of rankGroups(productCode, "", contractCode === "MAIN" ? "ALL" : contractCode)) {
    for (const row of rankGroupRows(group)) {
      if (row.longMember) set.add(row.longMember);
      if (row.shortMember) set.add(row.shortMember);
    }
  }
  return [...ordered, ...[...set].filter(member => !ordered.includes(member)).sort((left, right) => left.localeCompare(right, "zh-CN"))];
}

function rankSingleRows(productCode, date, contractCode) {
  const group = rankGroups(productCode, date, contractCode)[0];
  const byRank = new Map(rankGroupRows(group).map((row) => [Number(row.rank), row]));
  return Array.from({ length: 20 }, (_, index) => {
    const row = byRank.get(index + 1) || {};
    return { rank: index + 1, longMember: row.longMember || null, long: row.long ?? null, longChange: row.longChange ?? null, shortMember: row.shortMember || null, short: row.short ?? null, shortChange: row.shortChange ?? null };
  });
}

function rankAllRows(productCode, date, memberFilter = "", contractCode = "ALL") {
  const aggregate = new Map();
  for (const group of rankGroups(productCode, date, contractCode)) {
    for (const row of rankGroupRows(group)) {
      for (const side of ["long", "short"]) {
        const member = side === "long" ? row.longMember : row.shortMember;
        if (!member || (memberFilter && member !== memberFilter)) continue;
        const item = aggregate.get(member) || { member, long: 0, longChange: 0, short: 0, shortChange: 0, longCount: 0, shortCount: 0, contracts: new Set() };
        const value = side === "long" ? row.long : row.short;
        const change = side === "long" ? row.longChange : row.shortChange;
        if (value !== null && value !== undefined && Number.isFinite(Number(value))) {
          item[side] += Number(value); item[side + "Count"] += 1;
        }
        if (change !== null && change !== undefined && Number.isFinite(Number(change))) item[side + "Change"] += Number(change);
        item.contracts.add(group.contractCode);
        aggregate.set(member, item);
      }
    }
  }
  return [...aggregate.values()].map((item) => ({
    member: item.member,
    long: item.longCount ? item.long : null,
    longChange: item.longCount ? item.longChange : null,
    short: item.shortCount ? item.short : null,
    shortChange: item.shortCount ? item.shortChange : null,
    contracts: item.contracts.size,
  })).sort((left, right) => Math.max(Number(right.long || -1), Number(right.short || -1)) - Math.max(Number(left.long || -1), Number(left.short || -1)) || left.member.localeCompare(right.member, "zh-CN"));
}

function rankStatusText(coverage, product) {
  if (!coverage) return "当前交易日暂无覆盖记录";
  const threshold = coverage.thresholdHands ?? product?.thresholdHands;
  const count = rankFormat(coverage.disclosedContractCount);
  const labels = { published: "已披露前20", not_disclosed: "未达到门槛/未披露", source_unavailable: "源站不可用", parse_error: "解析失败" };
  return '<strong>' + rankEscape(labels[coverage.status] || coverage.status) + '</strong>' +
    (threshold ? ' · 门槛 ' + rankFormat(threshold) + ' 手' : '') +
    (product?.exchange === "CZCE" ? ' · 郑商所' : product?.exchange === "DCE" ?
      ' · 大商所（' + (coverage.sourceUrl?.includes('eastmoney.com') ? '东方财富' : '新浪财经') + '）' : '') +
    ' · 披露合约 ' + count + ' 个' + (coverage.error ? ' · ' + rankEscape(coverage.error.slice(0, 180)) : "");
}

function rankTableMarkup(product, date, contractCode, memberFilter) {
  const single = contractCode !== "ALL";
  const resolvedContract = rankResolvedContract(product.code, date, contractCode);
  const title = single
    ? product.code + " " + (resolvedContract || contractCode) + (contractCode === "MAIN" ? " 主力合约" : "") + "持仓龙虎榜"
    : product.code + " 全部已披露合约席位汇总";
  if (single) {
    const rows = rankSingleRows(product.code, date, contractCode);
    return '<article class="dashboard-table-panel position-rank-table-card" data-compact-table="true"><header class="dashboard-table-heading"><div class="dashboard-table-title-group"><h2 class="dashboard-table-title">' + rankEscape(title) + '</h2></div><span class="dashboard-table-unit">单位 / 手</span></header><div class="dashboard-table-scroll"><table class="dashboard-data-table position-rank-table"><thead><tr><th>多头会员</th><th class="number-cell">多头持仓</th><th class="number-cell">增减</th><th>空头会员</th><th class="number-cell">空头持仓</th><th class="number-cell">增减</th></tr></thead><tbody>' + rows.map((row) => '<tr><td class="member-cell ' + (row.longMember ? "" : "muted-cell") + '">' + rankEscape(row.longMember || "—") + '</td><td class="number-cell ' + (row.long === null ? "muted-cell" : "") + '">' + rankFormat(row.long) + '</td><td class="number-cell change-cell ' + rankValueClass(row.longChange) + '">' + rankFormat(row.longChange) + '</td><td class="member-cell ' + (row.shortMember ? "" : "muted-cell") + '">' + rankEscape(row.shortMember || "—") + '</td><td class="number-cell ' + (row.short === null ? "muted-cell" : "") + '">' + rankFormat(row.short) + '</td><td class="number-cell change-cell ' + rankValueClass(row.shortChange) + '">' + rankFormat(row.shortChange) + '</td></tr>').join("") + '</tbody></table></div></article>';
  }
  const rows = rankAllRows(product.code, date, memberFilter);
  const rowMarkup = (row) => '<tr><td class="member-cell">' + rankEscape(row.member) + '</td><td class="number-cell ' + (row.long === null ? "muted-cell" : "") + '">' + rankFormat(row.long) + '</td><td class="number-cell change-cell ' + rankValueClass(row.longChange) + '">' + rankFormat(row.longChange) + '</td><td class="number-cell ' + (row.short === null ? "muted-cell" : "") + '">' + rankFormat(row.short) + '</td><td class="number-cell change-cell ' + rankValueClass(row.shortChange) + '">' + rankFormat(row.shortChange) + '</td><td class="number-cell">' + rankFormat(row.contracts) + '</td></tr>';
  const visibleRows = rows.slice(0, 20);
  const extraRows = rows.slice(20);
  const aggregateExpanded = Boolean(rankState.aggregateExpanded);
  const extraMarkup = extraRows.length
    ? '<tbody class="position-rank-extra-rows"' + (aggregateExpanded ? '' : ' hidden') + '>' + extraRows.map(rowMarkup).join("") + '</tbody><tfoot><tr class="position-rank-expand-row"><td colspan="6"><button type="button" class="position-rank-expand" aria-expanded="' + (aggregateExpanded ? 'true' : 'false') + '" data-collapsed-label="展开其余 ' + extraRows.length + ' 个席位">' + (aggregateExpanded ? '收起其余席位' : '展开其余 ' + extraRows.length + ' 个席位') + '</button></td></tr></tfoot>'
    : "";
  return '<article class="dashboard-table-panel position-rank-table-card" data-compact-table="true"><header class="dashboard-table-heading"><div class="dashboard-table-title-group"><h2 class="dashboard-table-title">' + rankEscape(title) + '</h2></div><span class="dashboard-table-unit">单位 / 手</span></header><div class="dashboard-table-scroll"><table class="dashboard-data-table position-rank-table"><thead><tr><th>席位</th><th class="number-cell">多头持仓</th><th class="number-cell">增减</th><th class="number-cell">空头持仓</th><th class="number-cell">增减</th><th class="number-cell">披露合约数</th></tr></thead><tbody>' + (visibleRows.length ? visibleRows.map(rowMarkup).join("") : '<tr><td colspan="6" class="muted-cell">—</td></tr>') + '</tbody>' + extraMarkup + '</table></div></article>';
}

function rankNetByGroup(group) {
  const sidesByMember = new Map();
  const minimum = { long: Infinity, short: Infinity };
  const add = (member, side, value, change) => {
    if (!member || !Number.isFinite(value) || value < 0) return;
    minimum[side] = Math.min(minimum[side], value);
    const sides = sidesByMember.get(member) || {};
    sides[side] = { value, change: Number.isFinite(change) ? change : null };
    sidesByMember.set(member, sides);
  };
  for (const row of rankGroupRows(group)) {
    add(row.longMember, "long", row.long, row.longChange);
    add(row.shortMember, "short", row.short, row.shortChange);
  }
  const members = new Map();
  for (const [member, { long, short }] of sidesByMember) {
    const longValue = long?.value ?? minimum.long / 2;
    const shortValue = short?.value ?? minimum.short / 2;
    const net = Number.isFinite(longValue) && Number.isFinite(shortValue) ? longValue - shortValue : null;
    const estimate = long && short ? null : { contract: group.contractCode, side: long ? "空头" : "多头", value: long ? shortValue : longValue };
    const netChange = long?.change != null && short?.change != null ? long.change - short.change : null;
    members.set(member, { net, estimate, netChange });
  }
  return members;
}

function rankPreviousSession(date) {
  let previous = "";
  const consider = day => { if (day && day < date && day > previous) previous = day; };
  // Use the common trading-session calendar, not the last date the selected
  // contract happened to disclose rankings. Otherwise a gap can look daily.
  for (const group of rankData?.groups || []) consider(group.date);
  for (const series of Object.values(rankData?.mainCloseByProduct || {})) {
    for (const day of Object.keys(series)) consider(day);
  }
  return previous;
}

function rankNetRows(productCode, date, contractCode) {
  const aggregate = new Map();
  const previousDate = rankPreviousSession(date);
  const previousGroups = new Map(previousDate
    ? rankGroups(productCode, previousDate).map(group => [group.contractCode, group])
    : []);
  for (const group of rankGroups(productCode, date, contractCode)) {
    const priorGroup = previousGroups.get(group.contractCode);
    const priorMembers = priorGroup ? rankNetByGroup(priorGroup) : new Map();
    for (const [member, { net, estimate, netChange }] of rankNetByGroup(group)) {
      const item = aggregate.get(member) || { member, net: 0, netChange: 0, contracts: 0, estimates: [], estimatedChanges: [], incomplete: false };
      aggregate.set(member, item);
      item.contracts += 1;
      if (net === null) {
        // Do not rank a partial sum of the currently disclosed contracts.
        item.incomplete = true;
        continue;
      }
      item.net += net;
      if (estimate) item.estimates.push(estimate);
      const prior = priorMembers.get(member);
      let change = netChange;
      if (change === null && prior?.net != null && (estimate || prior.estimate)) {
        change = net - prior.net;
        item.estimatedChanges.push({ contract: group.contractCode, date: previousDate, previous: prior.net, current: net });
      }
      item.netChange = item.netChange !== null && change !== null ? item.netChange + change : null;
    }
  }
  const eligible = [...aggregate.values()].filter(item => !item.incomplete);
  const ranked = direction => eligible
    .filter(item => item.net * direction > 0)
    .map(({ member, net, netChange, contracts, estimates, estimatedChanges }) => ({
      member, net: net * direction, netChange: netChange === null ? null : netChange * direction, contracts, estimates, estimatedChanges,
    }))
    .sort((left, right) => right.net - left.net || left.member.localeCompare(right.member, "zh-CN"));
  return { long: ranked(1), short: ranked(-1) };
}

function rankNetCell(row, showContracts) {
  const member = row?.member || "—";
  const valueClass = row ? "" : " muted-cell";
  const count = showContracts ? '<td class="number-cell' + valueClass + '">' + rankFormat(row?.contracts) + '</td>' : "";
  const details = row?.estimates.map(({ contract, side, value }) => contract + ' ' + side + '估算 ' + rankFormat(value) + ' 手').join('；');
  const displayedNet = details ? Math.round(row.net) : row?.net;
  const estimate = details ? ' <span class="rank-net-estimate" title="' + rankEscape('取整前净持仓：' + rankFormat(row.net) + ' 手；' + details) + '">（估）</span>' : '';
  const changeDetails = row?.netChange != null && row.estimatedChanges.length
    ? '按同合约净持仓（多减空）估算：' + row.estimatedChanges.map(({ contract, date, previous, current }) =>
      contract + ' ' + date + '：' + rankFormat(previous) + ' → 当日 ' + rankFormat(current) + ' 手').join('；') : '';
  const changeTitle = changeDetails ? ' title="' + rankEscape(changeDetails) + '"' : '';
  return '<td class="member-cell' + valueClass + '">' + rankEscape(member) + '</td><td class="number-cell' + valueClass + '">' + rankFormat(displayedNet) + estimate + '</td><td class="number-cell change-cell' + valueClass + ' ' + rankValueClass(row?.netChange) + '"' + changeTitle + '>' + rankFormat(row?.netChange) + '</td>' + count;
}

function rankNetTableMarkup(product, date, contractCode) {
  const showContracts = contractCode === "ALL";
  const scopeLabel = contractCode === "MAIN"
    ? "主力合约（" + (rankResolvedContract(product.code, date, contractCode) || "暂无") + "）"
    : contractCode === "ALL" ? "全部已披露合约" : contractCode;
  const rows = rankNetRows(product.code, date, contractCode);
  const rowCount = Math.min(20, Math.max(rows.long.length, rows.short.length));
  const columnCount = showContracts ? 8 : 6;
  const body = rowCount ? Array.from({ length: rowCount }, (_, index) => '<tr>' + rankNetCell(rows.long[index], showContracts) + rankNetCell(rows.short[index], showContracts) + '</tr>').join("") : '<tr><td colspan="' + columnCount + '" class="muted-cell">—</td></tr>';
  const header = showContracts
    ? '<tr><th>净多头席位</th><th class="number-cell">净多头持仓</th><th class="number-cell">增减</th><th class="number-cell">披露合约数</th><th>净空头席位</th><th class="number-cell">净空头持仓</th><th class="number-cell">增减</th><th class="number-cell">披露合约数</th></tr>'
    : '<tr><th>净多头席位</th><th class="number-cell">净多头持仓</th><th class="number-cell">增减</th><th>净空头席位</th><th class="number-cell">净空头持仓</th><th class="number-cell">增减</th></tr>';
  return '<article class="dashboard-table-panel position-rank-table-card position-rank-net-table-card" data-compact-table="true"><header class="dashboard-table-heading"><div class="dashboard-table-title-group"><h2 class="dashboard-table-title">' + rankEscape(product.code + " " + scopeLabel + "净持仓龙虎榜") + '</h2></div><span class="dashboard-table-unit">单位 / 手</span></header><div class="dashboard-table-scroll"><table class="dashboard-data-table position-rank-table position-rank-net-table"><thead>' + header + '</thead><tbody>' + body + '</tbody></table></div></article>';
}

const cjRankMemberGroups = [
  { id: "group-institution", label: "机构", members: ["国泰君安", "东证期货", "大地期货", "一德期货", "国投期货", "中辉期货"] },
  { id: "group-retail", label: "散户", members: ["徽商期货", "方正中期", "东方财富", "瑞达期货", "宏源期货"] },
];
const allRankMembers = { id: "group-all", label: "全部席位" };

function rankMemberGroups(productCode) {
  return productCode === "CJ" ? [allRankMembers, ...cjRankMemberGroups] : [allRankMembers];
}

function rankMemberGroup(productCode, id) {
  return rankMemberGroups(productCode).find(group => group.id === id);
}

function rankHistory(productCode, contractCode, member) {
  const members = new Set(rankMemberGroup(productCode, member)?.members ?? [member]);
  const included = name => Boolean(name) && (member === allRankMembers.id || members.has(name));
  const dates = rankAvailableDates(productCode, contractCode).reverse();
  const priceSeries = rankData?.mainCloseByProduct?.[productCode] ?? (productCode === "NR" ? rankData?.nrMainClose : null);
  return dates.map((date) => {
    let long = null; let short = null;
    for (const group of rankGroups(productCode, date, contractCode)) {
      for (const row of rankGroupRows(group)) {
        if (included(row.longMember) && row.long != null && Number.isFinite(Number(row.long))) long = (long ?? 0) + Number(row.long);
        if (included(row.shortMember) && row.short != null && Number.isFinite(Number(row.short))) short = (short ?? 0) + Number(row.short);
      }
    }
    return { date, long, short, net: long !== null && short !== null ? long - short : null,
      price: priceSeries?.[date] ?? null };
  });
}

function rankSvgMarkers(points, key, x, y) {
  return points.map((point, index) => {
    const value = point[key];
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "";
    const previous = points[index - 1]?.[key];
    const next = points[index + 1]?.[key];
    const hasPrevious = previous !== null && previous !== undefined && Number.isFinite(Number(previous));
    const hasNext = next !== null && next !== undefined && Number.isFinite(Number(next));
    if (hasPrevious || hasNext) return "";
    return '<circle class="series-point" cx="' + x(index).toFixed(1) + '" cy="' + y(Number(value)).toFixed(1) + '" r="4" fill="' + rankColors[key] + '"></circle>';
  }).join("");
}

function rankSvgPath(points, key, x, y, baseline = null) {
  let path = "";
  let start = -1;
  const closeArea = (last) => {
    if (start >= 0 && baseline !== null) {
      path += "L" + x(last).toFixed(1) + "," + baseline + " L" + x(start).toFixed(1) + "," + baseline + " Z ";
    }
    start = -1;
  };
  for (let index = 0; index < points.length; index += 1) {
    const value = points[index][key];
    if (value === null || value === undefined || !Number.isFinite(Number(value))) { closeArea(index - 1); continue; }
    path += (start < 0 ? "M" : "L") + x(index).toFixed(1) + "," + y(Number(value)).toFixed(1) + " ";
    if (start < 0) start = index;
  }
  closeArea(points.length - 1);
  return path.trim();
}

function rankPriceAxis(values, top, innerHeight) {
  const axis = priceDataAxis(values);
  return {
    ...axis,
    y: (value) => top + (axis.max - value) * innerHeight / (axis.max - axis.min),
    ticks: axis.ticks.slice().reverse(),
  };
}

function rankChartMarkup(product, contractCode, member) {
  const scopeLabel = contractCode === "MAIN" ? "主力合约" : contractCode === "ALL" ? "全部已披露合约" : contractCode;
  const memberGroup = rankMemberGroup(product.code, member);
  const title = member ? product.code + " · " + (memberGroup?.label ?? member) + " · " + scopeLabel : "选择席位查看持仓历史";
  const description = memberGroup === allRankMembers
    ? "合计所选合约范围内全部已披露席位，不代表全市场；未披露不补零。"
    : memberGroup
    ? "指定席位已披露持仓合计：" + memberGroup.members.join("、") + "。分组不代表客户身份；未披露不补零。"
    : "历史折线 / 缺失值不插值、不补零";
  const priceLegend = '<span class="position-rank-price-legend" title="按前一交易日盘后量仓确定主力，使用当日真实收盘价。持仓选择具体合约时，价格仍按该品种主力显示。" hidden><i class="price-swatch"></i>' + rankEscape(rankPriceLabel(product.code)) + '（右轴）</span>';
  return '<article class="futures-position-rank-chart-card" data-series-id="futures:position-rank:' + rankEscape(product.code) + ':' + rankEscape(contractCode) + ':' + rankEscape(member || "none") + '" data-chart-type="timeline-multiline" data-chart-size="full"><header class="position-rank-chart-header"><div><h2>' + rankEscape(title) + '</h2><p>' + rankEscape(description) + '</p></div><span class="position-rank-chart-meta">单位 / 手</span></header><div class="position-rank-chart-legend"><span><i style="background:' + rankColors.long + '"></i>多头持仓</span><span><i style="background:' + rankColors.short + '"></i>空头持仓</span><span><i style="background:' + rankColors.net + '"></i>披露净持仓（多减空）</span>' + priceLegend + '</div><div class="position-rank-chart-stage" data-rank-chart="true"><div class="position-rank-chart-tooltip" role="status" aria-live="polite"></div></div></article>';
}

function rankPositionTooltip(tooltip, stage, event, fallbackWidth = 190, fallbackHeight = 112) {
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

function rankRenderSvg(stage, points, productCode) {
  const latest = points.findLast(p => [p.long,p.short,p.net].some(Number.isFinite));
  const card = stage.closest('.futures-position-rank-chart-card');
  const prices = points.map((point) => point.price).filter(Number.isFinite);
  const hasPrice = prices.length > 0;
  if (card) {
    card.dataset.seriesLatestDate = latest?.date || '';
    card.dataset.seriesLatestValue = [latest?.net,latest?.long,latest?.short].find(Number.isFinite) ?? '';
    card.querySelector(".position-rank-price-legend").hidden = !hasPrice;
    card.querySelector(".position-rank-chart-meta").textContent = hasPrice ? "左轴 / 手　右轴 / 元/吨" : "单位 / 手";
  }
  const width = 980; const height = 350; const left = 58; const right = hasPrice ? 65 : 20; const top = 20; const bottom = 42;
  const values = points.flatMap((point) => [point.long, point.short, point.net]).filter((value) => value !== null && Number.isFinite(Number(value))).map(Number);
  const innerWidth = width - left - right; const innerHeight = height - top - bottom;
  const x = (index) => left + (points.length <= 1 ? innerWidth / 2 : index * innerWidth / (points.length - 1));
  const min = values.length ? Math.min(0, ...values) : 0; const max = values.length ? Math.max(1, ...values) : 1; const span = Math.max(max - min, 1);
  const y = (value) => top + (max - value) * innerHeight / span;
  const ticks = Array.from({ length: 5 }, (_, index) => max - span * index / 4);
  const labels = points.length ? [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])] : [];
  const tooltip = stage.querySelector(".position-rank-chart-tooltip");
  const plotRight = width - right;
  const plotBottom = height - bottom;
  const priceAxis = hasPrice ? rankPriceAxis(prices, top, innerHeight) : null;
  const priceMarkup = priceAxis ? '<path class="price-area" d="' + rankSvgPath(points, "price", x, priceAxis.y, plotBottom) +
    '"></path><path class="price-outline" d="' + rankSvgPath(points, "price", x, priceAxis.y) + '"></path>' +
    rankSvgMarkers(points, "price", x, priceAxis.y) : "";
  const rightAxis = priceAxis ? '<g class="position-rank-price-axis"><line class="axis-line" x1="' + plotRight + '" x2="' + plotRight +
    '" y1="' + top + '" y2="' + plotBottom + '"></line>' + priceAxis.ticks.map((tick) => {
      const tickY = priceAxis.y(tick).toFixed(1);
      return '<line class="axis-line" x1="' + plotRight + '" x2="' + (plotRight + 4) + '" y1="' + tickY + '" y2="' + tickY +
        '"></line><text class="price-axis-text" x="' + (plotRight + 8) + '" y="' + (Number(tickY) + 3) + '">' + priceAxisTickLabel(tick, priceAxis, true) + '</text>';
    }).join("") + '</g>' : "";
  const grid = ticks.map((tick) => '<line class="grid-line" x1="' + left + '" x2="' + plotRight + '" y1="' + y(tick).toFixed(1) +
    '" y2="' + y(tick).toFixed(1) + '"></line><text x="' + (left - 8) + '" y="' + (y(tick) + 3).toFixed(1) +
    '" text-anchor="end">' + rankFormat(Math.round(tick)) + '</text>').join("");
  const axis = '<line class="axis-line" x1="' + left + '" x2="' + plotRight + '" y1="' + plotBottom + '" y2="' + plotBottom + '"></line>';
  const dateLabels = labels.map((index) => '<text x="' + x(index).toFixed(1) + '" y="' + (height - 14) +
    '" text-anchor="middle">' + rankEscape(points[index].date) + '</text>').join("");
  const holdings = values.length ? ["long", "short", "net"].map((key) => '<path class="series-line" stroke="' + rankColors[key] +
    '" d="' + rankSvgPath(points, key, x, y) + '"></path>').join("") + rankSvgMarkers(points, "long", x, y) +
    rankSvgMarkers(points, "short", x, y) + rankSvgMarkers(points, "net", x, y) :
    '<text class="empty-chart" x="' + (width / 2) + '" y="' + (height / 2) + '" text-anchor="middle">请选择有披露记录的席位</text>';
  const chartMarkup = '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="席位多空持仓历史折线图' +
    (hasPrice ? '和 ' + rankEscape(rankPriceLabel(productCode)) : '') + '">' + priceMarkup + grid + axis + dateLabels + rightAxis + holdings + '</svg>';
  stage.innerHTML = chartMarkup;
  if (tooltip) stage.appendChild(tooltip);
  const svg = stage.querySelector("svg");
  if (!svg || (!values.length && !hasPrice)) {
    if (tooltip) tooltip.style.display = "none";
    return;
  }
  const emphasized = [];
  for (const [side, low, high, scale, axisTicks] of [['left',min,max,y,ticks],
    ...(priceAxis ? [['right',priceAxis.min,priceAxis.max,priceAxis.y,priceAxis.ticks]] : [])]) {
    if (!isInteriorZero(low,high)) continue;
    const yy = scale(0);
    const tickIndex = axisTicks.findIndex(tick=>Math.abs(scale(tick)-yy)<0.01);
    const oldLine = [...svg.querySelectorAll('.grid-line')].find(line=>Math.abs(Number(line.getAttribute('y1'))-yy)<0.06);
    const tickLabel = side==='left' ? oldLine?.nextElementSibling : svg.querySelectorAll('.price-axis-text')[tickIndex];
    if (tickIndex >= 0) tickLabel?.setAttribute('style',zeroTickStyle);
    if (emphasized.some(pos=>Math.abs(pos-yy)<0.01)) continue;
    emphasized.push(yy);
    const line = oldLine || document.createElementNS('http://www.w3.org/2000/svg','line');
    for (const [key,value] of Object.entries({x1:left,x2:plotRight,y1:yy,y2:yy,...zeroLineAttributes(side)})) line.setAttribute(key,value);
    if (!oldLine) svg.insertBefore(line,svg.querySelector('.series-line'));
  }
  const crosshair = document.createElementNS("http://www.w3.org/2000/svg", "line");
  crosshair.setAttribute("class", "crosshair");
  crosshair.setAttribute("x1", x(0));
  crosshair.setAttribute("x2", x(0));
  crosshair.setAttribute("y1", top);
  crosshair.setAttribute("y2", plotBottom);
  svg.appendChild(crosshair);
  svg.onpointermove = (event) => {
    const transform = svg.getScreenCTM();
    if (!transform) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    if (at.x < left || at.x > plotRight || at.y < top || at.y > plotBottom) {
      tooltip.style.display = "none";
      return;
    }
    const nearestIndex = points.length <= 1 ? 0 : Math.round((at.x - left) / innerWidth * (points.length - 1));
    const point = points[Math.max(0, Math.min(points.length - 1, nearestIndex))];
    const priceContract = rankData?.mainContracts?.[productCode]?.[point.date];
    crosshair.setAttribute("x1", x(nearestIndex));
    crosshair.setAttribute("x2", x(nearestIndex));
    tooltip.innerHTML = '<div class="tooltip-title">' + rankEscape(point.date || "日期未知") + '</div>' +
      '<div class="tooltip-row"><span style="color:' + rankColors.long + '">多头持仓</span><span class="tooltip-value">' + rankEscape(rankFormat(point.long)) + ' 手</span></div>' +
      '<div class="tooltip-row"><span style="color:' + rankColors.short + '">空头持仓</span><span class="tooltip-value">' + rankEscape(rankFormat(point.short)) + ' 手</span></div>' +
      '<div class="tooltip-row"><span style="color:' + rankColors.net + '">披露净持仓</span><span class="tooltip-value">' + rankEscape(rankFormat(point.net)) + ' 手</span></div>' +
      (hasPrice ? '<div class="tooltip-row"><span style="color:' + rankColors.price + '">' + rankEscape(rankPriceLabel(productCode) +
        (priceContract ? '（' + priceContract + '）' : '')) +
        '</span><span class="tooltip-value">' + rankFormat(point.price) + (Number.isFinite(point.price) ? ' 元/吨' : '') + '</span></div>' : '');
    tooltip.style.display = "block";
    rankPositionTooltip(tooltip, stage, event);
  };
  svg.onpointerleave = () => {
    tooltip.style.display = "none";
    crosshair.setAttribute("x1", x(0));
    crosshair.setAttribute("x2", x(0));
  };
}

function rankSelectMarkup(id, label, options, value) {
  return '<div class="position-rank-control"><label for="' + id + '">' + label + '</label><select id="' + id + '"' + (options.length ? '' : ' disabled') + '>' + (options.length ? options.map((item) => '<option value="' + rankEscape(item.value) + '"' + (item.value === value ? " selected" : "") + '>' + rankEscape(item.label) + '</option>').join("") : '<option value="">暂无数据</option>') + '</select></div>';
}

function rankMemberMarkup(members, value, search, productCode) {
  const groups = rankMemberGroups(productCode);
  const options = [...groups, ...members.map(name => ({ id: name, label: name }))]
    .map(({ id, label }) => '<button type="button" class="position-rank-member-option" role="option" aria-selected="' + (id === value ? "true" : "false") + '" data-member="' + rankEscape(id) + '">' + rankEscape(label) + '</button>').join("");
  const selected = rankMemberGroup(productCode, value)?.label ?? value;
  return '<div class="position-rank-control position-rank-member-control"><label for="position-rank-member-search">席位（历史图）</label><div class="position-rank-member-picker"><input id="position-rank-member-search" type="search" value="' + rankEscape(search || selected) + '" placeholder="搜索或选择席位" autocomplete="off" role="combobox" aria-autocomplete="list" aria-controls="position-rank-member-options" aria-expanded="false" aria-label="搜索或选择席位"><div id="position-rank-member-options" class="position-rank-member-options" role="listbox" hidden>' + options + '</div></div></div>';
}

function rankPageMarkup() {
  const product = rankProduct(rankState.productCode);
  const defaultContract = product?.exchange === "CZCE" || product?.code === "LH" ? "ALL" : "MAIN";
  if (!rankContractOptions(product, rankState.date).some((item) => item.value === rankState.contractCode)) {
    rankState.contractCode = defaultContract;
  }
  const dates = rankAvailableDates(product?.code, rankState.contractCode);
  if (!dates.includes(rankState.date)) rankState.date = dates[0] || "";
  const contracts = rankContractOptions(product, rankState.date);
  const members = rankMembers(product?.code, rankState.date, rankState.contractCode);
  if (!members.includes(rankState.member) && !rankMemberGroup(product?.code, rankState.member)) {
    rankState.member = members[0] || "";
    rankState.memberSearch = "";
  }
  const dateOptions = dates.map((item) => ({ value: item, label: item }));
  const productOptions = rankProducts().map((item) => ({ value: item.code, label: item.code + " · " + item.name }));
  const coverage = rankCoverage(product?.code, rankState.date);
  const note = '口径：交易所只披露特定合约的前20名；主力按前一交易日盘后确定。净持仓榜按同日同合约计算多头减空头。仅披露一侧时，另一侧用缺失侧榜单最低披露持仓的一半估算；净持仓按整手显示并标「估」，排序及增减使用取整前数值。无法估算则不纳入排名。净增减优先用双边实报；涉及估算时可与前一交易日同合约的净持仓对比，悬停可查看依据，不可比则留空。全部已披露合约先逐合约计算，再按席位加总。原多空榜和席位'
    + (product?.code === "CJ" ? '（含席位组）' : '') + '历史图仍用披露值，不含估算；以上均不代表席位全市场真实持仓。'
    + (["C","LH"].includes(product?.code) ? ` ${product.name}榜单来自新浪财经，缺失榜单使用东方财富可查合约补录；仍不可得的日期不展示。` : '');
  return '<section class="futures-position-rank-page" data-ready="false"><div class="position-rank-toolbar">' + rankSelectMarkup("position-rank-product", "品种", productOptions, product?.code || "") + rankSelectMarkup("position-rank-date", "交易日", dateOptions, rankState.date) + rankSelectMarkup("position-rank-contract", "合约范围", contracts, rankState.contractCode) + rankMemberMarkup(members, rankState.member, rankState.memberSearch, product?.code) + '<p class="position-rank-status' + (coverage?.status === "source_unavailable" || coverage?.status === "parse_error" ? " is-error" : "") + '">' + rankStatusText(coverage, product) + '</p></div><div class="position-rank-layout"><div class="position-rank-table-mount"><div class="position-rank-table-layout">' + (product && rankState.date ? rankTableMarkup(product, rankState.date, rankState.contractCode, "") + rankNetTableMarkup(product, rankState.date, rankState.contractCode) : '<p class="position-rank-note">暂无持仓龙虎榜数据。</p>') + '</div></div>' + rankChartMarkup(product || { code: "", name: "" }, rankState.contractCode, rankState.member) + '</div><p class="position-rank-note">' + rankEscape(note) + '</p></section>';
}

function rankSyncShellMeta() {
  if (!rankIsRoute()) return;
  const latest = rankAvailableDates(rankState.productCode)[0] || "—";
  const meta = document.querySelector(".topbar-meta strong");
  if (meta) meta.textContent = latest;
  const label = document.querySelector(".topbar-meta span:not(.update-dot)");
  if (label) label.textContent = "最新交易日";
}

window.positionRankUiSelection = () => ({
  productCode: rankState.productCode,
  date: rankState.date,
  contractCode: rankState.contractCode,
  member: rankState.member,
  aggregateExpanded: Boolean(rankState.aggregateExpanded),
});

function rankRenderChart(host) {
  const product = rankProduct(rankState.productCode);
  const card = host.querySelector(".futures-position-rank-chart-card");
  const stage = host.querySelector("[data-rank-chart]");
  if (card) registerEditableChart(card, {
    chartId: card.dataset.seriesId,
    chartType: "timeline-multiline",
    sourceLabel: `${rankState.productCode}/${rankState.contractCode}/${rankState.member || "none"}`,
    title: card.querySelector("h2")?.textContent,
    unit: "手",
    size: "full",
    metrics: [
      { alias: "A", id: "long", label: "多头持仓" },
      { alias: "B", id: "short", label: "空头持仓" },
      { alias: "C", id: "net", label: "披露净持仓（多减空）" },
    ],
    parameters: { frequency: "daily", renderer: "position-rank", member: rankState.member || "" },
  });
  if (!product || !stage || !rankState.member) { if (stage) rankRenderSvg(stage, [], ""); return; }
  rankRenderSvg(stage, rankHistory(product.code, rankState.contractCode, rankState.member), product.code);
}

function rankApplyMemberSearch(host, open = false) {
  const input = host.querySelector("#position-rank-member-search");
  const list = host.querySelector("#position-rank-member-options");
  if (!input || !list) return;
  const query = String(rankState.memberSearch || "").trim().toLocaleLowerCase();
  [...list.querySelectorAll(".position-rank-member-option")].forEach((option) => {
    option.hidden = Boolean(query && !option.textContent.toLocaleLowerCase().includes(query));
  });
  list.hidden = !open;
  input.setAttribute("aria-expanded", open ? "true" : "false");
}

function rankBind(host) {
  const bind = (id, handler) => host.querySelector("#" + id)?.addEventListener("change", (event) => { handler(event.target.value); rankRenderPage(); });
  bind("position-rank-product", (value) => { rankState.productCode = value; if (value === "LH") rankState.contractCode = "ALL"; });
  bind("position-rank-date", (value) => { rankState.date = value; });
  bind("position-rank-contract", (value) => { rankState.contractCode = value; });

  const input = host.querySelector("#position-rank-member-search");
  input?.addEventListener("focus", () => rankApplyMemberSearch(host, true));
  input?.addEventListener("input", (event) => {
    rankState.memberSearch = event.target.value;
    rankApplyMemberSearch(host, true);
  });
  input?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      const first = [...host.querySelectorAll(".position-rank-member-option")].find((option) => !option.hidden);
      if (first) {
        rankState.member = first.dataset.member || "";
        rankState.memberSearch = "";
        rankRenderPage();
      }
    } else if (event.key === "Escape") {
      rankApplyMemberSearch(host, false);
    }
  });
  input?.addEventListener("blur", () => setTimeout(() => rankApplyMemberSearch(host, false), 150));
  host.querySelectorAll(".position-rank-member-option").forEach((option) => {
    option.addEventListener("mousedown", (event) => event.preventDefault());
    option.addEventListener("click", () => {
      rankState.member = option.dataset.member || "";
      rankState.memberSearch = "";
      rankRenderPage();
    });
  });
  host.querySelectorAll(".position-rank-expand").forEach((button) => {
    button.addEventListener("click", () => {
      const extraRows = host.querySelector(".position-rank-extra-rows");
      if (!extraRows) return;
      const expanded = extraRows.hidden;
      extraRows.hidden = !expanded;
      rankState.aggregateExpanded = expanded;
      button.setAttribute("aria-expanded", expanded ? "true" : "false");
      button.textContent = expanded ? "收起其余席位" : button.dataset.collapsedLabel;
    });
  });
  rankApplyMemberSearch(host, false);
}

function rankRenderPage() {
  if (!rankIsRoute() || !rankData || !rankApp) return;
  const host = rankApp.querySelector(".futures-position-rank-page-host");
  if (!host) return;
  host.innerHTML = rankPageMarkup();
  rankBind(host);
  rankRenderChart(host);
  host.dataset.rendered = "true";
  const page = host.querySelector(".futures-position-rank-page");
  if (page) page.dataset.ready = "true";
  rankSyncShellMeta();
}

async function loadRankData({ followLatest = false } = {}) {
  if (!rankLoadPromise) {
  rankLoadPromise = fetch("./data/futures-rubber-position-rank-data.json?v=20260921b", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("futures-rubber-position-rank-data.json HTTP " + response.status)))
      .then((data) => { rankData = data; rankState.date = rankDateAfterLoad(data, rankState.productCode, rankState.date, followLatest, rankState.contractCode); window.positionRankUiData = data; rankRenderPage(); window.dispatchEvent(new Event("position-rank-data-ready")); return data; });
  }
  return rankLoadPromise;
}




loadRankData().catch((error) => {
  const host = rankApp?.querySelector(".futures-position-rank-page-host");
  if (host) host.innerHTML = '<div class="data-error"><p class="eyebrow">POSITION RANK DATA LOAD ERROR</p><h2>持仓龙虎榜数据暂不可用</h2><code>' + rankEscape(error.message) + '</code></div>';
  console.error(error);
});

window.addEventListener("hashchange", () => { if (rankIsRoute()) { rankState = { ...rankState }; rankRenderPage(); } });
window.addEventListener("position-rank-data-ready", rankRenderPage);
new MutationObserver(() => {
  if (!rankIsRoute()) return;
  const host = rankApp?.querySelector(".futures-position-rank-page-host");
  if (host && host.dataset.rendered !== "true") rankRenderPage();
}).observe(rankApp || document.body, { childList: true, subtree: true });
