// Card preferences are separate from the temporary filters on the Releases tab.
export const releaseTabs = {movies:"Movies", tv:"TV shows", animation:"Animation"};
export const releaseLanguages = {LT:"Lithuanian", EN:"English", RU:"Russian", PL:"Polish", DE:"German",
  FR:"French", ES:"Spanish", UA:"Ukrainian", IT:"Italian", PT:"Portuguese", NL:"Dutch", JA:"Japanese",
  KO:"Korean", ZH:"Chinese", LV:"Latvian", ET:"Estonian", CS:"Czech", HI:"Hindi", TR:"Turkish"};

export function releaseSettings(saved, indexers) {
  if (!saved) return {tabs:Object.keys(releaseTabs), sources:indexers.filter(source=>source.default).map(sourceSettings)};
  return {
    tabs:Object.keys(releaseTabs).filter(tab=>Array.isArray(saved.tabs) && saved.tabs.includes(tab)),
    sources:Array.isArray(saved.sources) ? saved.sources.filter(s=>s && typeof s.id==="string" && Array.isArray(s.groups)) : [],
  };
}

export function releaseQuery(saved, category) {
  const query = {kind:"release_feed", category:category || "movies"};
  if (!saved) return query;
  const settings = releaseSettings(saved, []);
  query.release_tabs = settings.tabs;
  query.release_sources = settings.sources.filter(s=>s.enabled && s.groups.length).map(({id,groups})=>({id,groups}));
  return query;
}

export function feedKey(row) {
  return `feed:${row.indexer_id}:${row.id}`;
}

export function sourceSettings(source) {
  return {id:source.id, enabled:true, groups:source.groups.map(group => group.id)};
}

export function configuredSources(settings, indexers) {
  const sources = [];
  for (const saved of settings.sources) {
    const source = indexers.find(item => item.id === saved.id);
    if (!source || sources.some(item => item.id === saved.id)) continue;
    sources.push({...source, enabled:saved.enabled,
      visibleGroups:source.groups.filter(group => saved.groups.includes(group.id))});
  }
  return sources;
}

// IDs are local to an indexer. A matching category number on another source is unrelated.
export function releaseFeed(data, settings, requestedTab, filter) {
  const sources = configuredSources(settings, data.indexers || []).filter(s => s.enabled);
  const tabs = Object.keys(releaseTabs).filter(tab => settings.tabs.includes(tab)
    && sources.some(source => source.visibleGroups.some(group => group.tab === tab)));
  const category = tabs.includes(requestedTab) ? requestedTab : tabs[0];
  const options = sources.filter(source => source.visibleGroups.some(group => group.tab === category));
  const indexer = options.some(source => source.id === filter.indexer) ? filter.indexer : "";
  const available = options.filter(source => !indexer || source.id === indexer);
  const groups = available.flatMap(source => source.visibleGroups.filter(group => group.tab === category)
    .map(group => ({...group, source:source.name, key:source.id+"/"+group.id})));
  const byKey = new Map(groups.map(group => [group.key, group]));
  const selectedGroups = filter.groups.filter(id => byKey.has(id));
  const rows = [];
  for (const row of data[category] || []) {
    const source = available.find(item => item.id === row.indexer_id);
    if (!source) continue;
    const matches = (row.group_ids || []).map(id=>byKey.get(source.id+"/"+id)).filter(Boolean);
    let group = matches.find(item=>selectedGroups.includes(item.key)) || matches[0];
    if (!group && row.group_ids?.includes("other") &&
        source.groups.filter(item=>item.tab===category).every(item=>source.visibleGroups.includes(item))) {
      group = {source:source.name,label:""};
    }
    if (group) rows.push({...row,group,languages:row.languages || []});
  }
  const languages = [...new Set(rows.flatMap(row => row.languages))].sort((a,b) =>
    (releaseLanguages[a] || a).localeCompare(releaseLanguages[b] || b));
  const language = languages.includes(filter.language) ? filter.language : "";
  const visible = rows.filter(row => (!language || row.languages.includes(language)) &&
    (!selectedGroups.length || selectedGroups.includes(row.group.key)));
  visible.sort((a,b) => b.published - a.published);
  return {tabs, category, options, groups, languages, rows:visible,
    filters:{indexer, language, groups:selectedGroups}};
}
