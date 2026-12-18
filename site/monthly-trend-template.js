// Continuous calendar template. The data client still owns scalar caching.
import { isInteriorZero, zeroLineAttributes, zeroTickStyle } from './value-axis-zero.js?v=20261202a';
import { isPriceAxisUnit, priceDataAxis, priceAxisTickLabel } from './price-value-axis.js?v=20261216-global-price-axis';

export const TREND_TEMPLATE = 'monthly-trend';
export const DAILY_TREND_TEMPLATE = 'daily-trend';
export const isTrendTemplate = template => template === TREND_TEMPLATE || template === DAILY_TREND_TEMPLATE;
const colors = ['#92989e', '#438bc4', '#c57934'];
const dailyColors = ['#416e9b', '#bd7734', '#218476', '#804ba4'];
const axisNames = {left:'左轴',right:'右轴',right2:'外右轴'};
const axisSuffix = axis => axis==='left'?'':`（${axisNames[axis]}）`;
const outerAxisOffset = 60;
const valid = v => v !== null && v !== undefined && Number.isFinite(v);
export const monthIndex = value => {const [y,m]=String(value).slice(0,7).split('-').map(Number); return y*12+m-1;};
const monthLabel = i => `${Math.floor(i/12)}-${String(i%12+1).padStart(2,'0')}`;
const dayMs = 86400000;
const dayIndex = value => Date.parse(value)/dayMs;
const dayLabel = i => new Date(i*dayMs).toISOString().slice(0,10);
// Public chart data uses percentage points (50 means 50%).  Keep the
// legacy decimal-ratio spellings here only so an old saved chart can still
// be opened once and converted at the display boundary.
const legacyRatioUnits = new Set(['比值','比例','小数比值']);
const normalizedUnit = unit => (unit === '％' || legacyRatioUnits.has(unit)) ? '%' : unit;

export function trendQueries(chart) {
  const entries=Object.entries(chart.bindings || {});
  const daily=chart.template===DAILY_TREND_TEMPLATE;
  const limit=daily?4:3;
  if (!entries.length || entries.length>limit) throw Error(`非季节性图请选择 1–${limit} 个指标`);
  if(daily && chart.annotations?.length) throw Error('日度时间序列暂不支持图表标注');
  for(const a of chart.annotations||[]) {
    if(a.type==='horizontal') {if(a.value===''||a.value==null||!Number.isFinite(Number(a.value)))throw Error('水平虚线请填写有效数值');}
    else {
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(a.start||''))throw Error('标注请选择开始月份');
      const followLatest=a.type==='shade'&&!a.end;
      if(!followLatest&&['shade','box'].includes(a.type)&&(!/^\d{4}-(0[1-9]|1[0-2])$/.test(a.end||'')||a.end<a.start))throw Error('标注结束月份无效或早于开始月份');
    }
  }
  return entries.map(([alias,id])=>({bindings:{[alias]:id},bindingFilters:{[alias]:chart.bindingFilters?.[alias]||{}},expression:alias,unit:'',startDate:chart.startDate,endDate:chart.endDate,template:daily?'daily':'monthly'}));
}

