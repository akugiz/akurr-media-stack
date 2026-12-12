function renderKey(node) {
  if (node?.nodeType !== 1) return null;
  return node.getAttribute("data-live-key") || node.getAttribute("data-scroll") || node.id || null;
}

function patchNode(current, next) {
  if (current.nodeName !== next.nodeName || current.nodeType !== next.nodeType) {
    current.replaceWith(next);
    return;
  }
  if (current.isEqualNode(next)) return;
  if (current.nodeType !== 1) {
    current.nodeValue = next.nodeValue;
    return;
  }

  const sameImage = current.localName === "img" && current.getAttribute("src") === next.getAttribute("src");
  const selected = current.localName === "select" ? next.value : null;
  for (const name of current.getAttributeNames()) {
    // Preserve user-controlled dialog and disclosure state during live updates.
    if (name === "open" && (current.localName === "dialog" || current.hasAttribute("data-preserve-open"))) continue;
    if (name === "style" && sameImage) continue;
    if (!next.hasAttribute(name)) current.removeAttribute(name);
  }
  for (const {name, value} of next.attributes) {
    if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  }
  patchChildren(current, next);
  if (current.localName === "input" && (current.type === "checkbox" || current.type === "radio")
      && current.checked !== next.checked) current.checked = next.checked;
  if (current.localName === "input" && (current.dataset.input || current.type === "range") && current.value !== next.value) {
    current.value = next.value;
  }
  if (selected !== null && current.value !== selected) current.value = selected;
}

function patchChildren(parent, nextParent) {
  const nextChildren = [...nextParent.childNodes];
  const nextKeys = new Set(nextChildren.map(renderKey));
  const keyedChildren = new Map();
  for (const child of [...parent.children]) {
    const key = renderKey(child);
    if (!key) continue;
    if (nextKeys.has(key)) keyedChildren.set(key, child);
    else child.remove();
  }

  let cursor = parent.firstChild;
  for (const next of nextChildren) {
    const key = renderKey(next);
    const current = key ? keyedChildren.get(key) : renderKey(cursor) ? null : cursor;
    if (!current) {
      parent.insertBefore(next, cursor);
      continue;
    }
    if (current !== cursor) parent.insertBefore(current, cursor);
    cursor = current.nextSibling;
    patchNode(current, next);
  }
  while (cursor) {
    const remaining = cursor.nextSibling;
    cursor.remove();
    cursor = remaining;
  }
}

function dashboardScrollPositions(card) {
  const ancestors = new Set([card.ownerDocument.scrollingElement]);
  // Home Assistant can scroll inside a shadow root or a slotted dashboard view.
  for (let node = card; node; node = node.assignedSlot || node.parentElement || node.getRootNode().host) {
    ancestors.add(node);
  }
  return [...ancestors]
    .filter(node => node && (node.scrollTop || node.scrollLeft))
    .map(node => ({node, top: node.scrollTop, left: node.scrollLeft}));
}

export function updateLiveView(root, markup) {
  const template = root.ownerDocument.createElement("template");
  template.innerHTML = markup;
  const scrollPositions = dashboardScrollPositions(root.host || root);
  patchChildren(root, template.content);
  for (const {node, top, left} of scrollPositions) {
    if (node.scrollTop !== top || node.scrollLeft !== left) {
      node.scrollTo({top, left, behavior: "instant"});
    }
  }
}
