export const CARD_COLOR_GROUPS = [
  {id: "surfaces", label: "Surfaces", colors: [
    ["background", "bg", "Card background", "#141b23", ["primary-background-color", "card-background-color"]],
    ["panel", "panel", "Panels and tiles", "#1c2530", ["card-background-color", "primary-background-color"]],
    ["raised", "raised", "Buttons and raised surfaces", "#232e3b", ["secondary-background-color", "card-background-color"]],
    ["sidebar", "sidebar", "Sidebar and phone navigation", "#11181f", ["sidebar-background-color", "secondary-background-color"]],
    ["toolbar", "toolbar", "Tab bars and table headers", "#10171e", ["secondary-background-color", "card-background-color"]],
    ["input", "input", "Search and form fields", "#1c2530", ["input-fill-color", "card-background-color"]],
    ["dialog", "dialog", "Dialog background", "#141b23", ["dialog-surface-background", "card-background-color"]],
    ["border", "line", "Borders and dividers", "#2c3744", ["divider-color", "ha-card-border-color"]],
  ]},
  {id: "text", label: "Text and highlights", colors: [
    ["text", "text", "Main text", "#eef3f6", ["primary-text-color"]],
    ["muted", "muted", "Secondary text and icons", "#98a7b7", ["secondary-text-color", "primary-text-color"]],
    ["placeholder", "placeholder", "Field placeholder text", "#7c8e9f", ["secondary-text-color", "primary-text-color"]],
    ["accent", "accent", "Accent, buttons and progress", "#b2edc6", ["primary-color", "accent-color"]],
    ["on_accent", "on-accent", "Text on accent buttons", "#12291c", ["text-primary-color", "primary-text-color"]],
    ["focus", "focus", "Focus outline", "#b2edc6", ["accent-color", "primary-color"], "accent"],
    ["selected", "selected", "Selected tabs and navigation", "#243b31", "color-mix(in srgb, var(--om-accent) 18%, var(--om-panel))"],
    ["selected_text", "selected-text", "Text on selected items", "#b2edc6", "var(--om-text)", "accent"],
    ["track", "track", "Progress tracks and scrollbars", "#303e4b", "color-mix(in srgb, var(--om-muted) 24%, var(--om-panel))"],
  ]},
  {id: "status", label: "Status colours", colors: [
    ["success", "success", "Success and online", "#b2edc6", ["success-color", "primary-color"], "accent"],
    ["success_background", "success-bg", "Success background", "#243c31", "color-mix(in srgb, var(--om-success) 14%, var(--om-panel))"],
    ["warning", "warning", "Warnings and offline", "#e5bd7c", ["warning-color", "accent-color"]],
    ["warning_background", "warning-bg", "Warning background", "#3a3326", "color-mix(in srgb, var(--om-warning) 14%, var(--om-panel))"],
    ["danger", "danger", "Errors and delete buttons", "#ffb6ae", ["error-color"]],
    ["danger_background", "danger-bg", "Error and confirmation background", "#382829", "color-mix(in srgb, var(--om-danger) 12%, var(--om-panel))"],
    ["on_danger", "on-danger", "Text on delete buttons", "#41201c", ["text-primary-color", "primary-text-color"]],
  ]},
  {id: "artwork", label: "Artwork and overlays", colors: [
    ["poster_top", "poster-top", "Poster placeholder highlight", "#293b40", "var(--om-raised)"],
    ["poster_bottom", "poster-bottom", "Poster placeholder background", "#17222d", "var(--om-panel)"],
    ["poster_icon", "poster-icon", "Poster and empty-state icons", "#526a73", "var(--om-muted)"],
    ["rating", "rating", "Rating badges", "#f6dfa1", ["warning-color", "accent-color"]],
    ["backdrop", "backdrop", "Dialog backdrop", "#090e16", ["primary-background-color"]],
    ["shadow", "shadow", "Shadows", "#000000", ["shadow-color"]],
  ]},
];

const cardColorEntries = CARD_COLOR_GROUPS.flatMap(group => group.colors);
export const CARD_COLOR_KEYS = cardColorEntries.map(([key]) => key);
export const isCardColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

export function cardColorOverrides(config) {
  const overrides = Object.fromEntries(CARD_COLOR_KEYS.filter(key => isCardColor(config.colors?.[key]))
    .map(key => [key, config.colors[key].toLowerCase()]));
  if (!overrides.accent && isCardColor(config.accent)) overrides.accent = config.accent.toLowerCase();
  return overrides;
}

export function applyCardAppearance(card, config) {
  const homeAssistant = config.theme_mode === "home_assistant";
  card.dataset.themeMode = homeAssistant ? "home_assistant" : "akurr";
  const overrides = homeAssistant ? {} : cardColorOverrides(config);
  for (const [key, token] of cardColorEntries) {
    if (overrides[key]) card.style.setProperty(`--om-${token}`, overrides[key]);
    else card.style.removeProperty(`--om-${token}`);
  }
}

export const cardAppearanceStyles = `
  :host {
    ${cardColorEntries.map(([, token, , value, , linked]) => `--om-${token}: ${linked ? `var(--om-${linked})` : value};`).join("\n")}
    --om-card-background: var(--om-bg);
    --om-card-border: var(--om-line);
    --om-card-radius: 24px;
    --om-mobile-radius: 17px;
    --om-card-shadow: none;
    --om-highlight: var(--om-accent);
    --om-success-text: var(--om-success);
    --om-warning-text: var(--om-warning);
    --om-danger-text: var(--om-danger);
    --om-link: var(--om-accent);
    --om-hover: color-mix(in srgb, var(--om-accent) 6%, var(--om-sidebar));
    --om-selected-border: color-mix(in srgb, var(--om-selected-text) 23%, var(--om-selected));
    --om-success-border: color-mix(in srgb, var(--om-success) 22%, var(--om-success-bg));
    --om-warning-border: color-mix(in srgb, var(--om-warning) 25%, var(--om-warning-bg));
    --om-danger-border: color-mix(in srgb, var(--om-danger) 34%, var(--om-danger-bg));
  }
  :host([data-theme-mode="home_assistant"]) {
    ${cardColorEntries.map(([, token, , value, theme]) => {
      const color = Array.isArray(theme) ? theme.reduceRight((fallback, prop) => `var(--${prop}, ${fallback})`, value) : theme;
      return `--om-${token}: ${color};`;
    }).join("\n")}
    --om-card-background: var(--ha-card-background, var(--om-bg));
    --om-card-border: var(--ha-card-border-color, var(--om-line));
    --om-card-radius: var(--ha-card-border-radius, 24px);
    --om-mobile-radius: var(--ha-card-border-radius, 17px);
    --om-card-shadow: var(--ha-card-box-shadow, none);
    --om-highlight: var(--om-text);
    --om-success-text: color-mix(in srgb, var(--om-success) 55%, var(--om-text));
    --om-warning-text: color-mix(in srgb, var(--om-warning) 55%, var(--om-text));
    --om-danger-text: color-mix(in srgb, var(--om-danger) 55%, var(--om-text));
    --om-link: var(--link-text-color, var(--om-highlight));
    color-scheme: inherit;
    font-family: inherit;
  }
`;
