import { requestChartSeries } from './dashboard-chart-data-v1.js?v=20261216-nr-compare-colors';

const quote = id => 'quote-'+id.replaceAll('_','-');
const tf = 'weekly-tf-main';
const mixed = quote('thai_mixed_spot_cny');
const nearThai = quote('thai_standard_near_port');
const nearMixed = quote('thai_mixed_near_port');
const africa = quote('africa_10_near_port');
const groups = [
  ['期货', [['ru-main'], ['nr-main'], [tf]]],
  ['现货', [[mixed], [quote('scr_10_workbook')], [quote('scrwf_old_spot')],
    [quote('rubber_3l_workbook')], [quote('hainan_bulk_latex')]]],
  ['船货', [[nearMixed], [nearThai]]],
  ['期－期', [['nr-adjusted-ru']]],
  ['现－期', [['thai-mixed-spot-ru'], ['thai-mixed-spot-nr-adjusted'], ['vietnam-3l-ru-main'], ['scrwf-ru-main']]],
  ['现－现', [['thai-mixed-scrwf'], ['thai-mixed-vietnam-3l'], ['thai-mixed-spot-scr10'], ['scrwf-vietnam-3l'],
    [nearThai,nearMixed], [nearThai,africa]]],
  ['加工利润', [['thai-mixed-china-processing-profit']]],
];
const indexCache = new WeakMap();
const isValue = Number.isFinite;
const number = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:0,maximumFractionDigits:2});
const percent = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const empty = '<td class="is-empty">—</td>';
const unavailable = state => ['failed','blocked'].includes(state);
const busy = state => !state || ['pending','updating'].includes(state);
const escape = text => String(text ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function index(points) {
  if (!points?.length) return new Map();
  if (!indexCache.has(points)) indexCache.set(points,new Map(points
    .filter(p=>/^\d{4}-\d{2}-\d{2}$/.test(p.date) && isValue(p.value)).map(p=>[p.date,p.value])));
  return indexCache.get(points);
}

export function weeklyComparisonDates(baseDates) {
  const latest = baseDates.reduce((a,b)=>b>a ? b : a,'');
  if (!latest) return {latest:'',previous:''};
  const cutoff = new Date(Date.parse(latest+'T00:00:00Z')-7*86400000).toISOString().slice(0,10);
  return {latest,previous:baseDates.reduce((a,b)=>b<=cutoff && b>a ? b : a,'')};
}

export function weeklyChange(latest,previous) {
  if (!isValue(latest) || !isValue(previous)) return {};
  const delta = Math.round((latest-previous)*1e10)/1e10;
  return {delta,rate:previous===0 ? undefined : 100*delta/previous};
}

function cell(value, direction=false, percentage=false) {
  if (!isValue(value)) return empty;
  const visible = percentage ? Number(value.toFixed(2)) : value;
  const tone = direction && visible!==0 ? ` class="${visible>0 ? 'is-positive' : 'is-negative'}"` : '';
  return `<td${tone}>${(percentage?percent:number).format(visible || 0)}${percentage?'%':''}</td>`;
}

export function renderNaturalRubberWeekly(resultFor, titleFor=()=>'', stateFor=()=> 'ready') {
  const keys = [...new Set(groups.flatMap(([,rows])=>rows.flat()))];
  const data = new Map(keys.map(key=>[key,index(resultFor(key)?.points)]));
  const anchors = groups.slice(0,3).flatMap(([,rows])=>rows.flatMap(([key])=>[...data.get(key).keys()]));
  const {latest,previous} = weeklyComparisonDates(anchors);
  const states = keys.map(stateFor);
  const working = states.some(busy), errors = states.some(unavailable);
  const ready = !working && !errors && Boolean(latest&&previous);
  const status = working ? '正在更新报价…' : errors ? '部分序列读取失败，请重新打开本页。' : !latest||!previous ? '暂无足够的周度对比数据。' : '';
  const value = (left,right,date) => {
    const lhs=data.get(left).get(date);
    if (!right) return lhs;
    const rhs=data.get(right).get(date);
    return isValue(lhs)&&isValue(rhs) ? lhs-rhs : undefined;
  };
  const heading = date=>date ? `<time datetime="${date}">${date}</time>` : '—';
  return `<article class="dashboard-table-panel natural-rubber-weekly" data-compact-table data-table-id="natural-rubber-weekly" data-price-weekly-ready="${ready}">
    <header class="dashboard-table-heading">
      <h2 class="dashboard-table-title">天然橡胶周度变化</h2>
    </header>
    <div class="dashboard-table-scroll"><table class="dashboard-data-table" aria-label="天然橡胶周度变化">
      <thead><tr><th scope="col">类别</th><th scope="col">指标</th><th scope="col">${heading(latest)}</th>
        <th scope="col">${heading(previous)}</th><th scope="col">涨跌</th><th scope="col">涨跌幅</th></tr></thead>
      ${groups.map(([group,rows])=>`<tbody>${rows.map(([left,right],i)=>{
        const current=value(left,right,latest), base=value(left,right,previous);
        const {delta,rate}=weeklyChange(current,base);
        const label = right ? `${titleFor(left)}－${titleFor(right)}` : titleFor(left);
        return `<tr>${i===0?`<th scope="rowgroup" rowspan="${rows.length}">${group}</th>`:''}
          <th scope="row">${escape(label)}</th>${cell(current)}${cell(base)}${cell(delta,true)}${cell(rate,true,true)}</tr>`;
      }).join('')}</tbody>`).join('')}
    </table></div></article>${status ? `<p class="data-loading" role="status">${status}</p>` : ''}`;
}

export function mountNaturalRubberWeekly(host,definitions) {
  const target = host.querySelector('[data-natural-rubber-weekly]');
  const byKey = new Map([...host.querySelectorAll('[data-price-gallery-chart]')].map(card=>[card.dataset.priceGalleryChart,card]));
  const {activeCards} = window[Symbol.for('rubber.dashboard.chart-runtime.v2')];
  const definition = key=>definitions.get('price-spread:'+key);
  const card = key=>byKey.get('price-spread:'+key);
  let tfResult, tfState, markup, timer, running=false, closed=false;
  const draw = () => {
    const next = renderNaturalRubberWeekly(key=>key===tf ? tfResult : activeCards.get(card(key))?.payload,
      key=>definition(key)?.title,
      key=>key===tf ? tfState : !card(key) ? 'failed' : card(key).dataset.seriesState);
    if (markup!==next) { target.innerHTML=next; markup=next; }
  };
  const readTf = async () => {
    if (closed || running || !host.isConnected) return;
    clearTimeout(timer);
    running=true;
    try {
      const result=await requestChartSeries(definition(tf).chart);
      if (closed || !host.isConnected) return;
      tfState=result.cache?.state||'ready';
      if (result.points?.length || tfState==='ready') tfResult=result;
    } catch {
      tfState='failed';
    } finally { running=false; }
    if (closed || !host.isConnected) return;
    draw();
    timer=setTimeout(()=>{ if (!document.hidden) void readTf(); },busy(tfState)?2000:60000);
  };
  const observer=new MutationObserver(draw);
  observer.observe(host,{subtree:true,attributes:true,attributeFilter:['data-series-state','data-series-latest-date','data-series-latest-value']});
  const onResume = () => { if (!document.hidden) void readTf(); };
  document.addEventListener('visibilitychange',onResume);
  draw();
  void readTf();
  return ()=>{closed=true; observer.disconnect(); clearTimeout(timer); document.removeEventListener('visibilitychange',onResume);};
}
