import {esc, icon} from "./helpers.js?v=0.2.0-beta.1";

// Keep the editor and card defaults together. Older cards used show_popular for movies.
const OVERVIEW_GROUPS = [
  {title: "Watching", icon: "play", options: [
    ["continue_watching", "Continue Watching", "Jellyfin", true],
    ["recently_added", "Recently added", "Jellyfin", true],
    ["now_playing", "Now playing", "Playback", false],
  ]},
  {title: "Server stats", icon: "server", options: [
    ["download_speed", "Download speed", "qBittorrent", true],
    ["upload_speed", "Upload speed", "qBittorrent", true],
    ["free_space", "Free space", "qBittorrent", true],
    ["media_queue", "Media queue", "Radarr + Sonarr", true],
  ]},
  {title: "Activity", icon: "queue", options: [
    ["downloads", "Downloading now", "qBittorrent", true],
    ["movie_activity", "Recent movies", "Radarr", true],
    ["tv_activity", "Recent TV shows", "Sonarr", true],
    ["releases", "Fresh releases", "Prowlarr", false],
  ]},
  {title: "Discover", icon: "spark", options: [
    ["popular_movies", "Popular movies", "Seerr", true],
    ["popular_tv", "Popular TV shows", "Seerr", false],
  ]},
];

const OVERVIEW_DEFAULTS = Object.fromEntries(OVERVIEW_GROUPS.flatMap(group =>
  group.options.map(([key, , , enabled]) => [key, enabled])));

// Existing dashboards have no card_layout. Keep their saved appearance.
export function isCinemaLayout(config) {
  return config?.card_layout === "cinema";
}

export function overviewEnabled(config) {
  return config.show_overview !== false && config.tab_visibility?.overview?.mode !== "hidden";
}

export function overviewSections(config) {
  const sections = {...OVERVIEW_DEFAULTS, popular_movies: config.show_popular !== false};
  for (const key of Object.keys(sections)) {
    const value = config.overview_sections?.[key];
    if (typeof value === "boolean") sections[key] = value;
  }
  return sections;
}

export function editOverview(config, control) {
  const next = {...config};
  const {overviewSection, overviewPreset} = control.dataset;
  if (control.dataset.key === "card_layout") {
    if (!control.checked || !["cinema", "classic"].includes(control.value)) return config;
    return {...next, card_layout: control.value};
  }
  if (control.dataset.key === "show_overview") {
    next.show_overview = control.checked;
    if (control.checked && config.tab_visibility?.overview?.mode === "hidden") {
      const visibility = {...config.tab_visibility};
      if (visibility.overview.users?.length) visibility.overview = {...visibility.overview, mode: "users"};
      else delete visibility.overview;
      if (Object.keys(visibility).length) next.tab_visibility = visibility;
      else delete next.tab_visibility;
    }
    return next;
  }

  const sections = overviewSections(config);
  if (Object.hasOwn(sections, overviewSection)) sections[overviewSection] = control.checked;
  else if (overviewPreset === "all" || overviewPreset === "none") {
    for (const key of Object.keys(sections)) sections[key] = overviewPreset === "all";
  } else if (overviewPreset === "reset") {
    Object.assign(sections, OVERVIEW_DEFAULTS);
  } else return config;

  // A preset in Classic must not overwrite the hidden Cinema-only choice.
  if (!isCinemaLayout(config)) sections.recently_added = overviewSections(config).recently_added;
  next.show_popular = sections.popular_movies;
  const overrides = Object.fromEntries(Object.entries(sections)
    .filter(([key, value]) => key !== "popular_movies" && value !== OVERVIEW_DEFAULTS[key]));
  if (Object.keys(overrides).length) next.overview_sections = overrides;
  else delete next.overview_sections;
  return next;
}

function layoutPicker(config) {
  const layouts = [
    ["cinema", "Cinema", "Large artwork and quick playback"],
    ["classic", "Classic", "Compact shelves and server stats"],
  ];
  const current = isCinemaLayout(config) ? "cinema" : "classic";
  return `<fieldset class="layout-picker">
    <legend>Card layout</legend>
    <div class="layout-choices">${layouts.map(([id, name, description]) => `
      <label class="layout-choice">
        <span class="layout-sample sample-${id}" aria-hidden="true"><i></i><b></b><em></em></span>
        <span class="layout-title"><input type="radio" name="akurr-layout" data-key="card_layout" value="${id}"
          aria-label="${name}" ${current === id ? "checked" : ""}>${name}</span>
        <small>${description}</small>
      </label>`).join("")}</div>
    <p>Changes the layout and navigation for this card only.</p>
  </fieldset>`;
}

export function renderOverviewSettings(config) {
  const enabled = overviewEnabled(config);
  const scope = config.tab_visibility?.overview;
  const sections = overviewSections(config);
  const switchRow = `${layoutPicker(config)}<label class="overview-switch">
    <strong>Show Overview tab</strong>
    <input type="checkbox" role="switch" data-key="show_overview" ${enabled ? "checked" : ""}>
  </label>`;
  if (!enabled) {
    const message = scope?.mode === "hidden"
      ? `Turning this on will show Overview to ${scope.users?.length ? "the selected users" : "everyone"}.`
      : "Your section choices are saved. Choose a starting page in General.";
    return switchRow + `<p>${message}</p>`;
  }
  const groups = OVERVIEW_GROUPS.map(({title, icon: glyph, options}) => `
    <fieldset class="overview-choices">
      <legend>${icon(glyph)}${title}</legend>
      <div>${options.filter(([key]) => key !== "recently_added" || isCinemaLayout(config))
        .map(([key, label, service]) => `<label>
        <input type="checkbox" data-overview-section="${key}" ${sections[key] ? "checked" : ""}>
        <span>${esc(label)}<small>${esc(service)}</small></span>
      </label>`).join("")}</div>
    </fieldset>`).join("");
  return `${switchRow}
    <p>Choose what appears on this card. Each person sees only the tabs they can access.</p>
    <div class="category-controls overview-presets">
      <button type="button" data-overview-preset="all">Select all</button>
      <button type="button" data-overview-preset="none">Clear all</button>
      <button type="button" data-overview-preset="reset">Reset to defaults</button>
    </div>
    ${groups}`;
}
