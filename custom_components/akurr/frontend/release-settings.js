import {esc, icon} from "./helpers.js?v=0.2.0-beta.1";
import {configuredSources, releaseTabs, sourceSettings} from "./release-options.js?v=0.2.0-beta.1";

export const releaseEditorStyles = `
  .release-editor {padding: 15px 0 16px; font-size:.875rem; line-height:1.45}
  .release-editor * {box-sizing:border-box}
  .release-editor h3,.release-editor p {margin:0}
  .release-editor h3 {font-size:.94rem;font-weight:650}
  .release-editor p {font-size:.875rem;line-height:1.5;margin:6px 0 12px}
  .release-editor .release-heading {display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin:15px 0 8px}
  .release-editor .release-actions {display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap}
  .release-editor button {display:inline-flex;align-items:center;justify-content:center;gap:5px;border:0;background:transparent;
    color:var(--primary-color);cursor:pointer;font:inherit;font-weight:600;min-height:44px;padding:0 6px;border-radius:8px}
  .release-editor button:hover {background:var(--secondary-background-color)}
  .release-editor :focus-visible {outline:2px solid var(--primary-color);outline-offset:-1px}
  .release-editor .icon {width:17px;height:17px;flex:none}
  .release-editor .add-source {padding:0 11px;background:color-mix(in srgb,var(--primary-color) 11%,transparent)}
  .release-editor .source-choice,.release-editor .source-entry,.release-editor .source-subset {overflow-wrap:anywhere}
  .release-editor .source-choice,.release-editor .source-entry {display:flex;gap:6px;align-items:center;justify-content:space-between;min-height:60px;padding:0 8px 0 12px}
  .release-editor .source-choice + .source-choice {border-top:1px solid var(--divider-color)}
  .release-editor .source-list {display:grid;gap:8px}
  .release-editor .source-card,.release-editor .source-picker {border:1px solid var(--divider-color);border-radius:11px;overflow:hidden}
  .release-editor .source-picker {margin-bottom:14px;background:var(--primary-background-color);border-color:color-mix(in srgb, var(--primary-color) 55%, var(--divider-color))}
  .release-editor .source-picker p {padding:12px 12px 0;margin:0 0 3px}
  .release-editor .source-meta {display:grid;gap:1px;min-width:0;overflow-wrap:anywhere;padding-block:8px}
  .release-editor .source-meta strong {font-size:.94rem}
  .release-editor .source-meta small {color:var(--secondary-text-color);font-size:.81rem}
  .release-editor .source-entry label {flex:1}
  .release-editor .source-entry button {font-size:.8125rem;font-weight:500;flex:none;color:var(--secondary-text-color)}
  .release-editor .source-entry button[aria-expanded=true] {color:var(--primary-color)}
  .release-editor .source-entry button[aria-expanded=true] .icon {transform:rotate(180deg)}
  .release-editor .source-subset {padding:0 12px 5px;background:var(--primary-background-color);border-top:1px solid var(--divider-color)}
  .release-editor .source-subset h4 {margin:13px 0 0;font-size:.81rem;color:var(--secondary-text-color)}
  .release-editor .source-subset .release-actions {border-top:1px solid var(--divider-color);margin-top:8px}
  .release-editor label {display:flex;align-items:center;gap:9px;min-width:0;min-height:44px;cursor:pointer;overflow-wrap:anywhere}
  .release-editor label input {margin:0;width:18px;height:18px;flex:none}
  .release-editor .release-choices {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(126px,100%),1fr));gap:4px}
  .release-editor .source-subset .release-choices {grid-template-columns:repeat(auto-fit,minmax(min(135px,100%),1fr))}
  .release-editor .tab-toggle {padding:0 9px;border-radius:8px;border:1px solid var(--divider-color)}
  .release-editor .tab-toggle:has(input:checked) {background:color-mix(in srgb,var(--primary-color) 7%,transparent);border-color:color-mix(in srgb,var(--primary-color) 43%,var(--divider-color))}
  .release-editor .source-picker {max-height:300px;overflow:auto}
  .release-editor .remove-source {font-size:.8125rem;color:var(--secondary-text-color);font-weight:500}
  .release-editor .release-summary {margin:13px 0 0;font-size:.8125rem}
  .release-editor .attention {color:var(--primary-color)}
  @media(max-width:450px){.release-editor .source-entry {flex-wrap:wrap;gap:0 4px}.release-editor .source-entry button{padding-inline:3px}}
`;

const description = source => Object.entries(releaseTabs).filter(([id])=>source.groups.some(g=>g.tab===id))
  .map(([,label])=>label).join(" · ");
const check = (key, value, label, checked, id = "") =>
  `<label class="${key==="tab"?"tab-toggle":""}"><input type="checkbox" data-release="${key}" data-source="${esc(id)}" value="${esc(value)}" ${checked?"checked":""}>${esc(label)}</label>`;

