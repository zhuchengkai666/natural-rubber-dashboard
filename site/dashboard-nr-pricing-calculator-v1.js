import { requestChartSeries } from './dashboard-chart-data-v1.js?v=20261216-nr-compare-colors';

const GOODS = [
  {key:'thai-warehouse', name:'库内泰标', weight:'33.33'},
  {key:'africa-warehouse', name:'库内非洲', weight:'33.33'},
  {key:'thai-factory', name:'厂库泰标', weight:'33.34'},
];
const number = new Intl.NumberFormat('zh-CN', {minimumFractionDigits:2, maximumFractionDigits:2});
const roundForInput = value => Number.isFinite(value) ? String(Number(value.toFixed(2))) : '';
const readNumber = input => input.valueAsNumber;
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const FLOOR = -60;
const FACTORY_DISCOUNT = 150;
const STEP = 5;

export function deliveryBases(thai, africa) {
  const realized = value => Number.isFinite(value) ? Math.max(FLOOR,value) : NaN;
  const factory = Number.isFinite(thai) ? thai-FACTORY_DISCOUNT : NaN;
  return {factory, realized:[realized(thai),realized(africa),factory]};
}

export function redistributeWeights(weights, index, target) {
  if (!Number.isFinite(target)) return weights;
  const ticks = weights.map(w=>Math.round(w*100));
  const next = Math.max(0,Math.min(100,Math.round(target/STEP)*STEP))*100;
  const delta = next-ticks[index];
  const [a,b] = [0,1,2].filter(i=>i!==index);
  // In hundredths of a percent, to keep the sum exact even from the initial thirds.
  const takeA = Math.max(delta-ticks[b],Math.min(ticks[a],Math.trunc(delta/2)));
  ticks[a] -= takeA;
  ticks[b] -= delta-takeA;
  ticks[index] = next;
  return ticks.map(w=>w/100);
}

export function stepWeight(weights, index, direction) {
  const current = weights[index]/STEP;
  const next = direction>0 ? Math.floor(current)+1 : Math.ceil(current)-1;
  return redistributeWeights(weights,index,next*STEP);
}

export function calculateBreakEven(weights, bases) {
  if (weights.some(w=>!Number.isFinite(w) || w<0 || w>100)) return {error:'请输入 0 至 100 的占比。'};
  const total = weights.reduce((a,b)=>a+b,0);
  if (Math.abs(total-100)>1e-7) return {total, error:'三项占比合计须为 100%。'};
  const missing = weights.findIndex((w,i)=>w>0 && !Number.isFinite(bases[i]));
  if (missing>=0) return {total, error:`${GOODS[missing].name}缺少兑现基差。`};
  const value = weights.reduce((sum,w,i)=>w>0 ? sum+(w/100)*bases[i] : sum,0);
  return {total, value};
}

export function scenarioBreakEven(thaiActual, factoryShare) {
  const otherShare = (100-factoryShare)/2;
  const {realized} = deliveryBases(thaiActual,FLOOR);
  return calculateBreakEven([otherShare,otherShare,factoryShare],realized).value;
}

export function nrPricingScenarioMarkup() {
  const thaiLevels = Array.from({length:7},(_,i)=>-50+i*10);
  const factoryShares = Array.from({length:13},(_,i)=>10+i*5);
  const header = thaiLevels.map(basis=>`<th scope="col">${basis>0 ? '+' : ''}${basis}</th>`).join('');
  const rows = factoryShares.map(share=>`<tr><th scope="row">${share}%</th>${thaiLevels.map(basis=>{
    const example = share===40 && basis===0;
    const label = example ? ' class="nr-pricing-example" title="示例：库内泰标实际基差 0 元/吨，厂库泰标占比 40%"' : '';
    return `<td${label}>${number.format(scenarioBreakEven(basis,share))}</td>`;
  }).join('')}</tr>`).join('');
  return `<article class="dashboard-table-panel nr-pricing-scenario" data-compact-table data-table-id="nr-pricing-scenario" aria-labelledby="nr-scenario-title">
    <header class="dashboard-table-heading has-note"><div class="dashboard-table-title-group">
      <h2 class="dashboard-table-title" id="nr-scenario-title">合理月差情景对照</h2>
      <p class="dashboard-table-note" id="nr-scenario-note">库内泰标、库内非洲平分剩余占比；库内非洲兑现基差固定为 −60，厂库泰标兑现基差＝库内泰标实际基差 − 150。</p>
    </div><span class="dashboard-table-unit">单位 / 元/吨</span></header>
    <div class="dashboard-table-scroll" tabindex="0" role="region" aria-label="合理月差情景表">
      <table class="dashboard-data-table" aria-labelledby="nr-scenario-title" aria-describedby="nr-scenario-note">
        <colgroup span="1"></colgroup><colgroup span="${thaiLevels.length}"></colgroup>
        <thead><tr><th scope="col" rowspan="2">厂库泰标占比</th><th scope="colgroup" colspan="${thaiLevels.length}">库内泰标实际基差（元/吨）</th></tr><tr>${header}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </article>`;
}

