import {PAGES, esc} from "./helpers.js?v=0.1.12";

const REQUEST_TYPES = [["movie", "Movie defaults (Radarr)"], ["tv", "TV defaults (Sonarr)"]];
const TAB_MODES = [["everyone", "Everyone"], ["admins", "Admins only"], ["users", "Selected users"], ["hidden", "Hidden"]];

function defaultSelect(config, key, label, values = []) {
  const saved = config[key] || "";
  const choices = [...new Set(values)];
  return `<label class="field">${label}<select data-key="${key}">
    <option value="">Seerr default</option>
    ${choices.map(value => `<option value="${esc(value)}" ${value === saved ? "selected" : ""}>${esc(value)}</option>`).join("")}
    ${saved && !choices.includes(saved) ? `<option value="${esc(saved)}" selected>${esc(saved)} (saved)</option>` : ""}
  </select></label>`;
}

function tvSelect(config, key, label, placeholder, options = []) {
  const saved = config[key] || "";
  return `<label class="field">${label}<select data-key="${key}">
    <option value="">${placeholder}</option>
    ${options.map(({id, name}) => `<option value="${esc(id)}" ${id === saved ? "selected" : ""}>${esc(name)}</option>`).join("")}
    ${saved && !options.some(option => option.id === saved) ? `<option value="${esc(saved)}" selected>${esc(saved)} (saved)</option>` : ""}
  </select></label>`;
}

class AkurrEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: "open"});
    this.shadowRoot.addEventListener("change", event => this._change(event));
    this.shadowRoot.addEventListener("click", event => {
      if (event.target.closest("[data-tv-refresh]")) this._loadTvPlayers();
    });
    this._connectionsRead = 0;
    this._choicesRead = 0;
    this._tvRead = 0;
  }

  setConfig(config) {
    const previousEntry = this._config?.entry_id;
    this._config = {title: "Akurr", default_page: "overview", show_popular: true, show_service_status: true, ...config};
    this._render();
    if (previousEntry !== this._config.entry_id || !this._choicesEntry) this._loadChoices();
    if (previousEntry !== this._config.entry_id) this._loadTvPlayers();
  }

  set hass(value) {
    const changed = this._hass?.connection !== value.connection;
    this._hass = value;
    if (changed) this._load();
  }

  async _load() {
    const read = ++this._connectionsRead;
    ++this._choicesRead;
    ++this._tvRead;
    this._entries = null;
    this._choicesEntry = null;
    this._choices = null;
    this._users = null;
    this._tvOptions = null;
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
    await Promise.all([this._loadChoices(), this._loadTvPlayers()]);
  }

  _selectedEntry() {
    const entryId = this._config?.entry_id || (this._entries?.length === 1 ? this._entries[0].entry_id : null);
    return this._entries?.find(item => item.entry_id === entryId);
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

  async _loadTvPlayers() {
    const entry = this._selectedEntry();
    const read = ++this._tvRead;
    this._tvOptions = null;
    this._tvError = null;
    this._tvLoading = Boolean(this._hass?.user?.is_admin && entry?.services?.includes("jellyfin"));
    this._render();
    if (!this._tvLoading) return;
    try {
      const options = await this._hass.callWS({type: "akurr/data", entry_id: entry.entry_id, kind: "tv_player_options"});
      if (read === this._tvRead) this._tvOptions = options;
    } catch (error) {
      if (read === this._tvRead) this._tvError = error.message || "Could not load Jellyfin players.";
    } finally {
      if (read === this._tvRead) {
        this._tvLoading = false;
        this._render();
      }
    }
  }

  _renderTvPlayback() {
    if (!this._hass?.user?.is_admin) return "";
    if (!this._selectedEntry()?.services?.includes("jellyfin")) {
      return this._entries ? `<fieldset><legend>Play on TV</legend><p>Enable <b>Jellyfin (Play on TV)</b> in Akurr's integration settings to pick a TV here.</p></fieldset>` : "";
    }
    const config = this._config;
    const {players = [], tvs = []} = this._tvOptions || {};
    const sources = tvs.find(tv => tv.id === config.webos_tv_entity)?.sources || [];
    return `<fieldset>
      <legend>Play on TV</legend>
      <style>.tv-refresh{font:inherit;font-size:12px;padding:8px 12px;color:inherit;background:var(--card-background-color,#222);border:1px solid var(--divider-color,#555);border-radius:8px}.tv-refresh:disabled{opacity:.6}</style>
      <p>Open Jellyfin on your TV and sign in to find it here.</p>
      <button type="button" class="tv-refresh" data-tv-refresh ${this._tvLoading ? "disabled" : ""}>${this._tvLoading ? "Finding devices…" : "Refresh devices"}</button>
      ${this._tvError ? `<p role="alert">${esc(this._tvError)}</p>` : ""}
      ${tvSelect(config, "jellyfin_device_id", "Jellyfin device", "Disabled", players)}
      ${config.jellyfin_device_id ? tvSelect(config, "webos_tv_entity", "Open the app on an LG webOS TV", "Open the app manually", tvs) : ""}
      ${config.jellyfin_device_id && config.webos_tv_entity ?
        tvSelect(config, "webos_app_source", "Jellyfin app source", "Choose the app", sources.map(name => ({id: name, name}))) : ""}
    </fieldset>`;
  }

  _renderDefaults() {
    const message = this._choicesEntry ? !this._choices && "Loading profiles and folders from Seerr…"
      : this._entries ? "Select an Akurr connection with Seerr to load its profiles and folders." : "Loading Akurr connections…";
    return `<div class="request-defaults">${message ? `<p role="status">${esc(message)}</p>` : ""}
      ${REQUEST_TYPES.map(([type, title]) => {
        const options = this._choices?.[type] || {};
        return `<fieldset><legend>${title}</legend>
          ${defaultSelect(this._config, `${type}_quality_profile`, "Quality profile", options.profiles?.map(profile => profile.name))}
          ${defaultSelect(this._config, `${type}_root_folder`, "Root folder", options.folders)}
          ${options.warning ? `<p role="status">${esc(options.warning)}</p>` : ""}
        </fieldset>`;
      }).join("")}</div>`;
  }

  _renderTabVisibility() {
    return `<fieldset class="tab-visibility"><legend>Tab visibility</legend>${PAGES.map(page => {
      const rule = this._config.tab_visibility?.[page.id];
      const mode = rule?.mode ?? "everyone";
      const selected = Array.isArray(rule?.users) ? rule.users : [];
      const accounts = (this._users || []).map(user => `<label class="toggle"><input type="checkbox" data-visibility-tab="${page.id}" value="${esc(user.id)}" ${selected.includes(user.id) ? "checked" : ""}>${esc(user.label)}</label>`).join("");
      return `<label class="field visibility-mode">${page.label}<select data-visibility-tab="${page.id}">${TAB_MODES.map(([value, name]) =>
        `<option value="${value}" ${value === mode ? "selected" : ""}>${name}</option>`).join("")}</select></label>
        ${mode === "users" ? `<div class="visibility-users" role="group" aria-label="${esc(page.label)} users">${accounts || `<p role="status">${this._users ? "No Home Assistant accounts available." : "Loading Home Assistant accounts…"}</p>`}</div>` : ""}`;
    }).join("")}</fieldset>`;
  }

  _render() {
    if (!this._config) return;
    const c = this._config;
    this.shadowRoot.innerHTML=`<style>:host{display:block;color:var(--primary-text-color);font-family:inherit}.field{display:flex;flex-direction:column;gap:7px;margin:17px 0;font-size:13px}.field input,.field select{font:inherit;border:1px solid var(--divider-color,#555);border-radius:8px;padding:12px;background:var(--card-background-color,#222);color:inherit}.toggle{display:flex;align-items:center;gap:9px;margin:16px 0;font-size:13px}p{font-size:12px;line-height:1.6;color:var(--secondary-text-color)}input[type=checkbox]{accent-color:var(--primary-color)}</style>
    <p>One card for your whole server. For the full PC layout, add it to a <b>Panel (1 card)</b> dashboard view. Narrow cards automatically use the phone layout.</p>
    <label class="field">Title<input data-key="title" value="${esc(c.title)}"></label>
    <label class="field">Akurr connection<select data-key="entry_id"><option value="">Automatic (when one connection exists)</option>${(this._entries||[]).map(e=>`<option value="${esc(e.entry_id)}" ${c.entry_id===e.entry_id?"selected":""}>${esc(e.title)}</option>`).join("")}</select></label>
    <label class="field">Starting page<select data-key="default_page">${PAGES.map(p=>`<option value="${p.id}" ${c.default_page===p.id?"selected":""}>${esc(p.label)}</option>`).join("")}</select></label>
    <label class="field">Accent colour<input data-key="accent" type="color" value="${esc(c.accent||"#b2edc6")}"></label>
    ${[["show_popular","Show popular movies on Overview"],["show_service_status","Show service status strip"],["compact","Compact lists"]].map(([key,label])=>`<label class="toggle"><input data-key="${key}" type="checkbox" ${c[key]?"checked":""}>${label}</label>`).join("")}
    <style>fieldset{min-width:0;border:1px solid var(--divider-color,#555);border-radius:10px;margin:14px 0;padding:0 12px 4px}legend{padding:0 5px;font-weight:600}.request-defaults select{min-width:0}.visibility-mode{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);align-items:center;margin:11px 0}.visibility-mode select{min-width:0;padding:8px}.visibility-users{max-height:160px;overflow:auto;padding:0 10px;margin:0 0 12px;border:1px solid var(--divider-color,#555);border-radius:8px}.visibility-users .toggle{margin:10px 0;overflow-wrap:anywhere}</style>
    ${this._renderTvPlayback()}
    ${this._renderTabVisibility()}
    ${this._renderDefaults()}
    <p>Service addresses, keys and requester permissions are edited under <b>Settings → Devices & services → Akurr → Reconfigure</b>.</p>`;
  }

  _change(event) {
    const el = event.target;
    const {key, visibilityTab: tab} = el.dataset;
    if (tab) {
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
      const value = el.type === "checkbox" ? el.checked : el.value;
      this._config = {...this._config, [key]: value};
      if (value === "" && (["entry_id", "jellyfin_device_id", "webos_tv_entity", "webos_app_source"].includes(key) ||
          key.endsWith("_quality_profile") || key.endsWith("_root_folder"))) {
        delete this._config[key];
      }
      if (key === "webos_tv_entity") delete this._config.webos_app_source;
      if (key === "entry_id") {
        this._loadChoices();
        this._loadTvPlayers();
      }
      if (key === "jellyfin_device_id" || key === "webos_tv_entity") this._render();
    } else {
      return;
    }
    this.dispatchEvent(new CustomEvent("config-changed", {detail: {config: this._config}, bubbles: true, composed: true}));
  }
}
if(!customElements.get("akurr-editor"))customElements.define("akurr-editor",AkurrEditor);
