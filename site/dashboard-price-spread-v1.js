import { systemChartDefinitions } from "./dashboard-chart-data-v1.js?v=20261216-nr-compare-colors";
import { renderEditableDailyChart } from "./dashboard-editable-chart-runtime-v2.js?v=20261216-nr-compare-colors";
import { mountNaturalRubberWeekly } from "./price-weekly-table.js?v=20261217-natural-weekly-labels";
import { rawMaterialTable, mountRawMaterialTable } from "./raw-material-table.js?v=20261218-raw-material-integers";

const app = document.querySelector("#app");
const route = "price_spread";
const prefix = "price-spread:";
const galleryPrefix = "price-gallery:";
const kindTitles = {price:"价格",spread:"价差"};
const groupKeys = {"盘面主力":"main","天胶相关":"natural","合成胶相关":"synthetic",
  "加工利润":"processing-profit","盘面-盘面价差":"futures","实物-盘面价差":"basis"};
const selected = {price:"",spread:""};
let lastGroup = "price";
let resizeObserver, stopWeekly, stopRawMaterial;

const galleryStyles = document.createElement("style");
galleryStyles.textContent = `.price-gallery { display:grid; gap:32px; margin-top:36px; min-width:0; }
.price-gallery-stack { display:grid; gap:32px; min-width:0; }
.price-gallery-price-toggle { padding:10px 0; border-block-end:1px solid var(--line-soft); color:var(--ink); cursor:pointer; font-size:16px; font-weight:600; }
.price-gallery-price-toggle > span { margin-inline-start:10px; color:var(--muted-2); font-size:12px; font-weight:400; }
.price-gallery-prices[open] > .price-gallery-stack { margin-top:18px; }
.price-gallery-chart { min-width:0; }`;
document.head.appendChild(galleryStyles);

const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function galleryGroups(choices) {
  return Object.entries(kindTitles).flatMap(([kind,label]) => {
    const groups = new Map();
    for (const definition of choices(kind)) {
      const group = definition.optionGroup || "其他";
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(definition);
    }
    return [...groups].map(([group,definitions]) => ({
      kind,
      id:`price-gallery-${kind}-${groupKeys[group] || encodeURIComponent(group)}`,
      title:group === "加工利润" || group.endsWith(label) ? group : `${label} · ${group}`,
      definitions,
    }));
  });
}

function sectionMarkup(groups) {
  return groups.map(group =>
    `<section class="thailand-chart-section" data-section-id="${escape(group.id)}">
      <header class="thailand-section-heading"><h2>${escape(group.title)}</h2></header>
      <div class="thailand-chart-grid" data-section-source="${escape(group.id)}">${group.definitions.map(({chartId,title,chart}) =>
        `<article class="country-chart futures-small-chart-card price-gallery-chart" data-price-gallery-chart="${escape(chartId)}" data-chart-size="third">
          <header class="country-chart-header"><h2>${escape(title)}</h2><div class="country-chart-meta"><span>单位 / ${escape(chart.unit)}</span></div></header>
          <div class="country-chart-legend" aria-label="图例"></div>
          <div class="chart-stage"><svg class="seasonal-chart" role="img" aria-label="${escape(title)}日度季节性"></svg><div class="chart-tooltip"></div></div>
        </article>`).join("")}</div>
    </section>`).join("");
}

function galleryMarkup(groups, expandPrices) {
  const prices = groups.filter(group=>group.kind==="price");
  const count = prices.reduce((total,group)=>total+group.definitions.length,0);
  return `<div class="price-gallery" aria-label="价格和价差全部指标">
    <details class="price-gallery-prices"${expandPrices?" open":""}>
      <summary class="price-gallery-price-toggle">价格指标<span>${count} 张</span></summary>
      <div class="price-gallery-stack">${sectionMarkup(prices)}</div>
    </details>
    <div class="price-gallery-stack">${sectionMarkup(groups.filter(group=>group.kind!=="price"))}</div>
  </div>`;
}

function renderCard(card, definition, {sectionId, chartId = definition.chartId, compact = false}) {
  renderEditableDailyChart({card,chartId,systemChartId:definition.chartId,title:definition.title,
    unit:definition.chart.unit,metrics:definition.metrics,sectionId,systemOnly:true,
    valueAxisMode:'data',
    size:compact?"third":"four-fifths",template:compact?"small":"large",
    svg:card.querySelector("svg"),stage:card.querySelector(".chart-stage"),legend:card.querySelector(".country-chart-legend"),
    tooltip:card.querySelector(".chart-tooltip")});
}

