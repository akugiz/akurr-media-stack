import {PAGES,esc} from "./helpers.js?v=0.1.1";

class AkurrEditor extends HTMLElement {
  constructor(){super();this.attachShadow({mode:"open"});this.shadowRoot.addEventListener("change",e=>this._change(e));}
  setConfig(config){this._config={title:"Akurr",default_page:"overview",show_popular:true,show_service_status:true,...config};this._render();}
  set hass(value){const changed=this._hass?.connection!==value.connection;this._hass=value;if(changed)this._load();}
  async _load(){try{this._entries=await this._hass.callWS({type:"akurr/entries"});this._render();}catch{this._entries=[];this._render();}}
  _render(){
    if(!this._config)return;
    const c=this._config;
    this.shadowRoot.innerHTML=`<style>:host{display:block;color:var(--primary-text-color);font-family:inherit}.field{display:flex;flex-direction:column;gap:7px;margin:17px 0;font-size:13px}.field input,.field select{font:inherit;border:1px solid var(--divider-color,#555);border-radius:8px;padding:12px;background:var(--card-background-color,#222);color:inherit}.toggle{display:flex;align-items:center;gap:9px;margin:16px 0;font-size:13px}p{font-size:12px;line-height:1.6;color:var(--secondary-text-color)}input[type=checkbox]{accent-color:var(--primary-color)}</style>
    <p>One card for your whole server. For the full PC layout, add it to a <b>Panel (1 card)</b> dashboard view. Narrow cards automatically use the phone layout.</p>
    <label class="field">Title<input data-key="title" value="${esc(c.title)}"></label>
    <label class="field">Akurr connection<select data-key="entry_id"><option value="">Automatic (when one connection exists)</option>${(this._entries||[]).map(e=>`<option value="${esc(e.entry_id)}" ${c.entry_id===e.entry_id?"selected":""}>${esc(e.title)}</option>`).join("")}</select></label>
    <label class="field">Starting page<select data-key="default_page">${PAGES.map(p=>`<option value="${p.id}" ${c.default_page===p.id?"selected":""}>${esc(p.label)}</option>`).join("")}</select></label>
    <label class="field">Accent colour<input data-key="accent" type="color" value="${esc(c.accent||"#b2edc6")}"></label>
    ${[["show_popular","Show popular movies on Overview"],["show_service_status","Show service status strip"],["compact","Compact lists"]].map(([key,label])=>`<label class="toggle"><input data-key="${key}" type="checkbox" ${c[key]?"checked":""}>${label}</label>`).join("")}
    <p>Service addresses, keys and requester permissions are edited under <b>Settings → Devices & services → Akurr → Reconfigure</b>.</p>`;
  }
  _change(event){const el=event.target,key=el.dataset.key;if(!key)return;this._config={...this._config,[key]:el.type==="checkbox"?el.checked:el.value};if(!this._config.entry_id)delete this._config.entry_id;this.dispatchEvent(new CustomEvent("config-changed",{detail:{config:this._config},bubbles:true,composed:true}));}
}
if(!customElements.get("akurr-editor"))customElements.define("akurr-editor",AkurrEditor);
