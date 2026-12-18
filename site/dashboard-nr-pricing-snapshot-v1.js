const number = new Intl.NumberFormat('zh-CN',{useGrouping:false,maximumFractionDigits:0});
const slots = ['NR近月','NR次近月','NR第三近月'];
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function nrPricingSnapshotMarkup(payload = {}, ready = false) {
  const rows = [
    ['近港泰标+15',payload.thaiStandardPlus15],
    ['库内非洲+85',payload.africaPlus85],
    ['近港泰混',payload.thaiMixed],
    ...slots.map((label,i)=>[payload.contracts?.[i]?.nrContract || label,payload.contracts?.[i]?.value]),
    ['库内非洲',payload.africa],
  ];
  const date = payload.date ? `<time datetime="${escape(payload.date)}">${escape(payload.date)}</time>` : '—';
  return `<article class="dashboard-table-panel nr-pricing-snapshot" data-compact-table data-table-id="nr-pricing-snapshot" data-nr-snapshot-ready="${ready}">
    <header class="dashboard-table-heading"><h2 class="dashboard-table-title">${date}</h2></header>
    <div class="dashboard-table-scroll"><table class="dashboard-data-table" aria-label="${escape(payload.date || '')} NR 和现货报价（美元/吨）"><tbody>
      ${rows.map(([label,value])=>`<tr><th scope="row">${escape(label)}</th><td>${Number.isFinite(value) ? number.format(value) : '—'}</td></tr>`).join('')}
    </tbody></table></div>
  </article>`;
}

export function mountNrPricingSnapshot(host) {
  const root=host.querySelector('[data-nr-pricing-snapshot]');
  let closed=false, loading=false;
  async function refresh() {
    if (closed || loading || !root.isConnected) return;
    loading=true;
    try {
      const response=await fetch('/api/nr-pricing-snapshot',{cache:'no-store'});
      const payload=await response.json();
      if (!response.ok || !payload.ok) throw Error('NR 报价读取失败');
      if (!closed && root.isConnected) root.innerHTML=nrPricingSnapshotMarkup(payload,true);
    } catch (error) {
      // Preserve the last successful table if a temporary warehouse refresh interrupts this read.
      console.warn('NR 报价读取失败',error);
    } finally { loading=false; }
  }
  const resume=()=>{if(!document.hidden) void refresh();};
  document.addEventListener('visibilitychange',resume);
  void refresh();
  return ()=>{closed=true; document.removeEventListener('visibilitychange',resume);};
}
