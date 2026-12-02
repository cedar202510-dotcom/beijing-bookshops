import { videosForSite, videoCards, bindVideoCards, closeActiveVideo } from './video-player.js?v=20261130-main-entries-final';
import { lifespanAt } from './site-lifespan.js?v=20261130-main-entries-final';
import { paragraphGroups } from './reader-paragraph-groups.js?v=20261130-main-entries-final';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=v=>{const t=clamp(v);return t*t*(3-2*t)};

// A small geographic window cut from the same WGS84 roads as the main map.
function locationDrawing(site,basemap){
 const zoom=14,world=256*2**zoom;
 const project=([lng,lat])=>[world*(lng+180)/360,world*(.5-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))/(2*Math.PI))];
 const center=project([site.longitude,site.latitude]);
 const paths=[];
 for(const f of basemap.features){
  if(!['road','water'].includes(f.properties.kind))continue;
  const lines=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.type==='MultiLineString'?f.geometry.coordinates:[];
  for(const line of lines){
   let path='',visible=false,previous=null;
   for(const point of line){
    const p=project(point),x=p[0]-center[0]+400,y=p[1]-center[1]+180;
    const inside=x>-100&&x<900&&y>-100&&y<460;
    if(inside||previous?.inside){path+=`${visible?'L':'M'}${x.toFixed(1)},${y.toFixed(1)} `;visible=true}else visible=false;
    previous={inside};
   }
   if(path)paths.push(`<path d="${path}" class="${f.properties.kind==='water'?'reader-water':''}"/>`);
  }
 }
 return `<svg viewBox="0 0 800 360" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><g>${paths.join('')}</g><circle class="reader-map-ring" cx="400" cy="180" r="17"/><circle class="reader-map-dot" cx="400" cy="180" r="4"/></svg>`;
}

// Editorial groups match complete source paragraphs and preserve their order.
// A changed source paragraph is rendered separately until its group is reviewed.
export function groupStoryBlocks(blocks,groups=[]){
 const result=[];
 for(let i=0;i<blocks.length;){
  const block=blocks[i];
  const match=block.type==='paragraph'&&groups.find(group=>group.length>1&&group.every((text,j)=>blocks[i+j]?.type==='paragraph'&&blocks[i+j].text===text));
  if(!match){result.push(block);i++;continue;}
  const members=blocks.slice(i,i+match.length),seen=new Set(),references=[];
  for(const item of members)for(const ref of item.references||[]){if(!seen.has(ref.url)){seen.add(ref.url);references.push(ref);}}
  result.push({...block,text:members.map(p=>p.text).join('\n\n'),references,source_blocks:members,source_paragraphs:members.map(p=>p.text),paragraph_count:members.length});
  i+=members.length;
 }
 return result;
}

