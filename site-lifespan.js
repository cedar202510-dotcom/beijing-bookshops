// This address's reviewed event date; source-presence dates have their own note.
const yearOf=value=>{const match=String(value??'').match(/^\d{4}/);return match?Number(match[0]):null};
const dateLabel=value=>{
 const match=String(value??'').match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
 return match?`${match[1]}年${match[2]?Number(match[2])+'月':''}${match[3]?Number(match[3])+'日':''}`:String(value||'');
};
const eventLabels={opening:'开业',inferred_site_opening_year:'开业',opening_year_confirmed:'开业',formal_opening:'正式开放',trial_opening:'试营业',reopening:'重开',reported_opening:'开业（报道口径）',relocation:'迁入'};
export function lifespanAt(site,year){
 const periods=site.operating_periods||[];
 const startYear=p=>yearOf(p.start||p.start_label||p.first_confirmed_at_site||p.start_upper_bound);
 const eligible=periods.filter(p=>startYear(p)===null||startYear(p)<=year);
 const period=[...(eligible.length?eligible:periods)].sort((a,b)=>(startYear(a)||0)-(startYear(b)||0)).at(-1)||{};
 const review=site.opening_review;
 const event=review?.event_type;
 const verified=review?.verified_event_date;
 const opening=review?yearOf(verified):yearOf(period.start||period.start_label);
 const end=yearOf(period.end),upper=yearOf(period.end_upper_bound);
 const closed=(end??upper)!==null&&year>=(end??upper);
 let start=review?.pending_label||'开业时间待核',note='';
 if(review){
  if(verified&&eventLabels[event]){
   const precision=review.event_precision;
   const value=precision==='year'?verified.slice(0,4):precision==='month'?verified.slice(0,7):verified;
   let date=dateLabel(value);
   if(precision==='year'&&/年[春夏秋冬]/.test(period.start_label||''))date=period.start_label;
   const label=event==='relocation'&&/重开/.test(review.suggested_label||'')?'迁址重开':eventLabels[event];
   start=`${date}${review.display_event_label||label}`;
   const trial=review.trial_opening_date||(event==='formal_opening'&&period.start!==verified?period.start:null);
   if(trial&&trial!==verified)note=`${period.start_label||dateLabel(trial)}试营业。`;
   if(event==='reported_opening')note=review.notes||'';
  }else{
   note=`资料记录：${review.suggested_label||dateLabel(review.first_confirmed_at_site)}。${review.first_confirmed_meaning||''}`;
  }
 }else if(opening){
  start=period.formal_opening_date?`${dateLabel(period.formal_opening_date)}正式开放`:`${dateLabel(period.start||period.start_label)}开业`;
 }else if(period.first_confirmed_at_site){
  note=`资料记录：${dateLabel(period.first_confirmed_at_site)}。${period.first_confirmed_meaning||''}`;
 }
 if(review?.display_note)note=review.display_note;
 const ending=closed?(review?.closing_display_label||(end?`${end}年闭店`:`至${upper}年已闭店`)):'';
 return {text:`${start}${ending?' · '+ending:''}`,evidenceNote:note,closed,openingYear:opening,closingYear:closed?end:null,
  status:closed?(end?`${end} 本址闭店`:`至 ${upper} 本址已闭店`):opening===year?`当年${eventLabels[event]||'开业'}`:'',
  approximateClosure:closed&&!end};
}
