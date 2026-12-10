import test from "node:test";
import assert from "node:assert/strict";
import {esc,safeUrl,bytes,eta,percent,isLithuanian,mediaStatus,PAGES} from "../custom_components/akurr/frontend/helpers.js";
import {createDemoHass} from "../demo/demo-data.js";

test("titles are escaped before entering HTML",()=>{
  assert.equal(esc('<img src=x onerror="x">&\''),'&lt;img src=x onerror=&quot;x&quot;&gt;&amp;&#39;');
});
test("image and tracker links exclude credentials and executable URLs",()=>{
  for(const url of ["javascript:alert(1)","https://name:secret@tracker.test/a","https://tracker.test/a?apikey=secret","https://tracker.test/a?passkey=secret","//tracker.test/a"])
    assert.equal(safeUrl(url),"");
  assert.equal(safeUrl("https://torrent.ai/torrent/123"),"https://torrent.ai/torrent/123");
});
test("transfer values handle unknown, stalled and extreme measurements",()=>{
  assert.equal(bytes(undefined),"—");assert.equal(bytes(1024,true),"1 KiB/s");
  assert.equal(eta(8640000),"—");assert.equal(eta(61),"2 min");
  assert.equal(percent(-30),0);assert.equal(percent(120),100);
});
test("Lithuanian markers match languages without matching unrelated title fragments",()=>{
  for(const name of ["Movie LT/EN","Movie 2xLT","Movie.LTU.1080p","Movie.Lithuanian"])assert.ok(isLithuanian(name));
  for(const name of ["Salt.2010.EN","Walter.1080p","Movie.PL.EN"])assert.equal(isLithuanian(name),false);
});
test("all requested service pages have unique identifiers",()=>{
  assert.equal(PAGES.length,6);assert.equal(new Set(PAGES.map(p=>p.id)).size,6);
  assert.equal(mediaStatus(5),"Available");assert.equal(mediaStatus(4),"Partly available");
});
test("preview controls update subscriptions and enforce the chosen preview role",async()=>{
  const hass=createDemoHass();let state;
  const unsubscribe=await hass.connection.subscribeMessage(s=>{state=s;});
  const first=state.services.qbittorrent.data.torrents[0];
  await hass.callWS({type:"akurr/action",action:"torrent",torrent_hash:first.hash,torrent_action:"pause"});
  assert.equal(state.services.qbittorrent.data.torrents[0].group,"paused");
  hass.setRole("viewer");assert.equal(state.permissions.manage,false);assert.equal(state.permissions.request,false);
  await assert.rejects(hass.callWS({type:"akurr/action",action:"torrent",torrent_hash:first.hash,torrent_action:"resume"}),/permission/);
  hass.toggleOffline();assert.equal(state.services.seerr.connected,false);assert.equal(state.services.radarr.connected,true);
  unsubscribe();
});

// Render the production component against a minimal DOM surface. This verifies
// templates and async actions; visual layout still needs a browser/HA check.
class TestElement {
  constructor(){this.isConnected=false;this.style={setProperty(){},removeProperty(){}};}
  attachShadow(){this.shadowRoot={innerHTML:"",activeElement:null,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};return this.shadowRoot;}
}
globalThis.HTMLElement=TestElement;
globalThis.HTMLInputElement=class extends TestElement{};
globalThis.HTMLImageElement=class extends TestElement{};
const registry=new Map();
globalThis.customElements={get:name=>registry.get(name),define:(name,value)=>registry.set(name,value)};
globalThis.window={customCards:[]};
globalThis.document={createElement:name=>registry.has(name)?new (registry.get(name))():new TestElement()};
const {AkurrCard}=await import("../custom_components/akurr/frontend/akurr-card.js");

async function connectedCard(){const card=new AkurrCard();card.setConfig({title:"Akurr"});card.hass=createDemoHass();await card._connect();return card;}