async function mount() {
  const host = app?.querySelector(".price-spread-page-host");
  if (!host || host.dataset.state) return;
  host.dataset.state = "loading";
  try {
    const definitions = await systemChartDefinitions(route);
    if (!host.isConnected) return;
    const choices = group => [...definitions.values()].filter(item=>item.sectionId===group);
    if (!choices("price").length || !choices("spread").length) throw Error("价格或价差指标目录为空");
    const groups = galleryGroups(choices);
    const spotCalendar = choices('spot-calendar');
    if (spotCalendar.length) {
      groups.push({
        kind: 'spot-calendar', id: 'price-gallery-spot-calendar',
        title: '现货月差', definitions: spotCalendar,
      });
    }
    // Export all charts, even when the price gallery is collapsed in the viewing tab.
    const query = new URLSearchParams(location.search);
    host.dataset.expectedGalleryCharts = groups.reduce((total,group)=>total+group.definitions.length,0);
    host.innerHTML = `<div class="price-spread-top-tables"><div data-natural-rubber-weekly></div>
      <div data-raw-material-table>${rawMaterialTable()}</div></div>
    <article class="country-chart futures-large-chart-card price-spread-card" data-chart-size="four-fifths">
      <header class="futures-chart-header">
        <div class="futures-chart-title">
          <h2 class="futures-card-title"></h2>
          <p class="futures-card-subtitle">日度季节性 · 最近六年</p>
          <div class="country-chart-meta"><span data-price-spread-unit></span></div>
        </div>
        <div class="futures-controls">
          <div class="futures-control"><label for="price-spread-type">类型</label>
            <select id="price-spread-type"><option value="price">价格</option><option value="spread">价差</option></select></div>
          <div class="futures-control"><label for="price-spread-metric">指标</label><select id="price-spread-metric"></select></div>
        </div>
      </header>
      <div class="country-chart-legend futures-chart-legend" aria-label="图例"></div>
      <div class="chart-stage futures-chart-stage"><svg class="seasonal-chart" role="img"></svg><div class="chart-tooltip"></div></div>
    </article>${galleryMarkup(groups,query.get("native-export")==="1")}`;
    const type = host.querySelector("#price-spread-type");
    const metric = host.querySelector("#price-spread-metric");
    const card = host.querySelector(".price-spread-card");
    const heading = card.querySelector("h2");
    const unit = card.querySelector("[data-price-spread-unit]");
    const svg = card.querySelector("svg");
    const fromExport = definitions.get(prefix+query.get("price-spread-metric"));
    if (fromExport) {
      lastGroup = fromExport.sectionId;
      selected[lastGroup] = fromExport.chartId.slice(prefix.length);
    }
    type.value = lastGroup;

    function render() {
      const definition = definitions.get(prefix+metric.value);
      if (!definition) return;
      const {chartId,title,chart} = definition;
      if (card.dataset.seriesId!==chartId) {
        heading.textContent = title;
        unit.textContent = "单位 / "+chart.unit;
        svg.setAttribute("aria-label",title+"日度季节性");
      }
      renderCard(card,definition,{sectionId:"price-spread"});
    }
    function showGroup() {
      lastGroup = type.value;
      const entries = choices(lastGroup);
      const options = [];
      const groups = new Map();
      for (const item of entries) {
        const option = new Option(item.title,item.chartId.slice(prefix.length));
        if (!item.optionGroup) {
          options.push(option);
          continue;
        }
        if (!groups.has(item.optionGroup)) {
          const group = document.createElement("optgroup");
          group.label = item.optionGroup;
          groups.set(item.optionGroup,group);
          options.push(group);
        }
        groups.get(item.optionGroup).append(option);
      }
      metric.replaceChildren(...options);
      if (entries.some(item=>item.chartId===prefix+selected[lastGroup])) metric.value = selected[lastGroup];
      render();
    }
    type.addEventListener("change",showGroup);
    metric.addEventListener("change",()=>{selected[type.value]=metric.value;render();});
    showGroup();
    for (const small of host.querySelectorAll("[data-price-gallery-chart]")) {
      const source = small.dataset.priceGalleryChart;
      renderCard(small,definitions.get(source),{sectionId:small.closest("[data-section-id]").dataset.sectionId,
        chartId:galleryPrefix+source.slice(prefix.length),compact:true});
    }
    stopWeekly?.();
    stopWeekly = mountNaturalRubberWeekly(host,definitions);
    stopRawMaterial?.();
    stopRawMaterial = mountRawMaterialTable(host);
    resizeObserver?.disconnect();
    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(render);
      resizeObserver.observe(card);
    }
    host.dataset.state = "mounted";
  } catch (error) {
    if (!host.isConnected) return;
    host.dataset.state = "failed";
    const notice = document.createElement("div");
    notice.className = "data-error";
    notice.textContent = "价格/价差加载失败："+error.message;
    host.replaceChildren(notice);
  }
}

if (app) new MutationObserver(mount).observe(app,{childList:true,subtree:true});
window.addEventListener("hashchange",()=>{resizeObserver?.disconnect();stopWeekly?.();stopRawMaterial?.();void mount();});
void mount();
