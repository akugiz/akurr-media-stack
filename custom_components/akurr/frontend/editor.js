import {PAGES, TV_SKIP_SETTINGS, esc, icon, tvSkipSetting} from "./helpers.js?v=0.2.0-beta.1";
import {jellyfinShortcuts} from "./jellyfin-library.js?v=0.2.0-beta.1";
import {managerFolderOptions, managerShortcuts} from "./library-filters.js?v=0.2.0-beta.1";
import {CARD_COLOR_GROUPS, CARD_COLOR_KEYS, cardColorOverrides, isCardColor} from "./appearance.js?v=0.2.0-beta.1";
import {EXPLORE_PAGE_SETTINGS, explorePageSetting} from "./discover-view.js?v=0.2.0-beta.1";

import {editOverview, overviewEnabled, renderOverviewSettings} from "./overview-options.js?v=0.2.0-beta.1";
import {releaseSettings} from "./release-options.js?v=0.2.0-beta.1";
import {editReleaseSettings, renderReleaseSettings, releaseEditorStyles} from "./release-settings.js?v=0.2.0-beta.1";

const REQUEST_TYPES = [["movie", "Movie defaults (Radarr)"], ["tv", "TV defaults (Sonarr)"]];
const MANAGER_SERVICES = [["radarr", "Radarr", "film"], ["sonarr", "Sonarr", "tv"]];
const TAB_MODES = [["everyone", "Everyone"], ["admins", "Admins only"], ["users", "Selected users"], ["hidden", "Hidden"]];
const ACCESS_GROUPS = [
  ["seerr", "Seerr requests", "Request movies and seasons. Members can track their own new requests. Only admins see all requests."],
  ["jellyfin", "Jellyfin library", "Browse movies and TV shows. Link a profile below to use that person’s Jellyfin library permissions."],
  ["jellystat", "Playback", "See live streams and history. Members need a linked Jellyfin profile for personal statistics."],
];

const EDITOR_CSS = `
  ${releaseEditorStyles}
  .layout-picker {padding:0;margin:6px 0 0;min-width:0;border:none}
  .layout-picker legend {padding:0;font-size:14px;font-weight:600}
  .layout-choices {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(126px,100%),1fr));gap:10px;margin:12px 0 0}
  .layout-choice {display:flex;flex-direction:column;align-items:stretch;gap:7px;min-width:0;padding:10px;border:1px solid var(--divider-color,#626870);border-radius:13px;cursor:pointer;text-align:left}
  .layout-choice:has(:checked) {border-color:var(--primary-color,#489e75);background:color-mix(in srgb,var(--primary-color,#489e75) 9%,transparent)}
  .layout-choice:has(:focus-visible) {outline:2px solid var(--primary-color,#489e75);outline-offset:3px}
  .layout-title {display:flex;gap:8px;align-items:center;font-size:14px;font-weight:620;line-height:1.35}
  .layout-title input {min-height:0;appearance:auto;width:17px;height:17px;padding:0;flex:none;margin:0;accent-color:var(--primary-color,#489e75)}
  .layout-choice small {font-size:12px;color:var(--secondary-text-color,#9099a4);line-height:1.35}
  .layout-sample {background:#0d131e;position:relative;display:grid;grid-template-columns:14% 1fr;grid-template-rows:2fr 1fr;gap:5px;height:78px;border:1px solid #ffffff0f;border-radius:8px;padding:7px;margin-bottom:3px;box-sizing:border-box}
  .layout-sample>* {display:block;border-radius:3px;position:relative;overflow:hidden}
  .layout-sample i {grid-row:span 2;background:linear-gradient(#83e5bb 0 15%,transparent 15%),repeating-linear-gradient(#354353 0 5px,transparent 5px 10px)}
  .layout-sample em {background:linear-gradient(90deg,#366770 0 22%,transparent 22% 26%,#455776 26% 48%,transparent 48% 52%,#6d674c 52% 74%,transparent 74% 78%,#894833 78%)}
  .sample-cinema b {background:radial-gradient(circle at 76% 38%,#ffdfa1 0 11%,transparent 12%),linear-gradient(125deg,#181a27 6%,#ae5241 55%,#f3a252)}
  .sample-cinema b::before {content:"";position:absolute;inset:0;background:#301c26;clip-path:polygon(0 60%,35% 50%,55% 85%,78% 55%,100% 80%,100% 100%,0 100%)}
  .sample-cinema b::after {content:"";position:absolute;left:8%;top:44%;width:35%;height:4px;background:white;border-radius:3px;box-shadow:-3px 9px 0 -1px #98e3be}
  .sample-classic {grid-template-rows:1fr 2fr}
  .sample-classic b {background:linear-gradient(90deg,#293943 0 30%,transparent 30% 35%,#293943 35% 65%,transparent 65% 70%,#293943 70%)}
  .sample-classic em {background:linear-gradient(90deg,transparent 48%,#0d131e 48% 52%,transparent 52%),repeating-linear-gradient(#384555 0 4px,#1c2633 4px 11px)}
  .layout-picker p {font-size:12px;margin:10px 0 4px;color:var(--secondary-text-color,#9099a4)}
  .overview-switch {display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:54px;font-size:14px;cursor:pointer}
  .overview-switch input[type=checkbox] {
    appearance:none;box-sizing:border-box;cursor:pointer;flex:none;width:42px;height:24px;
    border-radius:14px;margin:0;padding:3px;background:var(--secondary-text-color,#777);
  }
  .overview-switch input:checked {background:var(--primary-color,#489e75)}
  .overview-switch input::before {content:"";display:block;width:18px;height:18px;border-radius:50%;background:#fff}
  .overview-switch input:checked::before {transform:translateX(18px)}
  .overview-switch input:focus-visible {outline:2px solid var(--primary-color);outline-offset:3px}
  .overview-switch + p {margin:0 0 12px}
  .overview-choices {min-width:0;margin:0 0 14px;padding:7px 10px 10px;border:1px solid var(--divider-color,#555);border-radius:10px}
  .overview-choices legend {font-size:13px;font-weight:600;padding:0 6px}
  .overview-choices .icon {width:16px;height:16px;margin-right:6px;vertical-align:middle;color:var(--primary-color)}
  .overview-choices>div {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:5px}
  .overview-choices label {display:flex;align-items:center;gap:9px;min-height:48px;padding:3px 6px;cursor:pointer;
    border-radius:7px;font-size:13px;overflow-wrap:anywhere;line-height:1.35}
  .overview-choices label:has(input:checked) {background:color-mix(in srgb,var(--primary-color) 9%,transparent)}
  .overview-choices input {margin:0;flex:none;width:17px;height:17px}
  .overview-choices small {display:block;color:var(--secondary-text-color);font-size:11px;margin-top:1px}
  .overview-presets button {min-height:44px}
  @media(forced-colors:active){
    .overview-switch input[type=checkbox] {appearance:auto}
    .overview-switch input::before {display:none}
  }
  :host {
    display: block;
    color: var(--primary-text-color);
    font-family: inherit;
  }
  .settings-section {
    margin: 0 0 10px;
    border: 1px solid var(--divider-color, #555);
    border-radius: 12px;
    background: var(--card-background-color, #222);
  }
  .settings-section > summary {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 0 14px;
    border-radius: 11px;
    font-size: 14px;
    font-weight: 600;
    list-style: none;
    cursor: pointer;
  }
  .settings-section > summary::-webkit-details-marker { display: none; }
  .settings-section > summary:hover, .settings-section[open] > summary {
    background: var(--secondary-background-color, #252525);
  }
  .settings-section > summary:focus-visible {
    outline: 2px solid var(--primary-color, #b2edc6);
    outline-offset: -2px;
  }
  .settings-section[open] > summary { border-radius: 11px 11px 0 0; }
  .settings-section > summary .icon {
    flex: none;
    width: 18px;
    height: 18px;
    color: var(--primary-color, #b2edc6);
  }
  .settings-section > summary::after {
    content: "";
    flex: none;
    width: 7px;
    height: 7px;
    margin-inline-start: auto;
    margin-inline-end: 4px;
    border: solid var(--secondary-text-color, #aaa);
    border-width: 0 2px 2px 0;
    transform: translateY(-2px) rotate(45deg);
  }
  .settings-section[open] > summary::after { transform: translateY(2px) rotate(225deg); }
  .section-body {
    padding: 0 14px;
    border-top: 1px solid var(--divider-color, #555);
    display: flow-root;
  }
  .section-body > .settings-section:first-child { margin-top: 10px; }
  .field { display: flex; flex-direction: column; gap: 7px; margin: 14px 0; font-size: 13px; }
  .field input, .field select {
    min-width: 0;
    padding: 10px;
    border: 1px solid var(--divider-color, #555);
    border-radius: 8px;
    background: var(--card-background-color, #222);
    color: inherit;
    font: inherit;
  }
  .field input[type="color"] { padding: 3px 6px; cursor: pointer; }
  .tv-skip-settings { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); column-gap: 12px; }
  .toggle { display: flex; align-items: center; gap: 9px; margin: 14px 0; font-size: 13px; }
  input[type="checkbox"] { accent-color: var(--primary-color); }
  p { font-size: 12px; line-height: 1.6; color: var(--secondary-text-color); }
  fieldset {
    min-width: 0;
    margin: 14px 0;
    padding: 0 12px;
    border: 1px solid var(--divider-color, #555);
    border-radius: 10px;
  }
  legend { padding: 0 5px; font-size: 13px; font-weight: 600; }
  .visibility-mode {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
    align-items: center;
    margin: 11px 0;
  }
  .visibility-mode select { padding: 8px; }
  .visibility-users {
    max-height: 160px;
    overflow: auto;
    margin: 0 0 12px;
    padding: 0 10px;
    border: 1px solid var(--divider-color, #555);
    border-radius: 8px;
  }
  .visibility-users .toggle { margin: 10px 0; overflow-wrap: anywhere; }
  .tv-refresh, .category-controls button {
    padding: 8px 10px;
    border: 1px solid var(--divider-color, #555);
    border-radius: 8px;
    background: var(--card-background-color, #222);
    color: inherit;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }
  .tv-refresh:disabled, .category-controls button:disabled { opacity: .6; cursor: default; }
  .category-controls { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  .permissions { overflow-wrap: anywhere; }
  .permissions legend { font-weight: 650; }
  .permissions .toggle { min-height: 44px; margin: 0; cursor: pointer; }
  .permissions .toggle + .toggle { border-top: 1px solid var(--divider-color, #555); }
  .permissions input { width: 17px; height: 17px; flex-shrink: 0; }
  .permissions .visibility-users { padding: 3px 9px; }
  .permissions button { min-height: 44px; }
  .permissions select { min-height: 44px; max-width: 100%; text-overflow: ellipsis; }
  .permissions [data-permissions="save"]:enabled {
    background: var(--primary-color, #1565c0);
    color: var(--text-primary-color, #fff);
    border-color: transparent;
    font-weight: 600;
  }
  .permissions [role="alert"] { color: var(--error-color, #d33); }
  .category-row { border-bottom: 1px solid var(--divider-color, #555); padding-bottom: 4px; }
  .palette-list { padding: 6px 0; }
  .palette-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 44px 76px 30px;
    align-items: center;
    gap: 7px;
    margin: 8px 0;
    font-size: 13px;
  }
  .palette-row :is(input, button) {
    box-sizing: border-box;
    min-width: 0;
    width: 100%;
    height: 36px;
    border: 1px solid var(--divider-color, #555);
    border-radius: 7px;
    background: var(--card-background-color, #222);
    color: inherit;
  }
  .palette-row input[type="color"] { padding: 3px; cursor: pointer; }
  .palette-row input[type="text"] { padding: 0 6px; font: 12px monospace; }
  .palette-row input:invalid { border-color: var(--error-color, #db4437); }
  .palette-row button { display: grid; place-items: center; padding: 0; cursor: pointer; }
  .palette-row button .icon { width: 15px; height: 15px; }
  @media(max-width: 370px) {
    .palette-row { grid-template-columns: minmax(0, 1fr) 40px 68px 28px; gap: 5px; }
  }
`;