export function combineTrend(chart, results) {
  const daily=chart.template===DAILY_TREND_TEMPLATE;
  const frequency=daily?'daily':'monthly';
  const axes={}, bindings={};
  Object.keys(chart.bindings).forEach((alias,index)=>{
    const unit=normalizedUnit(results[index].unit||''),axis=chart.lineOptions?.[alias]?.axis||'left';
    if(!unit)return;
    if(axes[axis] && axes[axis]!==unit && !(axes[axis]==='%'&&unit==='%'))throw Error('同一坐标轴单位必须一致，请为不同单位分配不同坐标轴');
    axes[axis]=axes[axis]==='%'||unit==='%'?'%':unit;
  });
  const lines=Object.keys(chart.bindings).map((alias,index)=>{
    const result=results[index], opt=chart.lineOptions?.[alias]||{};
    if(result.frequency && result.frequency!==frequency) throw Error(`请选择${daily?'日度或按原日期记录的周度':'月度'}指标`);
    const rawSourceUnit=result.unit||'', sourceUnit=normalizedUnit(rawSourceUnit), axis=opt.axis||'left',unit=axes[axis]||sourceUnit;
    const factor=legacyRatioUnits.has(rawSourceUnit)&&unit==='%'?100:1;
    if(opt.transform==='complement' && sourceUnit && sourceUnit!=='%') throw Error('互补变换仅适用于占比指标');
    const meta=result.bindings?.[alias]||{};
    const label=opt.label||meta.label||alias;
    bindings[alias]={...meta,label,unit};
    return {...opt,alias,label,axis,unit,sourceUnit,factor,color:(daily?dailyColors:colors)[index],result,points:(result.points||[]).map(p=>{
      if(!valid(p.value))return {...p};
      const value=p.value*factor;
      return {...p,value:opt.transform==='complement'?100-value:value};
    })};
  });
  const byDate=new Map();
  lines.forEach(line=>line.points.forEach(p=>{if(!byDate.has(p.date)||!valid(byDate.get(p.date).value))byDate.set(p.date,p);}));
  const points=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  for(const a of chart.annotations||[])if(a.type==='horizontal'&&!lines.some(l=>l.axis===(a.axis||'left')))throw Error('水平虚线所属坐标轴没有指标');
  const states=results.map(r=>r.cache?.state||'ready');
  const state=['blocked','failed','pending','updating'].find(s=>states.includes(s))||'ready';
  return {ok:true,frequency,template:daily?DAILY_TREND_TEMPLATE:TREND_TEMPLATE,lines,points,bindings,unit:Object.entries(axes).map(([a,u])=>axisNames[a]+' '+u).join(' / '),
    startDate:daily&&chart.startDate&&points.length?chart.startDate:points[0]?.date,endDate:points.at(-1)?.date,expression:'各指标独立绘制（不相加）',
    annotations:chart.annotations||[],_query:JSON.parse(JSON.stringify(chart)),
    cache:{state,key:results.map(r=>r.cache?.key||'').join('|'),computedAt:results.map(r=>r.cache?.computedAt||'').join(' / '),
      sourceVersion:results.map(r=>r.cache?.sourceVersion||'').join('|'),error:results.map(r=>r.cache?.error).filter(Boolean).join('；')}};
}

export function trendDomain(values) {
  const data=values.filter(valid);
  if(!data.length) return [0,1];
  const low=Math.min(...data), high=Math.max(...data), pad=(high-low||Math.abs(high)||1)*0.09;
  const rough=(high-low+pad*2)/5, magnitude=10**Math.floor(Math.log10(rough));
  const step=([1,2,5,10].find(n=>n*magnitude>=rough)||10)*magnitude;
  return [Math.floor((low-pad)/step)*step,Math.ceil((high+pad)/step)*step];
}

