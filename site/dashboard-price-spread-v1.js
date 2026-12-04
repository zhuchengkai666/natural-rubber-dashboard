import { systemChartDefinitions } from "./dashboard-chart-data-v1.js?v=20261203shade";
import { renderEditableDailyChart } from "./dashboard-editable-chart-runtime-v2.js?v=20261203shade";

const app = document.querySelector("#app");
const route = "price_spread";
const prefix = "price-spread:";
const selected = {price:"",spread:""};
let lastGroup = "price";
let resizeObserver;

async function mount() {
  const host = app?.querySelector(".price-spread-page-host");
  if (!host || host.dataset.state) return;
  host.dataset.state = "loading";
  try {
    const definitions = await systemChartDefinitions(route);
    if (!host.isConnected) return;
    const choices = group => [...definitions.values()].filter(item=>item.sectionId===group);
    if (!choices("price").length || !choices("spread").length) throw Error("价格或价差指标目录为空");
    host.innerHTML = `<article class="country-chart futures-large-chart-card price-spread-card" data-chart-size="four-fifths">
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
    </article>`;
    const type = host.querySelector("#price-spread-type");
    const metric = host.querySelector("#price-spread-metric");
    const card = host.querySelector(".price-spread-card");
    const heading = card.querySelector("h2");
    const unit = card.querySelector("[data-price-spread-unit]");
    const svg = card.querySelector("svg");
    const fromExport = definitions.get(prefix+new URLSearchParams(location.search).get("price-spread-metric"));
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
      renderEditableDailyChart({card,chartId,title,unit:chart.unit,metrics:definition.metrics,
        sectionId:"price-spread",size:"four-fifths",systemOnly:true,template:"large",
        svg,stage:card.querySelector(".chart-stage"),legend:card.querySelector(".country-chart-legend"),
        tooltip:card.querySelector(".chart-tooltip")});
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
window.addEventListener("hashchange",()=>{resizeObserver?.disconnect();void mount();});
void mount();
