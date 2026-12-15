import {esc, icon} from "./helpers.js?v=0.1.75";

// Keep the editor and card defaults together. Older cards used show_popular for movies.
const OVERVIEW_GROUPS = [
  {title: "Watching", icon: "play", options: [
    ["continue_watching", "Continue Watching", "Jellyfin", true],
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

  next.show_popular = sections.popular_movies;
  const overrides = Object.fromEntries(Object.entries(sections)
    .filter(([key, value]) => key !== "popular_movies" && value !== OVERVIEW_DEFAULTS[key]));
  if (Object.keys(overrides).length) next.overview_sections = overrides;
  else delete next.overview_sections;
  return next;
}

export function renderOverviewSettings(config) {
  const enabled = overviewEnabled(config);
  const scope = config.tab_visibility?.overview;
  const sections = overviewSections(config);
  const switchRow = `<label class="overview-switch">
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
      <div>${options.map(([key, label, service]) => `<label>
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
