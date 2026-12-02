import { bookstoreVideos } from './bookstore-videos.js?v=20261130-main-entries-final';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const duration=s=>{const n=Math.round(s),m=Math.floor(n/60),sec=String(n%60).padStart(2,'0');return m>=60?`${Math.floor(m/60)}:${String(m%60).padStart(2,'0')}:${sec}`:`${m}:${sec}`};
const publication=v=>v.publishedLabel||`${v.published} 发布`;
export const videosForSite=id=>bookstoreVideos.filter(v=>v.siteIds.includes(id));
let activeVideo=null;
export function closeActiveVideo(){activeVideo?.()}
export function videoCards(items,{inline=false}={}){return items.map(v=>`<article class="book-video-card"${inline?' data-inline-video="true"':''}><button class="book-video-poster" data-video="${esc(v.bvid)}" aria-label="观看${esc(v.kind||"访谈")}：${esc(v.place)}" aria-expanded="false"><img src="${esc(v.poster)}" alt="${esc(v.place)}${esc(v.kind||"访谈")}封面" loading="lazy" referrerpolicy="no-referrer"><span aria-hidden="true">▷</span><small>${duration(v.duration)}</small></button><p class="book-video-place">${esc(v.context)}</p><h3><a href="${esc(v.url)}" target="_blank" rel="noreferrer">${esc(v.title)} ↗</a></h3><p class="book-video-credit">${esc(v.publisher)} · ${esc(publication(v))}</p>${inline?'':v.siteIds.length?`<a class="book-video-detail-link" href="?view=map&amp;site=${encodeURIComponent(v.siteIds[0])}" data-video-site="${esc(v.siteIds[0])}">已进入书店详情 · 查看正文</a>`:'<p class="book-video-archive-status">仅在影像集合 · 详情待接</p>'}</article>`).join('')}
function mountMedia(stage,v){
 if(v.type==='native'){
  const video=document.createElement('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.src=v.mediaUrl;video.poster=v.poster||'';video.setAttribute('aria-label',v.title);stage.append(video);video.addEventListener('error',()=>{const note=document.createElement('p');note.className='book-video-error';note.textContent='视频暂时无法加载，可通过下方链接前往原站观看';stage.append(note)},{once:true});
  video.play().catch(error=>{if(error.name!=='NotAllowedError'||!video.isConnected)return;const note=document.createElement('p');note.className='book-video-play-note';note.textContent='点击播放器中的播放按钮继续';stage.append(note);video.addEventListener('play',()=>note.remove(),{once:true})});
 }else{
  const iframe=document.createElement('iframe');iframe.title=v.title;iframe.src=`https://player.bilibili.com/player.html?bvid=${encodeURIComponent(v.bvid)}&autoplay=1&poster=1&danmaku=0`;iframe.allow='autoplay; fullscreen; picture-in-picture; encrypted-media';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';stage.append(iframe);
 }
}
function unmountMedia(stage){const video=stage.querySelector('video');if(video){video.pause();video.removeAttribute('src');video.load()}stage.replaceChildren()}
function openInlineVideo(v,button){
 closeActiveVideo();
 const card=button.closest('.book-video-card'),host=card.closest('.has-reader');
 const openingPosition=host?.scrollTop;
 let readerMoved=false;
 const noteReaderMove=e=>{if(e.type!=='keydown'||['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))readerMoved=true};
 for(const type of ['wheel','touchmove','keydown'])host?.addEventListener(type,noteReaderMove,{passive:true});
 const panel=document.createElement('div');panel.className='book-video-inline-player';
 panel.innerHTML=`<div class="book-video-stage${v.type==='native'?' is-portrait':''}"></div><div class="book-video-inline-controls"><button class="book-video-collapse" aria-label="收起视频，继续阅读">收起视频 ↑</button><a href="${esc(v.url)}" target="_blank" rel="noreferrer">前往原视频 ↗</a></div>`;
 button.hidden=true;button.setAttribute('aria-expanded','true');button.after(panel);card.dataset.expanded='true';host?.classList.add('has-inline-video');
 const stage=panel.querySelector('.book-video-stage');
 function fitPortrait(){if(v.type!=='native')return;const bottom=Math.min(window.innerHeight,host?.getBoundingClientRect().bottom??window.innerHeight);const top=stage.getBoundingClientRect().top;const controls=panel.querySelector('.book-video-inline-controls').getBoundingClientRect().height;stage.style.height=`${Math.max(120,Math.min(650,window.innerHeight*.65,bottom-Math.max(0,top)-controls-16))}px`}
 fitPortrait();window.addEventListener('resize',fitPortrait);
 let finished=false;
 function close(preservePosition=false){if(finished)return;finished=true;window.removeEventListener('resize',fitPortrait);const position=readerMoved?host?.scrollTop:openingPosition;for(const type of ['wheel','touchmove','keydown'])host?.removeEventListener(type,noteReaderMove);unmountMedia(panel);panel.remove();button.hidden=false;button.setAttribute('aria-expanded','false');delete card.dataset.expanded;host?.classList.remove('has-inline-video');if(activeVideo===close)activeVideo=null;if(preservePosition&&host?.isConnected){host.scrollTo({top:position,behavior:'instant'});requestAnimationFrame(()=>{if(host.isConnected&&!activeVideo)host.scrollTo({top:position,behavior:'instant'})})}}
 activeVideo=close;
 panel.querySelector('button').onclick=()=>{close(true);button.focus({preventScroll:true})};
 mountMedia(panel.querySelector('.book-video-stage'),v);
 return close;
}
export function openVideo(v,trigger){
 closeActiveVideo();
 const focus=trigger||document.activeElement;
 const scrollNodes=[];for(let n=focus?.parentElement;n;n=n.parentElement)if(n.scrollHeight>n.clientHeight)scrollNodes.push([n,n.scrollTop]);
 const modal=document.createElement('dialog');modal.className='book-video-modal';modal.setAttribute('aria-label',v.place+(v.kind||'访谈'));
 modal.innerHTML=`<div class="book-video-bar"><span>${esc(v.place)}</span><button class="book-video-close" aria-label="关闭视频，返回原位置">返回 ×</button></div><div class="book-video-stage${v.type==='native'?' is-portrait':''}"></div><div class="book-video-details"><h2>${esc(v.title)}</h2><p>${esc(v.publisher)} · ${esc(publication(v))} · ${duration(v.duration)}</p><p>${esc(v.context)}</p><a href="${esc(v.url)}" target="_blank" rel="noreferrer">${v.type==='native'?'阅读来源原文':'前往哔哩哔哩观看'} ↗</a><small>播放也可通过上方原站链接打开</small></div>`;
 document.body.append(modal);
 const stage=modal.querySelector('.book-video-stage');
 mountMedia(stage,v);
 let finished=false;
 function close(){if(finished)return;finished=true;unmountMedia(stage);modal.close();modal.remove();if(activeVideo===close)activeVideo=null;if(focus?.isConnected)focus.focus({preventScroll:true});for(const [node,top] of scrollNodes)if(node.isConnected)node.scrollTop=top}
 activeVideo=close;
 modal.querySelector('.book-video-close').onclick=close;
 modal.addEventListener('cancel',e=>{e.preventDefault();close()});
 modal.addEventListener('close',close);
 modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
 modal.showModal();modal.querySelector('.book-video-close').focus({preventScroll:true});
 return close;
}
export function bindVideoCards(host){
 let closeActive;
 function click(e){const button=e.target.closest('[data-video]');if(!button||!host.contains(button))return;const v=bookstoreVideos.find(item=>item.bvid===button.dataset.video);if(v){closeActive?.();closeActive=button.closest('[data-inline-video]')?openInlineVideo(v,button):openVideo(v,button)}}
 host.addEventListener('click',click);
 return ()=>{host.removeEventListener('click',click);closeActive?.()};
}
export function openVideoArchive(trigger,onOpenSite){
 const modal=document.createElement('dialog');modal.className='book-video-archive';modal.setAttribute('aria-label','北京书店影像');
 modal.innerHTML=`<div class="book-video-bar"><h2>书店影像</h2><button class="book-video-close" aria-label="关闭书店影像">返回 ×</button></div><p class="book-video-intro">「书店还在」· 搜朴纪录片实验室<br>六段在北京的相遇，发表于2022年。</p><div class="book-video-grid">${videoCards(bookstoreVideos.filter(v=>v.collection==='书店还在'))}</div><h2>走进书店</h2><p class="book-video-intro">跟随来客的镜头，看书架与阅读空间。</p><div class="book-video-grid">${videoCards(bookstoreVideos.filter(v=>v.collection==='空间探店'))}</div><h2>书店采访</h2><div class="book-video-grid">${videoCards(bookstoreVideos.filter(v=>v.collection==='书店采访'))}</div><h2>书店还在 · 更多访谈</h2><div class="book-video-grid">${videoCards(bookstoreVideos.filter(v=>v.collection==='书店还在·续篇'))}</div><h2>环境与活动</h2><p class="book-video-intro">在书架、阅读空间与活动现场停留片刻。</p><div class="book-video-grid">${videoCards(bookstoreVideos.filter(v=>v.collection==='环境与活动'))}</div>`;
 document.body.append(modal);const dispose=bindVideoCards(modal);
 let finished=false;function close(){if(finished)return;finished=true;dispose();modal.close();modal.remove();trigger?.focus({preventScroll:true})}
 modal.querySelectorAll('[data-video-site]').forEach(link=>link.onclick=e=>{if(!onOpenSite)return;e.preventDefault();const id=link.dataset.videoSite;close();onOpenSite(id)});
 modal.querySelector('.book-video-close').onclick=close;modal.addEventListener('cancel',e=>{e.preventDefault();close()});modal.addEventListener('close',close);modal.showModal();
}
