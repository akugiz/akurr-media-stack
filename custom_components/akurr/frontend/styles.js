import {cinemaStyles} from "./cinema-styles.js?v=0.2.0-beta.1";
import {overviewStyles} from "./overview-styles.js?v=0.2.0-beta.1";
import {cardAppearanceStyles} from "./appearance.js?v=0.2.0-beta.1";

export const styles = `
.jellyfin-switcher{margin-bottom:14px}
.resume-shelf{margin-bottom:24px;min-width:0}
.resume-shelf .section-head{margin-top:0}
.resume-shelf .posters{display:grid;grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:clamp(104px,17%,148px);gap:14px;overflow-x:auto;padding:5px 0 10px;scrollbar-width:thin;scrollbar-color:var(--om-track) transparent;scroll-snap-type:x proximity}
.resume-shelf .media-tile{align-self:start;scroll-snap-align:start}
.resume-shelf .media-tile .track{height:3px;margin-top:5px}
.resume-shelf .media-tile small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tabs.jellyfin-categories,.tabs.manager-categories{max-width:100%;overflow-x:auto;flex-wrap:nowrap}
.jellyfin-categories .tab,.manager-categories .tab{flex-shrink:0}
.manager-categories .tab{min-height:36px}
.jellyfin-warning{display:flex;gap:12px;align-items:center;color:var(--om-muted);font-size:12px}
@container(max-width:420px){
  .navigation .short-label{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
}
:host{container-type:inline-size;display:block;min-width:0;color-scheme:dark;--om-font:Inter,ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-family:var(--om-font);font-size:14px;line-height:1.5;color:var(--om-text)}
${cardAppearanceStyles}
*{box-sizing:border-box}button,input,select{font:inherit}button{cursor:pointer}button,input,select,a{-webkit-tap-highlight-color:transparent}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--om-focus);outline-offset:3px}button:disabled{opacity:.45;cursor:default}button{color:inherit}a{color:inherit;text-decoration:none}.icon{width:20px;height:20px;flex-shrink:0;vertical-align:middle}ha-card{display:block;background:var(--om-card-background);border:1px solid var(--om-card-border);border-radius:var(--om-card-radius);overflow:clip;box-shadow:var(--om-card-shadow);color:var(--om-text)}.shell{display:grid;grid-template-columns:208px minmax(0,1fr);min-height:790px}.sidebar{background:var(--om-sidebar);border-right:1px solid var(--om-line);padding:30px 16px 20px;display:flex;flex-direction:column;gap:32px}.brand{display:flex;gap:11px;align-items:center;padding:0 12px}.brand-mark{background:var(--om-accent);color:var(--om-on-accent);border-radius:13px;width:42px;height:42px;display:grid;place-items:center;font-size:23px;font-weight:750;line-height:1}.brand-name{font-size:22px;font-weight:750;letter-spacing:-.8px;line-height:1.15}.eyebrow{font-size:10px;font-weight:650;letter-spacing:1.7px;color:var(--om-muted);text-transform:uppercase}.brand .eyebrow{font-size:9px;letter-spacing:2px;margin-top:3px}.nav-label{padding:0 14px;margin-bottom:12px}.navigation{display:flex;flex-direction:column;gap:6px}.nav-item{border:1px solid transparent;background:transparent;display:flex;align-items:center;text-align:left;gap:12px;width:100%;padding:12px 14px;border-radius:11px;color:var(--om-muted);position:relative;font-size:13px;font-weight:600}.nav-item:hover{background:var(--om-hover);color:var(--om-text)}.nav-item.active{color:var(--om-selected-text);background:var(--om-selected);border-color:var(--om-selected-border)}.nav-item .dot{margin-left:auto}.short-label{display:none}.side-bottom{margin-top:auto;padding:16px 12px 0}.side-status{padding:14px;border:1px solid var(--om-line);border-radius:12px;background:var(--om-toolbar)}.side-status strong{display:block;font-size:12px;margin:8px 0 2px}.side-status small{font-size:10px;color:var(--om-muted)}.version{font-size:10px;color:var(--om-muted);display:flex;justify-content:space-between;margin-top:18px}.main{min-width:0;padding:24px 28px 30px}.topbar{display:flex;justify-content:space-between;align-items:center;gap:16px;padding-bottom:24px;border-bottom:1px solid var(--om-line);margin-bottom:26px}.breadcrumb{font-size:12px;color:var(--om-muted);display:flex;align-items:center;gap:9px;white-space:nowrap}.breadcrumb strong{color:var(--om-text);font-weight:550}.global-search{display:flex;align-items:center;background:var(--om-input);border:1px solid var(--om-line);border-radius:10px;padding:8px 12px;gap:9px;width:310px;max-width:50%;color:var(--om-muted)}input{border:0;background:transparent;color:var(--om-text);min-width:0}input::placeholder{color:var(--om-placeholder)}.global-search input{width:100%;font-size:12px;outline:0}.global-search .icon{width:16px;height:16px}.page-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:24px}.page-head h1{font-size:27px;font-weight:650;letter-spacing:-.9px;line-height:1.2;margin:7px 0 7px}.page-head p{margin:0;color:var(--om-muted);font-size:12px}.head-actions{display:flex;align-items:center;gap:10px}.status-pill{display:inline-flex;align-items:center;gap:7px;border-radius:20px;padding:7px 10px;background:var(--om-success-bg);color:var(--om-success-text);font-size:10px;white-space:nowrap}.status-pill.warning{background:var(--om-warning-bg);color:var(--om-warning-text)}.dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--om-track);flex-shrink:0}.dot.online{background:var(--om-success);box-shadow:0 0 8px color-mix(in srgb,var(--om-success) 15%,transparent)}.dot.offline{background:var(--om-warning)}.icon-button{width:34px;height:34px;display:inline-grid;place-items:center;border:1px solid var(--om-line);border-radius:9px;background:var(--om-panel);flex-shrink:0}.icon-button:hover{background:var(--om-raised)}.icon-button .icon{width:16px;height:16px}.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:24px}.stat{background:var(--om-panel);border:1px solid var(--om-line);border-radius:13px;padding:15px 16px;min-width:0}.stat-label{color:var(--om-muted);font-size:11px;display:flex;align-items:center;gap:7px}.stat-label .icon{width:14px;height:14px;color:var(--om-highlight)}.stat-value{font-size:24px;letter-spacing:-.7px;font-weight:620;margin:8px 0 1px;white-space:nowrap}.stat-note{font-size:10px;color:var(--om-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.accent{color:var(--om-highlight)}.two-col{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:18px;margin-bottom:24px}.panel{background:var(--om-panel);border:1px solid var(--om-line);border-radius:15px;overflow:hidden;min-width:0}.panel-head{padding:18px 18px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px}.panel-head h2,.section-head h2{margin:0;font-size:14px;font-weight:620;letter-spacing:-.15px}.panel-head h2 small{font-weight:400;color:var(--om-muted);margin-left:7px;font-size:10px}.text-button{border:0;background:none;color:var(--om-muted);font-size:11px;display:flex;gap:5px;align-items:center;padding:0}.text-button:hover{color:var(--om-link)}.text-button .icon{width:13px;height:13px}.count-badge{background:var(--om-selected);color:var(--om-selected-text);padding:2px 6px;border-radius:5px;font-size:10px;margin-left:6px}.download-row{padding:15px 18px;border-top:1px solid var(--om-line);min-width:0}.download-progress{margin-top:11px;display:flex;align-items:center;gap:11px}.track{height:4px;background:var(--om-track);border-radius:10px;overflow:hidden;flex:1;min-width:0}.track span{display:block;height:100%;background:var(--om-accent);border-radius:10px}.download-progress small{font-size:10px;width:34px;text-align:right}.activity-row{display:flex;align-items:center;gap:11px;padding:11px 18px;border-top:1px solid var(--om-line)}.poster{position:relative;background:linear-gradient(145deg,var(--om-poster-top),var(--om-poster-bottom));display:grid;place-items:center;overflow:hidden;isolation:isolate;border-radius:9px;aspect-ratio:2/3}.poster>.icon{color:var(--om-poster-icon);position:absolute;z-index:-1;width:30%;height:30%}.poster img{width:100%;height:100%;object-fit:cover;display:block}.poster.mini{width:35px;height:49px;flex-shrink:0;border-radius:5px}.activity-title{flex:1;min-width:0}.activity-title strong{display:block;font-size:11px;font-weight:550;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.activity-title small{display:block;font-size:10px;color:var(--om-muted);margin-top:3px}.tag{display:inline-flex;align-items:center;gap:4px;font-size:9px;line-height:1.2;border:1px solid var(--om-line);background:var(--om-raised);border-radius:5px;padding:4px 6px;color:var(--om-muted);white-space:nowrap}.tag.good{color:var(--om-success-text);background:var(--om-success-bg);border-color:var(--om-success-border)}.tag.warn{color:var(--om-warning-text);background:var(--om-warning-bg);border-color:var(--om-warning-border)}.tag .icon{width:10px;height:10px}.section-head{display:flex;align-items:center;justify-content:space-between;margin:24px 0 14px;gap:12px}.section-head p{margin:3px 0 0;font-size:11px;color:var(--om-muted)}.posters{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:15px}.media-tile{background:transparent;border:0;text-align:left;padding:0;min-width:0;position:relative}.media-tile .poster{border:1px solid var(--om-line);transition:transform .18s ease,box-shadow .18s ease}.media-tile:hover .poster{transform:translateY(-3px);box-shadow:0 10px 24px color-mix(in srgb,var(--om-shadow) 33%,transparent)}.media-tile strong{display:block;font-size:11px;font-weight:550;line-height:1.45;margin:8px 0 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.media-tile small{font-size:10px;color:var(--om-muted)}.rating{position:absolute;top:8px;right:7px;font-size:9px;padding:3px 5px;background:color-mix(in srgb,var(--om-toolbar) 90%,transparent);border:1px solid var(--om-line);border-radius:5px;color:var(--om-rating);z-index:1}.poster-status{position:absolute;bottom:7px;left:6px;max-width:calc(100% - 12px);z-index:1;white-space:normal}.empty{display:flex;align-items:center;justify-content:center;text-align:center;flex-direction:column;gap:6px;min-height:175px;padding:30px 20px;color:var(--om-muted)}.empty>.icon{width:29px;height:29px;margin-bottom:5px;color:var(--om-poster-icon)}.empty strong{font-size:13px;font-weight:500;color:var(--om-text)}.empty span{font-size:11px;max-width:330px}.service-warning{border:1px solid var(--om-warning-border);background:var(--om-warning-bg);border-radius:10px;padding:11px 14px;font-size:12px;color:var(--om-warning-text);margin-bottom:16px}.service-warning small{display:block}.toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:20px}.tabs{display:flex;gap:5px;background:var(--om-toolbar);padding:4px;border:1px solid var(--om-line);border-radius:11px;flex-wrap:wrap}.tab{border:0;background:transparent;border-radius:7px;padding:7px 12px;color:var(--om-muted);font-size:11px;white-space:nowrap}.tab.active{background:var(--om-selected);color:var(--om-selected-text)}.tab .num{margin-left:5px;opacity:.65;font-size:10px}.filter-input{display:flex;align-items:center;gap:7px;border:1px solid var(--om-line);border-radius:9px;background:var(--om-input);padding:9px 11px;color:var(--om-muted);min-width:0;max-width:260px}.filter-input input{width:100%;font-size:11px;outline:0}.filter-input .icon{width:15px;height:15px}.subhead{font-size:12px;font-weight:600;margin:22px 0 10px;color:var(--om-muted)}.library-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(124px,1fr));gap:20px 16px}.library-grid .media-tile .poster-status{font-size:8px}.search-hero{margin:0 0 22px;display:flex;align-items:center;gap:10px;padding:14px 16px;border:1px solid var(--om-selected-border);border-radius:13px;background:color-mix(in srgb,var(--om-selected) 55%,var(--om-input))}.search-hero>.icon{color:var(--om-highlight)}.search-hero input{flex:1;outline:0;min-width:0}.button{border:1px solid var(--om-line);background:var(--om-raised);color:var(--om-text);border-radius:9px;padding:9px 14px;font-size:12px;font-weight:550;display:inline-flex;justify-content:center;align-items:center;gap:7px;white-space:nowrap}.button:hover{filter:brightness(1.12)}.button.primary{color:var(--om-on-accent);background:var(--om-accent);border-color:transparent}.button .icon{width:15px;height:15px}.discover-label{display:flex;align-items:center;gap:7px;color:var(--om-muted);font-size:10px}.release-row{display:flex;align-items:center;gap:13px;padding:16px 18px;border-top:1px solid var(--om-line)}.release-row:first-child{border-top:0}.release-row>.poster{width:44px;height:63px;flex-shrink:0;border-radius:6px}.release-content{flex:1;min-width:0}.release-title{font-size:12px;font-weight:550;line-height:1.55;display:block;overflow-wrap:anywhere}.release-title:hover{color:var(--om-link)}.release-details{display:flex;gap:12px;flex-wrap:wrap;color:var(--om-muted);font-size:10px;margin-top:6px}.release-details .seeders{color:var(--om-success-text)}.release-action{flex-shrink:0}.release-action .button{font-size:10px;padding:8px 11px}.toggle{display:inline-flex;align-items:center;gap:7px;font-size:11px;color:var(--om-muted);cursor:pointer}input[type=checkbox]{accent-color:var(--om-accent);width:15px;height:15px;margin:0}.category-filter{font-size:11px;color:var(--om-muted);margin-bottom:15px}.category-filter summary{cursor:pointer;display:list-item;padding:6px 0}.category-options{display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;padding:14px;background:var(--om-panel);border:1px solid var(--om-line);border-radius:10px}.category-group>strong{display:block;font-size:11px;margin-bottom:8px;color:var(--om-text)}.category-group>div{display:flex;gap:12px;flex-wrap:wrap}.pagination{display:flex;align-items:center;justify-content:center;gap:16px;margin-top:22px;font-size:12px;color:var(--om-muted)}.service-strip{display:flex;flex-wrap:wrap;gap:10px;margin:24px 0 0;padding-top:16px;border-top:1px solid var(--om-line)}.service-strip span{display:inline-flex;gap:6px;align-items:center;font-size:10px;color:var(--om-muted)}.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:10001;padding:12px 18px;max-width:min(500px,90vw);border:1px solid var(--om-success-border);border-radius:12px;background:var(--om-success-bg);color:var(--om-success-text);box-shadow:0 12px 50px color-mix(in srgb,var(--om-shadow) 53%,transparent);font-size:12px}.toast.error{background:var(--om-danger-bg);border-color:var(--om-danger-border);color:var(--om-danger-text)}dialog{border:1px solid var(--om-line);border-radius:19px;color:var(--om-text);background:var(--om-dialog);padding:0;width:min(760px,calc(100vw - 32px));max-height:calc(100dvh - 60px);box-shadow:0 30px 100px color-mix(in srgb,var(--om-shadow) 73%,transparent);font-family:var(--om-font);font-size:14px}dialog::backdrop{background:color-mix(in srgb,var(--om-backdrop) 73%,transparent);backdrop-filter:blur(5px)}.dialog-head{display:flex;align-items:center;justify-content:space-between;gap:15px;padding:20px 22px;border-bottom:1px solid var(--om-line);position:sticky;top:0;background:var(--om-dialog);z-index:2}.dialog-head h2{margin:0;font-size:17px;font-weight:600;letter-spacing:-.3px}.dialog-body{padding:22px}.media-detail{display:grid;grid-template-columns:140px minmax(0,1fr);gap:22px}.media-detail>.poster{align-self:start}.detail-copy h3{margin:0 0 8px;font-size:22px;line-height:1.25;letter-spacing:-.6px}.detail-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--om-muted)}.detail-copy p{color:var(--om-muted);font-size:12px;line-height:1.8;margin:14px 0 0}.request-form{border-top:1px solid var(--om-line);margin-top:22px;padding-top:18px}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:16px 0}.field{display:flex;flex-direction:column;gap:7px;font-size:11px;color:var(--om-muted)}select{width:100%;max-width:100%;min-width:0;border:1px solid var(--om-line);background:var(--om-input);color:var(--om-text);border-radius:8px;padding:10px;font-size:12px}.season-list{display:flex;flex-wrap:wrap;gap:9px;margin:15px 0}.season-choice{display:flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid var(--om-line);border-radius:7px;font-size:11px;color:var(--om-muted)}.form-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:18px}.form-footer>small{font-size:10px;color:var(--om-muted)}.inline-error{font-size:12px;color:var(--om-danger-text);padding:11px;background:var(--om-danger-bg);border:1px solid var(--om-danger-border);border-radius:8px;margin:14px 0}.episode-row{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid var(--om-line)}.episode-row .episode-copy{flex:1;min-width:0}.episode-row strong{display:block;font-size:12px}.episode-row small{color:var(--om-muted);font-size:10px}.episode-row .button{font-size:10px;padding:7px 10px}.release-search-row{padding:15px 0;border-bottom:1px solid var(--om-line)}.release-search-row .release-title{font-size:11px}.release-search-bottom{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:8px}.rejections{font-size:10px;color:var(--om-warning-text);margin:7px 0}.back-button{border:0;background:none;color:var(--om-muted);font-size:11px;padding:0;margin-bottom:15px}.request-row{display:flex;align-items:center;gap:12px;padding:14px 18px;border-top:1px solid var(--om-line)}.request-row strong{font-size:12px;flex:1}.request-row small{font-size:10px;color:var(--om-muted)}.setup{min-height:400px;display:flex;align-items:center;justify-content:center;padding:30px;text-align:center}.setup-inner{max-width:380px}.setup-inner>.icon{width:40px;height:40px;color:var(--om-highlight)}.setup h2{font-size:22px;letter-spacing:-.5px}.setup p{font-size:13px;color:var(--om-muted)}.spin{animation:om-spin 1.1s linear infinite}@keyframes om-spin{to{transform:rotate(360deg)}}.compact .download-row{padding-top:10px;padding-bottom:10px}.compact .release-row{padding-top:10px;padding-bottom:10px}
@container(min-width:1500px){.main{padding:30px 38px}.shell{grid-template-columns:220px minmax(0,1fr)}.stat{padding:20px}.stat-value{font-size:29px}.page-head h1{font-size:32px}.two-col{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)}.posters{grid-template-columns:repeat(8,minmax(0,1fr))}}
@container(max-width:1100px){.shell{grid-template-columns:172px minmax(0,1fr)}.sidebar{padding:24px 10px 16px}.nav-item{padding:11px 10px;font-size:12px}.brand{padding:0 8px;gap:8px}.brand-name{font-size:20px}.brand-mark{width:35px;height:35px}.brand .eyebrow{font-size:8px;letter-spacing:1px}.main{padding:22px 20px}.stats{gap:9px}.stat{padding:13px}.stat-value{font-size:21px}.two-col{grid-template-columns:minmax(0,1fr)}.posters{grid-template-columns:repeat(5,minmax(0,1fr))}.posters>.media-tile:nth-child(n+6){display:none}.side-bottom{padding:10px 4px 0}.page-head h1{font-size:25px}}
@container(max-width:760px){ha-card{border-radius:var(--om-mobile-radius)}.shell{display:flex;flex-direction:column;min-height:660px}.sidebar{display:contents}.brand,.nav-wrap>.nav-label,.side-bottom{display:none}.nav-wrap{order:2;position:sticky;bottom:0;z-index:5;background:color-mix(in srgb,var(--om-sidebar) 97%,transparent);backdrop-filter:blur(12px);border-top:1px solid var(--om-line);padding-bottom:env(safe-area-inset-bottom,0px)}.navigation{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:0;padding:7px 3px}.nav-item{display:flex;flex-direction:column;gap:4px;padding:8px 1px;border-radius:9px;font-size:9px;letter-spacing:-.2px;border:0;justify-content:center;min-width:0;text-align:center}.nav-item.active{background:var(--om-selected)}.nav-item .icon{width:19px;height:19px}.full-label,.nav-item .dot{display:none}.short-label{display:block}.main{order:1;padding:18px 16px 22px}.topbar{padding-bottom:15px;margin-bottom:21px}.breadcrumb{font-size:10px}.global-search{max-width:52%;padding:7px 9px;width:190px}.global-search input{font-size:10px}.page-head{margin-bottom:20px;align-items:flex-start}.page-head h1{font-size:24px;letter-spacing:-.7px}.page-head p{font-size:11px;max-width:240px}.eyebrow{font-size:8px;letter-spacing:1.5px}.head-actions{gap:6px;padding-top:7px}.status-pill{font-size:0;padding:9px;background:none;border:1px solid var(--om-line)}.status-pill .dot{width:7px;height:7px}.head-actions .icon-button{width:29px;height:29px}.stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:19px}.stat{padding:13px 14px;border-radius:12px}.stat-value{font-size:24px;margin-top:6px}.stat-label{font-size:10px}.stat-note{font-size:9px}.two-col{gap:16px;margin-bottom:19px}.panel-head{padding:16px 15px 12px}.panel-head h2{font-size:13px}.download-row{padding:14px 15px}.activity-row{padding:11px 15px}.posters{display:flex;gap:13px;overflow-x:auto;padding:1px 0 12px;scrollbar-width:thin;scrollbar-color:var(--om-track) transparent;scroll-snap-type:x proximity}.posters>.media-tile{flex:0 0 112px;scroll-snap-align:start}.posters>.media-tile:nth-child(n){display:block}.section-head{margin-top:20px}.section-head h2{font-size:13px}.section-head p{font-size:10px}.media-tile strong{font-size:10px}.media-tile small{font-size:9px}.service-strip{gap:9px;font-size:9px}.service-strip span{font-size:9px}.toolbar{gap:11px}.tabs{padding:3px;gap:1px;border-radius:10px;max-width:100%}.tab{font-size:10px;padding:7px 9px}.filter-input{max-width:none;width:100%}.toolbar>.tabs{overflow-x:auto;flex-wrap:nowrap;width:100%;scrollbar-width:none}.toolbar>.tabs .tab{flex:1}.library-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:17px 11px}.search-hero{padding:11px;gap:9px}.search-hero input{font-size:12px}.search-hero>.icon{width:17px;height:17px}.search-hero .button{font-size:10px;padding:8px 10px}.release-row{gap:10px;padding:13px 12px;align-items:flex-start;flex-wrap:wrap}.release-row>.poster{width:39px;height:56px}.release-content{width:calc(100% - 55px)}.release-title{font-size:11px}.release-details{gap:6px 10px;font-size:9px}.release-action{margin-left:49px;margin-top:-3px}.release-action .button{padding:6px 10px;font-size:9px}.toast{bottom:95px;font-size:11px}.form-grid{grid-template-columns:1fr}.media-detail{grid-template-columns:90px minmax(0,1fr);gap:15px}.detail-copy h3{font-size:18px}.detail-copy p{font-size:11px;line-height:1.7}.dialog-head{padding:17px}.dialog-body{padding:17px}.dialog-head h2{font-size:15px}.form-footer{align-items:flex-end}.form-footer>small{max-width:150px}.request-row{flex-wrap:wrap;padding:13px}.request-row strong{font-size:11px}dialog{max-height:calc(100dvh - 30px);width:calc(100vw - 20px);border-radius:15px}.status-pill.warning{font-size:0}.toggle{font-size:10px}.empty{min-height:150px}.category-options{gap:18px}.release-search-bottom{flex-wrap:wrap}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
.movie-files{border-top:1px solid var(--om-line);margin-top:18px;padding-top:12px}
.movie-files>p,.file-confirm p{font-size:12px;color:var(--om-muted);margin:7px 0}
.movie-file{background:var(--om-panel);border:1px solid var(--om-line);border-radius:11px;padding:13px;margin:10px 0}
.movie-file-name,.movie-file-path code,.file-confirm strong{overflow-wrap:anywhere;word-break:break-word}
.movie-file-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:9px 14px;margin:12px 0 0}
.movie-file-info div{min-width:0}.movie-file-info dt,.movie-file-path span{font-size:10px;color:var(--om-muted)}
.movie-file-info dd{font-size:12px;margin:2px 0 0;overflow-wrap:anywhere}
.discover-title-summary .detail-copy{min-width:0;overflow-wrap:anywhere}
dialog.library-dialog{
  max-height:calc(100dvh - 32px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));
  overscroll-behavior:contain;scroll-padding-block:72px 18px
}
.library-dialog .dialog-head{padding-block:10px}
.library-dialog .dialog-head .icon-button{width:44px;height:44px}
.library-dialog .dialog-body{padding-bottom:max(18px,env(safe-area-inset-bottom,0px))}
.library-info{container:library-info / inline-size;overflow-wrap:anywhere}
.library-summary{grid-template-columns:116px minmax(0,1fr);grid-template-rows:auto 1fr;gap:12px 20px}
.library-summary>.poster{grid-row:1/3;width:100%}
.library-summary .detail-copy{min-width:0}
.library-summary .detail-copy p{margin:6px 0 0;line-height:1.45}
.library-overview{margin:0;color:var(--om-muted);font-size:13px;line-height:1.55}
.title-profile{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 20px;margin:10px 0 0;line-height:1.45}
.title-profile>div{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;min-width:0;max-width:100%}
.title-profile dt{font-size:11px;color:var(--om-muted)}
.title-profile dd{margin:0;min-width:0;font-size:12px;font-weight:600;overflow-wrap:anywhere}
.library-info>.field{margin-top:16px;min-width:0}
.library-info>.field select{min-width:0;width:100%;min-height:44px;text-overflow:ellipsis}
.library-actions{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:10px;margin-top:16px}
.library-info .button{min-width:0;max-width:100%;min-height:44px;white-space:normal;line-height:1.35;padding:9px 10px}
.library-info>.discover-label,.title-save-note{display:flex;align-items:center;gap:8px;color:var(--om-muted);font-size:12px;margin:12px 0 0}
.title-save-note .icon{width:16px;height:16px;color:var(--om-success-text)}
.movie-files .section-head{margin:0 0 10px;gap:8px;flex-wrap:wrap}
.movie-files .section-head .button{font-size:11px;gap:5px}
.episode-file-picker{display:grid;grid-template-columns:minmax(122px,1fr) minmax(0,2.4fr);gap:10px}
.episode-file-picker .field{min-width:0}
.episode-file-picker select{min-height:44px;text-overflow:ellipsis}
.movie-files .movie-file{margin-bottom:0;padding:14px}
.movie-files .movie-file-info{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.movie-files .movie-file-info:first-child{margin-top:0}
.movie-files .movie-file-info dt,.movie-files .movie-file-path span{font-size:11px}
.movie-files .movie-file-info dd{font-size:13px}
.movie-files .movie-file-name{display:block;font-size:13px}
.file-more{margin-top:12px;border-top:1px solid var(--om-line);font-size:12px}
.file-more:not([open]){margin-bottom:-10px}
.file-more summary{display:flex;align-items:center;justify-content:space-between;min-height:44px;cursor:pointer;font-weight:550;outline-offset:0}
.file-more summary::-webkit-details-marker{display:none}
.file-more summary .icon{width:16px;height:16px;color:var(--om-muted)}
.file-more[open] summary .icon{transform:rotate(180deg)}
.file-more .movie-file-path{grid-template-columns:minmax(0,1fr)}
.file-more summary+.movie-file-path{margin-top:0}
@container(max-width:760px){
  .library-dialog .dialog-head{padding:7px 14px}
  .library-dialog .dialog-body{padding:14px 14px max(16px,env(safe-area-inset-bottom,0px))}
}
@container library-info (max-width:480px){
  .library-summary{grid-template-columns:clamp(66px,24cqi,86px) minmax(0,1fr);grid-template-rows:auto;gap:12px 14px;align-items:center}
  .library-summary>.poster{grid-row:auto}
  .library-summary h3{font-size:19px}
  .library-overview{grid-column:1/-1}
  .library-actions{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .library-actions .primary:first-child{grid-column:1/-1}
  .library-info .button{padding-inline:6px;gap:5px}
  .movie-files .movie-file-info{grid-template-columns:repeat(2,minmax(0,1fr))}
  .movie-files .movie-file{padding:12px}
  .episode-file-picker{grid-template-columns:minmax(0,1fr)}
  .file-more .file-actions>.button{flex:1}
}
@container library-info (max-width:275px){
  .movie-files .section-head .button{width:100%}
  .library-actions .button{font-size:11px}
}
dialog.title-edit-dialog{width:min(610px,calc(100vw - 20px))}
.title-editor{min-width:0;overflow-wrap:anywhere}
.title-editor h3{margin:0;font-size:19px;line-height:1.35}
.title-editor .discover-label{line-height:1.6;margin:7px 0}
.title-editor .form-grid{grid-template-columns:repeat(auto-fit,minmax(min(215px,100%),1fr))}
.title-editor .field,.title-editor select{min-width:0;max-width:100%}
.title-editor select{width:100%;min-height:44px;text-overflow:ellipsis}
.title-paths{border:1px solid var(--om-line);background:var(--om-raised);border-radius:10px;padding:13px 15px}
.title-paths .movie-file-path{margin:0;grid-template-columns:minmax(0,1fr)}
.title-paths .movie-file-path+.movie-file-path{margin-top:12px}
.title-paths .movie-file-path+.movie-file-path span{color:var(--om-highlight)}
.title-file-choice{margin-top:16px}
.title-editor .form-footer{flex-wrap:wrap}
.title-editor .button{min-height:44px;white-space:normal;max-width:100%}
.title-editor .button.primary{margin-inline-start:auto}
.button.discover-trailer{margin-top:14px;min-height:44px;max-width:100%;padding:8px 12px;white-space:normal;line-height:1.35}
.discover-trailer .icon{color:var(--om-highlight)}
.discover-trailer>span{color:var(--om-muted);font-size:11px}
.discover-trailer:hover,.discover-trailer:focus-visible{border-color:var(--om-accent)}
@media(max-width:420px){.button.discover-trailer{width:100%;padding-inline:6px;gap:5px}}
.discover-facts{margin-top:16px;padding-top:12px;border-top:1px solid var(--om-line)}
.discover-ratings{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(126px,100%),1fr));gap:8px;list-style:none;padding:0;margin:15px 0 0}
.discover-ratings li{min-width:0}
.discover-rating-link{display:flex;flex-direction:column;justify-content:space-between;gap:4px;height:100%;min-height:44px;border:1px solid var(--om-line);background:var(--om-panel);border-radius:8px;padding:8px 10px;color:var(--om-text);text-decoration:none}
.discover-rating-link:hover{background:var(--om-raised);border-color:var(--om-accent)}
.discover-rating-provider,.discover-rating-score{display:flex;align-items:center;gap:6px}
.discover-rating-provider{font-size:10px;line-height:1.35;color:var(--om-muted);overflow-wrap:anywhere}
.discover-rating-icon{flex:none;width:16px;height:16px;fill:currentColor}
.discover-rating-icon--tmdb{color:#01b4e4}
.discover-rating-icon--imdb{color:#e6b91b}
.discover-rating-icon--rotten-tomatoes{color:#fa584d}
.discover-rating-icon--metacritic{color:#e6b91b}
.discover-rating-icon--trakt{color:#ed555c}
.discover-rating-score{justify-content:space-between}
.discover-rating-score strong{font-size:15px;font-weight:650}
.discover-rating-score>span{font-size:12px;color:var(--om-muted)}
.discover-rating-status{margin:8px 0 0;font-size:11px;color:var(--om-muted)}
.seerr-tabs.personal-tabs .tabs{max-width:100%;flex-wrap:wrap}
.my-requests .request-filters{grid-template-columns:repeat(2,minmax(0,1fr));max-width:430px}
.my-request-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));align-items:start;gap:14px}
.my-request{min-width:0;background:var(--om-panel);border:1px solid var(--om-line);border-radius:15px;overflow-wrap:anywhere;padding:16px;container:journey / inline-size}
.my-request .request-summary{width:100%;grid-template-columns:64px minmax(0,1fr);gap:14px}
.my-request .request-copy strong{font-size:18px;letter-spacing:-.4px}
.my-request .request-meta{font-size:13px}
.journey-meta,.journey-label{display:flex;align-items:center;justify-content:space-between;gap:5px 10px;flex-wrap:wrap}
.journey-meta,.journey-step small,.journey-note{color:var(--om-muted);font-size:12px;line-height:1.45}
.my-request>.journey-meta{margin-top:12px}
.journey-meta>span{display:flex;align-items:center;gap:6px;min-width:0}
.journey-meta .icon{width:15px;height:15px;flex:none;color:var(--om-highlight)}
.journey{list-style:none;padding:16px 0;margin:13px 0 0;border-top:1px solid var(--om-line)}
.journey-step{display:grid;grid-template-columns:24px minmax(0,1fr);position:relative;gap:11px;color:var(--om-muted)}
.journey-step:not(:last-child){padding-bottom:14px}
.journey-step:not(:last-child):before{content:"";position:absolute;left:11px;top:24px;bottom:0;width:2px;background:var(--om-track)}
.journey-step.done:not(:last-child):before{background:color-mix(in srgb,var(--om-success) 48%,var(--om-panel))}
.journey-icon{display:grid;place-items:center;background:var(--om-raised);width:24px;height:24px;border-radius:50%}
.journey-icon .icon{width:14px;height:14px;stroke-width:2.2}
.journey-label{min-height:24px;font-weight:550;font-size:14px;line-height:1.4}
.journey-step.done{color:var(--om-text)}
.journey-step.done .journey-icon{background:var(--om-success-bg);color:var(--om-success-text)}
.journey-step.done .icon{stroke-width:2.8}
.journey-step.done:last-child{color:var(--om-success-text)}
.journey-step.current{color:var(--om-highlight)}
.journey-step.current .journey-icon{background:var(--om-selected)}
.journey-step.current .journey-label{font-weight:650}
.journey-step.issue{color:var(--om-danger-text)}
.journey-step.issue .journey-icon{background:var(--om-danger-bg)}
.journey-step .track{height:6px;margin:9px 0 7px}
.journey-buttons{display:grid;gap:9px}
.journey-buttons .button{width:100%;max-width:100%;white-space:normal;line-height:1.35;font-size:14px}
.journey-buttons .journey-play:disabled{color:var(--om-muted);opacity:1}
.journey-buttons .request-actions{display:flex;flex-wrap:wrap;gap:8px}
.journey-buttons .request-actions .button{flex:1 1 124px;padding:8px 6px;font-size:13px}
@container (min-width:640px) {
  .my-request:only-child{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:24px;padding:22px}
  .my-request:only-child>.journey{grid-column:2;grid-row:1/4;align-self:center;border:none;border-left:1px solid var(--om-line);margin:0;padding:0 0 0 24px}
  .my-request:only-child>.journey-buttons{margin-top:16px;align-self:end}
}
@container journey (max-width:265px) {
  .my-request .request-summary{grid-template-columns:54px minmax(0,1fr);gap:11px}
  .my-request .request-copy strong{font-size:17px}
  .journey-step{gap:8px}
}
@container (max-width:490px) {
  .seerr-tabs.personal-tabs .tab{padding-inline:8px}
  .my-request{padding:13px}
  .my-request>.journey-meta{margin-top:9px}
  .journey{margin-top:10px;padding-block:12px}
  .journey-step:not(:last-child){padding-bottom:11px}
}
.seerr-tabs{margin-bottom:14px;gap:8px}
.seerr-tabs .tab{font-size:12px;min-height:44px;padding:8px 14px}
.request-history{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;container-type:inline-size;scroll-margin-top:16px}
.request-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-width:560px;margin-bottom:4px}
.request-filters select,.request-history .button{min-height:44px}
.request-card{position:relative;isolation:isolate;overflow:hidden;background:var(--om-panel);border:1px solid var(--om-line);border-radius:14px;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto;align-items:center;gap:16px;padding:14px}
.request-backdrop{pointer-events:none;position:absolute;inset:0;z-index:-1;width:100%;height:100%;object-fit:cover;opacity:.22;mask-image:linear-gradient(100deg,transparent 15%,#000)}
.request-summary{display:grid;grid-template-columns:64px minmax(0,1fr);gap:14px;align-items:center;min-width:0;text-align:left;background:none;border:0;padding:0;color:var(--om-text);border-radius:7px}
button.request-summary:hover strong{color:var(--om-highlight)}
.request-summary .poster{width:100%;border-radius:6px}
.request-copy,.request-info{display:grid;gap:5px;min-width:0;overflow-wrap:anywhere;line-height:1.45}
.request-copy strong{font-size:16px;line-height:1.3;font-weight:650}
.request-meta,.request-info{color:var(--om-muted);font-size:12px}
.request-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px 8px}
.request-numbers{font-size:12px;font-weight:600;color:var(--om-highlight)}
.request-info b,.request-info time{font-weight:500;color:var(--om-text)}
.request-actions{display:grid;gap:8px;min-width:0}
.request-actions .discover-trailer{margin-top:0}
.button.request-more{background:var(--om-selected);border-color:var(--om-selected-border);color:var(--om-selected-text)}
.button.request-more:hover{border-color:var(--om-accent)}
.request-history .pagination{margin-top:4px;gap:8px;flex-wrap:wrap}
.request-history .pagination .button{padding-inline:10px}
@container(max-width:630px){
  .request-card{grid-template-columns:minmax(0,1fr) auto;gap:10px;padding:12px}
  .request-card .request-summary{grid-column:1/-1;grid-template-columns:54px minmax(0,1fr);gap:12px}
  .request-info{font-size:11px;gap:2px}
  .request-info:last-child{grid-column:1/-1}
  .request-copy strong{font-size:15px}
  .request-filters select{padding-inline:6px;font-size:11px}
}
@container(max-width:400px){
  .request-card{grid-template-columns:minmax(0,1fr)}
  .request-info{display:flex;flex-wrap:wrap;gap:3px 14px}
  .request-more{width:100%}
  .request-filters{gap:5px;grid-template-columns:1fr 1.15fr 1fr}
}
@container(max-width:305px){
  .request-filters{grid-template-columns:repeat(2,minmax(0,1fr))}
  .request-filters select:nth-child(3){grid-column:1/-1}
  .seerr-tabs .tab{padding-inline:9px}
}
.seerr-request .field,.seerr-request select{min-width:0;max-width:100%}
.seerr-request select{width:100%;text-overflow:ellipsis}
.request-seasons{margin:0;padding:0;min-width:0;border:0}
.request-seasons legend{padding:0;font-size:12px;color:var(--om-muted)}
.request-seasons .season-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(103px,100%),1fr));gap:8px;margin:9px 0 0}
.request-seasons .season-choice{justify-content:center;min-height:44px;font-size:12px;cursor:pointer;background:var(--om-panel)}
.request-seasons .season-choice:has(:checked){background:var(--om-selected);border-color:var(--om-selected-border);color:var(--om-selected-text)}
.seerr-request .form-footer small{font-size:12px}
.seerr-request .button{min-height:44px}
@container(max-width:480px){
  .seerr-request .form-footer{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
  .seerr-request .form-footer small{max-width:none;text-align:center}
  .seerr-request .form-footer .button{width:100%}
}
.discover-cast{margin-top:16px}
.discover-cast h4,.jellyfin-files h4{margin:0 0 8px;font-size:13px;font-weight:650}
.jellyfin-files{margin-top:16px}
.jellyfin-files .movie-file:last-child{margin-bottom:0}
.jellyfin-series-detail>.media-detail{grid-template-columns:108px minmax(0,1fr)}
.jellyfin-series-detail>.jellyfin-series-tabs{display:none}
.jellyfin-series-synopsis{margin:12px 0 0;color:var(--om-muted);font-size:12px;line-height:1.75;overflow-wrap:anywhere}
.jellyfin-episode-files{margin-top:5px;color:var(--om-muted);font-size:11px}
.jellyfin-episode-files summary{cursor:pointer;padding:4px 0}
.jellyfin-episode-files[open]{margin-bottom:6px}
@container(max-width:600px){
  .jellyfin-series-detail>.media-detail{grid-template-columns:64px minmax(0,1fr);gap:12px}
  .jellyfin-series-detail>.jellyfin-series-tabs{display:flex;width:fit-content;margin-top:12px}
  .jellyfin-series-tabs .tab{min-height:44px;padding-inline:16px}
  .jellyfin-series-detail[data-panel="episodes"]>.jellyfin-series-info,
  .jellyfin-series-detail[data-panel="info"]>.jellyfin-series-episodes{display:none}
}
.discover-cast ul{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;list-style:none;padding:0;margin:0}
.discover-cast li{display:flex;align-items:center;gap:8px;min-width:0;padding:7px;border:1px solid var(--om-line);border-radius:8px;background:var(--om-panel)}
.discover-cast img{flex:none;width:44px;height:60px;object-fit:cover;border-radius:4px}
.discover-cast li>div{min-width:0;overflow-wrap:anywhere}
.discover-cast strong,.discover-cast span{display:block;font-size:11px;line-height:1.35}
.discover-cast span{margin-top:2px;font-size:10px;color:var(--om-muted)}
@media(max-width:600px){.discover-cast ul{grid-template-columns:repeat(2,minmax(0,1fr))}}
.movie-file-path{display:grid;gap:4px;margin-top:12px}.movie-file-path code{font-size:11px;color:var(--om-text)}
.file-confirm{border:1px solid var(--om-danger-border);background:var(--om-danger-bg);border-radius:8px;padding:11px;margin-top:12px}
.file-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:11px}
.button.danger{background:var(--om-danger);border-color:transparent;color:var(--om-on-danger)}
.button.danger-outline{background:transparent;color:var(--om-danger-text);border-color:var(--om-danger-border)}
.downloads{container:downloads / inline-size;font-variant-numeric:tabular-nums}
.downloads .stats{gap:1px;background:var(--om-line);border:1px solid var(--om-line);border-radius:13px;overflow:hidden;margin-bottom:16px}
.downloads .stat{border:0;border-radius:0;padding:14px 18px}
.downloads .stat-value{font-size:clamp(18px,2.4cqi,26px);margin-top:4px;line-height:1.35;white-space:normal;overflow-wrap:anywhere}
.transfer-toolbar,.transfer-search,.torrent-selection-toolbar,.torrent-selection-actions,.transfer-totals{display:flex;align-items:center;gap:9px}
.transfer-toolbar{justify-content:space-between;margin-bottom:12px}
.transfer-tabs{min-width:0;max-width:100%;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}
.transfer-tabs .tab{display:flex;align-items:center;justify-content:center;flex:1;min-height:44px;padding:5px 10px;gap:6px;outline-offset:-2px}
.transfer-tabs .num{margin:0;font-variant-numeric:tabular-nums}
.transfer-search{min-width:0}
.transfer-search .filter-input{min-width:0;flex:1;max-width:none;min-height:44px}
.transfer-search .filter-input:focus-within{border-color:var(--om-focus)}
.transfer-search .filter-input input{font-size:12px}
.torrent-select,.torrent-selection-toolbar .button,.transfer-details .button{min-height:44px}
.torrent-select[aria-pressed="true"]{color:var(--om-selected-text);background:var(--om-selected);border-color:var(--om-selected-border)}
.torrent-selection-toolbar{flex-wrap:wrap;margin:0 0 12px}
.torrent-selection-actions{margin-inline-start:auto}
.torrent-selection-count{flex:1;min-width:90px;color:var(--om-muted);font-size:12px}
.transfer-totals{margin-top:14px;color:var(--om-muted);font-size:11px;flex-wrap:wrap;justify-content:center}
.transfer-row{container:transfer / inline-size;position:relative;min-width:0;--transfer-tone:var(--om-accent);font-variant-numeric:tabular-nums}
.transfer-row+.transfer-row,.panel-head+.transfer-row{border-top:1px solid var(--om-line)}
.transfer-row[data-group="seeding"]{--transfer-tone:var(--om-success-text)}
.transfer-row[data-group="paused"]{--transfer-tone:var(--om-muted)}
.transfer-row[data-group="errors"]{--transfer-tone:var(--om-danger-text)}
.transfer{--cover-width:clamp(48px,16cqi,58px)}
.transfer-head{
  display:grid;cursor:pointer;align-items:center;gap:4px 10px;padding:13px 12px;list-style:none;outline-offset:-3px;
  grid-template-columns:var(--cover-width) minmax(0,1fr) 44px;
  grid-template-areas:"cover heading control" "cover live arrow" "cover progress progress"
}
.transfer-head::-webkit-details-marker{display:none}
@container transfer (width < 600px){.transfer-head:not(.has-control) .transfer-heading{grid-column:2/-1}}
.transfer-cover{grid-area:cover;width:100%;border-radius:7px;box-shadow:0 2px 6px color-mix(in srgb,var(--om-shadow) 28%,transparent)}
.transfer-cover>.icon{color:var(--om-muted);width:42%;height:42%}
.transfer-heading{grid-area:heading;min-width:0;min-height:44px;display:grid;align-content:center;gap:4px;overflow-wrap:anywhere}
.transfer-heading strong{font-size:14px;letter-spacing:-.24px;line-height:1.32;font-weight:650;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.transfer-spec,.transfer-live,.transfer-progress{font-size:11px;color:var(--om-muted);line-height:1.4}
.transfer-live{grid-area:live;grid-column-end:-1;padding-inline-end:35px;display:flex;flex-wrap:wrap;align-items:center;gap:3px 10px}
.transfer-state{display:inline-flex;align-items:center;gap:6px;color:var(--om-text);font-weight:550}
.transfer-state:before{content:"";width:6px;height:6px;border-radius:50%;background:var(--transfer-tone);flex:none}
.transfer-rate{white-space:nowrap}
.transfer-rate.secondary-rate{display:none}
.transfer-progress{grid-area:progress;display:flex;align-items:center;gap:9px;color:var(--om-text);font-weight:550}
.transfer-progress .track span{background:var(--transfer-tone)}
.transfer-row[data-group="seeding"] .track span{opacity:.6}
.transfer-time{color:var(--om-muted);font-weight:400}
.transfer-chevron{grid-area:arrow;justify-self:center;width:16px;height:16px;color:var(--om-muted)}
.transfer[open] .transfer-chevron{transform:rotate(180deg)}
.transfer-toggle,.torrent-check{position:absolute;inset-block-start:13px;inset-inline-end:12px;width:44px;height:44px}
.transfer-toggle{border:0;border-radius:50%;background:var(--om-raised)}
.transfer-toggle .icon{width:18px;height:18px}
.transfer-row[data-group="paused"] .transfer-toggle{color:var(--om-on-accent);background:var(--om-accent)}
.transfer-details{padding:0 12px 14px;font-size:12px;overflow-wrap:anywhere}
.transfer-details strong{display:block;border-top:1px solid var(--om-line);padding-top:12px;font-weight:550}
.transfer-details dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0 0}
.transfer-details dt{color:var(--om-muted);font-size:11px}
.transfer-details dd{margin:2px 0 0}
.transfer-details .torrent-delete{display:flex;margin:14px 0 0 auto}
@media(hover:hover){
  .transfer-head:hover{background:var(--om-hover)}
  .transfer-toggle:hover{color:var(--om-selected-text);background:var(--om-selected)}
}
@container transfer (min-width:600px){
  .transfer-head{padding:14px 18px;gap:5px 16px;grid-template-columns:50px minmax(0,1fr) 184px 44px;
    grid-template-areas:"cover heading live control" "cover progress progress arrow"}
  .transfer-live{grid-column-end:4;padding:0;justify-content:flex-end}
  .transfer-rate.secondary-rate{display:inline}
  .transfer-state{width:100%;justify-content:flex-end}
  .transfer-toggle,.torrent-check{inset-inline-end:18px;inset-block-start:14px}
  .transfer-details{padding:0 18px 16px 84px}
  .transfer-details dl{grid-template-columns:repeat(auto-fit,minmax(100px,1fr))}
}
@container transfer (max-width:300px){
  .transfer{--cover-width:42px}
  .transfer-head{padding-inline:9px;column-gap:8px}
  .transfer-toggle,.torrent-check{inset-inline-end:9px}
  .transfer-heading strong{font-size:13px}
  .transfer-spec,.transfer-live,.transfer-progress{font-size:10.5px}
  .transfer-details dl{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container downloads (max-width:860px){
  .transfer-toolbar{display:grid;grid-template-columns:minmax(0,1fr)}
  .torrent-selection-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:100%;gap:7px}
  .torrent-selection-toolbar .button{min-width:0;padding:7px;gap:5px}
  .torrent-selection-count{text-align:right}
}
@container downloads (max-width:620px){
  .downloads .stats{grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:12px}
  .downloads .stat{padding:10px 12px}
  .downloads .stat:last-child:nth-child(odd){grid-column:1/-1}
  .downloads .stat-value{font-size:clamp(15px,5.3cqi,20px);margin-top:3px;letter-spacing:-.45px}
  .downloads .stat-note{display:none}
  .transfer-tabs{gap:2px;scrollbar-width:none}
  .transfer-tabs .tab{flex-direction:column-reverse;gap:0;line-height:1.35;padding:4px 6px;font-size:11px}
  .transfer-tabs .tab .num{font-size:13px;opacity:1;font-weight:650;margin:0}
  .torrent-select>span>span{display:none}
}
@container downloads (max-width:330px){
  .transfer-tabs .tab{padding-inline:3px;font-size:10px}
  .torrent-select,.torrent-selection-toolbar .button{padding-inline:6px;font-size:11px}
  .torrent-selection-actions .button .icon{display:none}
  .downloads .stat{padding-inline:9px}
  .downloads .stat-label{gap:4px}
}
@container(max-width:760px){
  .main[data-page-view="qbittorrent"] .topbar{margin-bottom:12px;padding-bottom:12px}
  .main[data-page-view="qbittorrent"] .page-head{align-items:center;margin-bottom:12px}
  .main[data-page-view="qbittorrent"] .page-head :is(.eyebrow,p){display:none}
  .main[data-page-view="qbittorrent"] .head-actions{padding:0}
  .main[data-page-view="qbittorrent"] .head-actions .icon-button{width:44px;height:44px}
}
.torrent-selected{background:var(--om-hover)}
.torrent-check{width:44px;height:44px;display:grid;place-items:center;justify-self:end;flex-shrink:0;cursor:pointer}
.torrent-check input[type=checkbox]{width:19px;height:19px;cursor:pointer}
.torrent-delete{color:var(--om-danger-text);border-color:var(--om-danger-border)}
.torrent-delete:hover{background:var(--om-danger-bg)}
dialog.torrent-delete-dialog{width:min(440px,calc(100vw - 20px))}
.torrent-delete-confirmation{display:grid;gap:8px}
.torrent-delete-confirmation strong{overflow-wrap:anywhere}
.torrent-delete-list{margin:0;padding:8px 12px 8px 28px;max-height:min(230px,38dvh);overflow:auto;overflow-wrap:anywhere;border:1px solid var(--om-line);border-radius:8px}
.torrent-delete-list li+li{margin-top:6px}
.torrent-delete-confirmation .toggle{font-size:13px;color:var(--om-text);justify-self:start;min-height:44px}
.torrent-delete-confirmation p{color:var(--om-muted);font-size:12px;margin:0}
.torrent-delete-confirmation .button{min-height:44px}
.torrent-delete-confirmation .button.danger{white-space:normal}
.queue-row-head{display:grid;grid-template-columns:auto minmax(0,1fr) auto;padding:0;border:0}
.manager-event{display:grid;grid-template-columns:auto minmax(0,1fr) auto}
.manager-event>.tag{max-width:clamp(72px,25cqi,155px);white-space:normal;overflow-wrap:anywhere}
.activity-release{grid-column:2/-1;min-width:0;margin-top:-7px}
.activity-release:not([open]){margin-bottom:-7px}
.activity-release summary{display:flex;align-items:center;gap:7px;min-height:44px;width:fit-content;max-width:100%;list-style:none;cursor:pointer;font-size:13px;font-weight:550;color:var(--om-muted);border-radius:5px}
.activity-release summary::-webkit-details-marker{display:none}
.activity-release summary:hover,.activity-release[open] summary{color:var(--om-highlight)}
.activity-release summary:focus-visible{outline:2px solid var(--om-accent);outline-offset:1px}
.activity-release .icon{width:15px;height:15px;flex:none}
.activity-release[open] .icon{transform:rotate(180deg)}
.activity-release dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(110px,100%),1fr));gap:10px 14px;background:var(--om-raised);border:1px solid var(--om-line);border-radius:10px;margin:0;padding:12px}
.activity-release dl>div{min-width:0}
.activity-release dt,.activity-release small{font-size:12px;color:var(--om-muted);line-height:1.45}
.activity-release dd{margin:3px 0 0;font-size:14px;font-weight:550;line-height:1.45;overflow-wrap:anywhere}
.activity-release small{display:block;margin-top:7px}
.queue-row-actions{grid-row:1;grid-column:4;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
.queue-info{display:flex;gap:4px 10px;flex-wrap:wrap;align-items:center;color:var(--om-muted);font-size:11px;overflow-wrap:anywhere}
.queue-info:empty{display:none}
.activity-title .queue-info{margin-top:4px}
.queue-seeders{color:var(--om-success-text)}
.queue-seeders.no-seeders,.release-details .no-seeders{color:var(--om-warning-text);font-weight:600}
.queue-search{display:grid;grid-template-columns:minmax(0,1fr);justify-items:start;gap:10px;margin-bottom:16px}
.queue-search strong{font-size:13px;color:var(--om-text)}
.queue-search .tab,.queue-row-head .button,.release-grab-actions .button{min-height:44px}
.queue-search p{margin:0;line-height:1.55}
.queue-search .tab{font-size:12px;white-space:normal;flex:1}
.queue-search .tabs{max-width:100%;flex-wrap:nowrap}
.release-grab-actions .button{min-width:0;white-space:normal}
.release-filters select,.release-filters .release-indexer-list .button,.release-search-row .button{min-height:44px}
.release-search-row .release-details,.release-warning,.grab-review{overflow-wrap:anywhere}
.release-warning{display:flex;gap:8px;align-items:flex-start;margin-top:10px;padding:9px 11px;background:var(--om-warning-bg);color:var(--om-warning-text);border:1px solid var(--om-warning-border);border-radius:8px;font-size:12px;line-height:1.55}
.release-warning.unavailable{background:var(--om-danger-bg);color:var(--om-danger-text);border-color:var(--om-danger-border)}
.release-warning .icon{width:18px;height:18px;stroke-width:2}
.release-warning .rejections{list-style:none;padding:0;margin:0;color:inherit;font:inherit}
.release-warning li+li{margin-top:4px}
.release-search-bottom:not(:has(.tag,button)){display:none}
.file-confirm.grab-review{margin-top:8px;background:var(--om-panel);border-color:var(--om-warning-border)}
.button.warning-action{background:var(--om-warning-bg);border-color:var(--om-warning-border);color:var(--om-warning-text)}
.replacement-qualities{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0;font-size:12px}
.replacement-qualities small{display:block;color:var(--om-muted);font-size:11px;margin-bottom:3px}
.release-grab-actions:not(:has(button)){display:none}
.episode-import-files{list-style:none;padding:0;max-height:32vh;overflow-y:auto;font-size:12px}
.episode-import-files li{padding:9px 0;border-bottom:1px solid var(--om-line)}
.episode-import-files small{display:block;color:var(--om-muted);font-size:11px;margin-top:3px}
.dialog-body:has(.queue-search) .back-button{max-width:100%;overflow-wrap:anywhere;text-align:left}
@container(max-width:540px){
  .queue-row-head .queue-row-actions{grid-row:auto;grid-column:2/-1;justify-self:stretch}
  .queue-row-head .queue-row-actions .button{width:100%;padding-inline:6px;white-space:normal}
  .queue-search .tabs,.release-grab-actions{width:100%}
  .queue-search .tab{padding-inline:5px}
  .release-grab-actions .button{flex:auto;padding-inline:8px}
  .release-search-row .release-search-bottom{flex-wrap:wrap}
  .release-search-row .file-actions>.button{flex:auto;white-space:normal}
}
.import-reasons{color:var(--om-warning-text);font-size:12px;margin:6px 0;padding-inline-start:18px;overflow-wrap:anywhere}
@container(max-width:480px){
  .queue-row-actions{grid-column:2/-1;justify-self:end;max-width:100%}
  .queue-row-actions .button{min-height:44px}
}
.release-filters{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start;gap:13px;margin:0 0 13px}
.release-indexers{grid-column:1/-1;min-width:0}
.release-indexer-list{display:flex;flex-wrap:wrap;gap:7px;margin-top:6px;padding:3px;max-height:190px;overflow:auto}
.release-indexer-list .button{min-height:36px;max-width:100%;white-space:normal;overflow-wrap:anywhere}
.release-indexer-list .button[aria-pressed="true"],.library-recent[aria-pressed="true"]{background:var(--om-selected);color:var(--om-selected-text);border-color:var(--om-selected-border)}
.season-picker-actions{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:12px;margin:6px 0 12px}
.season-picker-actions .button{min-height:38px}
@container(max-width:480px){.release-filters{grid-template-columns:minmax(0,1fr);gap:10px}.movie-file{padding:10px}}
.two-col.single{grid-template-columns:minmax(0,1fr)}
.global-search{min-height:42px}.filter-input{min-height:44px}
.global-search input,.filter-input input{flex:1;min-width:0}
.clear-input{display:grid;place-items:center;flex:none;width:29px;height:24px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--om-muted)}
.clear-input:hover,.clear-input:focus-visible{background:var(--om-raised);color:var(--om-text)}
.clear-input .icon{width:15px;height:15px}
.search-hero .clear-input{height:30px;width:32px}
input:placeholder-shown+.clear-input{display:none}
.library-search{display:flex;align-items:stretch;gap:8px;min-width:0;max-width:100%;margin-left:auto}
.library-search .filter-input{flex:1;width:218px}
.library-filter-button{min-height:44px}
.library-filter-button[aria-expanded="true"]{border-color:var(--om-accent)}
.library-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));align-items:end;gap:11px 13px;padding:12px;margin:0 0 16px;border:1px solid var(--om-line);border-radius:11px;background:var(--om-panel)}
.library-filters>.text-button{justify-self:end;min-height:37px}
.library-filters>.text-button:disabled{opacity:.5;cursor:default}
@container(max-width:760px){.library-search{width:100%}}
.library-search.jellyfin-toolbar,.library-search.manager-search{width:min(440px,100%);margin:16px 0 12px}
.jellyfin-toolbar>.filter-input,.manager-search>.filter-input{max-width:none}
.manager-switcher{margin-bottom:10px}
.library-results-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.library-recent{margin-inline-start:auto;min-height:44px}
.explore-back{min-height:44px;margin:0 0 12px;scroll-margin-top:16px}
.explore-back .icon{transform:rotate(180deg)}
.explore-toolbar{margin-bottom:12px}
.explore-filters{grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr))}
.explore-count{margin:0 0 16px;scroll-margin-top:16px}
.explore-pagination .button{min-height:44px}
@container(max-width:760px){.explore-toolbar{flex-wrap:nowrap}.explore-toolbar>.tabs{width:auto;flex:1;min-width:0}.explore-toolbar .tab{padding-inline:7px}}
.playback-viewer{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
.playback-viewer strong,.watch-totals dt{display:flex;align-items:center;gap:6px;min-width:0}
.playback-viewer strong{color:var(--om-text)}
.playback-viewer .icon,.watch-totals .icon{width:15px;height:15px;color:var(--om-accent);flex-shrink:0}
.playback-switcher,.watch-period{margin-bottom:14px}
.playback-switcher .tab,.watch-period .tab{min-height:44px;font-size:13px}
.watch-report{container:watch / inline-size;min-width:0;font-size:13px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.watch-period,.watch-report .panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.watch-period .tabs{max-width:100%;flex-wrap:wrap}
.watch-period strong{font-size:14px}
.watch-note{margin:0 0 14px;line-height:1.55}
.watch-note,.watch-report .panel-head>span,.watch-report small,.watch-totals dt{font-size:12px;color:var(--om-muted)}
.watch-report .panel-head h2{font-size:14px}
.watch-totals,.watch-panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 14px}
.watch-totals>div{background:var(--om-panel);border:1px solid var(--om-line);border-radius:13px;padding:14px;min-width:0}
.watch-totals dd{margin:9px 0 0;font-size:clamp(20px,4cqw,26px);font-weight:680;line-height:1.15;letter-spacing:-.03em}
.watch-totals>div:first-child dd{color:var(--om-highlight)}
.watch-panels{grid-template-columns:minmax(0,1fr)}
.watch-report .panel{min-width:0}
.watch-report .panel-head{padding:14px 15px}
.watch-report .button{min-height:44px}
.watch-person,.watch-line{display:flex;align-items:center;gap:10px;width:100%;min-width:0;padding:13px 15px;border:0;border-top:1px solid var(--om-line);font-size:13px;line-height:1.45;text-align:left;color:var(--om-text);background:transparent}
.watch-person{min-height:60px}
.watch-person:hover,.watch-person[aria-pressed=true]{background:var(--om-selected)}
.watch-avatar{display:grid;place-items:center;flex:0 0 32px;width:32px;height:32px;border-radius:50%;border:1px solid var(--om-selected-border);background:var(--om-selected);color:var(--om-selected-text);font-weight:650}
.watch-person[aria-pressed=true] .watch-avatar{background:var(--om-accent);color:var(--om-on-accent)}
.watch-person-main,.watch-line>:first-child{min-width:0;flex:1}
.watch-person-main .track{display:block;width:100%;margin-top:7px;height:5px}
.watch-value{text-align:right;font-weight:650}
.watch-line small,.watch-value small{display:block;font-weight:400}
.watch-ranking .watch-line small{flex-shrink:0}
.watch-ranking .watch-line b{min-width:50px;text-align:right}
.watch-list .watch-value{max-width:40%}
.watch-list .button{margin:12px auto;display:flex;min-height:44px}
.watch-chart{display:flex;flex-direction:column}
.watch-bars{display:flex;align-items:stretch;flex:1;gap:4px;padding:8px 10px 15px}
.watch-bars>[role=img]{flex:1;min-width:0;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px}
.watch-bars b,.watch-bars span{font-size:11px;line-height:1.2}
.watch-bars span{color:var(--om-muted)}
.watch-bars>[role=img]>div{flex:1;position:relative;width:min(78%,42px);min-height:78px;background:var(--om-raised);border-radius:5px}
.watch-bars i{display:block;position:absolute;bottom:0;width:100%;background:var(--om-accent);border-radius:5px}
@container watch (min-width:560px){
  .watch-totals{grid-template-columns:repeat(4,minmax(0,1fr))}
  .watch-panels{grid-template-columns:repeat(2,minmax(0,1fr))}
  .watch-chart:first-child,.watch-ranking:last-child{grid-column:1/-1}
  .watch-bars b,.watch-bars span{font-size:12px}
}
@container watch (min-width:930px){
  .watch-panels{grid-template-columns:repeat(6,minmax(0,1fr))}
  .watch-chart,.watch-viewers{grid-column:span 3}
  .watch-ranking,.watch-ranking:last-child{grid-column:span 2}
}
@container watch (max-width:400px){
  .watch-period .tabs{width:100%;gap:2px}
  .watch-period .tab{flex:1;padding-inline:5px}
  .watch-totals{gap:9px}
  .watch-totals>div{padding:12px}
  .watch-line,.watch-person{gap:7px;padding:12px}
  .watch-bars{gap:2px;padding-inline:6px}
}
@container watch (max-width:305px){
  .watch-totals .icon{display:none}
  .watch-totals>div{padding:10px}
  .watch-bars b,.watch-bars span{font-size:10px}
  .watch-ranking .watch-line{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px}
  .watch-ranking .watch-line>strong{grid-column:1/-1}
}
.playback-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:16px}
.playback-session,.playback-watch{padding:13px 15px;border-top:1px solid var(--om-line);display:grid;grid-template-columns:48px minmax(0,1fr);align-items:start;gap:11px}
.playback-session{grid-template-columns:60px minmax(0,1fr)}
.playback-cover{position:relative;display:grid;place-items:center;aspect-ratio:2/3;overflow:hidden;border:1px solid var(--om-line);background:var(--om-bg);border-radius:8px;color:var(--om-muted)}
.playback-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.playback-cover .icon{width:20px;height:20px}
.playback-body,.playback-summary{display:grid;min-width:0;gap:5px}
.playback-title{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;font-size:13px}
.playback-title>strong{min-width:0;overflow-wrap:anywhere}
.playback-title>span{display:flex;gap:4px;justify-content:flex-end;flex-wrap:wrap}
.playback-meta,.playback-title>time,.playback-note{color:var(--om-muted);font-size:11px;overflow-wrap:anywhere}
.playback-title>time{flex-shrink:0;white-space:nowrap}
.playback-note{margin:0 15px 10px}
.playback-body>.tag{justify-self:start}
.playback-body>.track{margin-top:5px}
.playback-tracks,.playback-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(126px,100%),1fr));gap:7px;margin:6px 0 0}
.playback-track,.playback-metrics>div{min-width:0;padding:7px 8px;border:1px solid var(--om-line);border-radius:8px;background:var(--om-bg)}
.playback-track-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px;font-size:11px;margin-bottom:3px}
.playback-metrics dt{font-size:10px;color:var(--om-muted)}
.playback-metrics dd{margin:3px 0 0;font-size:12px;font-weight:600}
@container(max-width:760px){.playback-grid{grid-template-columns:minmax(0,1fr)}.playback-session{grid-template-columns:48px minmax(0,1fr)}}
.tv-playback:not(:empty){margin-bottom:18px}
.tv-playback>.panel{container:tv-remote / inline-size}
.tv-library-remote{max-width:860px}
.tv-player{
  display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;
  padding:15px 15px 0;min-width:0;
  background:radial-gradient(ellipse at top left,color-mix(in srgb,var(--om-accent) 7%,transparent),transparent 65%)
}
.tv-header{display:flex;align-items:center;gap:14px;min-width:0;margin-bottom:4px}
.tv-header .playback-cover{flex:none;width:50px;border-radius:7px;box-shadow:0 3px 9px color-mix(in srgb,var(--om-shadow) 14%,transparent)}
.tv-title{min-width:0;color:var(--om-muted);font-size:12px;line-height:1.45;overflow-wrap:anywhere}
.tv-title h2{color:var(--om-text);margin:3px 0 2px;font-size:18px;line-height:1.25;letter-spacing:-.4px;font-weight:680}
.tv-state{display:flex;align-items:center;gap:6px;color:var(--om-highlight);font-size:10px;font-weight:650;letter-spacing:1px;text-transform:uppercase}
.tv-state .icon{width:14px;height:14px;color:var(--om-accent)}
.tv-range{color:var(--om-muted);font-size:12px;font-variant-numeric:tabular-nums;min-width:0}
.tv-timeline{display:flex;align-items:center;gap:12px;min-height:44px;grid-column:1/-1;direction:ltr}
.tv-timeline [data-tv-range-value]{color:var(--om-text)}
.tv-range input[type="range"]{
  --tv-ink:var(--om-accent);--tv-size:5px;--tv-thumb:14px;
  --tv-track:linear-gradient(to right,var(--tv-ink) var(--tv-fill),var(--om-track) var(--tv-fill));
  display:block;flex:1;min-width:0;width:100%;height:44px;padding:0;margin:0;
  -webkit-appearance:none;appearance:none;cursor:pointer;touch-action:pan-y;direction:ltr;accent-color:var(--tv-ink)
}
.tv-range input[type="range"]:disabled{opacity:.55;cursor:default}
.tv-range input::-webkit-slider-runnable-track{height:var(--tv-size);border-radius:8px;background:var(--tv-track)}
.tv-range input::-moz-range-track{height:var(--tv-size);border-radius:8px;background:var(--tv-track)}
.tv-range input::-webkit-slider-thumb{
  -webkit-appearance:none;width:var(--tv-thumb);height:var(--tv-thumb);border-radius:50%;
  margin-top:calc((var(--tv-size) - var(--tv-thumb)) / 2);background:var(--tv-ink)
}
.tv-range input::-moz-range-thumb{width:var(--tv-thumb);height:var(--tv-thumb);border:0;border-radius:50%;background:var(--tv-ink)}
.tv-transport,.tv-volume-controls{display:flex;align-items:center;justify-content:center;direction:ltr}
.tv-player button{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;color:var(--om-text);
  flex:0 1 44px;min-width:0;height:44px;border:0;border-radius:50%;padding:0;background:transparent;
  transition:background-color .15s,transform .15s
}
.tv-player button:disabled{opacity:.32}
.tv-end-actions{display:flex;align-items:center;gap:8px;grid-column:-2;grid-row:1;margin-inline-start:10px}
.tv-player .tv-stop,.tv-player .tv-power,.tv-player .tv-off-yes{
  min-width:44px;flex:auto;padding-inline:12px;
  font-size:12px;font-weight:600;gap:5px;border-radius:12px;
  color:var(--om-danger-text);background:var(--om-danger-bg);border:1px solid var(--om-danger-border)
}
.tv-stop .icon{width:17px;height:17px}
.tv-player .tv-power{width:44px;padding:0;background:transparent}
.tv-power .icon{width:20px;height:20px;stroke-width:2}
.tv-power-confirm{
  grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center;gap:10px;
  margin:12px 0 4px;padding:12px;background:var(--om-toolbar);border:1px solid var(--om-line);border-radius:12px
}
.tv-player .tv-power-confirm [role="alert"]{grid-column:1/-1;min-width:0;font-size:14px;color:var(--om-text)}
.tv-power-confirm span{display:block;color:var(--om-muted);font-size:12px;margin-top:3px}
.tv-power-confirm button{font-size:13px;font-weight:600;border-radius:9px}
.tv-power-confirm [data-action="tv-power-cancel"]{border:1px solid var(--om-line);background:var(--om-raised)}
.tv-power-confirm .tv-off-yes{padding:0 4px;font-size:13px;border-radius:9px}
.tv-off-yes .icon{width:16px;height:16px}
@container tv-remote (max-width:359px){
  .tv-end-actions:has(.tv-power) .tv-stop{padding:0}
  .tv-end-actions:has(.tv-power) .tv-stop span{display:none}
}
@media(hover:hover){
  .tv-player button:not(:disabled):not(.tv-play):hover{background:color-mix(in srgb,var(--om-text) 8%,transparent)}
  .tv-player .tv-play:not(:disabled):hover{transform:scale(1.05)}
  summary.tv-status:hover{color:var(--om-text)}
}
.tv-player button:not(:disabled):active{transform:scale(.94)}
.tv-transport{grid-column:1/-1;gap:clamp(2px,2.4cqi,16px);min-width:0;padding:1px 0 14px}
.tv-player .tv-play{
  flex:0 0 52px;height:52px;color:var(--om-on-accent);background:var(--om-accent);
  box-shadow:0 3px 12px color-mix(in srgb,var(--om-accent) 16%,transparent)
}
.tv-play .icon{width:24px;height:24px;stroke-width:3.6;fill:currentColor}
.tv-play[data-control="resume"] .icon{stroke-width:1.7}
.tv-episode .icon{width:21px;height:21px;stroke-width:2}
.tv-episode span{display:none}
.tv-player .tv-skip{position:relative;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}
.tv-skip .icon{position:absolute;width:32px;height:32px;stroke-width:1.55}
.tv-skip[data-control="skip_forward"] .icon{transform:scaleX(-1)}
.tv-skip span{line-height:1;padding-top:2px;max-width:22px;overflow:hidden;text-overflow:ellipsis}
.tv-skip .tv-long-skip{font-size:9px}
.tv-volume{grid-column:1/-1;margin:0 auto 8px;width:100%;max-width:338px}
.tv-volume-controls{gap:2px}
.tv-volume-controls>.icon{margin-inline:10px}
.tv-volume-controls input[type="range"]{--tv-ink:var(--om-text);--tv-size:4px;--tv-thumb:12px}
.tv-volume-step{font-size:20px;line-height:1}
.tv-volume-controls [data-tv-range-value]{min-width:4ch;text-align:right}
.tv-player .tv-volume-mute.is-muted{color:var(--om-warning-text);background:var(--om-warning-bg)}
.tv-volume p,.tv-playback [role="alert"]{color:var(--om-danger-text);overflow-wrap:anywhere}
.tv-volume p{margin:0 0 4px;text-align:center}
.tv-tracks .tv-device span{font-weight:550;color:var(--om-text)}
.tv-track-list{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;padding:2px 0 14px;color:var(--om-muted);font-size:12px}
.tv-track label,.tv-track-info{display:grid;grid-template-columns:78px minmax(0,1fr);align-items:center;gap:10px;font-weight:550}
.tv-track-info span{overflow-wrap:anywhere;font-weight:400}
.tv-track select{min-height:44px;text-overflow:ellipsis;cursor:pointer;font-size:13px;font-weight:500}
.tv-track select:disabled{cursor:default;opacity:.72}
.tv-track [role="status"]{display:block;text-align:center;margin-top:6px}
@container tv-remote (max-width:359px){
  .tv-track label,.tv-track-info{grid-template-columns:minmax(0,1fr);gap:6px}
}
.tv-status,.tv-details{min-width:0;grid-column:1/-1}
.tv-status{
  display:flex;align-items:center;gap:9px;border-top:1px solid var(--om-line);
  min-height:44px;color:var(--om-muted);font-size:12px;list-style:none
}
summary.tv-status{cursor:pointer;outline-offset:-2px;border-radius:2px}
summary.tv-status::-webkit-details-marker{display:none}
.tv-status .icon{width:16px;height:16px}
.tv-device,.tv-method{display:flex;align-items:center;gap:7px}
.tv-device{min-width:0;margin-inline-end:auto}
.tv-device span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tv-method{color:var(--om-text);white-space:nowrap;font-weight:550}
.tv-method::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--om-success)}
.tv-method.transcode::before{background:var(--om-warning)}
.tv-method+.tv-details-label{display:none}
.tv-status>.icon{transition:transform .15s}
.tv-details[open] .tv-status>.icon{transform:rotate(180deg)}
.tv-diagnostics{padding:0 0 14px;display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.tv-diagnostics .playback-tracks,.tv-diagnostics .playback-metrics{margin:0}
.tv-diagnostics .playback-track,.tv-diagnostics .playback-metrics>div{background:var(--om-toolbar);padding:10px 12px}
.tv-diagnostics .playback-track-head,.tv-diagnostics .playback-meta{font-size:12px}
.tv-diagnostics .tag{font-size:10px}
@container tv-remote (min-width:450px){
  .tv-player .tv-episode{flex:0 0 104px;border-radius:24px;font-size:12px;font-weight:550}
  .tv-episode span{display:inline}
  .tv-episode[data-control="next_episode"]{flex-direction:row-reverse}
  .tv-method+.tv-details-label{display:inline;padding-inline-start:15px;margin-inline-start:6px;border-inline-start:1px solid var(--om-line)}
}
@container tv-remote (min-width:600px){
  .tv-player{grid-template-columns:minmax(0,1fr) auto auto;column-gap:14px;padding:18px 22px 0}
  .tv-end-actions{margin-inline-start:0}
  .tv-power-confirm{grid-template-columns:minmax(0,1fr) 92px 108px}
  .tv-player .tv-power-confirm [role="alert"]{grid-column:1}
  .tv-title h2{font-size:20px}
  .tv-title{font-size:13px}
  .tv-header .playback-cover{width:54px}
  .tv-volume{grid-column:2;grid-row:1;width:auto;margin:0}
  .tv-volume-controls{justify-content:flex-end}
  .tv-volume-controls input[type="range"]{flex:0 0 clamp(104px,17cqi,158px)}
  .tv-transport{padding-bottom:18px;gap:18px}
  .tv-player .tv-play{flex-basis:54px;height:54px}
}
@container tv-remote (max-width:300px){
  .tv-player{padding:12px 10px 0}
  .tv-player .tv-stop{padding:0}
  .tv-stop span{display:none}
  .tv-header{gap:10px}
  .tv-header .playback-cover{width:42px}
  .tv-title h2{font-size:16px}
  .tv-timeline,.tv-status{gap:7px;font-size:11px}
  .tv-transport{gap:2px}
  .tv-player .tv-play{flex-basis:46px;height:46px}
  .tv-volume-controls{gap:0}
}
@media(forced-colors:active){
  .tv-range input[type="range"]{appearance:auto;--tv-ink:Highlight}
  .tv-player button{border:1px solid ButtonText}
  .tv-player button:disabled{color:GrayText;opacity:1;border-color:GrayText}
}
.feed-toolbar {margin-bottom:12px}
.feed-toolbar .tab {font-size:.875rem;min-height:40px}
.feed-toolbar .edit-releases,.feed-blank .edit-releases {min-height:44px;font-size:.875rem}
.edit-releases .icon {color:var(--om-accent);width:18px;height:18px}
.feed-toolbar-filters {display:grid;grid-template-columns:repeat(2,minmax(0,200px));gap:10px;margin-bottom:4px}
.release-select {display:grid;position:relative;min-width:0}
.release-select select {appearance:none;border:1px solid var(--om-line);background:var(--om-input);color:var(--om-text);
  height:44px;padding:0 36px 0 12px;border-radius:10px;cursor:pointer;width:100%;min-width:0;font-size:.875rem;text-overflow:ellipsis}
.release-select .icon {position:absolute;inset:auto 11px auto auto;top:50%;transform:translateY(-50%);pointer-events:none;color:var(--om-muted);width:16px;height:16px}
.release-advanced {font-size:.875rem;margin:0}
.release-advanced summary {line-height:24px;padding:10px 0;min-height:44px}
.release-advanced .category-options {padding:12px 16px 6px;gap:12px 30px;margin:0 0 12px}
.release-advanced .category-group>strong {font-size:.875rem;margin-bottom:0}
.release-advanced .toggle {min-height:44px;font-size:.875rem;color:var(--om-text)}
.release-advanced input {width:17px;height:17px;accent-color:var(--om-accent);margin:0}
.release-totals {display:flex;align-items:center;justify-content:space-between;font-size:.8125rem;color:var(--om-muted);
  min-height:44px;border-top:1px solid var(--om-line);gap:10px}
.release-totals button {color:var(--om-accent);background:transparent;border:0;min-height:44px;font-size:.875rem;font-weight:550;padding:0}
.feed-blank {text-align:center;padding-bottom:24px}
.feed-blank .empty {padding-bottom:18px}
.feed-release .release-title {font-size:.9375rem;line-height:1.35;color:var(--om-text);font-weight:620}
.feed-release .release-details {font-size:.8125rem;line-height:1.4;margin-top:5px}
.release-source {display:flex;flex-wrap:wrap;gap:5px 10px;align-items:center;margin-top:6px;line-height:1.4;
  color:var(--om-muted);font-size:.8125rem;overflow-wrap:anywhere}
.release-source .indexer-name {color:var(--om-selected-text);background:var(--om-selected);border-radius:5px;padding:2px 6px;font-weight:600}
.release-source .release-languages {font-weight:600;font-size:.78rem;color:var(--om-success-text)}
.feed-release>.poster {width:52px;height:78px;border-radius:7px}
.feed-actions .button {font-size:.875rem}
@container(max-width:760px){
  .feed-toolbar {display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:9px}
  .feed-toolbar .tabs {max-width:100%;width:100%;min-width:0}
  .feed-toolbar .tab {padding-inline:7px;min-height:38px}
  .feed-toolbar-filters {grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
  .release-select select {padding:0 28px 0 10px}
  .release-select .icon {right:8px}
  .feed-release>.poster {width:46px;height:69px}
  .feed-release .release-title {font-size:.9rem}
  .feed-release .release-details,.release-source {font-size:.8rem;gap:4px 8px}
}
@container(max-width:520px){
  .feed-toolbar .edit-releases {font-size:0;gap:0;min-width:44px;padding:0}
  .feed-toolbar .edit-releases .icon {width:21px;height:21px}
}
@container(max-width:380px){
  .feed-toolbar .tab {font-size:.8125rem;padding-inline:5px}
  .feed-toolbar .tabs[role="group"] .tab {font-size:.8125rem}
  .release-select select {font-size:.8125rem}
}
.feed-setting{max-width:280px;margin:10px 0 16px}
.feed-setting select{min-width:0;min-height:44px}
.feed-release{display:grid;grid-template-columns:52px minmax(0,1fr) auto}
.feed-release .release-content{width:auto}
.feed-actions,.feed-pages,.feed-review{display:flex;align-items:center;gap:8px}
.feed-actions .button,.feed-search .button,.feed-pages .button{min-height:44px}
.feed-review{flex-wrap:wrap;margin-bottom:16px;color:var(--om-muted);font-size:11px}
.feed-review .back-button{min-height:44px;margin:0;padding:0 10px;background:var(--om-raised);color:var(--om-text);border-radius:8px}
.feed-review span{flex:1 1 165px}
.feed-source{margin:0 0 14px;overflow-wrap:anywhere}
.feed-search{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
.feed-search input{width:100%;padding:0 11px;background:var(--om-input);border:1px solid var(--om-line);border-radius:9px}
.feed-search input:focus{outline:2px solid var(--om-focus)}
.feed-matches{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}
.feed-match{display:grid;grid-template-columns:35px minmax(0,1fr) auto;align-items:center;
  gap:10px;border:1px solid var(--om-line);background:var(--om-raised);color:var(--om-text);
  border-radius:10px;padding:10px;text-align:left;overflow-wrap:anywhere;font-size:13px}
.feed-match:hover,.feed-match:focus-visible{border-color:var(--om-focus)}
.feed-match small{display:block;color:var(--om-muted);margin-top:3px}
.feed-pages{justify-content:center;flex-wrap:wrap;margin-top:14px;font-size:11px}
.release-grab-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-inline-start:auto}
.release-replace{overflow-wrap:anywhere}
.release-replace .field{margin-top:8px}
@container(max-width:760px){
  .feed-release{grid-template-columns:46px minmax(0,1fr);row-gap:12px}
  .feed-actions{grid-column:1/-1;margin:0;flex-wrap:wrap}
  .feed-actions .button{flex:auto;font-size:.875rem;padding-inline:8px}
  .feed-search input{font-size:16px}
  .feed-search .button,.feed-pages .button{padding-inline:10px}
  .release-grab-actions .button,.release-replace .button{min-height:44px}
}
@container(max-width:420px){
  .feed-match{grid-template-columns:35px minmax(0,1fr);row-gap:5px}
  .feed-match .poster{grid-row:1/3}
  .feed-match .tag{justify-self:start}
  .feed-review{gap:4px}
}

${overviewStyles}
${cinemaStyles}
.cine-head h1{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;
