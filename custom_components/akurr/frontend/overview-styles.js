// Set the page size from the available content width, including narrow HA columns.
// Keep the paging controls out of the tab order when everything fits.
function shelfSize(kind, count) {
  const selector = `.overview-shelf[data-live-key${kind === "resume" ? '="continue-watching"' : '^="popular-"'}]`;
  return `${selector} .overview-rail{--columns:${count}}
    ${selector}:not(:has(.overview-rail>:nth-child(${count + 1}))) .overview-arrows{display:none}`;
}

export const overviewStyles = `
.overview-header,.overview-title,.overview-heading,.overview-heading h2,.overview-shelf-actions,.overview-arrows{display:flex;align-items:center}
.overview-header{gap:16px;margin-bottom:22px;flex-wrap:wrap}
.overview-title{min-width:0;gap:12px;margin-right:auto}
.overview-title>div{min-width:0}
.overview-title>.icon{color:var(--om-selected-text);background:var(--om-selected);width:46px;height:46px;padding:12px;border-radius:14px}
.overview-title span{display:block;color:var(--om-muted);font-size:11px;font-weight:650;letter-spacing:1.4px;text-transform:uppercase;max-width:18ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.overview-title h1{margin:2px 0 0;font-size:26px;letter-spacing:-.7px;line-height:1.1}
.overview-header .head-actions{padding:0}
.overview-header .head-actions:empty{display:none}
.overview-header .global-search{flex:0 1 32%;width:auto;min-width:0;max-width:350px}
.overview-header .global-search input{min-width:0}
@container(max-width:930px){
  .overview-header{gap:12px;margin-bottom:16px}
  .overview-title h1{font-size:23px}
  .overview-header .global-search{order:3;flex:1 0 100%;max-width:100%}
  .overview-header .global-search input{font-size:13px}
}
@container(max-width:460px){
  .overview-title>.icon{display:none}
  .overview-title span{max-width:14ch}
}
.overview{container:overview / inline-size;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:22px}
.overview>.service-warning{margin-bottom:0}
.overview-shelf,.overview-panel,.overview-resume-info,.overview-stream,.overview-idle,.overview-metric,.overview-quiet,.overview-event{min-width:0}
.overview button:focus-visible{outline:2px solid var(--om-focus);outline-offset:-3px}
.overview-heading{gap:8px;justify-content:space-between;min-height:44px}
.overview-heading h2{color:var(--om-text);margin:0;gap:9px;font-size:16px;line-height:1.25;font-weight:670;letter-spacing:-.3px}
.overview-heading h2>.icon{color:var(--om-accent);width:18px;height:18px}
.overview-heading .count-badge{margin:0;letter-spacing:0}
.overview-heading .text-button{min-height:42px;font-size:12px;white-space:nowrap}
.overview-shelf .overview-heading{margin-bottom:10px}
.overview-shelf-actions{gap:16px}
.overview-arrows{gap:5px}
.overview-arrows button{display:grid;place-items:center;width:40px;height:40px;border:1px solid var(--om-line);background:var(--om-panel);color:var(--om-text);border-radius:11px;padding:0}
.overview-arrows .icon{width:17px;height:17px;transform:rotate(-90deg)}
.overview-arrows [data-direction="back"] .icon{transform:rotate(90deg)}
.overview-rail{--gap:14px;position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% + var(--gap)) / var(--columns) - var(--gap));gap:var(--gap);overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none}
.overview-rail::-webkit-scrollbar{display:none}
.overview-rail>*{scroll-snap-align:start;min-width:0}
.overview-rail .media-tile{align-self:start}
@media(prefers-reduced-motion:no-preference){.overview-rail{scroll-behavior:smooth}}
${shelfSize("resume", 1)}
${shelfSize("popular", 2)}
@container overview (min-width:420px){${shelfSize("popular", 3)}}
@container overview (min-width:600px){${shelfSize("resume", 2)}${shelfSize("popular", 4)}}
@container overview (min-width:770px){${shelfSize("popular", 5)}}
@container overview (min-width:925px){${shelfSize("resume", 3)}${shelfSize("popular", 6)}}
@container overview (min-width:1100px){${shelfSize("popular", 7)}}
@container overview (min-width:1270px){${shelfSize("resume", 4)}${shelfSize("popular", 8)}}
@container overview (min-width:1620px){${shelfSize("resume", 5)}${shelfSize("popular", 10)}}

.overview-resume{position:relative;isolation:isolate;overflow:hidden;display:grid;grid-template-columns:clamp(86px,31%,110px) minmax(0,1fr);background:var(--om-panel);border:1px solid var(--om-line);border-radius:15px;text-align:left;color:var(--om-text);padding:0}
.overview-glow{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(19px);opacity:.2;z-index:-1}
.overview-cover{position:relative;display:block}
.overview-cover .poster{width:100%;height:100%;border-radius:0}
.overview-play{position:absolute;bottom:10px;left:10px;display:grid;place-items:center;background:var(--om-accent);color:var(--om-on-accent);width:34px;height:34px;border-radius:50%;box-shadow:0 2px 10px #0004}
.overview-play .icon{width:17px;height:17px;fill:currentColor}
.overview-resume-info{display:flex;flex-direction:column;justify-content:center;padding:17px 16px;gap:6px;min-height:137px}
.overview-resume-info strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;line-height:1.25;font-size:16px;letter-spacing:-.3px}
.overview-resume-meta,.overview-watched{font-size:12px;line-height:1.35;color:color-mix(in srgb,var(--om-muted),var(--om-text) 32%)}
.overview-resume-meta{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.overview-watched{display:flex;justify-content:space-between;gap:5px;flex-wrap:wrap;font-size:11px;margin-top:auto;padding-top:8px}
.overview-watched b{color:var(--om-text);font-variant-numeric:tabular-nums}
.overview-resume-info .track{display:block;flex:0 0 5px;background:color-mix(in srgb,var(--om-text) 18%,transparent)}

.overview-stats,.overview-idle{display:grid;background:var(--om-line);border:1px solid var(--om-line);overflow:hidden;border-radius:14px;gap:1px;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr))}
.overview-metric,.overview-quiet,.overview-event{border:none;text-align:left;background:var(--om-panel);color:var(--om-text)}
.overview-metric{display:grid;grid-template-columns:auto minmax(0,1fr);align-content:center;align-items:center;gap:4px 13px;padding:17px}
.overview-metric-icon{grid-row:1/4;display:grid;place-items:center;width:39px;height:39px;color:var(--om-selected-text);background:var(--om-selected);border-radius:12px}
.overview-metric[data-live-key="download_speed"] .overview-metric-icon{background:var(--om-success-bg);color:var(--om-success-text)}
.overview-metric[data-live-key="media_queue"] .overview-metric-icon{background:var(--om-warning-bg);color:var(--om-warning-text)}
.overview-metric[data-live-key="free_space"] .overview-metric-icon{background:var(--om-raised);color:var(--om-muted)}
.overview-metric-label{font-size:12px;font-weight:550;color:var(--om-muted)}
.overview-metric strong{font-size:clamp(18px,2.1cqi,23px);line-height:1.23;letter-spacing:-.6px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.overview-metric small{color:var(--om-muted);font-size:11px;overflow-wrap:anywhere}
.overview-idle{grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr))}
.overview-quiet{display:flex;align-items:center;gap:10px;padding:15px 16px;color:var(--om-muted);font-size:12px}
.overview-quiet>.icon{width:16px;height:16px}
.overview-quiet>.icon:first-child{color:var(--om-accent)}
.overview-quiet strong{font-size:13px;color:var(--om-text)}
.overview-quiet>span{margin-left:auto;text-align:right}
.overview-panels{display:grid;gap:16px;grid-template-columns:minmax(0,1fr);align-items:start}
.overview-panel{container:overview-panel / inline-size}
.overview-panel .overview-heading{padding:6px 16px;min-height:55px}
.overview-panel .overview-heading h2{font-size:15px}
.overview-list{display:grid;grid-template-columns:minmax(0,1fr)}
.overview-note{margin:0;padding:12px 16px;border-top:1px solid var(--om-line);color:var(--om-muted);font-size:12px}
.overview-event{padding:0}
.overview-event>.activity-row{height:100%}
.overview-list .activity-row{min-width:0;padding:12px 16px}
.overview-list .activity-title strong{font-size:13px}
.overview-list .activity-title small{font-size:11px}
.overview-list .tag{font-size:10px}
.overview-stream{display:grid;gap:12px;padding:15px 16px;grid-template-columns:52px minmax(0,1fr);border-top:1px solid var(--om-line)}
@container overview-panel (min-width:720px){
  .overview-list{grid-template-columns:repeat(2,minmax(0,1fr))}
  .overview-list>:nth-child(even){border-left:1px solid var(--om-line)}
  .overview-list>:only-child{grid-column:1/-1}
}
@container overview (min-width:900px){
  .overview-panels{grid-template-columns:repeat(2,minmax(0,1fr))}
  .overview-panel:last-child:nth-child(odd){grid-column:1/-1}
}
@container overview (max-width:768px){
  .overview-stats{grid-template-columns:repeat(auto-fit,minmax(40%,1fr))}
  .overview-metric:nth-child(3):last-child{grid-column:1/-1}
}
@container overview (max-width:460px){
  .overview-heading h2{font-size:15px;gap:6px}
  .overview-shelf-actions{gap:8px}
  .overview-heading .text-button{font-size:11px}
  .overview-metric{gap:4px 6px;padding:13px}
  .overview-metric-icon{grid-row:1;width:20px;height:20px;border-radius:6px}
  .overview-metric-icon .icon{width:14px;height:14px}
  .overview-metric strong,.overview-metric small{grid-column:1/-1}
  .overview-metric-label{font-size:11px}
}
@container overview (max-width:340px){
  .overview-shelf .overview-heading h2>.icon,.overview-shelf-actions:has(.overview-arrows) .text-button .icon{display:none}
  .overview-shelf .overview-heading{flex-wrap:wrap;gap:3px}
  .overview-shelf-actions{margin-left:auto}
  .overview-resume-info{padding:14px 11px}
  .overview-resume-info strong{font-size:14px}
  .overview-metric{padding:12px 9px}
  .overview-metric strong{font-size:16px}
  .overview-metric-label{font-size:10px}
  .overview-quiet{gap:6px;padding:13px 10px;font-size:11px}
  .overview-quiet strong{font-size:12px}
}
@container overview-panel (max-width:340px){
  .overview-panel .overview-heading{padding:6px 11px}
  .overview-panel .overview-heading h2{font-size:13px}
  .overview-list .activity-row,.overview-stream{padding:11px;gap:8px}
  .overview-list .tag{font-size:9px;white-space:normal;max-width:83px;overflow-wrap:anywhere}
  .overview-stream .playback-title{flex-wrap:wrap}
}
@media(hover:hover){
  .overview-arrows button:hover,.overview-quiet:hover,.overview-event:hover,button.overview-metric:hover{background:var(--om-raised)}
  .overview-resume:hover{border-color:var(--om-accent)}
  .overview-resume:hover .overview-glow{opacity:.3}
}
`;
