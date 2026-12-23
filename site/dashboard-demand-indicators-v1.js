import { systemChartDefinitions } from './dashboard-chart-data-v1.js?v=20261216-nr-compare-colors';
import { renderEditableDailyChart, renderEditableMonthlyChart } from './dashboard-editable-chart-runtime-v2.js?v=20261216-nr-compare-colors';
import { renderSyntheticWeeklyTable } from './synthetic-weekly-table.js?v=20261205weekly';
import { renderInventoryWeeklyTable } from './inventory-weekly-table.js?v=20261204inventorytable';
import { nrPricingCalculatorMarkup, nrPricingScenarioMarkup, mountNrPricingCalculator } from './dashboard-nr-pricing-calculator-v1.js?v=20261216-nr-scenario';
import { nrPricingSnapshotMarkup, mountNrPricingSnapshot } from './dashboard-nr-pricing-snapshot-v1.js?v=20261217-nr-side-table';
import { DAILY_TREND_TEMPLATE } from './monthly-trend-template.js?v=20261216-nr-compare-colors';

const standardMixedTimelineIds = ['nr-spread-pricing:standard-mixed-timeline', 'standard-mixed-switch:timeline'];
const fixedValueAxisBounds = new Map([
  ['nr-spread-pricing:basis-stock-timeline', {min:-900, max:900}],
  ...standardMixedTimelineIds.map(id=>[id, {min:-80, max:80}]),
]);
const trendColorSlots = new Map(standardMixedTimelineIds.map(id=>[id, {A:1, D:2, E:0}]));
trendColorSlots.set('african-rubber:spread-inventory-ratio', {A:1, B:2, C:0});
const summaries = {
  african_rubber_research: {
    label:'非洲胶相关', host:'.african-rubber-page-host',
    sections:[{id:'african-rubber-timeline',title:'',count:1}],
    scope:'左轴：同日近港泰标－库内非洲10号，美元/吨。右轴：非洲期末库存÷（当月青岛保税区最后一次有效库存－非洲期末库存）。负值按研究约定显示100%，正值不封顶，缺值或分母为零留空。外右轴：非洲胶期末库存，万吨。库存及库存比仅在月末定位；非洲库存含历史估算、2026年1–4月原表预测、5–11月每月去库1万吨的假设。',
  },
  nr_spread_pricing: {
    label:'NR月差定价', host:'.nr-spread-pricing-page-host',
  },
  standard_mixed_switch: {
    label:'标混切换', host:'.standard-mixed-switch-page-host',
    sections:[{id:'standard-mixed-timeline',title:'',count:1},
      {id:'standard-mixed-balance',title:'标混平衡表预测',count:8},
      {id:'standard-mixed-customs',title:'海关数据跟踪',count:2}],
    scope:'页首左轴为同日泰混近港减泰标近港（美元/吨），右轴为周度实报的标胶库存除以混合胶库存（倍），外右轴为中国自泰国进口标胶月度实报（万吨），按月末日期绘制。标混平衡表预测沿用《天胶平衡表》的月度序列和预测标记，虚线为预测，库存比使用月度期末库存。海关数据跟踪分别使用中国海关自泰国进口及泰国海关对中国出口的月度实报，每条比例为同月标胶重量除以混合胶重量，以百分比显示，缺项或分母为零时留空。',
  },
  rubber_balance_forecast: {
    label:'平衡表预测', host:'.balance-forecast-page-host',
    scope:'来源：《天胶平衡表》月度序列。沿用原三分之一月度季节图，按数据最新年份向前最多显示七年；最新年份为黑色，其余按原模板顺序配色。虚线按源表预测标记绘制，缺失月不补。同比柱仅比较最近有实报的年份与上年同期的实报值。库存页的周度实报库存另有口径。',
  },
  rubber_inventory: {
    label:'库存', host:'.inventory-page-host',
    weeklyTable:(_definitions,resultFor)=>renderInventoryWeeklyTable(resultFor),
    sections:[{id:'inventory-overview',title:'库存总览',count:5},
      {id:'inventory-dark',title:'深色',count:11},{id:'inventory-light',title:'浅色',count:8}],
    scope:'库存在《天胶平衡表》周度实报日期上展示，RU、NR仓单用钢联期货库存日值，原吨数折为万吨。库存合计沿用仓库周度计算，深色＝青岛保税库存＋NR交割库总库存＋青岛一般贸易库存＋云南库存＋越南10号；浅色＝老全乳＋RU上期所库存（含烟片仓单）＋越南3L＋国储胶社会库存（仅国储缺报按0处理）。总库存＝深色＋浅色。NR期货库存与NR仓单不再加进深色，RU仓单也不再加进浅色。流通库存从对应库存扣减报告周期内最新仓单，无同期仓单则留空。老全乳消费量仅为相邻报告的库存差，不是实报消费；低于 −1 万吨的点不绘制、不参与纵轴缩放，浮窗保留原值。',
  },
  demand_indicator_summary: {
    label:'需求指标', host:'.demand-indicator-page-host',
    sections:[{id:'demand-indicators',title:'轮胎指标',count:6},{id:'demand-auto-indicators',title:'汽车指标',count:6}],
    scope:'轮胎数据来自 Mysteel。开工率为中国样本产能利用率，成品库存为山东样本厂内库存可用天数；两者按各胎种实际周值绘制，不转月均、不补值。产量为全国半钢胎、全钢胎各自的月度实报量。汽车数据来自 Wind，按月以万辆展示；汽车出口含底盘，电动汽车出口采用“电动载人汽车”分类，不代表全部新能源汽车出口。重卡销量为重型货车、重型货车非完整车辆和半挂牵引车的同月销量之和，三项齐备才计算。',
  },
  synthetic_indicator_summary: {
    label:'合成指标', host:'.synthetic-indicator-page-host',
    weeklyTable:renderSyntheticWeeklyTable,
    sections:[{id:'synthetic-overview',title:'总览',count:6},{id:'synthetic-inventory',title:'库存',count:5},
      {id:'synthetic-butadiene',title:'丁二烯',count:10},{id:'synthetic-br',title:'顺丁橡胶',count:9},
      {id:'synthetic-sbr',title:'丁苯橡胶',count:6},{id:'synthetic-sbs',title:'SBS',count:5},{id:'synthetic-abs',title:'ABS',count:5}],
    scope:'市场价和生产毛利使用钢联（Mysteel）日度数据。BR 主力按前一交易日成交量与持仓量判定，换月只向更远交割月，使用原始收盘价。次主力在主力之后的交割月中按同样规则选择。BR 月差＝同日主力收盘价－次主力收盘价，缺一腿不计算。丁二烯-BR＝山东中部丁二烯市场价－BR 主连收盘价（跨品种价差）；顺丁-BR＝山东民营 BR9000 市场价－BR 主连收盘价；丁苯-BR＝上海丁苯橡胶 1502 市场价－BR 主连收盘价（跨品种价差）。各价差同日两项均有值才计算。开工率和产量使用各品种实报周值，顺丁两项均仅含高顺。库存按实报周度日期绘制：丁二烯用港口库存，ABS 用生产企业权益库存。顺丁橡胶库存、丁苯橡胶库存和 SBS库存分别按同日厂内库存＋贸易商库存计算，任一项无值则不计算，不补零。丁二烯下游消费量合计为顺丁、丁苯、丁腈橡胶、ABS、SBS 五个行业的丁二烯实际月度消费量之和，五项齐备才计算。丁二烯进口利润（自韩国）＝山东中部丁二烯市场价－（韩国丁二烯 FOB 价＋45 美元/吨）×美元兑人民币在岸即期汇率×1.13×1.02＋200 元/吨。'
      +'顺丁橡胶出口利润（至东南亚）＝（高顺顺丁东南亚 CFR 价－中国 FOB 价－40 美元/吨）×美元兑人民币在岸即期汇率。两项利润各自的三个输入必须同日均有值，不前填。中国净进口量沿用进出口页的海关月度口径：进口－出口，单位万吨，负值为净出口；顺丁按海关 BR 口径，不限高顺。BR仓单库存为同日钢联上期所 BR 期货库存与厂库期货库存之和。BR虚实比为同日 BR 全部挂牌合约总持仓（手）÷仓单库存（吨），仓单为零或任一项缺失时留空。',
  },
};
const app = document.getElementById('app');
const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const activeRoute = () => location.hash.slice(1).split('/')[0];