export function createStoryReader({host,dialog,site,year,basemap,reduced,onReturn,onLocate,onRelated,periodHTML}){
 const lifespan=lifespanAt(site,year);
 const interviews=videosForSite(site.site_id);
 const insertedVideos=new Set();
 const inlineVideo=items=>`<section class="reader-interviews reader-inline-interview" id="${insertedVideos.size?'reader-interviews-'+items[0].bvid:'reader-interviews'}"><p class="reader-overline">BOOKSHOP VOICES & SPACES</p><h2>${items.length>1?'书店里的声音与日常':items[0].kind==='访谈'?'听书店里的人说':'走进这间书店'}</h2><div class="${items.length>1?'book-video-inline-group':''}">${videoCards(items,{inline:true})}</div></section>`;
 const photos=site.story_blocks.filter(b=>b.type==='image');
 if(site.story_background)photos.push(site.story_background);
 const scenePhoto=site.story_background||photos.find(b=>/顶棚|橙线|砖墙/.test(b.alt))||photos[0];
 const title=site.story_kind==='独立分店正文'?site.story_title.replace(/^.*?：/,''):site.story_title.replace(site.name+'：','');
 const photoSource=photo=>photo.source_url?`<a href="${esc(photo.source_url)}" target="_blank" rel="noreferrer">${esc(photo.source_title||'照片来源')} ↗</a>`:'';
 const caption=photo=>`${esc(photo.display_caption||photo.alt)}${photo.display_credit?` <span class="reader-photo-credit">${esc(photo.display_credit_label||'摄影')}：${esc(photo.display_credit)}</span>`:''}`;
 const references=block=>(block.references||[]).length?`<aside class="reader-paragraph-references" aria-label="本段相关资料">${block.references.map(r=>`<a href="${esc(r.url)}" target="_blank" rel="noreferrer">${esc(r.title||r.label)} ↗</a>`).join('')}</aside>`:'';
 let passages=[],paragraphs=[],chapter=0,sectionIndex=0,pendingHeading=null;
 const chapters=[{id:'reader-cover',name:'书店'},{id:'reader-start',name:title}];
 const flow=(html,kind,side)=>`<div class="reader-flow ${kind}" data-flow-side="${side}"><div class="reader-flow-content">${html}</div></div>`;
 function flush(){
  if(!paragraphs.length)return;
  sectionIndex++;
  const heading=pendingHeading?`<h2>${esc(pendingHeading.text)}</h2>`:'';
  let html=flow(heading+paragraphs.flatMap(p=>p.source_blocks||[p]).map(p=>`<p data-source-paragraphs="1">${esc(p.text)}</p>${references(p)}`).join(''),'reader-passage'+(pendingHeading?' reader-chapter-unit':''),1);
  if(pendingHeading)html=html.replace('class="reader-flow',`id="${pendingHeading.id}" class="reader-flow`);
  passages.push(html);paragraphs=[];pendingHeading=null;
 }
 for(const block of groupStoryBlocks(site.story_blocks,paragraphGroups[site.story_source]||[])){
  if(block.type==='paragraph'){paragraphs.push(block);flush();const matches=interviews.filter(v=>v.afterText&&block.text.includes(v.afterText)&&!insertedVideos.has(v.bvid));if(matches.length){passages.push(inlineVideo(matches));matches.forEach(v=>insertedVideos.add(v.bvid))}}
  if(block.type==='heading'){flush();chapter++;const id=`reader-chapter-${chapter}`;chapters.push({id,name:block.text});pendingHeading={id,text:block.text}}
  if(block.type==='image'){flush();const index=photos.indexOf(block),side=1;const heading=pendingHeading?`<h2>${esc(pendingHeading.text)}</h2>`:'';const headingId=pendingHeading?.id;passages.push(flow(`${heading}<figure><button class="reader-photo-open" data-photo="${index}" aria-label="放大照片：${esc(block.display_alt||block.alt)}"><img src="${esc(block.src)}" alt="${esc(block.display_alt||block.alt)}" width="${Number(block.width)||1000}" height="${Number(block.height)||750}" loading="lazy" decoding="async"></button><figcaption><p>${caption(block)}</p>${photoSource(block)}</figcaption></figure>`,'reader-photo',side).replace('class="reader-flow',`${headingId?`id="${headingId}" `:''}class="reader-flow`));pendingHeading=null}
 }
 flush();if(pendingHeading)passages.push(`<div id="${pendingHeading.id}" class="reader-flow reader-passage reader-chapter-unit"><div class="reader-flow-content"><h2>${esc(pendingHeading.text)}</h2></div></div>`);
 const related=(site.related_materials||[]).map(r=>`<li><a href="${esc(r.url)}" target="_blank" rel="noreferrer">${esc(r.title)} <span aria-hidden="true">↗</span></a></li>`).join('');
 const otherSites=(site.related_sites||[]).map(r=>{
  const years=lifespanAt(r,year).text;
  const copy=`<span><b>${esc(r.branch_name)}</b><small>${esc(r.relationship)} · ${esc(years)}</small><small>${esc(r.display_address||r.address)}</small></span>`;
  return `<li>${r.available?`<a href="?view=map&site=${encodeURIComponent(r.site_id)}" data-related-site="${esc(r.site_id)}">${copy}<i aria-hidden="true">↗</i></a>`:`<div class="reader-site-pending">${copy}<small>资料整理中</small></div>`}</li>`;
 }).join('');
 const otherPlacesHTML=otherSites?`<section class="reader-related reader-other-places" id="reader-other-places"><h2>这家书店的其他地点</h2><ul>${otherSites}</ul></section>`:'';
 const locationHTML=`<section class="reader-place" id="reader-place">${flow(`<p class="reader-overline">A PLACE IN BEIJING</p><h2>在北京，找到它</h2>${lifespan.evidenceNote?`<p class="reader-date-note">${esc(lifespan.evidenceNote)}</p>`:''}<a class="reader-place-address" href="${esc(site.map_link)}" target="_blank" rel="noreferrer">⌖ ${esc(site.display_address)} ↗</a><a class="reader-map-card" href="${esc(site.map_link)}" target="_blank" rel="noreferrer" aria-label="在地图上查看${esc(site.name)}">${locationDrawing(site,basemap)}<span>在地图上查看 <b aria-hidden="true">↗</b></span></a>`,'reader-place-content',1)}</section><section class="reader-related" id="reader-related"><h2>相关资料</h2><ul>${related}</ul></section>`;
 host.classList.add('has-reader');
 host.innerHTML=`<div class="reader-environment" aria-hidden="true"><img src="${esc(scenePhoto?.src||site.art)}" alt=""><div></div></div><div class="reader-progress" aria-hidden="true"><i></i></div><div class="reader-toolbar"><span>${esc(site.name)}</span></div><nav class="reader-contents" aria-label="故事篇章"><div class="reader-contents-track">${chapters.map((c,i)=>`<button data-chapter="${c.id}"><small>${String(i).padStart(2,'0')}</small>${esc(c.name)}</button>`).join('')}${insertedVideos.size?'<button data-chapter="reader-interviews"><small>▷</small>书店影像</button>':''}<button data-chapter="reader-place"><small>⌖</small>在北京找到它</button>${otherSites?'<button data-chapter="reader-other-places"><small>↗</small>其他地点</button>':''}<button data-chapter="reader-related"><small>↗</small>相关资料</button></div></nav><div class="reader-world"><header class="reader-cover" id="reader-cover"><h1 id="story-title">${esc(site.name)}</h1><div class="reader-lifespan"><span>${esc(lifespan.text)}</span>${lifespan.closed?`<strong class="reader-closed-badge">本址已闭店</strong>`:''}</div><div class="reader-cover-art"><img src="${esc(site.art)}" alt="${esc(site.name)}门头插画"></div><button class="reader-scroll-cue" data-chapter="reader-start"><span>随文字，走进这间书店</span><i aria-hidden="true">↓</i></button></header><article class="reader-narrative" aria-label="${esc(site.story_title)}"><div class="reader-opening" id="reader-start">${flow(`<p class="reader-overline">A BOOKSHOP, A WAY OF LIVING</p><h2>${esc(title)}</h2><span class="reader-hairline" aria-hidden="true"></span>`,'reader-opening-heading',1)}</div>${passages.join('')}</article>${otherPlacesHTML}${locationHTML}<footer class="reader-ending"><img class="reader-ending-art" src="${esc(site.art)}" alt="" aria-hidden="true"><div class="reader-ending-mist" aria-hidden="true"></div>${flow(`<p class="reader-ending-line">一间书店，<br>留在一座城里。</p><button class="reader-return"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16M15 5v16"/></svg><span>返回 ${year} 年地图</span></button>`,'reader-ending-copy',1)}</footer></div>`;

 let still=reduced.matches,raf=0,closed=false,lastPosition=host.scrollTop,scrollLag=0,lastFrame=0;
 const world=host.querySelector('.reader-world'),env=host.querySelector('.reader-environment'),flows=[...host.querySelectorAll('.reader-flow')],bar=host.querySelector('.reader-progress i');
 const shell=document.createElement('div');shell.className='reader-world-shell';world.before(shell);shell.append(world);
 // The closing scene is centred on the whole viewport, independently of the reading column.
 shell.after(world.querySelector('.reader-ending'));
 const contents=host.querySelector('.reader-contents');
 const chapterButtons=[...contents.querySelectorAll('[data-chapter]')];
 // Use document order: related places precede the address section in the story.
 const chapterStops=chapterButtons.map(button=>({button,target:host.querySelector('#'+button.dataset.chapter)})).filter(c=>c.target).sort((a,b)=>a.target.compareDocumentPosition(b.target)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
 const track=contents.firstElementChild;
 chapterStops.forEach(({button})=>track.append(button));
 let activeChapter=null;
 function updateChapters(){
  const focus=host.getBoundingClientRect().top+host.clientHeight*.52;
  let current=chapterStops[0];
  for(const stop of chapterStops){if(stop.target.getBoundingClientRect().top<=focus)current=stop;}
  if(current===activeChapter)return;
  activeChapter=current;
  const currentIndex=chapterStops.indexOf(current);
  chapterStops.forEach(({button},index)=>{
   if(button===current.button)button.setAttribute('aria-current','location');else button.removeAttribute('aria-current');
   button.style.setProperty('--chapter-emphasis',String(index===currentIndex?1:Math.max(.45,.78-Math.abs(index-currentIndex)*.08)));
  });
  const mobile=host.clientWidth<=700,button=current.button;
  // Leading and trailing space allow even the first and last chapter to rest
  // at the centre of the reel, independently of the number of chapters.
  const first=chapterStops[0].button,last=chapterStops[chapterStops.length-1].button;
  track.style.setProperty('--chapter-leading',`${Math.max(0,(mobile?contents.clientWidth-first.offsetWidth:contents.clientHeight-first.offsetHeight)/2)}px`);
  track.style.setProperty('--chapter-trailing',`${Math.max(0,(mobile?contents.clientWidth-last.offsetWidth:contents.clientHeight-last.offsetHeight)/2)}px`);
  contents.scrollTo({top:mobile?0:button.offsetTop-contents.clientHeight/2+button.offsetHeight/2,left:mobile?button.offsetLeft-contents.clientWidth/2+button.offsetWidth/2:0,behavior:still||reduced.matches?'instant':'smooth'});
 }

 const lightbox=document.createElement('dialog');lightbox.className='reader-lightbox';lightbox.setAttribute('aria-label','照片与图注');document.body.append(lightbox);
 const disposeVideos=bindVideoCards(host);
 let photoFocus=null;
 function closePhoto(){lightbox.close();photoFocus?.focus({preventScroll:true})}
 function setStill(){const effective=still||reduced.matches;host.dataset.still=String(effective);update()}
 function update(now=performance.now()){
  raf=0;if(closed)return;
  const h=host.clientHeight,top=host.getBoundingClientRect().top,isStill=still||reduced.matches;if(!h)return;
  const position=host.scrollTop;
  const dt=Math.min(64,Math.max(1,now-lastFrame||16));lastFrame=now;
  const delta=position-lastPosition;lastPosition=position;
  // Native scroll remains responsive; a short settling motion adds weight to the reading plane.
  const decay=Math.exp(-dt/145);
  scrollLag=isStill?0:clamp((scrollLag+delta*.15)*decay,-28,28);
  bar.style.transform=`scaleX(${clamp(position/Math.max(1,host.scrollHeight-h))})`;
  // One diagonal path for all reading units. The untransformed wrapper anchors
  // progress, so text and photographs share direction and remain reversible.
  const width=host.clientWidth,reach=Math.min(180,width*.125);
  const narrativeFlows=flows.filter(n=>n.closest('.reader-narrative'));
  // Breathing room follows the current content height. With it centred,
  // the next unit begins at the lower edge of the viewport.
  for(let i=0;i<narrativeFlows.length;i++){
   const current=narrativeFlows[i];
   const gap=Math.max(h*.25,h*.46-current.offsetHeight/2);
   current.style.marginBottom=`${gap.toFixed(1)}px`;
  }
  const pose=(node,enter,leave)=>{
   const phase=enter-leave,depth=phase*phase;
   // An open spatial arc: position and depth change together, while vertical
   // strokes remain upright. The plane shears gently instead of spinning in place.
   const x=reach*(.92*phase+.16*depth),y=10*phase+scrollLag;
   node.style.transform=isStill?'none':`perspective(1800px) translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${(-65*depth).toFixed(2)}px) rotateY(${(-10*phase).toFixed(3)}deg) skewY(${(5*phase).toFixed(3)}deg)`;
   node.style.opacity=isStill?'1':String(1-.88*ease(Math.abs(phase)));
   node.style.filter='none';
  };
  for(const wrapper of flows){
   const rect=wrapper.getBoundingClientRect(),t=rect.top-top,b=rect.bottom-top;
   // Every unit follows its centre along the same path. Tall content keeps
   // a reading plateau while its lines pass through the viewport.
   const centre=(t+b)/2,travel=centre-h*.5;
   const hold=Math.max(0,(rect.height-h*.58)/2);
   const progress=clamp((Math.abs(travel)-hold)/(h*.57));
   const enter=travel>0?progress:0,leave=travel<0?progress:0;
   pose(wrapper.firstElementChild,enter,leave);
   wrapper.dataset.flowPhase=enter>0?'enter':leave>0?'exit':'reading';
  }
  env.style.setProperty('--scene-shift',`${isStill?0:clamp(position/Math.max(host.scrollHeight,1),0,1)*-70}px`);
  updateChapters();
  // The cover title, lifespan and illustration travel together.
  const cover=host.querySelector('.reader-cover');
  pose(cover,0,clamp(position/(Math.max(h,cover.offsetHeight)*.95)));
  if(!isStill&&Math.abs(scrollLag)>.08)raf=requestAnimationFrame(update);
 }
 function schedule(){if(!raf)raf=requestAnimationFrame(update)}
 host.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',onResize);
 function fitHeadings(){
  const headings=host.querySelectorAll('.reader-opening h2,.reader-chapter-unit h2,.reader-photo h2,.reader-place h2,.reader-related h2,.reader-inline-interview h2');
  for(const heading of headings){
   heading.style.fontSize='';
   const available=heading.clientWidth;
   if(available&&heading.scrollWidth>available){
    const base=parseFloat(getComputedStyle(heading).fontSize);
    heading.style.fontSize=`${Math.floor(base*available/heading.scrollWidth*10)/10}px`;
   }
  }
 }
 function onResize(){fitHeadings();activeChapter=null;schedule()}
 fitHeadings();
 document.fonts?.ready.then(()=>{if(!closed){fitHeadings();schedule()}});
 const resize=new ResizeObserver(schedule);resize.observe(world);
 function preference(){still=reduced.matches;setStill()}reduced.addEventListener('change',preference);
 host.querySelectorAll('[data-chapter]').forEach(button=>button.onclick=()=>{closeActiveVideo();const target=host.querySelector('#'+button.dataset.chapter);if(!target)return;const unit=target.matches('.reader-flow')?target:target.querySelector('.reader-flow')||target;const rect=unit.getBoundingClientRect();const offset=target.id==='reader-cover'?0:Math.max(host.clientWidth<=700?150:90,(host.clientHeight-rect.height)/2);host.scrollTo({top:rect.top-host.getBoundingClientRect().top+host.scrollTop-offset,behavior:still||reduced.matches?'instant':'smooth'})});
 host.querySelectorAll('[data-related-site]').forEach(link=>link.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();onRelated?.(link.dataset.relatedSite)});
 host.querySelectorAll('[data-locate]').forEach(button=>button.onclick=onLocate);
 host.querySelector('.reader-return').onclick=onReturn;
 host.querySelectorAll('[data-photo]').forEach(button=>button.onclick=()=>{
  closeActiveVideo();const photo=photos[Number(button.dataset.photo)];photoFocus=button;
  lightbox.innerHTML=`<button class="reader-photo-close" aria-label="关闭照片，继续阅读">继续阅读 ×</button><img src="${esc(photo.src)}" alt="${esc(photo.display_alt||photo.alt)}"><div><p>${caption(photo)}</p>${photoSource(photo)}</div>`;
  lightbox.querySelector('button').onclick=closePhoto;lightbox.showModal();
 });
 lightbox.addEventListener('cancel',e=>{e.preventDefault();closePhoto()});
 function pointer(e){if(e.pointerType==='mouse'&&!e.buttons&&!still&&!reduced.matches){host.style.setProperty('--reader-mx',`${(e.clientX/innerWidth-.5)*5}px`);host.style.setProperty('--reader-my',`${(e.clientY/innerHeight-.5)*7}px`)}}
 function resetPointer(){host.style.setProperty('--reader-mx','0px');host.style.setProperty('--reader-my','0px')}
 host.addEventListener('pointermove',pointer,{passive:true});host.addEventListener('pointerleave',resetPointer);
 setStill();
 return {refresh:schedule,isStill:()=>still,destroy(){disposeVideos();closed=true;cancelAnimationFrame(raf);resize.disconnect();host.removeEventListener('scroll',schedule);window.removeEventListener('resize',onResize);reduced.removeEventListener('change',preference);host.removeEventListener('pointermove',pointer);host.removeEventListener('pointerleave',resetPointer);lightbox.remove();host.classList.remove('has-reader');resetPointer()}};
}
