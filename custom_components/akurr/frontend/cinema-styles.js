/* Cinema stays local to the optional layout. appearance.js writes custom colors
 * inline on the host. Fill in only the missing Akurr defaults and leave the
 * Home Assistant palette inherited, so live theme changes still propagate. */
export const cinemaStyles = `
.cinema{letter-spacing:0}
:host([data-theme-mode="akurr"]) .cinema{
  --om-card-background:var(--om-bg);
  --om-card-border:var(--om-line);
  --om-card-radius:20px;
  --om-highlight:var(--om-accent);
  --om-link:var(--om-accent);
  --om-success-text:var(--om-success);
}
${Object.entries({
  bg:"#0d1118",sidebar:"#10151e",input:"#171e29",panel:"#151c26",toolbar:"#111722",
  line:"#242e3a",muted:"#98a6ba",text:"#f6f7fb",accent:"#9decc6","on-accent":"#082c20",
  selected:"#1c342f","selected-text":"var(--om-accent)",focus:"var(--om-accent)",success:"var(--om-accent)",
}).map(([token, value]) =>
  `:host([data-theme-mode="akurr"]:not([style*="--om-${token}:"])) .cinema{--om-${token}:${value}}`
).join("\n")}
:host([data-theme-mode="akurr"]:not([style*="--om-selected:"])) .cinema{
  --cine-current:color-mix(in srgb,var(--om-accent) 9%,transparent);
  --cine-filter-current:color-mix(in srgb,var(--om-selected) 90%,var(--om-text));
}

.cinema .shell{grid-template-columns:198px minmax(0,1fr)}
.cinema .main{padding:21px 30px 32px}
.cine-side{background:var(--om-sidebar);border-right:1px solid var(--om-line)}
.cine-desk{position:sticky;top:0;padding:24px 15px 20px}
.cine-brand{display:inline-flex;align-items:center;color:var(--om-text);font-size:25px;line-height:1;font-weight:720;letter-spacing:-1.1px;gap:10px}
.cine-brand svg{color:var(--om-accent);width:32px;height:32px;flex-shrink:0}
.cine-desk .cine-brand{margin:2px 0 34px 12px}
.cine-nav-item{display:flex;align-items:center;gap:12px;width:100%;margin-bottom:5px;padding:13px;border:0;border-radius:11px;min-height:45px;background:transparent;color:color-mix(in srgb,var(--om-muted) 87%,var(--om-text));font-size:14px;letter-spacing:-.12px;font-weight:510;text-align:left;cursor:pointer}
.cine-nav-item .icon{width:20px;height:20px}
.cine-nav-item:hover,.cine-btn:hover,.cine-icon-btn:hover,.cine-filter button:hover{background:color-mix(in srgb,var(--om-text) 7%,transparent);color:var(--om-text)}
.cine-nav-item[aria-current],.cine-nav-item.selected,.cine-more[open] summary{color:var(--om-selected-text);background:var(--cine-current,var(--om-selected));font-weight:640}
.cine-desk .cine-nav-item:nth-child(5){position:relative;margin-top:35px}
.cine-desk .cine-nav-item:nth-child(5)::before,.cine-health::before{content:"";position:absolute;top:-18px;height:1px;background:var(--om-line);left:12px;right:12px}
.cine-health{display:flex;align-items:center;gap:10px;position:relative;margin:36px 0 0;padding:3px 14px;font-size:12px;color:color-mix(in srgb,var(--om-muted) 87%,var(--om-text))}
.cine-health i{width:7px;height:7px}
.cine-head,.cine-head-actions,.cine-buttons,.cine-controls,.cine-row,.cine-row-nav,.cine-filter{display:flex;align-items:center;gap:10px}
.cine-head{gap:16px;margin-bottom:20px}
.cine-head h1{margin:0 auto 0 0;letter-spacing:-.85px;font-size:28px;line-height:1.15;font-weight:670}
.cine-head .global-search{width:min(37%,420px);height:44px;background:var(--om-input);gap:10px;padding-inline:16px;border-radius:24px}
.cine-head .global-search:focus-within{border-color:var(--om-focus);outline:2px solid var(--om-focus);outline-offset:2px}
.cine-head .global-search input{font-size:13px}
.cine-head .global-search .icon{width:18px;height:18px}
.cine-btn,.cine-icon-btn{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;font-size:13px;letter-spacing:-.1px;line-height:1.2;font-weight:600;background:color-mix(in srgb,var(--om-text) 2.5%,transparent);border:1px solid var(--om-line);color:var(--om-text);height:44px;border-radius:24px;padding:0 16px;gap:8px;white-space:nowrap}
.cine-icon-btn{height:42px;width:42px;padding:0}
.cine-head .icon{width:18px;height:18px}
.cine-head .cine-brand,.cine-phone{display:none}
.cinema .overview{gap:27px}
.cine-feature{touch-action:pan-y pinch-zoom;position:relative;isolation:isolate;overflow:hidden;border-radius:19px;background:linear-gradient(135deg,#102b39,#1b2737);min-height:clamp(335px,33cqw,418px);padding:clamp(26px,3.8cqw,57px);display:flex;align-items:center;box-shadow:inset 0 0 0 1px #ffffff12}
.cine-feature.loading,.cine-loading{display:grid;place-items:center;color:var(--om-muted);overflow-wrap:anywhere;gap:12px}
.cine-feature.loading{background:var(--om-panel)}
.cine-feature.loading::before{display:none}
/* The artwork always has a dark scrim. Its caption remains light in either theme. */
.cine-feature::before,.cine-landscape{position:absolute;inset:0;width:100%;height:100%;z-index:-2}
.cine-landscape{object-fit:cover;object-position:68% 32%}
.cine-feature::before{content:"";z-index:-1;background:linear-gradient(90deg,rgba(8,10,16,.91) 0%,rgba(8,11,18,.73) 23%,rgba(12,13,19,.25) 51%,transparent 73%),linear-gradient(0deg,#0709119c,transparent 37%)}
.cine-copy{min-width:0;max-width:76%}
.cine-kicker{display:flex;align-items:center;gap:9px;color:#f6f5f1;letter-spacing:2.4px;font-size:11px;line-height:1.3;text-transform:uppercase;font-weight:640}
.cine-kicker span{width:21px;height:2px;background:var(--om-accent)}
.cine-copy h2{color:#fff;font-size:clamp(40px,5.25cqw,76px);letter-spacing:-.045em;font-weight:700;line-height:1.05;text-wrap:balance;overflow-wrap:anywhere;margin:16px 0 13px;text-shadow:0 2px 20px #0001}
.cine-meta,.cine-progress{display:flex;align-items:center;flex-wrap:wrap;font-weight:500;line-height:1.5;color:#f7f3f1;gap:11px;font-size:14px}
.cine-meta i{width:3px;height:3px;border-radius:100%;background:#ffffffab}
.cine-progress{margin:30px 0 20px;font-size:12px;color:#f4f4f6;gap:13px;max-width:365px;white-space:nowrap}
.cine-progress>div{height:5px;flex:1;background:#ffffff40;border-radius:6px;overflow:hidden}
.cine-progress>div>span{display:block;height:100%;border-radius:6px;background:var(--om-accent)}
.cine-buttons{margin-top:24px;gap:12px;flex-wrap:wrap}
.cine-progress+.cine-buttons{margin-top:0}
.cine-feature .cine-btn,.cine-controls .cine-icon-btn{border:1px solid #ffffff38;background:#ffffff15;backdrop-filter:blur(16px);color:white}
.cine-feature .cine-btn{padding:0 22px 1px;height:46px;font-size:14px;font-weight:630;gap:9px}
.cine-feature .cine-btn:hover,.cine-controls .cine-icon-btn:hover{background:#ffffff2e}
.cine-feature .cine-btn.primary{background:var(--om-accent);color:var(--om-on-accent);border-color:transparent}
.cine-feature .cine-btn.primary:hover{background:color-mix(in srgb,var(--om-accent) 85%,var(--om-on-accent))}
.cine-controls{position:absolute;right:26px;bottom:24px;gap:12px;font-variant-numeric:tabular-nums;font-size:12px;color:#f5f7fc;letter-spacing:1px}
.cine-controls span{font-size:12px;font-weight:530;white-space:nowrap;text-shadow:0 2px 3px #0005}
.cine-controls button{width:40px;height:40px}
.cine-recent{min-width:0}
.cine-row{margin-bottom:15px;gap:18px}
.cine-row h2{font-size:22px;letter-spacing:-.65px;line-height:1.1;margin:0;font-weight:645}
.cine-row-nav{gap:8px;margin-left:auto}
.cine-row-nav .cine-icon-btn{height:38px;width:38px}
.cine-filter{display:inline-flex;gap:2px;padding:4px;border-radius:22px;background:var(--om-input)}
.cine-filter button{background:transparent;color:var(--om-muted);font-size:12px;line-height:1.1;min-height:32px;padding:0 15px;border:0;border-radius:18px;font-weight:560}
.cine-filter button[aria-pressed="true"]{background:var(--cine-filter-current,var(--om-selected));color:var(--om-selected-text)}
.cine-rail{--columns:6;--gap:16px;align-items:start}
.cine-tile{background:none;border:0;text-align:left;padding:0;margin:0;display:block;width:100%;min-width:0;color:var(--om-text)}
.cine-tile strong,.cine-tile small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cine-tile strong{font-size:14px;font-weight:620;letter-spacing:-.2px;margin:10px 0 2px}
.cine-tile small{font-size:12px;color:var(--om-muted)}
.cine-tile .poster{position:relative;overflow:hidden;border-radius:12px;width:100%;height:auto;aspect-ratio:2/3;background:linear-gradient(145deg,var(--om-poster-top),var(--om-poster-bottom))}
.cine-tile .poster img{position:absolute;inset:0;height:100%;width:100%;object-fit:cover;display:block}
.cine-tile:hover strong{color:var(--om-highlight)}
.cine-tile:hover .poster{outline:2px solid var(--om-accent);outline-offset:-2px}
.cinema :is(.cine-nav-item,.cine-btn,.cine-icon-btn,.cine-filter button):focus-visible{
  outline:2px solid var(--om-focus);outline-offset:2px
}
.cine-feature button:focus-visible{box-shadow:0 0 0 5px #06111b}
.cine-tile:focus-visible{outline-offset:-2px;border-radius:12px}
.cine-tile:focus-visible .poster{outline:3px solid var(--om-focus);outline-offset:-3px}
.cine-tile:focus-visible strong{text-decoration:underline;text-underline-offset:3px}
.cinema .main :focus-visible{scroll-margin-block:14px calc(88px + env(safe-area-inset-bottom,0px))}
@media (prefers-reduced-motion:no-preference){.cine-tile .poster img{transition:transform .32s ease}.cine-tile:hover .poster img{transform:scale(1.05)}}
.cinema .overview-heading h2{font-size:18px}
.cinema .overview-arrows button{border-radius:50%}
.cinema .overview-metric{background:var(--om-panel)}
.cinema .overview-stats,.cinema .overview-panel{border-color:var(--om-line)}
@container(min-width:1500px){.cinema .shell{grid-template-columns:218px minmax(0,1fr)}.cinema .main{padding:22px 34px 32px}}
@container(max-width:1100px){
  .cinema .shell{grid-template-columns:164px minmax(0,1fr)}
  .cine-desk{padding-inline:10px}.cine-desk .cine-nav-item{font-size:13px;gap:9px;padding-inline:10px}
  .cinema .main{padding:18px 22px 28px}.cine-head{gap:10px}
}
@container(max-width:760px){
  .cinema .main{padding:14px 14px 26px}.cine-desk,.cine-head h1{display:none}
  .cine-head{flex-wrap:wrap;justify-content:space-between;margin-bottom:14px;gap:13px 6px}
  .cine-head .cine-brand{font-size:22px;display:inline-flex;gap:6px}
  .cine-head .cine-brand svg{width:27px}
  .cine-head .global-search{order:3;max-width:none;width:100%;height:42px}
  .cine-head .global-search input{font-size:16px}
  .cine-head .global-search input::placeholder{font-size:14px}
  .cine-feature .cine-copy h2{color:#fff;text-shadow:0 2px 6px #0005}
  .cine-head-actions{gap:6px}.cine-head-actions button{height:38px}
  .cine-head-actions .cine-btn{font-size:12px;padding:0 12px;gap:6px}
  .cine-head-actions .cine-icon-btn{width:38px}
  .cine-side{display:contents}.cine-phone{display:flex;order:2;position:sticky;bottom:0;z-index:10;gap:3px;border-top:1px solid var(--om-line);padding:6px 6px calc(7px + env(safe-area-inset-bottom,0px));background:color-mix(in srgb,var(--om-sidebar) 98%,transparent);backdrop-filter:blur(20px)}
  .cine-phone>.cine-nav-item,.cine-more{flex:1;min-width:0;position:relative}
  .cine-phone>.cine-nav-item,.cine-more summary{flex-direction:column;justify-content:center;gap:5px;font-weight:500;font-size:11px;line-height:1.25;letter-spacing:-.2px;text-align:center;padding:6px 0;margin:0;border-radius:10px}
  .cine-more summary{list-style:none}.cine-more summary::-webkit-details-marker{display:none}
  .cine-more>div{position:absolute;bottom:calc(100% + 15px);right:0;background:var(--om-panel);border:1px solid var(--om-line);min-width:180px;padding:7px;border-radius:15px;box-shadow:0 6px 35px color-mix(in srgb,var(--om-shadow) 40%,transparent);max-height:calc(100dvh - 106px);overflow-y:auto;overscroll-behavior:contain}
  .cine-more .cine-nav-item{margin:0}.cine-phone .dot{display:none}.cine-phone .icon{width:21px;height:21px}
  .cine-phone>.cine-nav-item span,.cine-more summary span{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  .cinema .overview{gap:21px}
}
@container overview (min-width:1000px){.cine-recent:not(:has(.cine-rail>:nth-child(7))) .cine-row-nav{display:none}}
@container overview (max-width:999px){.cine-rail{--columns:5;--gap:13px}}
@container overview (max-width:805px){.cine-rail{--columns:4}.cine-feature{min-height:306px}.cine-copy{max-width:83%}.cine-controls{right:18px;bottom:18px}}
@container overview (max-width:620px){
  .cine-rail{--columns:3.35;--gap:11px}
  .cine-feature{align-items:flex-end;min-height:clamp(340px,100cqw,420px);border-radius:15px;padding:22px}
  .cine-landscape{object-position:64% 42%;height:84%;mask-image:linear-gradient(black 74%,transparent);-webkit-mask-image:linear-gradient(black 74%,transparent)}
  .cine-feature{background:#0d1017}
  .cine-feature::before{background:linear-gradient(0deg,#070b12fa 0%,#090c12d9 22%,#080b1290 43%,#06090e05 72%)}
  .cine-copy{max-width:100%;width:100%;padding-top:40px}
  .cine-copy h2{font-size:clamp(31px,8.6cqw,44px);margin:9px 0}
  .cine-meta{gap:7px;font-size:12px;overflow-wrap:anywhere}
  .cine-kicker{font-size:9.5px;letter-spacing:1.7px;gap:7px}
  .cine-progress{margin:14px 0 17px;gap:10px;font-size:11px}
  .cine-controls{bottom:auto;top:12px;right:12px;gap:5px}
  .cine-controls span{display:none}
  .cine-controls .cine-icon-btn{width:39px;height:39px;background:#080e1655;border-color:#ffffff30}
  .cine-feature .cine-btn{font-size:13px;padding:0 13px;height:43px;gap:6px;flex:1}
  .cine-buttons{gap:8px}
  .cine-controls .cine-icon-btn{height:42px;width:42px}
  .cine-feature .cine-btn{min-height:44px}
  .cine-row{gap:6px;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap}
  .cine-row h2{font-size:19px}.cine-filter button{font-size:12px;padding:0 11px;min-height:34px}
  .cine-filter{padding:3px}.cine-row-nav{display:none}
  .cine-tile strong{font-size:13px;margin:7px 0 1px}.cine-tile small{font-size:11px}
}
@container overview (max-width:470px){.cine-rail{--columns:2.5}}
@container overview (max-width:355px){
  .cine-feature{padding:17px}.cine-copy h2{font-size:29px}.cine-feature .cine-btn{padding:0 9px}.cine-buttons .icon{width:17px}
  .cine-rail{--columns:2.25}.cine-row h2{font-size:17px}.cine-filter button{padding:0 8px;font-size:11px}
}
@container(max-width:340px){.cine-head .cine-icon-btn{width:36px;height:36px}.cine-head .cine-brand{font-size:20px}.cine-head-actions .cine-btn{padding:0 9px}.cine-phone>.cine-nav-item,.cine-more summary{font-size:10px}.cinema .main{padding-inline:10px}}
@container(max-width:300px){.cine-phone>.cine-nav-item span,.cine-more summary span{font-size:9px}.cine-head .cine-btn{padding:0 9px}.cine-feature .cine-btn{font-size:12px;padding:0 6px}}
@container(max-width:300px){
  .cine-head-actions{gap:4px}
  .cine-head .cine-brand{font-size:18px;gap:4px}
  .cine-head .cine-brand svg{width:22px}
  .cine-head-actions .cine-btn .icon{display:none}
}
`;
