const sources = [
  ['chart-5cdfcc69-ae0d-4efc-9360-2da0403fc5ea','主产国橡胶净出口（剔除科特出口印尼马来）'],
  ['chart-ddc0b70f-cf45-4539-98ff-55e2a12ac900','主产国出口中国橡胶总量（折干）'],
  ['chart-375cc211-7536-461a-a71b-1b7daa169403','主产国出口非中国地区橡胶总量（折干）'],
];
const formatter = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:1,maximumFractionDigits:1});
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum = values => values.reduce((a,b)=>a+b,0);
const memory = new WeakMap();

function seasonIndex(points) {
  const seasons = new Map();
  for (const p of points || []) {
    const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-|$)/.exec(p.date);
    if (!match || !Number.isFinite(p.value) || p.isForecast === true) continue;
    const month = Number(match[2]);
    const year = Number(match[1]) - Number(month < 6);
    if (!seasons.has(year)) seasons.set(year,new Map());
    seasons.get(year).set((month+6)%12,p.value);
  }
  return seasons;
}

export function calculateCropSeasons(series) {
  const indexes = series.map(seasonIndex);
  const years = [...new Set(indexes.flatMap(series=>[...series.keys()]))].sort((a,b)=>b-a);
  return years.flatMap((year,i)=>{
    const latest = i===0;
    const metrics = indexes.map(index=>{
      const values = index.get(year);
      const offsets = [...(values?.keys() || [])].sort((a,b)=>a-b);
      if (!offsets.length || (!latest && offsets.length!==12)) return {offsets:[],total:null,yoy:null};
      const total = sum(offsets.map(offset=>values.get(offset)));
      const previous = index.get(year-1);
      const base = offsets.every(offset=>previous?.has(offset)) ? sum(offsets.map(offset=>previous.get(offset))) : null;
      return {offsets,total,yoy:base===null || base===0 ? null : (total/base-1)*100};
    });
    return metrics.some(({total})=>total!==null) ? [{year,latest,metrics}] : [];
  });
}

function coverageText(offsets,year) {
  if (!offsets.length) return '—';
  if (offsets.length===12) return '6月–次年5月';
  const months = offsets.map(i=>({year:year+Number(i>=7),month:(i+5)%12+1}));
  const start = months[0], end = months.at(-1);
  if (offsets.every((value,i)=>value===offsets[0]+i)) {
    if (months.length===1) return `${start.month}月`;
    return `${start.month}月–${end.year>start.year?'次年':''}${end.month}月`;
  }
  return months.map(m=>`${m.year>year?'次年':''}${m.month}月`).join('、');
}

export function cropSeasonMarkup(rows) {
  const head = sources.map(([,title])=>`<th scope="colgroup" colspan="2">${escape(title)}</th>`).join('');
  const body = rows.map(({year,latest,metrics})=>{
    const coverage = metrics.map(m=>coverageText(m.offsets,year));
    const common = [...new Set(coverage.filter(text=>text!=='—'))];
    const cells = metrics.map(({total,yoy},i)=>{
      const visible = Number.isFinite(yoy) ? Number(yoy.toFixed(1)) || 0 : null;
      const trend = visible>0?' class="is-positive"':visible<0?' class="is-negative"':visible===null?' class="is-empty"':'';
      const ratio = visible===null ? '—' : `${visible>0?'+':''}${formatter.format(visible)}%`;
      const title = total===null ? '' : ` title="本期及同比按相同月份：${escape(coverage[i])}（${metrics[i].offsets.length}个月）"`;
      return `<td${total===null?' class="is-empty"':''}${title}>${total===null?'—':formatter.format(total)}</td><td${trend}${title}>${ratio}</td>`;
    }).join('');
    return `<tr data-crop-season="${year}"${latest?' class="is-emphasis"':''}><th scope="row">${year}/${year+1}</th>
      <td>${common.length===1?escape(common[0]):'各指标按实报'}</td>${cells}</tr>`;
  }).join('');
  return `<article class="dashboard-table-panel demand-crop-season" data-compact-table data-table-id="demand-crop-season">
    <header class="dashboard-table-heading"><h2 class="dashboard-table-title">主产国橡胶出口割季对比</h2><span class="dashboard-table-unit">单位 / 万吨、%</span></header>
    <div class="dashboard-table-scroll" role="region" tabindex="0" aria-label="主产国橡胶出口割季对比">
    <table class="dashboard-data-table" aria-label="主产国橡胶出口割季对比">
      <colgroup span="2"></colgroup>${'<colgroup span="2"></colgroup>'.repeat(3)}
      <thead><tr><th rowspan="2" scope="col">割季年度</th><th rowspan="2" scope="col">统计月份</th>${head}</tr>
      <tr>${'<th scope="col">总量</th><th scope="col">同比</th>'.repeat(3)}</tr></thead>
      <tbody>${body}</tbody>
    </table></div>
  </article>`;
}

export function updateDemandCropSeasonTable(host) {
  const target = host.querySelector('[data-demand-crop-season]');
  if (!target) return;
  const cards = sources.map(([id])=>document.querySelector(`.main-content .custom-chart-card[data-custom-chart-id="${id}"]`));
  if (cards.some(card=>!card)) {
    if (target.childElementCount) target.replaceChildren();
    memory.delete(target);
    target.dataset.cropSeasonReady='not-applicable';
    return;
  }
  const payloads = cards.map(card=>window.dashboardCustomChartResultV1?.(card));
  if (payloads.some(p=>!p || (p.cache?.state && p.cache.state!=='ready'))) {
    target.dataset.cropSeasonReady='false';
    return;
  }
  if (payloads.some(p=>p.frequency!=='monthly' || p.unit!=='万吨')) {
    if (target.childElementCount) target.replaceChildren();
    memory.delete(target);
    target.dataset.cropSeasonReady='not-applicable';
    return;
  }
  const state = memory.get(target);
  if (!state || payloads.some((p,i)=>p!==state[i])) {
    target.innerHTML = cropSeasonMarkup(calculateCropSeasons(payloads.map(p=>p.points)));
    memory.set(target,payloads);
  }
  target.dataset.cropSeasonReady='true';
}
