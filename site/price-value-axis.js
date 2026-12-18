// Axis policy follows the plotted unit, not the page or a user-editable title.
const currency = /^(?:元|人民币(?:元)?|美元|美金|美分|泰铢|欧元|日元|韩元|令吉|印尼盾|越南盾|新加坡元|CNY|CNH|RMB|USD|US\$|USC|THB|EUR|JPY|KRW|MYR|IDR|VND|SGD)$/i;
const tradedUnit = /^(?:吨|公吨|千克|公斤|克|磅|桶|盎司|蒲式耳|包|条|辆|手|张|点|t|mt|kg|g|lb|bbl|oz|bu|lot)$/i;

export function isPriceAxisUnit(unit) {
  const parts=String(unit ?? '').trim().replace(/[\s／]/g,c=>c==='／'?'/':'').split('/');
  return parts.length===2 && currency.test(parts[0]) && (tradedUnit.test(parts[1]) || currency.test(parts[1]));
}

export function priceDataAxis(values, bounds) {
  let observedMin=Infinity, observedMax=-Infinity;
  for(const value of values) {
    if(!Number.isFinite(value))continue;
    observedMin=Math.min(observedMin,value);
    observedMax=Math.max(observedMax,value);
  }
  if(observedMin===Infinity)return null;
  const fixedMin=Number.isFinite(bounds?.min), fixedMax=Number.isFinite(bounds?.max);
  let min=fixedMin?bounds.min:observedMin, max=fixedMax?bounds.max:observedMax;
  if(min>=max) {
    if(fixedMin&&fixedMax)return null;
    const value=fixedMax?max:min;
    const halfSpan=Math.max(Math.abs(value)*0.001,0.001);
    if(!fixedMin)min=value-halfSpan;
    if(!fixedMax)max=value+halfSpan;
  }
  const rough=Math.max((max-min)/5,1e-9);
  const power=10**Math.floor(Math.log10(rough));
  const step=([5,2,1].find(n=>n*power<=rough)||1)*power;
  const decimals=Math.min(12,Math.max(0,Math.ceil(-Math.log10(step))));
  const ticks=[min];
  const first=Math.ceil(min/step);
  for(let i=0;i<30;i++){
    const tick=Number(((first+i)*step).toFixed(decimals));
    if(tick>=max)break;
    if(tick>ticks.at(-1)&&(tick===0||Math.min(tick-min,max-tick)>=step*0.35))ticks.push(tick);
  }
  if(min<0&&max>0&&!ticks.includes(0))ticks.push(0);
  ticks.push(max);
  ticks.sort((a,b)=>a-b);
  return {min,max,step,ticks,exact:true};
}

export function priceAxisTickLabel(value, axis, useGrouping=false) {
  const digits=Math.min(12,Math.max(6,Math.ceil(-Math.log10(axis.step))));
  return value.toLocaleString('zh-CN',{useGrouping,maximumFractionDigits:digits});
}
