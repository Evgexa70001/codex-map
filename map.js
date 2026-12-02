"use strict";

const directions = [
  ["Базовые навыки", "База", "#b8f49a", "Инструкции проекта, инженерные практики и наборы навыков."],
  ["План и контекст", "План", "#a8ccff", "Пойми код, собери контекст и разложи работу по шагам."],
  ["Несколько агентов", "Агенты", "#c5b3ff", "Распредели большую задачу между агентами и собери результаты."],
  ["Сайты и интерфейсы", "Сайты и UI", "#79e9d3", "От дизайна и анимации до базы данных и админ-панели."],
  ["Игры и графика", "Игры", "#ffcb91", "Движки, 2D и 3D-графика и подготовка игровых ассетов."],
  ["Приложения и боты", "Приложения", "#ffa894", "Мобильные приложения, Telegram-боты и автоматизация."],
  ["Тесты и выпуск", "Тесты", "#d9e788", "Проверь интерфейс, код и поведение приложения перед выпуском."],
  ["Изображения и видео", "Медиа", "#f7b3df", "Собери процесс генерации изображений и видео."],
  ["Документы и таблицы", "Документы", "#9fd3f5", "Работай с текстом, таблицами, презентациями и диаграммами."]
].map(([title, shortName, color, description], index) => {
  const section = document.getElementById("s" + index);
  const tools = Array.from(section.querySelectorAll("details"), card => ({
    card,
    title: card.querySelector("summary").firstChild.textContent.trim(),
    searchText: (card.textContent + " " + card.querySelector("a").getAttribute("href"))
      .toLocaleLowerCase("ru").replaceAll("ё", "е")
  }));
  return { title, shortName, color, description, section, tools };
});

const map = document.getElementById("interactive-map");
const field = document.getElementById("map-field");
const canvas = document.getElementById("map-lines");
const context = canvas.getContext("2d");
const reset = document.getElementById("reset-map");
const panelTitle = document.getElementById("panel-title");
const panelBack = document.getElementById("panel-back");
const panelDescription = document.getElementById("panel-description");
const panelList = document.getElementById("panel-list");
const panelLink = document.getElementById("panel-link");
const total = directions.reduce((sum, direction) => sum + direction.tools.length, 0);
const core = field.querySelector(".map-core");
const zoomIn = document.getElementById("zoom-in");
const zoomOut = document.getElementById("zoom-out");
const zoomLevel = document.getElementById("zoom-level");
const view = { zoom: 1, x: 0, y: 0 };
const nodeData = new WeakMap();
const pointers = new Map();
let hovered = null;
let frame = 0;
let moved = false;
let dragged = null;
let active = null;

function place(element, x, y) {
  element.style.left = x + "px";
  element.style.top = y + "px";
}

function toolPosition(direction, index) {
  const [x, y] = direction.origin;
  const angle = index * 2.4 + x * 7;
  const radius = Math.sqrt((index + 2) / (direction.tools.length + 1));
  return [x + Math.cos(angle) * radius * .143, y + Math.sin(angle) * radius * .163];
}

const positions = [
  [.25, .22], [.53, .16], [.81, .25], [.76, .52], [.83, .77],
  [.55, .82], [.26, .79], [.16, .49], [.39, .59]
];
directions.forEach((direction, index) => {
  direction.origin = positions[index];
  [direction.x, direction.y] = direction.origin;

  const node = document.createElement("button");
  node.type = "button";
  node.className = "direction-node";
  node.style.setProperty("--direction", direction.color);
  node.setAttribute("aria-label", direction.title);
  node.append(direction.shortName);
  node.addEventListener("click", () => selectDirection(active === direction ? null : direction));
  direction.node = node;
  nodeData.set(node, { node: direction, direction });
  field.append(node);

  direction.tools.forEach((tool, index) => {
    tool.origin = toolPosition(direction, index);
    const dot = document.createElement("a");
    dot.className = "tool-dot";
    dot.href = "#" + tool.card.id;
    dot.tabIndex = -1;
    dot.title = tool.title;
    dot.draggable = false;
    dot.dataset.label = tool.title;
    dot.setAttribute("aria-label", tool.title);
    dot.style.setProperty("--direction", direction.color);
    tool.dot = dot;
    nodeData.set(dot, { node: tool, direction });
    field.append(dot);
  });
});