export function nrPricingCalculatorMarkup() {
  return `<section class="nr-pricing-calculator" data-nr-calculator aria-labelledby="nr-calculator-title">
    <header class="thailand-section-heading"><h2 id="nr-calculator-title">月差合理定价计算器</h2></header>
    <div class="nr-calculator-body">
      <div>
        <table class="nr-calculator-table">
          <thead><tr><th scope="col">交割品</th><th scope="col">占比（%）</th><th scope="col">实际基差（元/吨）</th><th scope="col">兑现基差（元/吨）</th></tr></thead>
          <tbody>${GOODS.map(({key,name,weight})=>`<tr data-nr-calculator-row="${key}">
            <th scope="row">${name}</th>
            <td><div class="nr-calculator-stepper">
              <input type="number" min="0" max="100" step="any" inputmode="decimal" value="${weight}" aria-label="${name}占比（%）" data-nr-weight>
              <span><button type="button" data-nr-step="1" aria-label="提高${name}占比" title="提高占比（5% 档位）">▲</button><button type="button" data-nr-step="-1" aria-label="降低${name}占比" title="降低占比（5% 档位）">▼</button></span>
            </div></td>
            <td>${key==='thai-factory' ? '<span data-nr-factory>—</span>' :
              `<input type="number" step="any" inputmode="decimal" aria-label="${name}实际基差（元/吨）" data-nr-basis placeholder="输入基差">`}</td>
            <td><span data-nr-realized>—</span></td>
          </tr>`).join('')}</tbody>
        </table>
        <div class="nr-calculator-controls"><span>占比合计 <b data-nr-total>100.00%</b></span><button type="button" data-nr-reset>恢复默认</button></div>
      </div>
      <div class="nr-calculator-result">
        <div>接货盈亏平衡月差 <small>主力 − 次主力</small></div>
        <div class="nr-calculator-value" aria-live="polite"><output data-nr-result aria-label="接货盈亏平衡月差">—</output> <span>元/吨</span></div>
        <div class="nr-calculator-message" data-nr-message aria-live="polite">正在读取参考数据…</div>
        <p>盈亏平衡月差＝各品种占比 × 兑现基差之和；不另加其他费用。</p>
      </div>
    </div>
    <p class="nr-calculator-reference">库内兑现基差最低取 −60 元/吨；厂库两列均为库内泰标实际基差减 150 元/吨。占比按 5% 档位调整，其余两项平分变动，总计始终为 100%。</p>
    <p class="nr-calculator-reference" data-nr-reference>正在读取库内实际基差…</p>
  </section>`;
}

// Scenario inputs are kept when switching within the dashboard, never written to the database.
const defaultWeights = () => GOODS.map(({weight})=>Number(weight));
let draftWeights = defaultWeights();
let draftBases = [null,null];

