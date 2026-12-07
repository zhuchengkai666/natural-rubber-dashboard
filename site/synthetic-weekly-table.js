const prefix = 'synthetic-summary:';
const products = [['butadiene','丁二烯'],['br','顺丁'],['sbr','丁苯'],['sbs','SBS'],['abs','ABS']];
const productRows = (key,label,items = products) => items.map(([product,name])=>
  ['synthetic-' + product + ':' + key,name + label]);
const sections = [
  ['价格与基差', false, ['synthetic-butadiene:price','synthetic-br:price','synthetic-sbr:price',
    'overview:br-main-close','overview:butadiene-basis','overview:shandong-private-basis','overview:sbr-basis'].map(key=>[key])],
  ['开工率', true, productRows('utilization','开工率')],
  ['生产毛利', false, [['synthetic-butadiene:odh-margin'],['synthetic-butadiene:mto-margin'],
    ['synthetic-butadiene:naphtha-ethylene-margin'], ...productRows('margin','生产毛利',products.slice(1))]],
  ['库存', true, productRows('inventory','库存')],
];

const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const percent = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:1,maximumFractionDigits:1});
const dayMs = 86400000;
const weekMs = 7 * dayMs;
const monday = time => time - ((new Date(time).getUTCDay() + 6) % 7) * dayMs;
const shanghaiCalendar = new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',
});
const indexes = {daily:new WeakMap(),weekly:new WeakMap()};

function indexPoints(points, weekly) {
  if (!points?.length) return new Map();
  const cache = indexes[weekly?'weekly':'daily'];
  if (cache.has(points)) return cache.get(points);
  const index = new Map();
  for (const point of points) {
    if (!Number.isFinite(point?.value) || !/^\d{4}-\d{2}-\d{2}$/.test(point.date)) continue;
    const time = Date.parse(point.date);
    if (!Number.isFinite(time)) continue;
    const slot = weekly ? monday(time) : time;
    const prior = index.get(slot);
    if (!prior || point.date > prior.date) index.set(slot,point);
  }
  cache.set(points,index);
  return index;
}

function pointAt(row,time) {
  return row.index.get(row.weekly ? monday(time) : time);
}

export function findWeeklyComparison(rows, asOf = shanghaiCalendar.format(new Date())) {
  const indexed = rows.map(row=>({...row,index:indexPoints(row.points,row.weekly)}));
  const today = Date.parse(asOf);
  const start = monday(today);
  const daily = indexed.filter(row=>!row.weekly);
  let latest = today;
  while (latest>=start && !daily.some(row=>row.index.has(latest))) {
    latest -= dayMs;
  }
  // Even with no daily reports, keep this week's slot for the weekly rows.
  const hasDaily = latest>=start;
  if (!hasDaily) latest = today;
  const iso = time => new Date(time).toISOString().slice(0,10);
  const comparisons = indexed.map(row=>{
    const current = pointAt(row,latest);
    const previous = pointAt(row,latest-weekMs);
    const delta = current && previous ? current.value - previous.value : null;
    // A nonpositive base does not give a meaningful directional percentage.
    return {current,previous,delta,rate:delta!==null && previous.value>0?delta/previous.value*100:null};
  });
  return {currentDate:iso(latest),previousDate:iso(latest-weekMs),hasDaily,comparisons};
}

function valueCell(point, stale, weekly) {
  const notes = [weekly && point ? '周度实报日期：'+point.date : '', stale ? '正在更新或使用缓存数据' : ''].filter(Boolean);
  const note = notes.length ? ' title="'+notes.join('；')+'"' : '';
  return point ? `<td${note}>${number.format(point.value)}</td>` : '<td class="is-empty">—</td>';
}

function changeCell(value, formatter, suffix = '', tinted = false) {
  if (!Number.isFinite(value)) return '<td class="is-empty">—</td>';
  const rounded = Number(value.toFixed(tinted?1:2)) || 0;
  const tone = tinted ? (rounded>0?' class="is-positive"':rounded<0?' class="is-negative"':'') : '';
  return `<td${tone}>${rounded>0?'+':''}${formatter.format(rounded)}${suffix}</td>`;
}

export function renderSyntheticWeeklyTable(definitions, resultFor, asOf) {
  const groups = sections.map(([section,weekly,keys])=>[section,keys.map(([key,label])=>{
      const id = prefix + key;
      const result = resultFor(id);
      return {id,label:label ?? definitions.get(id).title,weekly,points:result?.points,
        stale:['failed','blocked','updating'].includes(result?.cache?.state)};
    })]);
  const period = findWeeklyComparison(groups.flatMap(([,rows])=>rows),asOf);
  let index = 0;
  const bodies = groups.map(([section,rows])=>`<tbody class="dashboard-table-section">
    <tr class="dashboard-table-subheading"><th colspan="5" scope="rowgroup">${section}</th></tr>
    ${rows.map(({id,label,stale,weekly})=>{
      const comparison = period.comparisons[index++];
      return `<tr data-weekly-metric="${id}"><td>${escape(label)}</td>
        ${valueCell(comparison.current,stale,weekly)}${valueCell(comparison.previous,stale,weekly)}
        ${changeCell(comparison.delta,number)}${changeCell(comparison.rate,percent,'%',true)}</tr>`;
    }).join('')}</tbody>`);
  const dateHeading = (date,note) => `<time datetime="${date}"${note?' title="'+note+'"':''}>${date}</time>`;
  const heading = `<thead><tr><th scope="col">指标</th><th scope="col">${dateHeading(period.currentDate,period.hasDaily?'':'本周暂无日度实报；当前日期仅作为周度对比基准')}</th>
        <th scope="col">${dateHeading(period.previousDate,'')}</th><th scope="col">周度变化</th><th scope="col">周环比</th></tr></thead>`;
  const block = (label,body) => `<div class="dashboard-table-scroll"><table class="dashboard-data-table" aria-label="${label}">
    ${heading}${body.join('')}</table></div>`;
  return `<article class="dashboard-table-panel synthetic-weekly-table" data-compact-table data-table-id="synthetic-indicator-weekly">
    <header class="dashboard-table-heading"><div class="dashboard-table-title-group">
      <h2 class="dashboard-table-title">合成指标周度对比</h2></div></header>
    <div class="synthetic-weekly-columns">
      ${block('价格与基差、开工率',bodies.slice(0,2))}
      ${block('生产毛利、库存',bodies.slice(2))}
    </div>
  </article>`;
}