test("the production card renders all six pages and full libraries",async()=>{
  const card=await connectedCard();
  try{
    for(const page of PAGES){card._nav(page.id);assert.ok(card.shadowRoot.innerHTML.includes(`data-page="${page.id}"`));assert.ok(card.shadowRoot.innerHTML.includes('aria-current="page"'));}
    card._page="radarr";card._managerTabs.radarr="library";await card._loadLibrary("radarr");
    assert.ok(card.shadowRoot.innerHTML.includes("Dune: Part Two"));
    card._page="sonarr";card._managerTabs.sonarr="missing";await card._loadLibrary("sonarr");
    assert.ok(card.shadowRoot.innerHTML.includes("series with missing monitored episodes"));
  }finally{card.disconnectedCallback();}
});

test("the production card hides write controls for viewers",async()=>{
  const card=await connectedCard();
  try{
    card._hass.setRole("viewer");card._nav("qbittorrent");
    assert.equal(card.shadowRoot.innerHTML.includes('data-action="torrent"'),false);
    card._nav("prowlarr");assert.equal(card.shadowRoot.innerHTML.includes('data-action="feed-grab"'),false);
  }finally{card.disconnectedCallback();}
});

test("media details load choices and send selected seasons through the card API",async()=>{
  const card=await connectedCard();
  try{
    const row=card._serviceData("seerr").tv.find(r=>r.media_status===1);
    await card._openMedia(row);assert.deepEqual([...card._dialog.seasons],[1,2,3]);
    card._dialog.seasons=new Set([2]);await card._sendRequest();
    assert.equal(card._dialog.sent,true);assert.equal(card._dialog.row.media_status,2);
  }finally{card.disconnectedCallback();}
});

test("the preview bundle exposes the same escaped title rendering as the real card",async()=>{
  const card=await connectedCard();
  try{
    card._data.services.seerr.data.movies[0].title='<img src=x onerror="bad()">';card._nav("seerr");
    assert.ok(card.shadowRoot.innerHTML.includes('&lt;img src=x onerror=&quot;bad()&quot;&gt;'));
    assert.equal(card.shadowRoot.innerHTML.includes('<img src=x onerror="bad()">'),false);
  }finally{card.disconnectedCallback();}
});

test("a live snapshot keeps the current card and the dashboard's scroll position", async () => {
  const hass = createDemoHass();
  const card = new AkurrCard();
  card.setConfig({title: "Akurr"});
  card.hass = hass;
  await card._connect();
  try {
    const root = card.shadowRoot;
    const viewport = {scrollTop: 140, scrollLeft: 0, scrollTo({top}) { this.scrollTop = top; }};
    const scroller = {
      scrollTop: 620, scrollLeft: 180, parentElement: viewport,
      scrollTo({top, left}) { this.scrollTop = top; this.scrollLeft = left; },
    };
    const slot = {parentElement: scroller};
    const currentText = {
      nodeType: 3, nodeName: "#text", nextSibling: null, text: "Admin view",
      isEqualNode(other) { return this.text === other.nodeValue; },
      set nodeValue(value) {
        this.text = value;
        // Model scroll anchoring adjusting the viewport when content changes.
        viewport.scrollTop = scroller.scrollTop = scroller.scrollLeft = 0;
      },
    };
    const nextText = {nodeType: 3, nodeName: "#text", nodeValue: "Viewer"};
    const document = {
      scrollingElement: viewport,
      createElement(tag) {
        assert.equal(tag, "template");
        return {content: {childNodes: [nextText]}, set innerHTML(markup) {
          assert.ok(!markup.includes('data-action="refresh"'));
        }};
      },
    };
    viewport.getRootNode = () => document;
    Object.assign(card, {ownerDocument: document, assignedSlot: slot});
    Object.assign(root, {host: card, ownerDocument: document, firstChild: currentText, children: []});
    Object.defineProperty(root, "innerHTML", {
      set() { assert.fail("A live refresh replaced the entire view"); },
    });

    hass.setRole("viewer");

    assert.equal(root.firstChild, currentText);
    assert.equal(currentText.text, "Viewer");
    assert.equal(viewport.scrollTop, 140);
    assert.equal(scroller.scrollTop, 620);
    assert.equal(scroller.scrollLeft, 180);
  } finally {
    card.disconnectedCallback();
  }
});