export function mountNrPricingCalculator(host, definitions) {
  const calculator = host.querySelector('[data-nr-calculator]');
  const rows = [...calculator.querySelectorAll('[data-nr-calculator-row]')];
  const weights = rows.map(row=>row.querySelector('[data-nr-weight]'));
  const basisInputs = rows.slice(0,2).map(row=>row.querySelector('[data-nr-basis]'));
  const inputs = GOODS.slice(0,2).map(({key})=>definitions.get(`nr-spread-pricing:${key}-actual`)?.chart);
  let payloads = [null,null], timer, connected = true, running = false;

  const updateResult = () => {
    const {factory,realized} = deliveryBases(...basisInputs.map(readNumber));
    const display = value => Number.isFinite(value) ? number.format(value) : '—';
    setText(calculator.querySelector('[data-nr-factory]'),display(factory));
    rows.forEach((row,i)=>setText(row.querySelector('[data-nr-realized]'),display(realized[i])));
    const {total,value,error} = calculateBreakEven(draftWeights,realized);
    setText(calculator.querySelector('[data-nr-total]'),Number.isFinite(total) ? `${number.format(total)}%` : '—');
    setText(calculator.querySelector('[data-nr-result]'),Number.isFinite(value) ? number.format(value) : '—');
    setText(calculator.querySelector('[data-nr-message]'),error || '');
    calculator.dataset.nrReady = String(Number.isFinite(value));
  };
  const applyReference = () => {
    const referenceDay = payloads.flatMap(result=>result?.points||[])
      .reduce((last,p)=>Number.isFinite(p.value)&&p.date>last ? p.date : last,'');
    const states = payloads.map(result=>result?.cache?.state);
    basisInputs.forEach((input,i)=>{
      if (draftBases[i]!==null) return;
      const point = payloads[i]?.points?.find(p=>p.date===referenceDay && Number.isFinite(p.value));
      const next = roundForInput(point?.value);
      if (input.value !== next) input.value = next;
    });
    const unavailable = states.some(state=>['failed','blocked'].includes(state));
    const pending = states.some(state=>['pending','updating'].includes(state));
    setText(calculator.querySelector('[data-nr-reference]'),referenceDay
      ? `参考日 ${referenceDay}${unavailable ? '（部分数据更新失败）' : pending ? '（更新中）' : ''}。库内实际基差默认取同日报价计算值，可手填；缺报不补。`
      : states.every(s=>!s) || pending ? '正在读取库内实际基差…' : '暂无有效库内实际基差，可直接手填。');
    updateResult();
  };

  const refresh = async () => {
    if (running || !connected || !host.isConnected) return;
    clearTimeout(timer);
    running = true;
    const results = await Promise.allSettled(inputs.map(chart=>chart ? requestChartSeries(chart) : Promise.reject(Error('缺少参考指标'))));
    running = false;
    if (!connected || !host.isConnected) return;
    payloads = results.map((result,i)=>result.status==='fulfilled' ? result.value :
      {...payloads[i],cache:{state:'failed'}});
    applyReference();
    const retrySoon = payloads.some(result=>['pending','updating'].includes(result.cache?.state));
    timer = setTimeout(()=>{if (!document.hidden) void refresh();},retrySoon ? 2000 : 60000);
  };
  const showWeights = () => weights.forEach((input,i)=>{
    input.value = draftWeights[i];
    rows[i].querySelector('[data-nr-step="1"]').disabled = draftWeights[i]>=100;
    rows[i].querySelector('[data-nr-step="-1"]').disabled = draftWeights[i]<=0;
  });
  const setWeights = values => { draftWeights=values; showWeights(); updateResult(); };

  weights.forEach((input,i)=>{
    const commit = () => {
      const value = readNumber(input);
      if (value!==draftWeights[i]) setWeights(redistributeWeights(draftWeights,i,value));
    };
    input.addEventListener('change',commit);
    input.addEventListener('keydown',event=>{
      if (event.key==='ArrowUp' || event.key==='ArrowDown') {
        event.preventDefault();
        setWeights(stepWeight(draftWeights,i,event.key==='ArrowUp' ? 1 : -1));
      } else if (event.key==='Enter') commit();
    });
    for (const button of rows[i].querySelectorAll('[data-nr-step]'))
      button.addEventListener('click',()=>setWeights(stepWeight(draftWeights,i,Number(button.dataset.nrStep))));
  });
  basisInputs.forEach((input,i)=>{
    input.value = draftBases[i] ?? '';
    input.addEventListener('input',()=>{draftBases[i]=input.value; updateResult();});
  });
  calculator.querySelector('[data-nr-reset]').addEventListener('click',()=>{
    draftWeights = defaultWeights();
    draftBases = [null,null];
    showWeights();
    applyReference();
  });
  const resume = () => { if (!document.hidden) void refresh(); };
  document.addEventListener('visibilitychange',resume);
  showWeights();
  applyReference();
  void refresh();
  return ()=>{connected=false; clearTimeout(timer); document.removeEventListener('visibilitychange',resume);};
}

