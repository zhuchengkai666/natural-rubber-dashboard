const columnKeys = ['cuplump','shipment','forward3','nr','ru'];
const titles = ['杯胶原料','远月船货','混合连三','NR','RU'];
const labels = {cuplump:'实报杯胶',market:'当日盘面'};
const money = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0,useGrouping:false});
const cup = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false});
const exact = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2,useGrouping:false});
const escape = text=>String(text ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function rawMaterialTable(payload={}, ready=false) {
  const date=payload.date ? `<time class="dashboard-table-unit" datetime="${escape(payload.date)}">${escape(payload.date)}</time>` : '';
  return `<article class="dashboard-table-panel raw-material-table" data-compact-table data-table-id="raw-material-scenarios" data-raw-material-ready="${ready}">
    <header class="dashboard-table-heading"><h2 class="dashboard-table-title">原料对照表</h2>${date}</header>
    <div class="dashboard-table-scroll"><table class="dashboard-data-table" aria-label="原料对照表">
      <thead><tr>${titles.map(title=>`<th scope="col">${title}</th>`).join('')}</tr></thead>
      <tbody>${(payload.rows || []).map(row=>{
        const label=Object.hasOwn(labels,row.kind)?labels[row.kind]:'';
        const type=label?row.kind:'grid';
        return `<tr data-material-kind="${type}">${columnKeys.map((key,i)=>{
          const format=key==='cuplump'?(label?exact:cup):money;
          return `<td>${label&&i===0?`<span class="raw-material-anchor-label">${label}</span>`:''}${Number.isFinite(row[key])?format.format(row[key]):'—'}</td>`;
        }).join('')}</tr>`;
      }).join('')}</tbody>
    </table></div></article>`;
}

export function mountRawMaterialTable(host) {
  const target=host.querySelector('[data-raw-material-table]');
  let stopped=false,loading=false;
  async function refresh() {
    if(stopped||loading||!target.isConnected)return;
    loading=true;
    try {
      const response=await fetch('/api/raw-material-scenarios',{cache:'no-store'});
      const payload=await response.json();
      if(!response.ok||!payload.ok)throw Error('原料对照表读取失败');
      if(!stopped&&target.isConnected)target.innerHTML=rawMaterialTable(payload,true);
    } catch (error) {
      console.warn('原料对照表读取失败',error);
    } finally {loading=false;}
  }
  const resume=()=>{if(!document.hidden)void refresh();};
  document.addEventListener('visibilitychange',resume);
  void refresh();
  return ()=>{stopped=true;document.removeEventListener('visibilitychange',resume);};
}