function cardMarkup({chartId,title,chart,presentation}, route) {
  const yoy = chart.template === 'monthly' ? '<span>同比 / %</span>' : '';
  const demand = route === 'demand_indicator_summary';
  const unit = chart.unit ? `<span>单位 / ${escape(chart.unit)}</span>` : '';
  return `<article class="country-chart thailand-chart${demand?' demand-indicator-chart':''}" data-summary-chart="${escape(chartId)}"${demand?` data-demand-chart="${escape(chartId)}"`:''} data-chart-size="${presentation?.size || 'third'}">
    <header class="country-chart-header"><h2>${escape(title)}</h2><div class="country-chart-meta">${unit}${yoy}</div></header>
    <div class="country-chart-legend" aria-label="图例"></div>
    <div class="chart-stage"><svg class="seasonal-chart" role="img" aria-label="${escape(title)}"></svg><div class="chart-tooltip"></div></div>
  </article>`;
}

function renderCard(card, {chartId,title,chart,metrics,sectionId,presentation}, timelineOptions) {
  const render = ['daily', DAILY_TREND_TEMPLATE].includes(chart.template) ? renderEditableDailyChart : renderEditableMonthlyChart;
  const size = presentation?.size || 'third';
  render({card,chartId,title,unit:chart.unit,sectionId,metrics,size,template:size==='third'?'small':'large',systemOnly:true,
    valueFloor:presentation?.valueFloor, valueAxisBounds:fixedValueAxisBounds.get(chartId),
    lineColorSlots:trendColorSlots.get(chartId),
    ...timelineOptions,
    svg:card.querySelector('svg'),stage:card.querySelector('.chart-stage'),
    legend:card.querySelector('.country-chart-legend'),tooltip:card.querySelector('.chart-tooltip')});
}

