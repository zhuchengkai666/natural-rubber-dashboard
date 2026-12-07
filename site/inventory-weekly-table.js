const rows = [
  ['mixed', '混合胶库存'],
  ['qingdao_bonded', '青岛保税库存'],
  ['nr_delivery_total', 'NR交割库总库存'],
  ['nr_futures', 'NR期货库存'],
  ['yunnan_dark', '云南库存'],
  ['vietnam_10', '越南10号'],
  ['old_scrwf', '老全乳库存'],
  ['ru_exchange', 'RU上期所库存'],
  ['vietnam_3l', '越南3L'],
  ['state_reserve_social', '国储胶社会库存'],
  ['dark', '深色库存'],
  ['light', '浅色库存'],
  ['total', '总库存'],
];
const indexCache = new WeakMap();
const display = new Intl.NumberFormat('zh-CN', {minimumFractionDigits:2,maximumFractionDigits:2});
const empty = '<td class="is-empty">—</td>';

function byReportDate(points) {
  if (!points?.length) return new Map();
  if (indexCache.has(points)) return indexCache.get(points);
  const index = new Map();
  for (const {date,value} of points) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(value)) index.set(date,value);
  }
  indexCache.set(points,index);
  return index;
}

function changeCell(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return empty;
  const delta = Number((current-previous).toFixed(2)) || 0;
  const tone = delta>0 ? ' class="is-positive"' : delta<0 ? ' class="is-negative"' : '';
  return `<td${tone}>${delta>0?'+':''}${display.format(delta)}</td>`;
}

export function renderInventoryWeeklyTable(resultFor) {
  // Align all rows to the warehouse's latest reported totals, not to a daily
  // warrant date or to each gauge's independently latest observation.
  const total = resultFor('inventory:total');
  const dates = [...byReportDate(total?.points).keys()].sort().slice(-3).reverse();
  const columns = Array.from({length:3}, (_,i)=>dates[i]);
  const heading = columns.map(date=>`<th scope="col">${date?`<time datetime="${date}">${date}</time>`:'—'}</th>`).join('');
  const body = rows.map(([id,label])=>{
    const result = id==='total' ? total : resultFor('inventory:'+id);
    const index = byReportDate(result?.points);
    const values = columns.map(date=>index.get(date));
    const stale = ['updating','failed','blocked'].includes(result?.cache?.state);
    const note = stale ? ' title="图表正在更新或使用缓存数据"' : '';
    const valueCells = values.map(value=>Number.isFinite(value)?`<td${note}>${display.format(value===0?0:value)}</td>`:empty).join('');
    const [current,previous,base] = values;
    return `<tr data-inventory-metric="${id}"${['dark','light','total'].includes(id)?' class="is-emphasis"':''}>
      <td>${label}</td>${valueCells}${changeCell(current,previous)}${changeCell(previous,base)}</tr>`;
  }).join('');
  return `<article class="dashboard-table-panel inventory-weekly-table" data-compact-table data-table-id="inventory-weekly">
    <header class="dashboard-table-heading"><div class="dashboard-table-title-group">
      <h2 class="dashboard-table-title">周度库存</h2></div><span class="dashboard-table-unit">单位 / 万吨</span></header>
    <div class="dashboard-table-scroll"><table class="dashboard-data-table" aria-label="周度库存">
      <thead><tr><th scope="col">项目</th>${heading}<th scope="col">本周变化</th><th scope="col">上周变化</th></tr></thead>
      <tbody>${body}</tbody></table></div>
  </article>`;
}