function layoutTools() {
  const bounds = { width: field.clientWidth, height: field.clientHeight };
  if (!bounds.width || !bounds.height) return;
  const clearance = parseFloat(getComputedStyle(directions[0].tools[0].dot).width);
  const centers = [[.5, .47, core], ...directions.map(direction => [...direction.origin, direction.node])];
  const obstacles = centers.map(([x, y, element]) => {
    const halfWidth = (element.offsetWidth + clearance) / 2;
    const halfHeight = (element.offsetHeight + clearance) / 2;
    return {
      left: x * bounds.width - halfWidth,
      top: y * bounds.height - halfHeight,
      right: x * bounds.width + halfWidth,
      bottom: y * bounds.height + halfHeight
    };
  });
  const offsets = [[0, 0]];
  for (const distance of [8, 16, 24, 32, 45, 60]) {
    for (let step = 0; step < 8; step++) {
      const angle = step * Math.PI / 4;
      offsets.push([Math.cos(angle) * distance, Math.sin(angle) * distance]);
    }
  }

  for (const { tools } of directions) {
    for (const tool of tools) {
      const x = tool.origin[0] * bounds.width;
      const y = tool.origin[1] * bounds.height;
      const [dx, dy] = offsets.find(([dx, dy]) => {
        const left = x + dx;
        const top = y + dy;
        return left >= clearance / 2 && left <= bounds.width - clearance / 2 &&
          top >= clearance / 2 && top <= bounds.height - clearance / 2 &&
          obstacles.every(box => left < box.left || left > box.right || top < box.top || top > box.bottom);
      }) ?? offsets[0];
      tool.homeX = (x + dx) / bounds.width;
      tool.homeY = (y + dy) / bounds.height;
      obstacles.push({
        left: x + dx - clearance,
        top: y + dy - clearance,
        right: x + dx + clearance,
        bottom: y + dy + clearance
      });
    }
  }
  drawMap();
}

function drawMap() {
  const width = field.clientWidth;
  const height = field.clientHeight;
  if (!context || !width || !height) return;
  const scale = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(width * scale)) canvas.width = Math.round(width * scale);
  if (canvas.height !== Math.round(height * scale)) canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, height);
  const screenX = x => width * (.5 + (x - .5) * view.zoom) + view.x;
  const screenY = y => height * (.5 + (y - .5) * view.zoom) + view.y;
  const cx = screenX(.5);
  const cy = screenY(.47);
  place(core, cx, cy);
  const highlightedDirection = hovered?.direction ?? active;

  for (const direction of directions) {
    const x = screenX(direction.x);
    const y = screenY(direction.y);
    place(direction.node, x, y);
    const selected = direction === highlightedDirection;
    context.strokeStyle = direction.color + (selected ? "aa" : highlightedDirection ? "24" : "48");
    context.lineWidth = selected ? 2 : 1;
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(x, y);
    context.stroke();
    context.lineWidth = 1;
    for (const tool of direction.tools) {
      const tx = screenX(tool.homeX + (tool.x ?? 0));
      const ty = screenY(tool.homeY + (tool.y ?? 0));
      place(tool.dot, tx, ty);
      const highlighted = selected && (!hovered || hovered.node === direction || hovered.node === tool);
      context.strokeStyle = direction.color + (highlighted ? "9a" : highlightedDirection ? "19" : "32");
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(tx, ty);
      context.stroke();
    }
  }
}

function scheduleDraw() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    drawMap();
  });
}

function zoomTo(value, x = field.clientWidth / 2, y = field.clientHeight / 2) {
  const zoom = Math.max(.65, Math.min(3, value));
  const ratio = zoom / view.zoom;
  const dx = x - field.clientWidth / 2;
  const dy = y - field.clientHeight / 2;
  view.x = dx + (view.x - dx) * ratio;
  view.y = dy + (view.y - dy) * ratio;
  view.zoom = zoom;
  const label = Math.round(zoom * 100) + "%";
  if (zoomLevel.value !== label) zoomLevel.value = label;
  zoomIn.disabled = zoom >= 3;
  zoomOut.disabled = zoom <= .65;
  scheduleDraw();
}

function resetView() {
  zoomTo(1);
  view.x = 0;
  view.y = 0;
  for (const direction of directions) {
    [direction.x, direction.y] = direction.origin;
    for (const tool of direction.tools) {
      tool.x = 0;
      tool.y = 0;
    }
  }
}

function pointerPosition(event) {
  const bounds = field.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

field.addEventListener("pointerdown", event => {
  if (event.button !== 0 || pointers.size >= 2) return;
  if (!pointers.size) {
    moved = false;
    dragged = nodeData.get(event.target)?.node ?? null;
  }
  pointers.set(event.pointerId, pointerPosition(event));
  event.target.setPointerCapture(event.pointerId);
});

field.addEventListener("pointermove", event => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const next = pointerPosition(event);
  const dx = next.x - previous.x;
  const dy = next.y - previous.y;
  if (pointers.size === 1 && !moved && Math.hypot(dx, dy) < 5) return;
  moved = true;
  field.classList.add("dragging");
  if (pointers.size === 2) {
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)[1];
    const previousDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
    const distance = Math.hypot(next.x - other.x, next.y - other.y);
    if (previousDistance > 0) {
      zoomTo(view.zoom * distance / previousDistance, (previous.x + other.x) / 2, (previous.y + other.y) / 2);
    }
    view.x += dx / 2;
    view.y += dy / 2;
    dragged = null;
  } else if (dragged) {
    dragged.x = (dragged.x ?? 0) + dx / (field.clientWidth * view.zoom);
    dragged.y = (dragged.y ?? 0) + dy / (field.clientHeight * view.zoom);
  } else {
    view.x += dx;
    view.y += dy;
  }
  pointers.set(event.pointerId, next);
  scheduleDraw();
});