export function renderMonthlyTrend({svg,stage,tooltip,legend,payload,compact=false,valueAxisBounds,sharedTimeline,showTimelineAxis=true,lineColorSlots}) {
  const daily=payload.template===DAILY_TREND_TEMPLATE;
  const dateIndex=daily?dayIndex:monthIndex;
  const [width,H,L,R,T,B]=sharedTimeline?[1100,showTimelineAxis?282:242,70,1030,27,225]:
    compact?[580,342,46,528,24,290]:[1100,400,70,1030,27,343];
  const palette=daily?dailyColors:colors;
  const lines=lineColorSlots?payload.lines.map(line=>({...line,color:palette[lineColorSlots[line.alias]]??line.color})):payload.lines;
  const hasOuterAxis=lines.some(l=>l.axis==='right2');
  const W=width+(hasOuterAxis||sharedTimeline?.hasOuterAxis?outerAxisOffset+18:0);
  const outerAxisX=R+outerAxisOffset;
  const outerAxisColor=lines.find(l=>l.axis==='right2')?.color;
  svg.replaceChildren();legend.replaceChildren();
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('role','img');
  svg.setAttribute('aria-label',(daily?'连续日期折线图':'连续月份折线图')+(hasOuterAxis?'，含三个纵轴':'，支持左右坐标轴'));
  // Use the same typography as SVG axis labels, without inherited 16px body text.
  legend.style.font=(compact?'10px':'12px')+' Arial, "Microsoft YaHei", sans-serif';
  legend.style.color='#637080';
  if (compact) {
    legend.style.setProperty('flex-wrap', 'wrap', 'important');
    legend.style.setProperty('height', 'auto', 'important');
  }
  const add=(tag,attrs={},text='',parent=svg)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(text)n.textContent=text;parent.appendChild(n);return n;};
  const label=(x,y,text,anchor='middle',fill='#637080')=>add('text',{x,y,'text-anchor':anchor,fill,'font-size':12,'font-family':'Arial, Microsoft YaHei, sans-serif'},text);
  const dates=payload.points.map(p=>dateIndex(p.date)).filter(Number.isFinite);
  if(!dates.length) return;
  const start=daily?Math.min(...dates,dayIndex(payload.startDate)):Math.min(...dates);
  const end=sharedTimeline?.endDate?dayIndex(sharedTimeline.endDate):Math.max(...dates);
  const span=Math.max(1,end-start),step=(R-L)/span;
  const latest=payload.points.reduce((best,p)=>{
    const month=dateIndex(p.date);
    return valid(p.value)&&Number.isFinite(month)?Math.max(best,month):best;
  },-Infinity);
  const x=m=>L+(m-start)/span*(R-L);
  const {min,max}=valueAxisBounds||{};
  const fixedLeft=Number.isFinite(min)&&Number.isFinite(max)&&min<max;
  const domains={};
  const priceAxes={};
  for(const axis of Object.keys(axisNames)) {
    const assigned=lines.filter(l=>l.axis===axis);if(!assigned.length)continue;
    if(axis==='left'&&fixedLeft){domains[axis]=[min,max];continue;}
    const values=assigned.flatMap(l=>l.points.filter(p=>{
      const at=dateIndex(p.date);
      return at>=start&&at<=end;
    }).map(p=>p.value));
    const exact=isPriceAxisUnit(assigned[0].unit)?priceDataAxis(values,axis==='left'?valueAxisBounds:undefined):null;
    if(exact){priceAxes[axis]=exact;domains[axis]=[exact.min,exact.max];continue;}
    values.push(...payload.annotations.filter(a=>a.type==='horizontal'&&a.axis===axis).map(a=>Number(a.value)));
    domains[axis]=trendDomain(values);
  }
  const y=(value,axis)=>{const [lo,hi]=domains[axis]||[0,1];return B-(value-lo)/(hi-lo)*(B-T);};
  const zeros=Object.entries(domains).filter(([,d])=>isInteriorZero(...d)).map(([axis])=>({axis,yy:y(0,axis)}));
  const defs=add('defs'), clip=add('clipPath',{id:'trend-clip-'+(svg.dataset.clipId ||= Math.random().toString(36).slice(2))},'',defs);
  add('rect',{x:L,y:T,width:R-L,height:B-T},'',clip);
  const plot=add('g',{'clip-path':`url(#${clip.id})`});
  for(const a of payload.annotations.filter(a=>['shade','box'].includes(a.type))) {
    const from=monthIndex(a.start),through=a.type==='shade'&&!a.end?latest:monthIndex(a.end);
    if(!Number.isFinite(from)||!Number.isFinite(through)||through<from)continue;
    const left=x(from)-step/2,right=x(through)+step/2;
    add('rect',{x:left,y:T+2,width:Math.max(0,right-left),height:B-T-4,fill:a.type==='shade'?'#91a8bb':'none','fill-opacity':0.18,stroke:a.type==='box'?'#d9534f':'none','stroke-width':2,'stroke-dasharray':'8 5',
      'data-trend-annotation':a.type,'data-annotation-start':a.start,'data-annotation-end':monthLabel(through)},'',plot);
    if(a.label && right>=L && left<=R)label(Math.max(L+6,left+6),T+17,a.label,'start');
  }
  const intervals=fixedLeft?6:5;
  const gridAxis=Object.keys(domains)[0];
  for(const [axis,[lo,hi]] of Object.entries(domains)) {
    const unit=lines.find(l=>l.axis===axis)?.unit;
    const exact=priceAxes[axis];
    const ticks=exact?exact.ticks.slice().reverse():Array.from({length:intervals+1},(_,i)=>i===intervals?lo:hi-(hi-lo)*i/intervals);
    for(const tick of ticks){
      const yy=y(tick,axis);
      if(axis===gridAxis&&!zeros.some(z=>Math.abs(z.yy-yy)<0.01))add('line',{x1:L,x2:R,y1:yy,y2:yy,stroke:'#e7ebee'});
      const text=exact?priceAxisTickLabel(tick,exact,true):tick.toLocaleString('zh-CN',{maximumFractionDigits:2});
      if(axis==='right2')add('line',{x1:outerAxisX,x2:outerAxisX+4,y1:yy,y2:yy,stroke:outerAxisColor});
      const tickLabel=label(axis==='left'?L-9:axis==='right2'?outerAxisX+8:R+9,yy+4,text+(unit==='%'?'%':''),axis==='left'?'end':'start',axis==='right2'?outerAxisColor:undefined);
      tickLabel.dataset.trendAxisTick=axis;
      if(zeros.some(z=>z.axis===axis&&Math.abs(z.yy-yy)<0.01))tickLabel.setAttribute('style',zeroTickStyle);
    }
  }
  if(hasOuterAxis)add('line',{x1:outerAxisX,x2:outerAxisX,y1:T,y2:B,stroke:outerAxisColor,'data-trend-axis-line':'right2'});
  for(const axis of Object.keys(domains))label(axis==='left'?L:axis==='right2'?outerAxisX:R,14,
    axisNames[axis]+' '+(lines.find(l=>l.axis===axis)?.unit||''),axis==='right'?'end':'start',axis==='right2'?outerAxisColor:undefined);
  const firstMonth=daily?monthIndex(dayLabel(start)):start, lastMonth=daily?monthIndex(dayLabel(end)):end;
  const tickStep=Math.max(1,Math.ceil((lastMonth-firstMonth+1)/(compact?12:24)));
  for(let m=firstMonth;m<=lastMonth;m++){
    const at=daily?dayIndex(monthLabel(m)+'-01'):m;
    const atX=x(Math.max(start,at));
    if(showTimelineAxis&&(m-firstMonth)%tickStep===0)label(atX,B+21,String(m%12+1));
    if(m%12===0 || m===firstMonth){
      add('line',{x1:atX,x2:atX,y1:T,y2:B,stroke:'#d4dce3','stroke-dasharray':'3 4'});
      if(showTimelineAxis)label(atX+4,B+43,String(Math.floor(m/12)),'start');
    }
  }
  zeros.forEach(({axis,yy},i)=>{
    if(!zeros.slice(0,i).some(z=>Math.abs(z.yy-yy)<0.01))add('line',{x1:L,x2:R,y1:yy,y2:yy,...zeroLineAttributes(axis)},'',plot);
  });
  lines.forEach(line=>{
    let path='',last=null;
    const bridgeGaps=daily&&line.connectGaps;
    const gap=bridgeGaps?Infinity:daily?10:1;
    const positions=line.points.filter(p=>!bridgeGaps||valid(p.value)).map(p=>({at:dateIndex(p.date),value:p.value}));
    const connects=(a,b)=>valid(a?.value)&&valid(b?.value)&&b.at-a.at>0&&b.at-a.at<=gap;
    for(const p of positions){if(!valid(p.value)){last=null;continue;}path+=(connects(last,p)?'L':'M')+x(p.at)+','+y(p.value,line.axis);last=p;}
    add('path',{d:path,fill:'none',stroke:line.color,'stroke-width':daily?1.7:2.5,'stroke-dasharray':line.dashed?'7 4':'','data-trend-series':line.alias},'',plot);
    // Isolated observations must remain visible even when all neighbours are missing.
    positions.forEach((p,i)=>{if(valid(p.value)&&(!daily||(!connects(positions[i-1],p)&&!connects(p,positions[i+1]))))add('circle',{cx:x(p.at),cy:y(p.value,line.axis),r:2,fill:line.color},'',plot);});
    const values=line.points.map(p=>p.value).filter(valid);
    if(line.mean&&values.length){const mean=values.reduce((a,b)=>a+b,0)/values.length;add('line',{x1:L,x2:R,y1:y(mean,line.axis),y2:y(mean,line.axis),stroke:line.color,'stroke-width':1.7,'stroke-dasharray':'8 5'},'',plot);}
    const item=document.createElement('span');item.style.cssText='display:inline-flex;align-items:center;gap:5px;margin-right:18px;';
    const swatch=document.createElement('i');swatch.style.cssText=`width:24px;border-top:2px ${line.dashed?'dashed':'solid'} ${line.color}`;
    item.append(swatch,document.createTextNode(line.label+axisSuffix(line.axis)+(line.mean?' · 虚线为区间均值':'')));legend.append(item);
  });
  for(const a of payload.annotations){
    if(a.type==='horizontal'){const yy=y(Number(a.value),a.axis||'left');if(yy<T||yy>B)continue;add('line',{x1:L,x2:R,y1:yy,y2:yy,stroke:'#a35c47','stroke-dasharray':'7 5'},'',plot);if(a.label)label(R-5,yy-5,a.label,'end');}
    if(a.type==='vertical'){const xx=x(monthIndex(a.start));add('line',{x1:xx,x2:xx,y1:T,y2:B,stroke:'#a35c47','stroke-dasharray':'7 5'},'',plot);if(a.label&&xx>=L&&xx<=R)label(xx+5,T+17,a.label,'start');}
  }
  const cursor=add('line',{x1:L,x2:L,y1:T,y2:B,stroke:'#697786','stroke-dasharray':'3 3',visibility:'hidden','data-trend-cursor':''});
  const setCursor=date=>{
    const visible=Number.isFinite(date)&&date>=start&&date<=end;
    if(visible){cursor.setAttribute('x1',x(date));cursor.setAttribute('x2',x(date));}
    cursor.setAttribute('visibility',visible?'visible':'hidden');
  };
  sharedTimeline?.registerCursor(svg,setCursor);
  const moveCursor=sharedTimeline?.moveCursor||setCursor;
  const hoverValues=lines.map(line=>new Map(line.points.map(p=>[dateIndex(p.date),p.value])));
  add('rect',{x:L,y:T,width:R-L,height:B-T,fill:'transparent','pointer-events':'all'});
  tooltip.hidden=true;tooltip.style.display='none';
  svg.onpointermove=event=>{
    const point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
    const local=point.matrixTransform(svg.getScreenCTM().inverse());
    if(local.x<L||local.x>R||local.y<T||local.y>B){svg.onpointerleave();return;}
    const at=start+(local.x-L)/(R-L)*span;
    const date=daily&&!sharedTimeline?dates.reduce((best,next)=>Math.abs(next-at)<Math.abs(best-at)?next:best):Math.round(at);
    const key=daily?dayLabel(date):monthLabel(date);
    moveCursor(date);
    tooltip.replaceChildren();const heading=document.createElement('strong');heading.textContent=key;tooltip.append(heading);
    lines.forEach((line,index)=>{const value=hoverValues[index].get(date);const row=document.createElement('div');row.textContent=`${line.label}：${valid(value)?value.toLocaleString('zh-CN',{maximumFractionDigits:3})+' '+line.unit:'—（缺失）'}${axisSuffix(line.axis)}`;tooltip.append(row);});
    tooltip.hidden=false;tooltip.style.display='block';const rect=stage.getBoundingClientRect();
    tooltip.style.left=Math.max(0,Math.min(event.clientX-rect.left+12,rect.width-tooltip.offsetWidth))+'px';tooltip.style.top=Math.max(0,event.clientY-rect.top-tooltip.offsetHeight-12)+'px';
  };
  svg.onpointerleave=()=>{moveCursor(null);tooltip.hidden=true;tooltip.style.display='none';};
}
