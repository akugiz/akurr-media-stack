import {PAGES, esc} from "./helpers.js?v=0.1.4";

const REQUEST_TYPES = [["movie", "Movie defaults (Radarr)"], ["tv", "TV defaults (Sonarr)"]];

function defaultSelect(config, key, label, values = []) {
  const saved = config[key] || "";
  const choices = [...new Set(values)];
  return `<label class="field">${label}<select data-key="${key}">
    <option value="">Seerr default</option>
    ${choices.map(value => `<option value="${esc(value)}" ${value === saved ? "selected" : ""}>${esc(value)}</option>`).join("")}
    ${saved && !choices.includes(saved) ? `<option value="${esc(saved)}" selected>${esc(saved)} (saved)</option>` : ""}
  </select></label>`;
}

class AkurrEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: "open"});
    this.shadowRoot.addEventListener("change", event => this._change(event));
    this._connectionsRead = 0;
    this._choicesRead = 0;
  }

  setConfig(config) {
    const previousEntry = this._config?.entry_id;
    this._config = {title: "Akurr", default_page: "overview", show_popular: true, show_service_status: true, ...config};
    this._render();
    if (previousEntry !== this._config.entry_id || !this._choicesEntry) this._loadChoices();
  }

  set hass(value) {
    const changed = this._hass?.connection !== value.connection;
    this._hass = value;
    if (changed) this._load();
  }

  async _load() {
    const read = ++this._connectionsRead;
    ++this._choicesRead;
    this._entries = null;
    this._choicesEntry = null;
    this._choices = null;
    this._render();
    let entries;
    try { entries = await this._hass.callWS({type: "akurr/entries"}); }
    catch { entries = []; }
    if (read !== this._connectionsRead) return;
    this._entries = entries;
    await this._loadChoices();
  }

  async _loadChoices() {
    if (!this._config || !this._hass || !this._entries) return;
    const entryId = this._config.entry_id || (this._entries.length === 1 ? this._entries[0].entry_id : null);
    const entry = this._entries.find(item => item.entry_id === entryId);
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
    <style>fieldset{min-width:0;border:1px solid var(--divider-color,#555);border-radius:10px;margin:14px 0;padding:0 12px 4px}legend{padding:0 5px;font-weight:600}.request-defaults select{min-width:0}</style>
    ${this._renderDefaults()}
    <p>Service addresses, keys and requester permissions are edited under <b>Settings → Devices & services → Akurr → Reconfigure</b>.</p>`;
  }

  _change(event) {
    const el = event.target;
    const key = el.dataset.key;
    if (!key) return;
    const value = el.type === "checkbox" ? el.checked : el.value;
    this._config = {...this._config, [key]: value};
    if (value === "" && (key === "entry_id" || key.endsWith("_quality_profile") || key.endsWith("_root_folder"))) {
      delete this._config[key];
    }
    if (key === "entry_id") this._loadChoices();
    this.dispatchEvent(new CustomEvent("config-changed", {detail: {config: this._config}, bubbles: true, composed: true}));
  }
}
if(!customElements.get("akurr-editor"))customElements.define("akurr-editor",AkurrEditor);
