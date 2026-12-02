const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,'');

export function searchBookstores(sites,query){
 const terms=String(query??'').trim().split(/\s+/).filter(Boolean).map(normalize);
 if(!terms.length)return sites;
 return sites.filter(site=>{
  const text=[site.name,site.brand_name,site.branch_name,site.full_address,...(site.aliases||[])].map(normalize).join(' ');
  return terms.every(term=>text.includes(term));
 });
}