function defaultSelect(config, key, label, values = []) {
  const saved = config[key] || "";
  const choices = [...new Set(values)];
  return `<label class="field">${label}<select data-key="${key}">
    <option value="">Seerr default</option>
    ${choices.map(value => `<option value="${esc(value)}" ${value === saved ? "selected" : ""}>${esc(value)}</option>`).join("")}
    ${saved && !choices.includes(saved) ? `<option value="${esc(saved)}" selected>${esc(saved)} (saved)</option>` : ""}
  </select></label>`;
}

function tvSelect(config, key, label, placeholder, options = [], household = false) {
  const saved = config[key] || "";
  return `<label class="field">${label}<select ${household ? "data-household-tv" : "data-key"}="${key}">
    ${placeholder == null ? "" : `<option value="">${placeholder}</option>`}
    ${options.map(({id, name}) => `<option value="${esc(id)}" ${id === saved ? "selected" : ""}>${esc(name)}</option>`).join("")}
    ${saved && !options.some(option => option.id === saved) ? `<option value="${esc(saved)}" selected>${esc(saved)} (saved)</option>` : ""}
  </select></label>`;
}

function categorySelect(attributes, key, label, saved, options) {
  const missing = saved && !options.some(option => option.id === saved);
  return `<label class="field">${label}<select data-category-field="${key}" ${attributes}>
    <option value="">Any ${label.toLowerCase()}</option>
    ${options.map(({id, name}) => `<option value="${esc(id)}" ${id === saved ? "selected" : ""}>${esc(name)}</option>`).join("")}
    ${missing ? `<option value="${esc(saved)}" selected>${key === "root_folder" ? esc(saved) + " (saved)" : "Saved " + label.toLowerCase()}</option>` : ""}
  </select></label>`;
}

function renderCategoryEditor(key, categories, fields, loading = false) {
  const config = `data-category-config="${key}"`;
  const button = (action, label, index = "", disabled = false) =>
    `<button type="button" data-category-action="${action}" ${config} data-category-index="${index}" ${disabled ? "disabled" : ""}>${label}</button>`;
  if (!Array.isArray(categories)) {
    return `<div class="category-controls">${button("customize", "Customize categories", "", loading)}</div>`;
  }
  return `${categories.map((category, index) => {
    const attributes = `${config} data-category-index="${index}"`;
    return `<div class="category-row">
      <label class="field">Category name<input data-category-field="name" ${attributes} maxlength="60" value="${esc(category?.name)}"></label>
      ${fields.map(([field, label, options]) => categorySelect(attributes, field, label, category?.[field], options)).join("")}
      <div class="category-controls">
        ${button("up", "Move up", index, index === 0)}
        ${button("down", "Move down", index, index === categories.length - 1)}
        ${button("remove", "Remove", index)}
      </div>
    </div>`;
  }).join("")}<div class="category-controls">${button("add", "Add category")}
    ${button("reset", "Use automatic categories")}</div>`;
}

class AkurrEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: "open"});
    this.shadowRoot.addEventListener("change", event => this._change(event));
    this.shadowRoot.addEventListener("click", event => {
      const preset = event.target.closest("[data-overview-preset]");
      if (preset) return this._editOverview(preset);
      if (event.target.closest("[data-indexer-refresh]")) return this._loadIndexers(true);
      const sourceButton = event.target.closest("[data-source-action]");
      if (sourceButton) return this._editReleases(sourceButton);
      const reset = event.target.closest("[data-reset-color]");
      if (reset) this._setPaletteColor(reset.dataset.resetColor, "");
      if (event.target.closest("[data-reset-colors]")) this._resetPalette();
      if (event.target.closest("[data-tv-refresh]")) this._loadTvPlayers();
      const permissions = event.target.closest("[data-permissions]");
      if (permissions && !permissions.disabled) this._loadPermissions(permissions.dataset.permissions === "save");
      const button = event.target.closest("[data-category-action]");
      if (button && !button.disabled) {
        this._editCategories(button.dataset.categoryAction, Number(button.dataset.categoryIndex), button.dataset.categoryConfig);
      }
    });
    this._connectionsRead = 0;
    this._choicesRead = 0;
    this._tvRead = 0;
    this._managerOptionsRead = 0;
    this._openSections = new Set(["general"]);
    this._indexerRead = 0;
    this._releaseUI = {picker:false,expanded:null};
  }

  setConfig(config) {
    const previousEntry = this._config?.entry_id;
    this._config = {title: "Akurr", default_page: "overview", show_popular: true, show_service_status: true, ...config};
    this._render();
    if (previousEntry !== this._config.entry_id || !this._choicesEntry) this._loadChoices();
    if (previousEntry !== this._config.entry_id) {
      this._loadIndexers();
      this._loadPermissions();
      this._loadTvPlayers();
      this._loadManagerOptions();
    }
  }

  set hass(value) {
    const changed = this._hass?.connection !== value.connection ||
      this._hass?.user?.id !== value.user?.id || this._hass?.user?.is_admin !== value.user?.is_admin;
    this._hass = value;
    if (changed) this._load();
  }

  async _load() {
    const read = ++this._connectionsRead;
    ++this._choicesRead;
    ++this._tvRead;
    ++this._managerOptionsRead;
    ++this._indexerRead;
    this._indexers=null;
    this._managerOptions = null;
    this._permissions = null;
    this._entries = null;
    this._choicesEntry = null;
    this._choices = null;
    this._users = null;
    this._tvOptions = null;
    this._jellyfinOptions = null;
    this._jellyfinProfiles = null;
    this._render();
    const [entries, users] = await Promise.allSettled([
      this._hass.callWS({type: "akurr/entries"}),
      this._hass.user?.is_admin ? this._hass.callWS({type: "config/auth/list"}) : Promise.resolve([]),
    ]);
    if (read !== this._connectionsRead) return;
    this._entries = entries.status === "fulfilled" ? entries.value : [];
    this._users = users.status === "fulfilled" && Array.isArray(users.value)
      ? users.value.filter(user => user.is_active && !user.system_generated)
        .map(user => ({id: user.id, label: user.name || user.username || user.id}))
        .sort((a, b) => a.label.localeCompare(b.label)) : [];
    await Promise.all([this._loadPermissions(), this._loadChoices(), this._loadTvPlayers(), this._loadManagerOptions(), this._loadIndexers()]);
  }

  _selectedEntry() {
    const entryId = this._config?.entry_id || (this._entries?.length === 1 ? this._entries[0].entry_id : null);
    return this._entries?.find(item => item.entry_id === entryId);
  }

  async _loadPermissions(save = false) {
    const entry = this._selectedEntry();
    if (!this._hass?.user?.is_admin || !ACCESS_GROUPS.some(([service]) => entry?.services?.includes(service))) {
      this._permissions = null;
      return;
    }
    const state = save ? this._permissions : {entryId: entry.entry_id, changes: new Map(), tvChanges: new Map()};
    if (state?.entryId !== entry.entry_id || state.busy || (save && !state.changes.size && !state.tvChanges.size)) return;
    this._permissions = state;
    Object.assign(state, {busy: true, saved: false, error: null});
    this._render();
    try {
      const result = await this._hass.callWS({
        type: "akurr/permissions", entry_id: state.entryId,
        ...(save ? {changes: [...state.changes.values()]} : {}),
        ...(save && state.tvChanges.size ?
          {tv_changes: [...state.tvChanges].map(([user_id, tv]) => ({user_id, ...tv}))} : {}),
      });
      if (this._permissions !== state) return;
      state.accounts = result.accounts.slice().sort((a, b) => a.name.localeCompare(b.name));
      state.access = result.access;
      state.tvs = result.tv_assignments || {};
      state.selfId = result.own_player ? this._hass.user.id : null;
      state.ownPlayer = result.own_player || {};
      state.ownDraft = state.ownPlayer.phone_player ? {...state.ownPlayer} : null;
      state.phones = result.phones;
      state.volumePhones = result.volume_phones || {};
      state.sharedPhones = result.shared_phones || [];
      state.tvChanges.clear();
      state.changes.clear();
      state.saved = save;
    } catch (error) {
      state.error = error.message || (save ? "Could not save permissions." : "Could not load permissions.");
    } finally {
      state.busy = false;
      if (this._permissions === state) this._render();
    }
  }

  _renderPermissions() {
    const state = this._permissions;
    const entry = this._selectedEntry();
    if (!this._hass?.user?.is_admin || !state || state.entryId !== entry?.entry_id) return "";
    const {accounts, access, busy, changes, error, saved} = state;
    const groups = accounts?.length ? ACCESS_GROUPS.map(([service, title, description]) => {
      if (!access[service]) return "";
      const rows = accounts.map(({id, name}) => {
        const checked = changes.get(`${service}/${id}`)?.allowed ?? access[service].includes(id);
        return `<label class="toggle"><input type="checkbox" data-access-service="${service}" value="${esc(id)}"
          ${checked ? "checked" : ""} ${busy ? "disabled" : ""}>${esc(name)}</label>`;
      }).join("");
      const hint = service === "jellystat" && access.jellyfin ?
        "Show only the person’s own streams and watch history. Link their Jellyfin profile below to enable this tab." : description;
      return `<fieldset><legend>${title}</legend><p>${hint}</p>
        <div class="visibility-users" role="group" aria-label="${title}">${rows}</div></fieldset>`;
    }).join("") : "";
    const dirty = changes.size || state.tvChanges.size;
    const incomplete = accounts?.find(({id}) => {
      const tv = state.tvChanges.get(id);
      return tv?.device_id && !tv.jellyfin_profile;
    });
    const status = busy ? (accounts ? "Saving permissions…" : "Loading permissions…") :
      saved ? "Permissions saved." : accounts?.length === 0 && !state.selfId ? "No other active Home Assistant users." :
      incomplete ? `Choose a Jellyfin profile for ${esc(incomplete.name)}.` :
      dirty ? "Unsaved changes. Save permissions to apply them immediately." : "";
    return this._renderSection("permissions", "Permissions", "users", `<div class="permissions">
      <p>Changes apply to every card using <b>${esc(entry.title)}</b>. Home Assistant admins always have access.
        Leave a group unchecked for admins only.</p>
      ${groups}
      ${(accounts?.length || state.selfId) && access.jellyfin ? this._renderHouseholdTvs(state) : ""}
      ${error ? `<p role="alert">${esc(error)}</p>` : `<p role="status">${status}</p>`}
      <div class="category-controls">
        <button type="button" data-permissions="save" ${busy || !dirty || incomplete ? "disabled" : ""}>Save permissions</button>
        <button type="button" data-permissions="reload" ${busy ? "disabled" : ""}>${dirty ? "Discard and reload" : "Reload"}</button>
      </div>
    </div>`);
  }

  _libraryAllowed(state, id) {
    return state.changes.get(`jellyfin/${id}`)?.allowed ?? state.access.jellyfin.includes(id);
  }

  _renderPhoneAlerts(state, tv, assigned) {
    if (!Array.isArray(state.phones)) return "";
    if (!tv.jellyfin_profile) return "<p>Choose a personal Jellyfin profile to set up phone notifications.</p>";
    const taken = new Set(state.accounts.filter(({id}) => id !== state.member && this._libraryAllowed(state, id))
      .map(({id}) => assigned(id).notify_phone));
    const phones = state.phones.filter(id => !taken.has(id)).map(id => ({
      id, name: id.replace(/^mobile_app_/, "").replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase())
        + (state.sharedPhones.includes(id) ? " · shared alerts" : ""),
    }));
    const phone = tv.notify_phone;
    return `<fieldset><legend>Phone notifications</legend>
      ${tvSelect(tv, "notify_phone", "Send to", "Off", phones, true)}
      ${phone ? tvSelect(tv, "notify_for", "Send alerts for", null, [
        {id: "both", name: "Movies and TV episodes"}, {id: "movies", name: "Movies only"},
        {id: "episodes", name: "TV episodes only"},
      ], true) : ""}
      ${phone && state.sharedPhones.includes(phone) ?
        "<p role=\"alert\">Saving will turn off shared Radarr and Sonarr alerts for this phone.</p>" : ""}
      ${phone && !state.phones.includes(phone) ? "<p role=\"alert\">This saved phone is unavailable.</p>" : ""}
      <p>${phone ? "Only new titles this profile can see. The TV can be off." :
        "Choose this person’s phone. Each phone can receive alerts for one profile."}</p>
      ${!phones.length ? "<p>Missing a phone? Connect the Home Assistant Companion App, allow notifications and reload permissions.</p>" : ""}
    </fieldset>`;
  }

  _ownTv(state) {
    if (state.ownDraft) return state.ownDraft;
    const {jellyfin_device_id, jellyfin_resume_profile, webos_tv_entity} = this._config;
    return {
      ...(jellyfin_device_id ? {device_id: jellyfin_device_id} : {}),
      ...(jellyfin_resume_profile ? {jellyfin_profile: jellyfin_resume_profile} : {}),
      ...(webos_tv_entity ? {tv_entity: webos_tv_entity} : {}),
    };
  }

  _renderPhonePlayer(state, tv, name) {
    if (!state.selfId || !tv.jellyfin_profile || !tv.device_id) return "";
    const label = `${this._selectedEntry().title || "Akurr"} – ${name || "Household"} TV`;
    const phones = Object.keys(state.volumePhones).filter(id => state.volumePhones[id] === state.member)
      .map(id => ({id, name: id.replace(/^mobile_app_/, "").replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase())}));
    const missing = tv.volume_phone && !phones.some(item => item.id === tv.volume_phone);
    return `<fieldset><legend>Android media controls</legend>
      ${tvSelect(tv, "phone_player", "Phone player", "Off", [
        {id: "controls", name: "Controls only"}, {id: "details", name: "Title and poster"},
      ], true)}
      <p>Home Assistant users who can see this player can see playback activity and progress.${tv.phone_player === "details" ?
        " They can also see the title and artwork." : " Choose Controls only to hide titles and posters."}</p>
      ${tv.phone_player ? `
      <p>For movies, the buttons beside Pause jump back or forward 10 seconds when the stream allows it. Android chooses the icons.</p>
      ${tvSelect({phone_buttons: tv.phone_buttons || "skip"}, "phone_buttons", "TV show buttons", null, [
        {id: "skip", name: "−10 s / +10 s"}, {id: "episodes", name: "Previous / next episode"},
      ], true)}
      <p>${tv.tv_entity ? "Use the phone’s side buttons for volume when the TV supports it." :
        "Pair an LG or Samsung TV here to enable volume controls."}</p>
      ${tv.tv_entity ? `
      ${tvSelect(tv, "volume_phone", "On-screen volume buttons", "Off", phones, true)}
      ${missing ? '<p role="alert">This Android phone is unavailable. Choose another phone or Off.</p>' : ""}
      <p>${!phones.length ? "Sign in to the Android Companion app with this person’s account, allow notifications and reload permissions." :
        "Choose a phone for a separate silent Vol − / Vol + notification during playback. Anyone holding the phone may be able to use it while locked."}</p>` : ""}
      <p>Save permissions, then open <b>Settings → Companion app → Media controls → Add media player</b>
        on this person’s phone. Choose <b>${esc(label)}</b>. Only their Home Assistant account can control this player.</p>` : ""}
    </fieldset>`;
  }

  _renderHouseholdTvs(state) {
    const {member, accounts, tvChanges} = state;
    const assigned = id => tvChanges.get(id) || state.tvs[id] || {};
    const members = accounts.map(({id, name}) => {
      const settings = assigned(id);
      if (!this._libraryAllowed(state, id) || !settings.jellyfin_profile) return {id, name};
      const alerts = settings.notify_phone ? " · Alerts on" : "";
      return {id, name: `${name} · ${settings.device_id ? "TV assigned" : "Profile linked"}${alerts}`};
    });
    const self = Boolean(state.selfId && member === state.selfId);
    if (state.selfId) members.unshift({id: state.selfId, name: `${this._hass.user.name || "Admin"} (you)`});
    const enabled = member && (self || this._libraryAllowed(state, member));
    const tv = self ? this._ownTv(state) : assigned(member);
    const name = self ? this._hass.user.name : accounts.find(user => user.id === member)?.name;
    const {players = [], tvs = []} = this._tvOptions || {};
    const profiles = this._jellyfinProfiles || [];
    const devices = players.map(({id, name, profile_id}) => {
      const account = profiles.find(p => p.id === profile_id);
      const suffix = players.some(p => p.id !== id && p.name === name) ? ` · …${id.slice(-6)}` : "";
      return {id, name: name + (account ? ` · ${account.name}` : "") + suffix};
    });
    const sources = tvs.find(item => item.id === tv.tv_entity)?.sources || [];
    const launch = tv.app_source ? `source:${tv.app_source}` : tv.wake_automation;
    const launches = [
      ...sources.map(name => ({id: `source:${name}`, name: `TV source · ${name}`})),
      ...this._wakeAutomations().map(({id, name}) => ({id, name: `Automation · ${name}`})),
    ];
    const active = players.find(p => p.id === tv.device_id)?.profile_id;
    const mismatch = active && tv.jellyfin_profile && active !== tv.jellyfin_profile;
    const selector = tvSelect(state, "member", "Home Assistant user", "Choose a person", members, true);
    const refresh = `<button type="button" class="tv-refresh" data-tv-refresh ${this._tvLoading ? "disabled" : ""}>${this._tvLoading ? "Refreshing…" : "Refresh profiles and devices"}</button>`;
    const warning = mismatch ? '<p role="alert">This TV is signed in to a different profile. Switch profiles on the TV before playing.</p>' : "";
    if (self) return `<fieldset ${state.busy ? "disabled" : ""}><legend>Household TVs &amp; profiles</legend>
      ${selector}
      <p>Your phone player starts with this card’s TV and profile. Changes here only affect your phone player.</p>
      ${tvSelect(tv, "jellyfin_profile", "Jellyfin profile", "Choose your profile", profiles, true)}
      ${refresh}
      ${tvSelect(tv, "device_id", "Jellyfin device", "Choose the app on your TV", devices, true)}
      ${warning}
      ${this._tvError || this._jellyfinProfilesError ? `<p role="alert">${esc(this._tvError || this._jellyfinProfilesError)}</p>` : ""}
      ${tv.device_id ? tvSelect(tv, "tv_entity", "TV for volume (optional)", "No paired TV", tvs, true) : ""}
      ${this._renderPhonePlayer(state, tv, name) || "<p>Choose your profile and device for Android media controls. If the device is missing, open Jellyfin on your TV and refresh.</p>"}
    </fieldset>`;
    return `<fieldset ${state.busy ? "disabled" : ""}><legend>Household TVs &amp; profiles</legend>
      <p>Link a Home Assistant user to their Jellyfin libraries and Continue Watching. A TV is optional.</p>
      ${selector}
      ${member && !enabled ? "<p>Enable Jellyfin library above for this person first. Removing library access also removes their profile, TV and personal alerts.</p>" : ""}
      ${enabled ? `${tvSelect(tv, "jellyfin_profile", "Jellyfin profile", "Shared library · all titles", profiles, true)}
        ${this._jellyfinProfilesError ? `<p role="alert">${esc(this._jellyfinProfilesError)}</p>` : ""}
        ${tv.jellyfin_profile ? `<p>Profile ID <code>${esc(tv.jellyfin_profile)}</code></p>` :
          '<p>Without a linked profile, this person can browse the entire shared Jellyfin library.</p>'}
        ${refresh}
        ${this._renderPhoneAlerts(state, tv, assigned)}
        ${tvSelect(tv, "device_id", "Jellyfin device (optional)", "No TV access", devices, true)}
        ${this._tvError ? `<p role="alert">${esc(this._tvError)}</p>` : ""}
        ${tv.device_id ? `
          ${warning}
          ${tvSelect(tv, "tv_entity", "TV in Home Assistant (optional)", "No paired TV", tvs, true)}
          ${tvSelect({launch}, "launch", "Open Jellyfin", tv.tv_entity ? "Wake TV and open the app manually" : "Open the app manually", launches, true)}
          <p>${tv.wake_automation ? "Choose an automation that turns on this TV and opens Jellyfin. It runs when the app is disconnected." :
            "Pair a Samsung or LG TV for power and volume. If Jellyfin is missing from the sources, use a launch automation or open the app manually."}</p>
          ${this._renderPhonePlayer(state, tv, name)}
          <p>Choose <b>No TV access</b> to keep the profile and remove TV controls.</p>` :
          "<p>To add a TV later, open Jellyfin on it and refresh devices.</p>"}` : ""}
    </fieldset>`;
  }

  _changeHouseholdTv(field, value) {
    const state = this._permissions;
    if (!this._hass?.user?.is_admin || !state?.access?.jellyfin || state.busy ||
        state.entryId !== this._selectedEntry()?.entry_id) return;
    if (field === "member") {
      state.member = value === state.selfId || state.accounts.some(user => user.id === value) ? value : "";
    } else {
      const id = state.member;
      const self = id === state.selfId;
      if (!id || (!self && !this._libraryAllowed(state, id))) return;
      const saved = self ? state.ownPlayer : state.tvs[id] || {};
      let tv = {...(self ? this._ownTv(state) : state.tvChanges.get(id) || saved)};
      if (field === "phone_player" && state.selfId && tv.device_id && tv.jellyfin_profile) {
        if (value === "controls" || value === "details") tv.phone_player = value;
        else if (!value) {
          delete tv.phone_player;
          delete tv.phone_buttons;
          delete tv.volume_phone;
        } else return;
      } else if (field === "phone_buttons" && tv.phone_player && ["skip", "episodes"].includes(value)) {
        tv.phone_buttons = value;
      } else if (field === "volume_phone" && tv.phone_player && tv.tv_entity) {
        if (!value) delete tv.volume_phone;
        else if (state.volumePhones[value] === id) tv.volume_phone = value;
        else return;
      } else if (field === "device_id") {
        if (value !== tv.device_id) {
          for (const key of ["device_id", "tv_entity", "app_source", "wake_automation", "phone_player", "phone_buttons", "volume_phone"]) delete tv[key];
          if (value) tv.device_id = value;
        }
      } else if (field === "notify_phone" && tv.jellyfin_profile) {
        if (value) {
          if (!state.phones?.includes(value)) return;
          tv.notify_phone = value;
          tv.notify_for ||= "both";
        } else {
          delete tv.notify_phone;
          delete tv.notify_for;
        }
      } else if (field === "notify_for" && tv.notify_phone && ["both", "movies", "episodes"].includes(value)) {
        tv.notify_for = value;
      } else if (field === "jellyfin_profile" || field === "tv_entity") {
        if (value !== tv[field]) delete tv.volume_phone;
        if (field === "jellyfin_profile" && value !== tv.jellyfin_profile) {
          delete tv.notify_phone;
          delete tv.notify_for;
          delete tv.phone_player;
          delete tv.phone_buttons;
        }
        if (!self && field === "jellyfin_profile" && !value) tv = {};
        if (value) tv[field] = value;
        else delete tv[field];
        if (!self && field === "tv_entity") {
          delete tv.app_source;
          delete tv.wake_automation;
          const sources = this._tvOptions?.tvs?.find(item => item.id === value)?.sources || [];
          const app = sources.find(name => name.toLowerCase() === "jellyfin");
          if (app) tv.app_source = app;
        }
      } else if (field === "launch") {
        delete tv.app_source;
        delete tv.wake_automation;
        if (value.startsWith("source:")) tv.app_source = value.slice(7);
        else if (value) tv.wake_automation = value;
      } else return;
      if (self) {
        state.ownDraft = tv;
        if (!tv.phone_player) tv = {};
      }
      if (Object.keys({...saved, ...tv}).every(key => saved[key] === tv[key])) state.tvChanges.delete(id);
      else state.tvChanges.set(id, tv);
      state.error = null;
      state.saved = false;
    }
    this._render();
    this.shadowRoot.querySelector(`[data-household-tv="${field}"]`)?.focus();
  }

  async _loadChoices() {
    if (!this._config || !this._hass || !this._entries) return;
    const entry = this._selectedEntry();
    const entryId = entry?.entry_id;
    const read = ++this._choicesRead;
    this._choicesEntry = entry?.services?.includes("seerr") ? entryId : null;
    this._choices = null;
    this._render();
    if (!this._choicesEntry) return;

    const choices = await Promise.all(REQUEST_TYPES.map(async ([type]) => {
      try {
        const options = await this._hass.callWS({type: "akurr/data", entry_id: entryId, kind: "request_options", media_type: type});
        return [type, options];
      } catch (error) {
        return [type, {warning: error.message || "Could not load Seerr profiles and folders."}];
      }
    }));
    if (read !== this._choicesRead) return;
    this._choices = Object.fromEntries(choices);
    this._render();
  }

  async _loadManagerOptions() {
    const entry = this._selectedEntry();
    const read = ++this._managerOptionsRead;
    this._managerOptions = null;
    this._render();
    if (!entry) return;
    const services = MANAGER_SERVICES.map(([service]) => service).filter(service => entry.services?.includes(service));
    const options = await Promise.all(services.map(async service => {
      try {
        const data = await this._hass.callWS({type: "akurr/data", entry_id: entry.entry_id, kind: "library_options", service});
        return [service, data];
      } catch (error) {
        return [service, {error: error.message || "Could not load folders and genres."}];
      }
    }));
    if (read !== this._managerOptionsRead) return;
    this._managerOptions = Object.fromEntries(options);
    this._render();
  }

  async _loadTvPlayers() {
    const entry = this._selectedEntry();
    const read = ++this._tvRead;
    this._tvOptions = null;
    this._tvError = null;
    this._jellyfinOptions = null;
    this._jellyfinOptionsError = null;
    this._jellyfinProfiles = null;
    this._jellyfinProfilesError = null;
    this._tvLoading = Boolean(this._hass?.user?.is_admin && entry?.services?.includes("jellyfin"));
    this._render();
    if (!this._tvLoading) return;
    const [players, library, profiles] = await Promise.allSettled(["tv_player_options", "jellyfin_options", "jellyfin_resume_users"].map(kind =>
      this._hass.callWS({type: "akurr/data", entry_id: entry.entry_id, kind})
    ));
    if (read !== this._tvRead) return;
    if (players.status === "fulfilled") this._tvOptions = players.value;
    else this._tvError = players.reason?.message || "Could not load Jellyfin players.";
    if (library.status === "fulfilled") this._jellyfinOptions = library.value;
    else this._jellyfinOptionsError = library.reason?.message || "Could not load Jellyfin libraries and genres.";
    if (profiles.status === "fulfilled") this._jellyfinProfiles = profiles.value;
    else this._jellyfinProfilesError = profiles.reason?.message || "Could not load Jellyfin profiles.";
    this._tvLoading = false;
    this._render();
  }

  _wakeAutomations() {
    return Object.values(this._hass.states || {})
      .filter(state => state.entity_id.startsWith("automation."))
      .map(state => ({
        id: state.entity_id,
        name: `${state.attributes.friendly_name || state.entity_id}${state.state === "off" ? " (disabled)" : ""}`,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  _renderTvPlayback() {
    if (!this._hass?.user?.is_admin) return "";
    if (!this._selectedEntry()?.services?.includes("jellyfin")) {
      return this._entries ? `<p>Enable <b>Jellyfin (Library &amp; Play on TV)</b> in Akurr's integration settings to pick a TV here.</p>` : "";
    }
    const config = this._config;
    const {players = [], tvs = []} = this._tvOptions || {};
    const sources = tvs.find(tv => tv.id === config.webos_tv_entity)?.sources || [];
    const autoWake = config.wake_tv_on_play !== false;
    const pairedApp = Boolean(config.webos_tv_entity && config.webos_app_source);
    const entities = Object.values(this._hass.states || {});
    const automations = this._wakeAutomations();
    const mediaPlayers = entities
      .filter(state => state.entity_id.startsWith("media_player."))
      .map(state => ({id: state.entity_id, name: state.attributes.friendly_name || state.entity_id}))
      .sort((a, b) => a.name.localeCompare(b.name));
    return `<p>Set the admin TV here. For other users, open <b>Permissions → Household TVs</b>.</p>
      <p>Open Jellyfin on your TV and sign in to find it here.</p>
      <button type="button" class="tv-refresh" data-tv-refresh ${this._tvLoading ? "disabled" : ""}>${this._tvLoading ? "Finding devices…" : "Refresh devices"}</button>
      ${this._tvError ? `<p role="alert">${esc(this._tvError)}</p>` : ""}
      ${tvSelect(config, "jellyfin_device_id", "Jellyfin device", "Disabled", players)}
      ${config.jellyfin_device_id ? tvSelect(config, "webos_tv_entity", "LG webOS or Samsung TV", "Open the app manually", tvs) : ""}
      ${config.jellyfin_device_id && config.webos_tv_entity ?
        tvSelect(config, "webos_app_source", "Jellyfin app source", "Choose the app", sources.map(name => ({id: name, name}))) : ""}
      ${config.jellyfin_device_id ? `${tvSelect(config, "tv_volume_entity", "TV volume device", config.webos_tv_entity ? "Use selected TV" : "Choose a TV or soundbar", mediaPlayers)}
      <p>Choose the Home Assistant media player that controls the TV's sound.</p>` : ""}
      <div class="tv-skip-settings">
        <label class="field">Skip back (seconds)<input type="number" min="1" step="1" data-key="jellyfin_skip_back_seconds"
          value="${tvSkipSetting(config, "jellyfin_skip_back_seconds")}"></label>
        <label class="field">Skip forward (seconds)<input type="number" min="1" step="1" data-key="jellyfin_skip_forward_seconds"
          value="${tvSkipSetting(config, "jellyfin_skip_forward_seconds")}"></label>
      </div>
      ${config.jellyfin_device_id ? `<label class="toggle"><input type="checkbox" data-key="wake_tv_on_play" ${autoWake ? "checked" : ""}>Wake TV when playing</label>
      <p>Let Play on TV wake the TV from standby. Switch this off to turn on the TV yourself.</p>
      ${autoWake ? `${tvSelect(config, "tv_wake_automation", "Wake automation", config.webos_tv_entity ? "Use TV power action" : "Choose an automation", automations)}
        <p>Choose an enabled automation that wakes your TV. Akurr checks its conditions. ${pairedApp ?
          "Use TV power action sends the usual Home Assistant power-on request to your TV." :
          "Include opening Jellyfin in the automation so Akurr can connect to the TV app."}</p>` : ""}` : ""}`;
  }

  _renderJellyfinCategories() {
    if (!this._hass?.user?.is_admin || !this._selectedEntry()?.services?.includes("jellyfin")) return "";
    const {libraries = [], genres = []} = this._jellyfinOptions || {};
    return `<p>Save shortcuts for a library, a genre, or both. All movies is always available.</p>
      ${this._jellyfinOptionsError ? `<p role="alert">${esc(this._jellyfinOptionsError)}</p>` : ""}
      ${renderCategoryEditor("jellyfin_categories", this._config.jellyfin_categories,
        [["library_id", "Library", libraries], ["genre_id", "Genre", genres]])}`;
  }

  _renderManagerCategories() {
    const services = this._selectedEntry()?.services || [];
    return MANAGER_SERVICES.filter(([service]) => services.includes(service)).map(([service, label, iconName]) => {
      const key = `${service}_categories`;
      const {root_folders, active_root_folders, genres = [], error} = this._managerOptions?.[service] || {};
      const loading = !this._managerOptions;
      const inactive = active_root_folders && Array.isArray(this._config[key]) && this._config[key].some(category =>
        category?.root_folder && !active_root_folders.includes(category.root_folder));
      return this._renderSection(key, `${label} library categories`, iconName, `
        <p>Save shortcuts for a folder, a genre, or both. Folder tabs appear when the folder is accessible and has titles.</p>
        ${inactive ? "<p>Some saved folders are empty or unavailable. If you renamed a folder, select its new location below.</p>" : ""}
        ${loading ? '<p role="status">Loading folders and genres…</p>' : ""}
        ${error ? `<p role="alert">${esc(error)}</p>` : ""}
        ${renderCategoryEditor(key, this._config[key], [
          ["root_folder", "Folder", managerFolderOptions(root_folders)],
          ["genre", "Genre", genres.map(name => ({id: name, name}))],
        ], loading)}`);
    }).join("");
  }

  _renderJellyfinResumeSettings() {
    return `<p>Choose the same Jellyfin profile you use on the TV. Home Assistant administrators can see its progress on Overview and in Jellyfin.</p>
      ${tvSelect(this._config, "jellyfin_resume_profile", "Jellyfin profile", "Off", this._jellyfinProfiles || [])}
      ${this._tvLoading ? `<p role="status">Loading Jellyfin profiles…</p>` : ""}
      ${this._jellyfinProfilesError ? `<p role="alert">${esc(this._jellyfinProfilesError)}</p>
        <button type="button" class="tv-refresh" data-tv-refresh>Reload profiles</button>` : ""}`;
  }

  _editCategories(action, index, key = "jellyfin_categories") {
    const jellyfin = key === "jellyfin_categories";
    if (action === "reset") {
      delete this._config[key];
    } else {
      const saved = this._config[key];
      const service = key.replace(/_categories$/, "");
      const options = this._managerOptions?.[service];
      const defaults = jellyfin ? jellyfinShortcuts(undefined, this._jellyfinOptions?.libraries) :
        managerShortcuts(undefined, options?.active_root_folders ?? options?.root_folders);
      const categories = Array.isArray(saved) ? [...saved] : defaults;
      if (action === "add") categories.push(jellyfin ? {name: "", library_id: "", genre_id: ""} : {name: "", root_folder: "", genre: ""});
      else if (action === "remove") categories.splice(index, 1);
      else if (action === "up" || action === "down") {
        const next = index + (action === "up" ? -1 : 1);
        if (!categories[index] || !categories[next]) return;
        [categories[index], categories[next]] = [categories[next], categories[index]];
      }
      this._config = {...this._config, [key]: categories};
    }
    this._render();
    this._emitConfig();
  }

  _renderSeerrSettings() {
    const message = this._choicesEntry ? !this._choices && "Loading profiles and folders from Seerr…"
      : this._entries ? "Select an Akurr connection with Seerr to load its profiles and folders." : "Loading Akurr connections…";
    return `<fieldset><legend>Explore pages</legend>
      <p>Applies to Discover → Explore. The number of pages depends on how many titles match your filters.</p>
      ${Object.entries(EXPLORE_PAGE_SETTINGS).map(([key, {label, max}]) =>
        `<label class="field">${label}<input type="number" min="1" max="${max}" step="1" data-key="${key}"
          value="${explorePageSetting(this._config, key)}"></label>`).join("")}
    </fieldset>
      ${message ? `<p role="status">${esc(message)}</p>` : ""}
      ${REQUEST_TYPES.map(([type, title]) => {
        const options = this._choices?.[type] || {};
        return `<fieldset><legend>${title}</legend>
          ${defaultSelect(this._config, `${type}_quality_profile`, "Quality profile", options.profiles?.map(profile => profile.name))}
          ${defaultSelect(this._config, `${type}_root_folder`, "Root folder", options.folders)}
          ${options.warning ? `<p role="status">${esc(options.warning)}</p>` : ""}
        </fieldset>`;
      }).join("")}`;
  }

  async _loadIndexers(refresh=false) {
    const read=++this._indexerRead;
    const entry=this._selectedEntry();
    this._indexers=null;
    this._indexerError=null;
    this._releaseUI={picker:false,expanded:null};
    if (!this._hass?.user?.is_admin || !entry?.services?.includes("prowlarr")) return;
    this._render();
    try {
      const indexers=await this._hass.callWS({type:"akurr/data",entry_id:entry.entry_id,
        kind:"release_indexers",refresh_indexers:refresh});
      if (read!==this._indexerRead) return;
      if (!Array.isArray(indexers)) throw new Error("Update the Akurr integration and restart Home Assistant.");
      this._indexers=indexers;
    } catch (error) {
      if (read!==this._indexerRead) return;
      this._indexerError=error.message || "Could not read the Prowlarr indexers.";
    }
    this._render();
  }

  _releaseSection() {
    if (!this._hass?.user?.is_admin || !this._selectedEntry()?.services?.includes("prowlarr")) return "";
    const settings=releaseSettings(this._config.releases,this._indexers || []);
    return this._renderSection("releases","Releases","spark",`
      <div class="release-config">${this._indexerError ? `<p role="alert">${esc(this._indexerError)}</p>` :
        renderReleaseSettings(settings,this._indexers,this._releaseUI)}</div>
      <div class="category-controls"><button type="button" data-indexer-refresh
        ${this._indexers||this._indexerError?"":"disabled"}>Refresh indexers</button></div>`);
  }

  _editReleases(el) {
    const {sourceAction:action, source:id} = el.dataset;
    const indexers = this._indexers;
    if (!this._hass?.user?.is_admin || !indexers) return;
    const ui = this._releaseUI;
    let focus = target => target.dataset.source===id && target.dataset.sourceAction===action &&
      target.dataset.release===el.dataset.release && target.value===el.value;
    if (action==="picker") ui.picker=!ui.picker;
    else if (action==="expand") ui.expanded=ui.expanded===id?null:id;
    else {
      const releases = editReleaseSettings(releaseSettings(this._config.releases,indexers),indexers,el);
      this._config = {...this._config,releases};
      if (action==="add" || action==="remove") {
        ui.picker=false;
        ui.expanded=null;
        focus = target => action==="add" ? target.dataset.source===id && target.dataset.sourceAction==="expand"
          : target.dataset.sourceAction==="picker";
      }
      this._emitConfig();
    }
    const box = this.shadowRoot.querySelector(".release-config");
    if (!box) { this._render(); return; }
    box.innerHTML=renderReleaseSettings(releaseSettings(this._config.releases,indexers),indexers,ui);
    const target=[...box.querySelectorAll("input,button")].find(focus);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"nearest"});
  }

  _editOverview(control) {
    const config = editOverview(this._config, control);
    if (config === this._config) return;
    this._config = config;
    this._emitConfig();
    if (control.dataset.overviewSection) return;
    this._render();
    if (control.dataset.key === "card_layout") {
      this.shadowRoot.querySelector('[data-key="card_layout"]:checked')?.focus({preventScroll: true});
      return;
    }
    const selector = control.dataset.overviewPreset
      ? `[data-overview-preset="${control.dataset.overviewPreset}"]` : '[data-key="show_overview"]';
    this.shadowRoot.querySelector(selector)?.focus({preventScroll: true});
  }

  _renderTabVisibility() {
    return PAGES.filter(page => page.id !== "overview" || this._config.show_overview !== false).map(page => {
      const rule = this._config.tab_visibility?.[page.id];
      const mode = rule?.mode ?? "everyone";
      const selected = Array.isArray(rule?.users) ? rule.users : [];
      const accounts = (this._users || []).map(user => `<label class="toggle"><input type="checkbox" data-visibility-tab="${page.id}" value="${esc(user.id)}" ${selected.includes(user.id) ? "checked" : ""}>${esc(user.label)}</label>`).join("");
      return `<label class="field visibility-mode">${page.label}<select data-visibility-tab="${page.id}">${TAB_MODES.map(([value, name]) =>
        `<option value="${value}" ${value === mode ? "selected" : ""}>${name}</option>`).join("")}</select></label>
        ${mode === "users" ? `<div class="visibility-users" role="group" aria-label="${esc(page.label)} users">${accounts || `<p role="status">${this._users ? "No Home Assistant accounts available." : "Loading Home Assistant accounts…"}</p>`}</div>` : ""}`;
    }).join("");
  }

  _renderSection(id, title, iconName, content) {
    return `<details class="settings-section" data-settings-section="${id}"${this._openSections.has(id) ? " open" : ""}>
      <summary>${icon(iconName)}${title}</summary>
      <div class="section-body">${content}</div>
    </details>`;
  }

  _renderAppearance(displayOptions) {
    const inheritsTheme = this._config.theme_mode === "home_assistant";
    const overrides = cardColorOverrides(this._config);
    const groups = CARD_COLOR_GROUPS.map(({id, label, colors}) => this._renderSection(`palette-${id}`, label, "spark", `
      <div class="palette-list">${colors.map(([key, , name, base, , linked]) => {
        const value = overrides[key] || overrides[linked] || base;
        return `<div class="palette-row">
          <label for="palette-${key}">${name}</label>
          <input id="palette-${key}" data-palette-color="${key}" type="color" value="${esc(value)}">
          <input data-palette-color="${key}" type="text" value="${esc(value)}" aria-label="${name} hex colour"
            maxlength="7" pattern="#?[0-9a-fA-F]{6}" spellcheck="false">
          ${overrides[key] ? `<button type="button" data-reset-color="${key}" title="Reset ${name}" aria-label="Reset ${name}">${icon("refresh")}</button>` : ""}
        </div>`;
      }).join("")}</div>`)).join("");
    return `<label class="field">Theme<select data-key="theme_mode">
      <option value="akurr" ${inheritsTheme ? "" : "selected"}>Akurr colours</option>
      <option value="home_assistant" ${inheritsTheme ? "selected" : ""}>Home Assistant theme</option>
    </select></label>
    ${inheritsTheme ? "<p>Follows the theme applied to this dashboard.</p>" : `<p>Choose a colour or enter its hex value.</p>
      ${groups}${Object.keys(overrides).length ? `<div class="category-controls"><button type="button" data-reset-colors>Reset all colours</button></div>` : ""}`}
    ${displayOptions}`;
  }

  _setPaletteColor(key, input) {
    if (!CARD_COLOR_KEYS.includes(key)) return;
    const text = input.trim().toLowerCase();
    const value = text && (text.startsWith("#") ? text : `#${text}`);
    if (value && !isCardColor(value)) return;
    const colors = {...this._config.colors};
    if (value) colors[key] = value;
    else delete colors[key];
    this._config = {...this._config, colors};
    if (key === "accent") delete this._config.accent;
    if (!Object.keys(colors).length) delete this._config.colors;
    this._render();
    this._emitConfig();
  }

  _resetPalette() {
    this._config = {...this._config};
    delete this._config.colors;
    delete this._config.accent;
    this._render();
    this._emitConfig();
  }

  _render() {
    if (!this._config) return;
    for (const section of this.shadowRoot.querySelectorAll("details[data-settings-section]")) {
      const id = section.dataset.settingsSection;
      if (section.open) this._openSections.add(id);
      else this._openSections.delete(id);
    }

    const c = this._config;
    const connections = (this._entries || []).map(({entry_id, title}) =>
      `<option value="${esc(entry_id)}" ${c.entry_id === entry_id ? "selected" : ""}>${esc(title)}</option>`).join("");
    const pages = PAGES.map(({id, label}) => {
      const name = id === "overview" && !overviewEnabled(c) ? "First available tab" : label;
      return `<option value="${id}" ${c.default_page === id ? "selected" : ""}>${esc(name)}</option>`;
    }).join("");
    const displayOptions = [
      ["show_service_status", "Show service status strip"],
      ["compact", "Compact lists"],
    ].map(([key, label]) => `<label class="toggle"><input data-key="${key}" type="checkbox" ${c[key] ? "checked" : ""}>${label}</label>`).join("");
    const tvPlayback = this._renderTvPlayback();
    const categories = this._renderJellyfinCategories();
    const jellyfin = tvPlayback && this._renderSection("jellyfin", "Jellyfin", "film", `
      ${this._renderSection("tv-playback", "Play on TV", "play", tvPlayback)}
      ${categories ? `${this._renderSection("continue-watching", "Continue Watching", "clock", this._renderJellyfinResumeSettings())}
        ${this._renderSection("library-categories", "Library categories", "grid", categories)}` : ""}`);

    this.shadowRoot.innerHTML = `<style>${EDITOR_CSS}</style>
      ${this._renderSection("general", "General", "grid", `
        <label class="field">Title<input data-key="title" value="${esc(c.title)}"></label>
        <label class="field">Akurr connection<select data-key="entry_id"><option value="">Automatic (when one connection exists)</option>${connections}</select></label>
        <label class="field">Starting page<select data-key="default_page">${pages}</select></label>`)}
      ${this._renderSection("overview", "Overview", "grid", renderOverviewSettings(c))}
      ${this._renderSection("appearance", "Appearance", "spark", this._renderAppearance(displayOptions))}
      ${this._renderPermissions()}
      ${this._releaseSection()}
      ${this._renderSection("seerr", "Seerr", "search", this._renderSeerrSettings())}
      ${jellyfin}
      ${this._renderManagerCategories()}
      ${this._renderSection("tab-visibility", "Tab visibility", "queue", this._renderTabVisibility())}
      <p>Tab visibility controls what this card shows. Manage service addresses and keys under <b>Settings → Devices &amp; services → Akurr → Reconfigure</b>.</p>`;
  }

  _change(event) {
    const el = event.target;
    if (["card_layout", "show_overview"].includes(el.dataset.key) || el.dataset.overviewSection) return this._editOverview(el);
    if (el.dataset.release) return this._editReleases(el);
    if (el.dataset.householdTv) return this._changeHouseholdTv(el.dataset.householdTv, el.value);
    const service = el.dataset.accessService;
    if (service) {
      const state = this._permissions;
      if (!this._hass?.user?.is_admin || !state?.access?.[service] || state.busy ||
          state.entryId !== this._selectedEntry()?.entry_id || !state.accounts.some(user => user.id === el.value)) return;
      const id = `${service}/${el.value}`;
      if (state.access[service].includes(el.value) === el.checked) state.changes.delete(id);
      else state.changes.set(id, {service, user_id: el.value, allowed: el.checked});
      if (service === "jellyfin") {
        state.member = el.value;
        if (!el.checked) state.tvChanges.delete(el.value);
      }
      state.saved = false;
      state.error = null;
      this._render();
      const input = [...this.shadowRoot.querySelectorAll("[data-access-service]")]
        .find(item => item.dataset.accessService === service && item.value === el.value);
      input?.focus();
      return;
    }
    const {key, visibilityTab: tab, categoryField, categoryIndex, categoryConfig = "jellyfin_categories", paletteColor} = el.dataset;
    if (paletteColor) return this._setPaletteColor(paletteColor, el.value);
    if (categoryField) {
      const categories = [...(this._config[categoryConfig] || [])];
      const index = Number(categoryIndex);
      if (!categories[index]) return;
      categories[index] = {...categories[index], [categoryField]: el.value};
      this._config = {...this._config, [categoryConfig]: categories};
    } else if (tab) {
      const visibility = {...this._config.tab_visibility};
      const rule = visibility[tab] || {mode: "everyone"};
      if (el.type === "checkbox") {
        const users = new Set(Array.isArray(rule.users) ? rule.users : []);
        if (el.checked) users.add(el.value);
        else users.delete(el.value);
        visibility[tab] = {...rule, users: [...users]};
      } else if (el.value === "everyone") {
        delete visibility[tab];
      } else {
        visibility[tab] = {...rule, mode: el.value};
      }
      this._config = {...this._config, tab_visibility: visibility};
      if (!Object.keys(visibility).length) delete this._config.tab_visibility;
      if (el.type !== "checkbox") this._render();
    } else if (key) {
      let value = el.type === "checkbox" ? el.checked : el.value;
      if (Object.hasOwn(EXPLORE_PAGE_SETTINGS, key)) {
        value = explorePageSetting({[key]: value}, key);
        el.value = String(value);
      } else if (Object.hasOwn(TV_SKIP_SETTINGS, key)) {
        value = tvSkipSetting({[key]: value}, key);
        el.value = String(value);
      }
      const previous = this._config[key];
      this._config = {...this._config, [key]: value};
      if (value === "" && (["entry_id", "jellyfin_device_id", "jellyfin_resume_profile", "webos_tv_entity", "webos_app_source", "tv_wake_automation", "tv_volume_entity"].includes(key) ||
          key.endsWith("_quality_profile") || key.endsWith("_root_folder"))) {
        delete this._config[key];
      }
      if (key === "webos_tv_entity") delete this._config.webos_app_source;
      if (previous !== value && (key === "jellyfin_device_id" || key === "entry_id")) {
        for (const field of ["webos_tv_entity", "webos_app_source", "tv_wake_automation", "tv_volume_entity"]) {
          delete this._config[field];
        }
        if (key === "entry_id") {
          delete this._config.jellyfin_device_id;
          delete this._config.jellyfin_resume_profile;
        }
      }
      if (key === "entry_id") {
        this._loadIndexers();
        this._loadPermissions();
        this._loadChoices();
        this._loadTvPlayers();
        this._loadManagerOptions();
      }
      if (["jellyfin_device_id", "jellyfin_resume_profile", "webos_tv_entity", "webos_app_source", "wake_tv_on_play", "theme_mode"].includes(key)) this._render();
    } else {
      return;
    }
    this._emitConfig();
  }

  _emitConfig() {
    this.dispatchEvent(new CustomEvent("config-changed", {detail: {config: this._config}, bubbles: true, composed: true}));
  }
}
if(!customElements.get("akurr-editor"))customElements.define("akurr-editor",AkurrEditor);