for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  field.addEventListener(type, event => {
    pointers.delete(event.pointerId);
    if (!pointers.size) field.classList.remove("dragging");
  });
}

field.addEventListener("click", event => {
  if (moved && event.detail > 0) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);

field.addEventListener("pointerover", event => {
  if (event.pointerType === "touch") return;
  hovered = nodeData.get(event.target) ?? null;
  scheduleDraw();
});
field.addEventListener("pointerleave", () => {
  hovered = null;
  scheduleDraw();
});

field.addEventListener("wheel", event => {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  const { x, y } = pointerPosition(event);
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? field.clientHeight : 1;
  zoomTo(view.zoom * Math.exp(-event.deltaY * unit * .004), x, y);
}, { passive: false });

field.addEventListener("keydown", event => {
  if (event.target !== field) return;
  const step = event.shiftKey ? 100 : 35;
  switch (event.key) {
    case "ArrowUp": view.y += step; break;
    case "ArrowDown": view.y -= step; break;
    case "ArrowLeft": view.x += step; break;
    case "ArrowRight": view.x -= step; break;
    case "+": case "=": zoomTo(view.zoom * 1.25); break;
    case "-": zoomTo(view.zoom / 1.25); break;
    case "0": resetView(); break;
    default: return;
  }
  event.preventDefault();
  scheduleDraw();
});

field.addEventListener("focusin", event => {
  const element = event.target;
  if (!nodeData.has(element) || !element.matches(":focus-visible")) return;
  const bounds = field.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  if (box.left < bounds.left || box.right > bounds.right ||
      box.top < bounds.top || box.bottom > bounds.bottom) {
    view.x += bounds.left + bounds.width / 2 - (box.left + box.width / 2);
    view.y += bounds.top + bounds.height / 2 - (box.top + box.height / 2);
    drawMap();
  }
});

zoomIn.addEventListener("click", () => zoomTo(view.zoom * 1.25));
zoomOut.addEventListener("click", () => zoomTo(view.zoom / 1.25));
document.getElementById("fit-map").addEventListener("click", resetView);

function selectDirection(direction) {
  const previous = active;
  const fromReset = document.activeElement === reset;
  const returnFocus = document.activeElement === reset || document.activeElement === panelBack;
  active = direction;
  reset.hidden = !direction;
  panelBack.hidden = !direction;
  panelTitle.textContent = direction?.title ?? "Направления";
  panelDescription.textContent = direction?.description ?? `${directions.length} направлений · ${total} инструментов`;
  panelLink.href = direction ? "#" + direction.section.id : "#catalog";
  panelLink.firstChild.textContent = direction ? "Раздел каталога " : "Открыть каталог ";
  panelList.replaceChildren();

  for (const entry of directions) {
    entry.node.setAttribute("aria-pressed", String(entry === active));
    entry.node.classList.toggle("muted", Boolean(active && entry !== active));
    for (const { dot } of entry.tools) {
      dot.classList.toggle("muted", Boolean(active && entry !== active));
    }
  }

  if (direction) {
    for (const tool of direction.tools) {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = "#" + tool.card.id;
      link.textContent = tool.title;
      row.append(link);
      panelList.append(row);
    }
  } else {
    for (const entry of directions) {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      if (entry === previous) button.dataset.previous = "";
      button.style.setProperty("--direction", entry.color);
      const count = document.createElement("span");
      count.textContent = entry.tools.length;
      count.className = "direction-count";
      button.append(entry.title, count);
      button.addEventListener("click", () => {
        selectDirection(entry);
        panelBack.focus();
      });
      row.append(button);
      panelList.append(row);
    }
  }

  panelList.scrollTop = 0;
  if (returnFocus && !direction) {
    const target = fromReset ? previous.node : panelList.querySelector("[data-previous]");
    target.focus();
  }
  drawMap();
}

reset.addEventListener("click", () => selectDirection(null));
panelBack.addEventListener("click", event => {
  event.preventDefault();
  selectDirection(null);
});
map.hidden = false;
layoutTools();
selectDirection(null);
new ResizeObserver(layoutTools).observe(field);

const searchControls = document.getElementById("search-tools");
const search = document.getElementById("tool-search");
const scope = document.getElementById("scope-filter");
const clear = document.getElementById("clear-search");
const status = document.getElementById("search-status");
const empty = document.getElementById("no-results");
const drawer = document.getElementById("tool-drawer");
let activeCard = null;
let returnFocus = null;

function filterTools() {
  const terms = search.value.toLocaleLowerCase("ru").replaceAll("ё", "е").trim().split(/\s+/).filter(Boolean);
  let matches = 0;
  clear.hidden = !search.value;

  for (const { section, tools } of directions) {
    let sectionMatches = 0;
    for (const { card, searchText } of tools) {
      const visible = (!scope.value || card.classList.contains(scope.value)) &&
        terms.every(term => searchText.includes(term));
      card.hidden = !visible;
      if (visible) sectionMatches++;
    }

    for (const grid of section.querySelectorAll(".nodes")) {
      grid.hidden = !grid.querySelector("details:not([hidden])");
      const heading = grid.previousElementSibling;
      if (heading?.matches("h3")) heading.hidden = grid.hidden;
    }
    section.hidden = sectionMatches === 0;
    matches += sectionMatches;
  }

  empty.hidden = matches !== 0;
  status.textContent = `Показано ${matches} из ${total}`;
}

function resetFilters() {
  search.value = "";
  scope.value = "";
  filterTools();
}

function openTool(card, trigger) {
  if (card.hidden) resetFilters();
  const summary = card.querySelector("summary");
  if (!drawer.showModal) {
    card.open = true;
    summary.focus();
    return;
  }

  const small = summary.querySelector("small");
  const [usage, setup] = card.querySelectorAll("p");
  const source = card.querySelector("a");
  const direction = directions[Number(card.id.split("-")[1])];
  document.getElementById("drawer-direction").textContent = direction.title;
  document.getElementById("drawer-title").textContent = summary.firstChild.textContent.trim();
  document.getElementById("drawer-type").textContent = small.firstChild.textContent.trim();
  document.getElementById("drawer-description").textContent = small.lastChild.textContent.trim();
  document.getElementById("drawer-stars").textContent = summary.querySelector(".repo-stars")?.textContent.trim() ?? "";
  document.getElementById("drawer-usage").textContent = usage.lastChild.textContent.trim();
  document.getElementById("drawer-setup").textContent = setup.lastChild.textContent.trim();
  document.getElementById("drawer-source").href = source.href;

  drawer.style.setProperty("--drawer-accent", direction.color);
  activeCard = card;
  returnFocus = trigger ?? summary;
  if (!drawer.open) drawer.showModal();
  drawer.scrollTop = 0;
}

function openFromPage(card, trigger) {
  const hash = "#" + card.id;
  if (location.hash !== hash) {
    history.scrollRestoration = "manual";
    history.pushState({ toolDrawer: true }, "", hash);
  }
  openTool(card, trigger);
}

function revealTarget() {
  const id = location.hash.slice(1);
  const card = /^tool-[0-8]-\d+$/.test(id) && document.getElementById(id);
  if (card) openTool(card);
  else {
    if (drawer.open) drawer.close();
    if (history.scrollRestoration === "manual") {
      requestAnimationFrame(() => { history.scrollRestoration = "auto"; });
    }
  }
}

if (drawer.showModal) {
  document.documentElement.classList.add("drawer-enabled");
  for (const { tools } of directions) {
    for (const { card } of tools) {
      const summary = card.querySelector("summary");
      summary.setAttribute("aria-haspopup", "dialog");
      summary.addEventListener("click", event => {
        event.preventDefault();
        openFromPage(card, summary);
      });
    }
  }
  drawer.addEventListener("click", event => {
    if (event.target !== drawer) return;
    const box = drawer.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) drawer.close();
  });
  drawer.addEventListener("close", () => {
    returnFocus?.focus({ preventScroll: true });
    if (activeCard && location.hash === "#" + activeCard.id) {
      if (history.state?.toolDrawer) history.back();
      else {
        const url = new URL(location.href);
        url.hash = "";
        history.replaceState(history.state, "", url);
      }
    }
    activeCard = null;
    returnFocus = null;
  });
}

searchControls.hidden = false;
search.addEventListener("input", filterTools);
scope.addEventListener("change", filterTools);
clear.addEventListener("click", () => {
  search.value = "";
  filterTools();
  search.focus();
});
document.addEventListener("click", event => {
  const link = event.target.closest("a[href^='#']");
  if (!link || link === panelBack || event.defaultPrevented || event.metaKey ||
      event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById(link.hash.slice(1));
  if (drawer.showModal && target?.matches(".nodes details")) {
    event.preventDefault();
    openFromPage(target, link);
    return;
  }
  if (target?.hidden || target?.closest(".stage[hidden]")) resetFilters();
  if (link.hash === location.hash) revealTarget();
});
window.addEventListener("hashchange", revealTarget);
filterTools();
revealTarget();