function mountWeeklyTable(host, cards, renderTable) {
  const target = host.querySelector('[data-summary-weekly]');
  const byId = new Map(cards.map(card=>[card.dataset.summaryChart,card]));
  // Use the shared system-chart registry as a read-only view of results already fetched by the charts.
  // In particular, this works with a published read-only snapshot without issuing an extra batch.
  const {activeCards} = window[Symbol.for('rubber.dashboard.chart-runtime.v2')];
  let lastMarkup;
  const update = () => {
    const markup = renderTable(id=>activeCards.get(byId.get(id))?.payload);
    if (markup !== lastMarkup) {
      // Preserve the table element and horizontal scroll on data refresh.
      if (lastMarkup) {
        const template = document.createElement('template');
        template.innerHTML = markup;
        const from = template.content.querySelectorAll('thead,tbody');
        target.querySelectorAll('thead,tbody').forEach((section,index)=>section.replaceWith(from[index]));
      } else target.innerHTML = markup;
      lastMarkup = markup;
    }
  };
  stopWeeklyTable();
  weeklyObserver = new MutationObserver(update);
  weeklyObserver.observe(host,{subtree:true,attributes:true,attributeFilter:['data-series-state','data-series-latest-date','data-series-latest-value']});
  const updateAtMidnight = () => {
    if (!host.isConnected) return;
    update();
    if (host.classList.contains('synthetic-indicator-page-host')) {
      const day = 86400000;
      const chinaTime = Date.now() + 8 * 3600000;
      weeklyDateTimer = setTimeout(updateAtMidnight,day - chinaTime % day + 50);
    }
  };
  updateAtMidnight();
}

let frame = 0, resizeObserver, weeklyObserver, weeklyDateTimer, timelineObserver, stopNrCalculator, stopNrSnapshot;

