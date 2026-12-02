// 入口与年份边界由地点审核表明确指定；旧 site_id 继续用于详情与关联。
export function isMapEntry(site, year) {
  const range = site.navigation?.map_years;
  return (!range || (year >= range[0] && year <= range[1])) &&
    Number.isFinite(site.longitude) && Number.isFinite(site.latitude);
}

export function mainEntries(sites, year = 2026) {
  return sites.filter(site => isMapEntry(site, year));
}

export function locateYear(site, year) {
  const range = site.navigation?.map_years;
  return range ? Math.max(range[0], Math.min(range[1], year)) : year;
}
