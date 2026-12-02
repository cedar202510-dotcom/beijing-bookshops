import bundledStores from './assets/real-map/bookstores.json';
import bundledMap from './assets/real-map/beijing.geojson';
import { openVideoArchive } from './video-player.js?v=20261130-main-entries-final';
'use strict';
import { searchBookstores } from './bookstore-search.js?v=20261127-search';
import { createStoryReader } from './story-reader.js?v=20261130-main-entries-final';
import { lifespanAt } from './site-lifespan.js?v=20261130-main-entries-final';
import { isMapEntry, mainEntries, locateYear } from './site-navigation.js?v=20261130-main-entries-final';
// Current OSM geography and verified bookstore locations use WGS84 / Web Mercator.
// Timeline changes archival evidence; the basemap depicts the current city.
document.body.dataset.view='real-map';
document.title='京华书肆 · 走进北京的书店';
document.querySelector('meta[name="theme-color"]').content='#111d19';
document.querySelector('.sample-note').hidden=true;
document.querySelector('.view-picker').hidden=true;
const app=document.querySelector('#app');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const yearOf=s=>s?Number(String(s).slice(0,4)):null;
let currentYear=2026,bookstores=[],markers=[],labels=[],geo,basemap,packageData,selectedId=null;
const firstYear=2000;
const lastYear=2026;
const facadeFilters=[['paper','#f3eee2'],['opening','#e9bf63'],['closed','#afb7b6']].map(([id,color])=>`<filter id="facade-${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="1.35" result="edge"/><feFlood flood-color="${color}"/><feComposite in2="edge" operator="in" result="paper"/><feMerge><feMergeNode in="paper"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`).join('');
app.innerHTML=`<svg class="facade-filter-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${facadeFilters}</defs></svg><section class="geo-page"><div id="beijing-map" class="geo-stage" aria-label="北京书店地图，可拖动与缩放" tabindex="0"></div><div class="geo-atmosphere" aria-hidden="true"><div></div></div><div class="geo-left-veil" aria-hidden="true"></div><div class="geo-sidebar"><header class="geo-heading"><h1 aria-label="京华书肆"><span aria-hidden="true">京</span><span aria-hidden="true">华</span><span aria-hidden="true">书</span><span aria-hidden="true">肆</span></h1><p class="geo-english" aria-label="Beijing Bookshops"><span>BEIJING</span><span>BOOKSHOPS</span></p><div class="geo-summary" aria-live="polite"></div></header><aside class="geo-time" role="slider" tabindex="0" aria-label="浏览年份" aria-valuemin="${firstYear}" aria-valuemax="${lastYear}" aria-valuenow="${currentYear}"><div class="geo-time-window"><div class="geo-time-track">${Array.from({length:lastYear-firstYear+1},(_,i)=>`<div class="geo-tick" data-year="${firstYear+i}">${firstYear+i}</div>`).join('')}</div></div><span class="geo-time-caption">沿时间，读一座城</span></aside></div><div class="geo-top-actions"><button class="geo-index-open">书店索引 <span class="index-count"></span></button></div><div class="geo-controls" aria-label="地图视野"><button data-map-action="in" aria-label="放大地图">＋</button><button data-map-action="out" aria-label="缩小地图">−</button><button data-map-action="stores">书店</button><button data-map-action="city">全京</button></div><div class="geo-status" role="status">正在展开北京的街巷…</div><details class="geo-about"><summary>地图与档案</summary><div><h2>一座城，不同的年月</h2><p>底图呈现当前北京的边界、主干道与水系。年份刻度浏览书店的已知历史。</p><p class="geo-coverage"></p><p>地点按建筑级资料定位，具体入口精度见各店档案。门头依据对应时期照片绘制，圆点表示地理锚点；密集位置以细线连接门头和对应圆点。</p><p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · <a href="https://wiki.openstreetmap.org/wiki/Overpass_API" target="_blank" rel="noreferrer">Overpass API</a></p></div></details><div class="geo-attribution">© OpenStreetMap contributors</div></section><dialog class="geo-index" aria-labelledby="index-title"><button class="geo-index-close" aria-label="关闭书店索引">×</button><p class="geo-eyebrow">BOOKSHOPS IN BEIJING</p><h2 id="index-title">从一间书店开始</h2><p class="geo-index-note">按照片与地点逐一整理的书店档案</p><button class="geo-video-archive">▷ 书店影像 <span>21段北京书店影像</span></button><div class="geo-index-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input type="search" class="geo-index-query" aria-label="搜索书店" placeholder="搜索店名、分店或地址" autocomplete="off" spellcheck="false"><button class="geo-index-clear" aria-label="清除搜索" hidden>×</button></div><p class="geo-index-result-count" role="status" aria-live="polite"></p><div class="geo-index-list"></div></dialog>`;
const page=document.querySelector('.geo-page');
const rail=document.querySelector('.geo-time');
const story=document.querySelector('#story');
const storyScroll=document.querySelector('.story-scroll');
const indexDialog=document.querySelector('.geo-index');
let returnFocus=null,returnView=null,reader=null,activeStorySite=null,restoreFrame=0;
const storyHistory=[];
function statusAt(site,y){
 const periods=site.operating_periods||[];
 const firsts=periods.map(p=>yearOf(p.start||p.first_confirmed_at_site||p.start_upper_bound||p.start_label)).filter(Number.isFinite);
 if(firsts.length&&y<Math.min(...firsts))return {kind:'before',label:'本址时期待核'};
 const lifespan=lifespanAt(site,y);
 if(lifespan.closed)return {kind:'historical',label:lifespan.status};
 if(periods.some(p=>yearOf(p.start||p.start_label)===y))return {kind:'new',label:lifespan.status||'当年经营事件'};
 if(periods.some(p=>p.start&&p.end&&y>=yearOf(p.start)&&y<yearOf(p.end)))return {kind:'documented',label:'档案所见'};
 const confirmed=periods.map(p=>yearOf(p.last_confirmed_open||p.first_confirmed_at_site||p.start)).filter(Number.isFinite);
 const latest=confirmed.length?Math.max(...confirmed):null;
 if(latest&&y>latest)return {kind:'uncertain',label:`资料记至 ${latest}`};
 return {kind:'documented',label:'档案所见'};
}
function visibleSites(){return bookstores.filter(s=>isMapEntry(s,currentYear)&&statusAt(s,currentYear).kind!=='before')}
function summary(){
 const visible=visibleSites();
 document.querySelector('.index-count').textContent=visible.length;
 const dated=bookstores.filter(s=>yearOf(s.opening_review?.verified_event_date)===currentYear);
 const relocating=dated.filter(s=>s.opening_review.event_type==='relocation').length;
 const reopening=dated.filter(s=>s.opening_review.event_type==='reopening').length;
 const opening=dated.filter(s=>['opening','inferred_site_opening_year','opening_year_confirmed','formal_opening','trial_opening','reported_opening'].includes(s.opening_review.event_type)).length;
 const closing=bookstores.filter(s=>(s.operating_periods||[]).some(p=>yearOf(p.end)===currentYear)).length;
 document.querySelector('.geo-summary').innerHTML=`<span><b>${opening}</b>开店</span>${relocating?`<span><b>${relocating}</b>迁入</span>`:""}${reopening?`<span><b>${reopening}</b>重开</span>`:""}<span><b>${closing}</b>闭店</span><span><b>${visible.length}</b>可见</span>`;
 const message=visible.length?'':'这一年的门店资料仍在整理。可将年份调回 2026，查看已收录地点。';
 document.querySelector('.geo-status').textContent=message;
 document.querySelector('.geo-status').classList.toggle('visible',Boolean(message));
}
function paintYear(){
 const height=rail.querySelector('.geo-time-window').clientHeight;
 rail.querySelector('.geo-time-track').style.transform=`translateY(${height/2-10-(currentYear-firstYear)*62}px)`;
 rail.setAttribute('aria-valuenow',currentYear);
 rail.querySelectorAll('.geo-tick').forEach(t=>t.classList.toggle('active',Number(t.dataset.year)===currentYear));
}
function setYear(y){y=Math.max(firstYear,Math.min(lastYear,Math.round(y)));if(y===currentYear)return;currentYear=y;paintYear();if(geo){renderMarkers();summary();renderIndex()}}
rail.addEventListener('keydown',e=>{const key={ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5};if(e.key in key){e.preventDefault();setYear(currentYear+key[e.key])}else if(e.key==='Home'||e.key==='End'){e.preventDefault();setYear(e.key==='Home'?firstYear:lastYear)}});
let railStart=null;
rail.addEventListener('pointerdown',e=>{railStart={y:e.clientY,year:currentYear,tick:e.target.closest('[data-year]')?.dataset.year,moved:false};rail.setPointerCapture(e.pointerId)});
rail.addEventListener('pointermove',e=>{if(railStart){railStart.moved ||= Math.abs(e.clientY-railStart.y)>6;if(railStart.moved)setYear(railStart.year+(railStart.y-e.clientY)/62)}});
rail.addEventListener('pointerup',()=>{if(railStart&&!railStart.moved&&railStart.tick)setYear(Number(railStart.tick));railStart=null});
rail.addEventListener('pointercancel',()=>railStart=null);
let wheelDebt=0;
function scrollYear(e){if(e.ctrlKey||e.metaKey)return;e.preventDefault();wheelDebt+=e.deltaY*(e.deltaMode===1?16:1);if(Math.abs(wheelDebt)>=90){setYear(currentYear+Math.sign(wheelDebt));wheelDebt=0}}
rail.addEventListener('wheel',scrollYear,{passive:false});
window.addEventListener('resize',()=>{paintYear();if(geo){geo.invalidateSize({pan:false});renderMarkers()}});paintYear();
let ambientFrame=0;
function pauseState(){cancelAnimationFrame(ambientFrame);document.body.dataset.motionPaused=String(reduced.matches);page.style.setProperty('--mx','0px');page.style.setProperty('--my','0px');page.style.setProperty('--camera-x','0px');page.style.setProperty('--camera-y','0px')}
reduced.addEventListener('change',()=>{pauseState();if(reduced.matches)stopDoorwayMotions()});pauseState();
page.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||e.buttons||reduced.matches||story.open)return;cancelAnimationFrame(ambientFrame);ambientFrame=requestAnimationFrame(()=>{if(reduced.matches||story.open)return;page.style.setProperty('--mx',`${(e.clientX/innerWidth-.5)*54}px`);page.style.setProperty('--my',`${(e.clientY/innerHeight-.5)*34}px`);page.style.setProperty('--camera-x',`${Math.tanh((e.clientX/innerWidth-.5)*3)*76}px`);page.style.setProperty('--camera-y',`${Math.tanh((e.clientY/innerHeight-.5)*3)*48}px`)})},{passive:true});
page.addEventListener('pointerleave',()=>{cancelAnimationFrame(ambientFrame);page.style.setProperty('--mx','0px');page.style.setProperty('--my','0px');page.style.setProperty('--camera-x','0px');page.style.setProperty('--camera-y','0px')});
document.addEventListener('visibilitychange',()=>document.body.dataset.pageHidden=String(document.hidden));
function markerGeometry(site,nearest=Infinity){
 const zoom=geo.getZoom(),mobile=innerWidth<700;
 const progress=Math.max(0,Math.min(1,(zoom-10)/5));
 const [w,h]=site.art_size||[1448,1086];
 const [ax,ay]=site.art_anchor||[.5,.94];
 const point=zoom<10.25;
 // Every façade shares one longest-edge size at the same map zoom.
 const scale=point?0:(mobile?110:144)*progress/Math.max(w,h);
 const width=w*scale,height=h*scale;
 return {width,height,x:width*ax,y:height*ay,point,nearest,dx:0,dy:0};
}
function arrangeFacades(geometries,points){
 const placed=[],gap=8;
 const intersects=(a,b)=>a.left<b.right+gap&&a.right>b.left-gap&&a.top<b.bottom+gap&&a.bottom>b.top-gap;
 return geometries.map((g,i)=>{
  if(g.point)return g;
  const p=points[i];
  const rectangle=(dx,dy)=>({left:p.x-g.x+dx,right:p.x-g.x+dx+g.width,top:p.y-g.y+dy,bottom:p.y-g.y+dy+g.height});
  const available=r=>!placed.some(other=>intersects(r,other))&&!points.some((q,j)=>j!==i&&intersects(r,{left:q.x-12,right:q.x+12,top:q.y-12,bottom:q.y+12}));
  let dx=0,dy=0,r=rectangle(0,0);
  // Search the nearest free screen-space slot; geographic dots stay fixed.
  if(!available(r)){
   search:for(let radius=8;;radius+=8){
    const steps=Math.max(16,Math.ceil(2*Math.PI*radius/8));
    for(let step=0;step<steps;step++){
     const angle=-Math.PI/2+step*2*Math.PI/steps;
     const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius,candidate=rectangle(x,y);
     if(available(candidate)){dx=x;dy=y;r=candidate;break search;}
    }
   }
  }
  placed.push(r);return {...g,dx,dy};
 });
}
function markerIcon(site,g=markerGeometry(site)){
 const state=statusAt(site,currentYear),lifespan=lifespanAt(site,currentYear);
 const length=Math.hypot(g.dx,g.dy),angle=Math.atan2(g.dy,g.dx)*180/Math.PI;
 const sparks=state.kind==='new'&&!g.point?'<span class="book-pin-new-star" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 2.5 20.1 11.1 29.5 12.5 22.7 19.2 24.3 28.5 16 24.1 7.7 28.5 9.3 19.2 2.5 12.5 11.9 11.1Z"/></svg><i></i><i></i><i></i></span>':'';
 const tether=length>1?`<i class="book-pin-tether" aria-hidden="true" style="width:${length}px;transform:rotate(${angle}deg)"></i>`:'';
 return L.divIcon({className:`book-pin ${state.kind} ${g.point?'is-point':'is-art'} ${length>1?'is-displaced':''}`,iconSize:[32,32],iconAnchor:[16,16],html:`<button class="book-pin-button" data-site="${esc(site.site_id)}" data-lat="${site.latitude}" data-lng="${site.longitude}" aria-label="走进${esc(site.name)}，${esc(lifespan.text)}" style="--pin-w:${g.width}px;--pin-h:${g.height}px;--anchor-x:${g.x}px;--anchor-y:${g.y}px;--art-dx:${g.dx}px;--art-dy:${g.dy}px">${tether}<img class="book-pin-art" src="${esc(site.art_preview||site.art)}" alt="" draggable="false">${sparks}<i class="book-pin-point" aria-hidden="true"></i><span class="book-pin-label">${esc(site.name)} <small aria-hidden="true">↗</small><span class="book-pin-years">${esc(lifespan.text)}</span></span></button>`});
}
function renderMarkers(){
 const focusedId=document.activeElement?.closest('.book-pin-button')?.dataset.site;
 markers.forEach(m=>m.remove());markers=[];
 const visible=visibleSites(),projected=visible.map(s=>geo.latLngToContainerPoint([s.latitude,s.longitude]));
 const geometries=arrangeFacades(visible.map((s,i)=>markerGeometry(s,Math.min(...projected.map((p,j)=>i===j?Infinity:projected[i].distanceTo(p))))),projected);
 visible.forEach((s,i)=>{
  const distances=projected.map((p,j)=>i===j?Infinity:projected[i].distanceTo(p));
  const g=geometries[i];
  const m=L.marker([s.latitude,s.longitude],{icon:markerIcon(s,g),keyboard:false,riseOnHover:true,zIndexOffset:i*10}).addTo(geo);
  const element=m.getElement(),button=element.querySelector('button');
  element.style.setProperty('--delay',`${i*.12}s`);element.style.setProperty('--phase',`${-i*1.8}s`);
  // Keyboard focus raises the name above adjacent markers just as pointer hover does.
  button.addEventListener('focus',()=>m.setZIndexOffset(10000));
  button.addEventListener('blur',()=>m.setZIndexOffset(i*10));
  m.on('click',e=>{
   if(g.nearest<32&&!e.originalEvent?.target?.closest('.book-pin-art')){
    const nearby=new Set(visible.filter((_,j)=>j===i||distances[j]<32).map(x=>x.site_id));
    openIndex(nearby);
    indexDialog.addEventListener('close',()=>{if(!story.open)button.focus({preventScroll:true})},{once:true});
    return;
   }
   const pointer=e.originalEvent?.pointerType;
   const touch=pointer==='touch'||(pointer!=='mouse'&&e.originalEvent?.detail!==0&&matchMedia('(hover:none)').matches);
   if(g.point&&touch&&!element.classList.contains('is-selected')){
    markers.forEach(other=>other.getElement()?.classList.remove('is-selected'));
    element.classList.add('is-selected');button.focus({preventScroll:true});return;
   }
   openStory(s,button);
  });
  markers.push(m);
  if(focusedId===s.site_id)button.focus({preventScroll:true});
 });
}
function fitStores(){const sites=visibleSites().length?visibleSites():bookstores;if(!sites.length)return;const mobile=innerWidth<700;geo.fitBounds(sites.map(s=>[s.latitude,s.longitude]),{paddingTopLeft:[mobile?145:320,Math.min(mobile?235:205,innerHeight*.32)],paddingBottomRight:[mobile?95:150,Math.min(mobile?210:190,innerHeight*.24)],maxZoom:13.5,animate:!reduced.matches})}
const indexSearch=indexDialog.querySelector('.geo-index-query');
const indexClear=indexDialog.querySelector('.geo-index-clear');
let indexNearby=null;
function renderIndex(){
 const query=indexSearch.value;
 const current=visibleSites();
 const scoped=query.trim()?bookstores: indexNearby?current.filter(s=>indexNearby.has(s.site_id)):current;
 const results=searchBookstores(scoped,query);
 indexClear.hidden=!query;
 indexDialog.querySelector('.geo-index-result-count').textContent=query.trim()?`找到 ${results.length} 家书店`:indexNearby?`附近 ${results.length} 家书店`:`共 ${results.length} 家书店`;
 indexDialog.querySelector('.geo-index-list').innerHTML=results.length?results.map(s=>{const st=statusAt(s,currentYear);return `<button data-index-site="${esc(s.site_id)}" data-site-state="${st.kind}"><img src="${esc(s.art_preview||s.art)}" alt=""><span><b>${esc(s.name)}</b><small>${isMapEntry(s,currentYear)?'':'历史地点 · '}${esc(s.branch_name)}</small><em>${esc(lifespanAt(s,currentYear).text)}</em></span><i aria-hidden="true">↗</i></button>`}).join(''):'<p class="geo-index-empty">试试其他店名、分店或地址</p>';
 indexDialog.querySelector('.geo-index-list').scrollTop=0;
 indexDialog.querySelectorAll('[data-index-site]').forEach(b=>b.onclick=()=>{const s=bookstores.find(x=>x.site_id===b.dataset.indexSite);indexDialog.close();if(statusAt(s,currentYear).kind==='before')setYear(2026);openStory(s,document.querySelector('.geo-index-open'))});
}
function openIndex(nearby=null){indexNearby=nearby;indexSearch.value='';renderIndex();indexDialog.showModal();indexSearch.focus({preventScroll:true})}
indexSearch.addEventListener('input',renderIndex);
indexSearch.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();const results=indexDialog.querySelectorAll('[data-index-site]');if(results.length===1)results[0].click();else results[0]?.focus()}});
indexClear.onclick=()=>{indexSearch.value='';renderIndex();indexSearch.focus({preventScroll:true})};
indexDialog.addEventListener('close',()=>{indexNearby=null;indexSearch.value='';renderIndex()});
document.querySelector('.geo-index-open').onclick=()=>openIndex();
document.querySelector('.geo-index-close').onclick=()=>indexDialog.close();
indexDialog.querySelector('.geo-video-archive').onclick=e=>openVideoArchive(e.currentTarget,id=>{const site=bookstores.find(s=>s.site_id===id);if(!site)return;indexDialog.close();if(statusAt(site,currentYear).kind==='before')setYear(2026);openStory(site,document.querySelector('.geo-index-open'))});
function periodMarkup(site){return (site.operating_periods||[]).map(p=>{const start=p.start||p.first_confirmed_at_site||p.start_label||'起始时间待考';const end=p.end||p.last_confirmed_open||'持续补录';const earlier=p.start&&p.first_confirmed_at_site&&p.first_confirmed_at_site<p.start?`<li><b>${esc(p.first_confirmed_at_site)}</b><span>${esc(p.first_confirmed_meaning)}</span></li>`:'';return `${earlier}<li><b>${esc(start)}</b><span>${esc(p.start?p.start_meaning:p.first_confirmed_meaning||'已有地点记录')}</span></li><li><b>${esc(end)}</b><span>${esc(p.end?p.end_meaning:p.last_confirmed_meaning||'最近材料时点')}</span></li>`}).join('')}
let doorwayCleanup=null,entryAnimations=[],returnAnimation=null;
function stopDoorwayMotions(){doorwayCleanup?.();doorwayCleanup=null;entryAnimations.forEach(a=>a.cancel());entryAnimations=[];returnAnimation?.cancel();returnAnimation=null}
storyScroll.addEventListener('scroll',()=>{if(doorwayCleanup&&storyScroll.scrollTop>1)stopDoorwayMotions()},{passive:true});
function fittedImageRect(element,size){
 if(!element)return null;const r=element.getBoundingClientRect();if(!r.width||!r.height)return null;
 const scale=Math.min(r.width/size[0],r.height/size[1]),width=size[0]*scale,height=size[1]*scale;
 return {left:r.left+(r.width-width)/2,top:r.top+(r.height-height)/2,width,height};
}
function doorwayFlight(site,from,to,container,reverse=false){
 const ghost=document.createElement('img');ghost.src=site.art_preview||site.art;ghost.alt='';ghost.className='reader-doorway-flight';
 Object.assign(ghost.style,{left:`${to.left}px`,top:`${to.top}px`,width:`${to.width}px`,height:`${to.height}px`});container.append(ghost);
 const dx=from.left-to.left,dy=from.top-to.top,sx=from.width/to.width,sy=from.height/to.height;
 const frames=[{transform:`translate(${dx}px,${dy}px) scale(${sx},${sy}) rotate(-4deg)`,opacity:from.width<35?.25:1},{transform:`translate(${dx*.18+20}px,${dy*.18-22}px) scale(${sx+(1-sx)*.84},${sy+(1-sy)*.84}) rotate(2.2deg)`,opacity:1,offset:.62},{transform:'translate(0,0) scale(1) rotate(0)',opacity:1}];
 const animation=ghost.animate(frames,{duration:reverse?600:1150,easing:'cubic-bezier(.2,.75,.16,1)',fill:'both'});
 const cleanup=()=>{animation.cancel();ghost.remove()};animation.finished.then(cleanup,()=>{});return {cleanup,finished:animation.finished};
}
function mountStory(site,{scrollTop=0,still}={}){
 cancelAnimationFrame(restoreFrame);
 stopDoorwayMotions();reader?.destroy();activeStorySite=site;selectedId=site.site_id;
 story.dataset.siteState=statusAt(site,currentYear).kind;story.dataset.siteId=site.site_id;
 reader=createStoryReader({host:storyScroll,dialog:story,site,year:currentYear,basemap,reduced,onReturn:closeStory,onRelated:openRelatedStory,onLocate:()=>{closeStory();setYear(locateYear(site,currentYear));geo.setView([site.latitude,site.longitude],15,{animate:!reduced.matches})},periodHTML:periodMarkup(site)});
 const back=story.querySelector('.close-story');
 back.firstChild.textContent=storyHistory.length?'返回上一家书店 ':'返回地图 ';
 back.setAttribute('aria-label',storyHistory.length?'返回上一家书店，继续阅读':'关闭故事，返回原位置');
 storyScroll.scrollTo({top:scrollTop,behavior:'instant'});reader.refresh();
}
function openRelatedStory(id){
 const target=bookstores.find(s=>s.site_id===id);if(!target||target===activeStorySite)return;
 storyHistory.push({site:activeStorySite,scrollTop:storyScroll.scrollTop,still:reader.isStill(),focusSiteId:id});
 mountStory(target);story.querySelector('.close-story').focus({preventScroll:true});
}
function returnToPreviousStory(){
 const previous=storyHistory.pop();if(!previous){closeStory();return}
 mountStory(previous.site,previous);
 const link=[...story.querySelectorAll('[data-related-site]')].find(el=>el.dataset.relatedSite===previous.focusSiteId);
 (link||story.querySelector('.close-story')).focus({preventScroll:true});
 // Restore again after the rebuilt layout and focus have settled.
 restoreFrame=requestAnimationFrame(()=>{if(activeStorySite===previous.site){storyScroll.scrollTo({top:previous.scrollTop,behavior:'instant'});reader.refresh()}});
}
async function openStory(site,button){
 if(story.open)return;stopDoorwayMotions();story.dataset.siteState=statusAt(site,currentYear).kind;selectedId=site.site_id;returnFocus=button;returnView={center:geo.getCenter(),zoom:geo.getZoom(),year:currentYear};
 const origin=button?.querySelector('img'),source=fittedImageRect(origin,site.art_size)||fittedImageRect(button,site.art_size);
 const position=site.position_anchor==='coaddress_building'?'同门牌建筑位置':'建筑级地点';
 storyHistory.length=0;mountStory(site);
 story.showModal();storyScroll.scrollTop=0;document.body.classList.add('reading-story');
 if(!reduced.matches){
  entryAnimations.push(story.animate([{opacity:0},{opacity:1}],{duration:480,easing:'ease-out'}));
  const destination=story.querySelector('.reader-cover-art img'),target=fittedImageRect(destination,site.art_size);
  if(source&&target){destination.style.visibility='hidden';const flight=doorwayFlight(site,source,target,story);doorwayCleanup=()=>{flight.cleanup();destination.style.visibility=''};flight.finished.then(()=>{destination.style.visibility='';doorwayCleanup=null},()=>{})}
  story.querySelectorAll('.reader-cover h1,.reader-cover-title,.reader-cover .reader-overline,.reader-cover-place,.reader-scroll-cue').forEach((el,i)=>entryAnimations.push(el.animate([{opacity:0,translate:'28px 42px',rotate:'2deg'},{opacity:1,translate:'0px 0px',rotate:'0deg'}],{duration:1050,delay:220+i*65,easing:'cubic-bezier(.2,.75,.16,1)',fill:'backwards'})));
 }
 story.querySelector('.close-story').focus({preventScroll:true});reader.refresh();
}
function closeStory(){if(!story.open)return;cancelAnimationFrame(restoreFrame);stopDoorwayMotions();reader?.destroy();reader=null;storyHistory.length=0;activeStorySite=null;story.close();document.body.classList.remove('reading-story');if(returnView&&(geo.getZoom()!==returnView.zoom||!geo.getCenter().equals(returnView.center)))geo.setView(returnView.center,returnView.zoom,{animate:false});returnFocus?.focus({preventScroll:true});selectedId=null;if(!reduced.matches)returnAnimation=page.animate([{opacity:.4,scale:1.018},{opacity:1,scale:1}],{duration:600,easing:'cubic-bezier(.2,.75,.16,1)'})}
story.querySelector('.close-story').onclick=returnToPreviousStory;story.addEventListener('cancel',e=>{e.preventDefault();returnToPreviousStory()});
function addLabels(){labels.forEach(l=>l.remove());labels=[];if(!basemap)return;const z=geo.getZoom();
 for(const f of basemap.features){if(!f.properties.label)continue;const [lng,lat]=f.properties.label;
  const type=f.properties.kind;if(type==='district'&&z>12.6)continue;if(type==='road'&&z<12)continue;
  if(type!=='district'&&type!=='road')continue;
  if(!geo.getBounds().pad(.2).contains([lat,lng]))continue;
  labels.push(L.marker([lat,lng],{interactive:false,keyboard:false,icon:L.divIcon({className:`geo-map-label ${type}`,iconSize:[140,20],iconAnchor:[70,10],html:esc(f.properties.name)})}).addTo(geo));
 }
}
function mapStyle(f){const k=f.properties.kind,h=f.properties.highway,z=geo?.getZoom()||11;
 if(k==='city')return {color:'#a5b699',weight:1.3,opacity:.55,fillColor:'#1b2b22',fillOpacity:.35,interactive:false};
 if(k==='district')return {color:'#7f987c',weight:.65,opacity:.3,fillOpacity:0,interactive:false};
 if(k==='water')return {color:'#78acb1',weight:z<11?1:1.7,opacity:.43,fillColor:'#436e70',fillOpacity:.24,interactive:false};
 const small=/secondary|tertiary/.test(h||'');return {color:/motorway|trunk/.test(h||'')?'#b0b898':'#8fa087',weight:small?.7:/motorway|trunk/.test(h||'')?1.25:.9,opacity:small?(z<12?.035:.16):.28,interactive:false};
}
async function init(){
 try{
  [packageData,basemap]=[bundledStores,bundledMap];
  bookstores=packageData.sites;if(!bookstores.length)throw Error('本批门店数据正在准备');
  rail.setAttribute('aria-valuemin',firstYear);
  rail.querySelector('.geo-time-track').innerHTML=Array.from({length:lastYear-firstYear+1},(_,i)=>`<div class="geo-tick" data-year="${firstYear+i}">${firstYear+i}</div>`).join('');
  paintYear();
  geo=L.map('beijing-map',{zoomControl:false,attributionControl:false,scrollWheelZoom:false,minZoom:7,maxZoom:18,zoomSnap:.25,zoomDelta:.5,preferCanvas:true,maxBounds:[[39,114.8],[41.5,118.1]],maxBoundsViscosity:.75,fadeAnimation:!reduced.matches,zoomAnimation:!reduced.matches});
  const layer=L.geoJSON(basemap,{style:mapStyle,interactive:false,smoothFactor:.4}).addTo(geo);
  L.control.scale({position:'bottomleft',imperial:false,maxWidth:100}).addTo(geo);
  const city=basemap.features.find(f=>f.properties.kind==='city');
  const bounds=city?L.geoJSON(city).getBounds():L.latLngBounds([[39.4,115.4],[41.1,117.6]]);
  document.querySelectorAll('[data-map-action]').forEach(b=>b.onclick=()=>{const action=b.dataset.mapAction;if(action==='in')geo.zoomIn(.5);if(action==='out')geo.zoomOut(.5);if(action==='stores')fitStores();if(action==='city')geo.fitBounds(bounds,{paddingTopLeft:innerWidth<700?[35,190]:[270,100],paddingBottomRight:[60,135],animate:!reduced.matches})});
  const surface=document.querySelector('#beijing-map');surface.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();geo.setZoomAround(geo.mouseEventToContainerPoint(e),Math.max(7,Math.min(18,geo.getZoom()-e.deltaY*.008)),{animate:false})}else scrollYear(e)},{passive:false});
  geo.on('zoomend',()=>{layer.setStyle(mapStyle);renderMarkers();addLabels()});geo.on('moveend',addLabels);
  geo.setView([39.935,116.385],innerWidth<700?12.75:13.25,{animate:false});renderMarkers();summary();renderIndex();addLabels();
  document.querySelector('.index-count').textContent=visibleSites().length;
  document.querySelector('.geo-coverage').textContent=`当前主要入口及并行分店 ${mainEntries(bookstores).length} 处，连同历史地点共 ${bookstores.length} 份详情。年份刻度显示相应时期的位置，历史地址亦可在索引中搜索。`;
  page.classList.add('loaded');
  const linkedSite=bookstores.find(s=>s.site_id===new URLSearchParams(location.search).get('site'));
  if(linkedSite)openStory(linkedSite,document.querySelector('.geo-index-open'));
 }catch(error){document.querySelector('.geo-status').textContent='地图资料加载未完成，请刷新页面重试。';document.querySelector('.geo-status').classList.add('visible');console.error(error)}
}
init();