function renderSource(source, expanded) {
  const id = esc(source.id);
  const scope = source.visibleGroups.length === source.groups.length ? "All categories" :
    `${source.visibleGroups.length} of ${source.groups.length}`;
  const groups = Object.entries(releaseTabs).map(([tab,name]) => {
    const choices = source.groups.filter(group => group.tab === tab);
    if (!choices.length) return "";
    return `<h4>${name}</h4><div class="release-choices">${choices.map(group =>
      check("group", group.id, group.label, source.visibleGroups.includes(group), source.id)).join("")}</div>`;
  }).join("");
  return `<div class="source-card">
    <div class="source-entry">
      <label><input type="checkbox" data-release="enable" data-source="${id}" aria-label="Show ${esc(source.name)}" ${source.enabled?"checked":""}>
        <span class="source-meta"><strong>${esc(source.name)}</strong><small>${esc(description(source))}</small></span></label>
      <button type="button" data-source="${id}" data-source-action="expand" aria-label="Categories for ${esc(source.name)}" aria-expanded="${expanded}">${scope} ${icon("chevronDown")}</button>
    </div>
    ${expanded?`<div class="source-subset" role="group" aria-label="${esc(source.name)} categories">
      ${groups}
      <div class="release-actions">
        <button type="button" data-source-action="all" data-source="${id}">${source.visibleGroups.length===source.groups.length?"Clear all":"Select all"}</button>
        <button type="button" class="remove-source" data-source-action="remove" data-source="${id}">Remove from card</button>
      </div>
    </div>`:""}
  </div>`;
}

export function renderReleaseSettings(settings, indexers, ui) {
  if (!indexers) return '<p role="status">Loading Prowlarr indexers…</p>';
  const list = configuredSources(settings, indexers);
  const available = indexers.filter(source => !list.some(saved => saved.id === source.id));
  const active = list.filter(source => source.enabled && source.visibleGroups.some(group => settings.tabs.includes(group.tab)));
  const tabs = settings.tabs.filter(tab => active.some(s => s.visibleGroups.some(g => g.tab===tab)));
  const message = !settings.tabs.length ? "Tick a tab to show releases." : !active.length ?
    "Choose an indexer with a category in one of the selected tabs." :
    `Showing ${tabs.map(id=>releaseTabs[id]).join(", ")} from ${active.length} indexer${active.length===1?"":"s"}.`;
  return `<div class="release-editor">
    ${settings.sources.length>list.length?`<div role="status"><p class="attention">One or more saved indexers are unavailable. Check Prowlarr or remove the missing entries and add them again.</p>
    <button type="button" data-source-action="cleanup">Remove missing entries</button></div>`:""}
    <h3>Visible tabs</h3>
    <p>Tick the tabs you want everyone using this card to see.</p>
    <div class="release-choices" role="group" aria-label="Visible release tabs">${Object.entries(releaseTabs).map(([id,name]) =>
      check("tab", id, name, settings.tabs.includes(id))).join("")}</div>
    <div class="release-heading"><h3>Indexers</h3>
      ${available.length && settings.sources.length<32?`<button type="button" class="add-source" data-source-action="picker" aria-expanded="${ui.picker}">${icon(ui.picker?"close":"plus")} ${ui.picker?"Cancel":"Add indexer"}</button>`:""}
    </div>
    ${!indexers.length?`<p>No enabled torrent indexers with movie or TV categories were found in Prowlarr.</p>`:""}
    ${settings.sources.length>=32?"<p>Up to 32 indexers per card. Remove an entry to add another.</p>":""}
    ${ui.picker && available.length ? `<div class="source-picker"><p>Choose an enabled torrent indexer from Prowlarr.</p>${available.map(item =>
      `<div class="source-choice"><span class="source-meta"><strong>${esc(item.name)}</strong><small>${esc(description(item))} · ${item.groups.length} categories</small></span>
        <button type="button" data-source-action="add" data-source="${esc(item.id)}" aria-label="Add ${esc(item.name)}">${icon("plus")} Add</button></div>`).join("")}</div>` : ""}
    <div class="source-list">${list.map(source=>renderSource(source,ui.expanded===source.id)).join("")}</div>
    <p role="status" class="release-summary ${active.length?"":"attention"}">${esc(message)}</p>
    <p>Open the categories next to an indexer to pick specific releases. To connect a new site, add it in Prowlarr first and refresh the list here.</p>
  </div>`;
}

function toggled(list, value, enabled) {
  const next = new Set(list);
  if (enabled) next.add(value);
  else next.delete(value);
  return [...next];
}

export function editReleaseSettings(settings, indexers, el) {
  const {source:id, sourceAction, release} = el.dataset;
  if (release === "tab" && Object.hasOwn(releaseTabs,el.value)) {
    const chosen = toggled(settings.tabs, el.value, el.checked);
    return {...settings,tabs:Object.keys(releaseTabs).filter(tab=>chosen.includes(tab))};
  }
  if (sourceAction==="cleanup") return {...settings,sources:settings.sources.filter(item=>indexers.some(s=>s.id===item.id))};
  const source = indexers.find(source=>source.id===id);
  if (!source) return settings;
  const sources = [...settings.sources];
  const index = sources.findIndex(item=>item.id===id);
  if (sourceAction==="add" && index===-1) sources.push(sourceSettings(source));
  else if (index===-1) return settings;
  else if (sourceAction==="remove") sources.splice(index,1);
  else {
    const saved = sources[index];
    let groups = saved.groups;
    if (release==="group" && source.groups.some(item=>item.id===el.value)) groups = toggled(groups,el.value,el.checked);
    if (sourceAction==="all") groups = source.groups.every(item=>groups.includes(item.id))?[]:sourceSettings(source).groups;
    sources[index] = {...saved,groups,enabled:release==="enable"?el.checked:saved.enabled};
  }
  return {...settings,sources};
}