function mountSharedTimeline(cards, render, definitions) {
  const cursors = new Map();
  const timeline = {
    endDate:'',
    hasOuterAxis:cards.some(card=>Object.values(definitions.get(card.dataset.summaryChart)?.chart?.lineOptions||{}).some(line=>line.axis==='right2')),
    registerCursor:(svg, update)=>cursors.set(svg, update),
    moveCursor:date=>cursors.forEach(update=>update(date)),
  };
  timelineObserver?.disconnect();
  timelineObserver = new MutationObserver(() => {
    const latest = cards.map(card=>card.dataset.seriesLatestDate || '').sort().at(-1);
    if (latest === timeline.endDate) return;
    timeline.endDate = latest;
    cards.forEach(render);
  });
  cards.forEach(card=>timelineObserver.observe(card,{attributes:true,attributeFilter:['data-series-latest-date']}));
  return timeline;
}
function stopWeeklyTable() {
  weeklyObserver?.disconnect();
  clearTimeout(weeklyDateTimer);
}
async function mount() {
  const route = activeRoute();
  const page = Object.hasOwn(summaries, route) && summaries[route];
  const host = page && app?.querySelector(page.host);
  if (!host || host.dataset.state) return;
  host.dataset.state = 'loading';
  try {
    const allDefinitions = await systemChartDefinitions(route);
    if (!host.isConnected || activeRoute() !== route) return;
    const definitions = new Map([...allDefinitions].filter(([,definition])=>!definition.calculatorOnly));
    const dynamic = new Map();
    if (!page.sections) for (const {sectionId,sectionTitle} of definitions.values()) {
      if (!dynamic.has(sectionId)) dynamic.set(sectionId,{id:sectionId,title:sectionTitle,count:0});
      dynamic.get(sectionId).count++;
    }
    const sections = page.sections || [...dynamic.values()];
    const expected = sections.reduce((count, section) => count + section.count, 0);
    if (!expected) throw Error(page.label + '没有可显示的指标');
    if (definitions.size !== expected) throw Error(page.label + '图表定义不完整，应为 ' + expected + ' 张');
    const groups = sections.map(({id,title,count}) => {
      const charts = [...definitions.values()].filter(chart => chart.sectionId === id);
      if (charts.length !== count) throw Error(title + '图表定义不完整，应为 ' + count + ' 张');
      const linked = route==='nr_spread_pricing' && id==='nr-basis-drivers';
      return `<section class="thailand-chart-section" data-section-id="${escape(id)}">
        ${title ? `<header class="thailand-section-heading"><h2>${escape(title)}</h2></header>` : ''}
        <div class="thailand-chart-grid${linked?' nr-pricing-timeline-grid':''}" data-section-source="${escape(id)}">${charts.map(chart=>cardMarkup(chart,route)).join('')}</div>
      </section>`;
    });
    host.dataset.expectedCharts = expected;
    const showWeekly = route === 'synthetic_indicator_summary';
    const weeklyScope = showWeekly ? '按北京时间，本期取本周最新日度实报日期，上期取该日期的 7 天前；若本周无日度实报，以今天作对比基准。价格、基差和毛利仅取表头对应日实报值，缺报留空；开工率和库存取各自所在自然周（周一至周日）的实报周值，不跨周补值。两期均有值才算变化，开工率差值为百分点；仅基期值大于零时显示周环比。' : '';
    const inventoryWeeklyScope = route === 'rubber_inventory' ? '周度库存表按最近三个总库存报告日对齐同日周值，变化为相邻报告期差值，缺值不补。表内 NR 期货库存为平衡表周值，与钢联日度 NR 仓单序列不同。' : '';
    const isNrPricing = route === 'nr_spread_pricing';
    host.innerHTML = (isNrPricing ? nrPricingCalculatorMarkup() + `<div class="nr-pricing-tables">
      ${nrPricingScenarioMarkup()}<div data-nr-pricing-snapshot>${nrPricingSnapshotMarkup()}</div></div>` : '') +
      (page.weeklyTable?'<div data-summary-weekly></div>':'') + groups.join('') +
      (page.scope ? `<p class="thailand-scope-note"><strong>数据口径：</strong>${escape(weeklyScope + inventoryWeeklyScope + page.scope)}</p>` : '');
    const cards = [...host.querySelectorAll('[data-summary-chart]')];
    if (page.weeklyTable) mountWeeklyTable(host,cards,resultFor=>page.weeklyTable(definitions,resultFor));
    const linkedCards = [...host.querySelectorAll('.nr-pricing-timeline-grid > [data-summary-chart]')];
    const render = card => renderCard(card,definitions.get(card.dataset.summaryChart),
      linkedCards.includes(card) ? {sharedTimeline} : undefined);
    const sharedTimeline = linkedCards.length ? mountSharedTimeline(linkedCards, render, definitions) : null;
    cards.forEach(render);
    if (isNrPricing) {
      stopNrCalculator?.();
      stopNrCalculator = mountNrPricingCalculator(host,allDefinitions);
      stopNrSnapshot?.();
      stopNrSnapshot = mountNrPricingSnapshot(host);
    }
    resizeObserver?.disconnect();
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(entries => entries.forEach(({target}) => {if (target.isConnected) render(target);}));
      cards.forEach(card => resizeObserver.observe(card));
    }
    host.dataset.state = 'mounted';
  } catch (error) {
    if (!host.isConnected) return;
    host.dataset.state = 'failed';
    host.innerHTML = `<div class="thailand-error"><strong>${escape(page.label)}加载失败</strong><code>${escape(error.message)}</code></div>`;
  }
}

function schedule() {
  if (frame || !Object.hasOwn(summaries, activeRoute())) return;
  frame = requestAnimationFrame(() => {frame=0; void mount();});
}
if (app) new MutationObserver(schedule).observe(app,{childList:true,subtree:true});
window.addEventListener('hashchange',() => {
  resizeObserver?.disconnect();
  timelineObserver?.disconnect();
  stopNrCalculator?.();
  stopNrSnapshot?.();
  stopWeeklyTable();
  schedule();
});
schedule();
