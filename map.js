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
  const angle = (index / 9 - .25) * 2 * Math.PI;
  return { title, shortName, color, description, section, tools, angle };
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
let active = null;

function place(element, x, y) {
  element.style.left = (x * 100) + "%";
  element.style.top = (y * 100) + "%";
}

function toolPosition(direction, index) {
  const ring = index < 9 ? 0 : index < 17 ? 1 : 2;
  const offset = index - [0, 9, 17][ring];
  const progress = offset / [8, 7, 5][ring] - .5;
  const angle = direction.angle + progress * .59;
  const radius = [.94, .80, .44][ring] + (offset % 3 - 1) * .025;
  return [.5 + Math.cos(angle) * radius * .49, .5 + Math.sin(angle) * radius * .49];
}

for (const direction of directions) {
  direction.x = .5 + Math.cos(direction.angle) * .325;
  direction.y = .5 + Math.sin(direction.angle) * .32;

  const node = document.createElement("button");
  node.type = "button";
  node.className = "direction-node";
  node.style.setProperty("--direction", direction.color);
  node.setAttribute("aria-label", direction.title);
  node.append(direction.shortName);
  node.addEventListener("click", () => selectDirection(active === direction ? null : direction));
  place(node, direction.x, direction.y);
  direction.node = node;
  field.append(node);

  direction.tools.forEach((tool, index) => {
    tool.origin = toolPosition(direction, index);
    const dot = document.createElement("a");
    dot.className = "tool-dot";
    dot.href = "#" + tool.card.id;
    dot.tabIndex = -1;
    dot.title = tool.title;
    dot.setAttribute("aria-label", tool.title);
    dot.style.setProperty("--direction", direction.color);
    tool.dot = dot;
    field.append(dot);
  });
}

function layoutTools() {
  const bounds = field.getBoundingClientRect();
  const clearance = parseFloat(getComputedStyle(directions[0].tools[0].dot).width);
  const obstacles = [core, ...directions.map(direction => direction.node)].map(element => {
    const box = element.getBoundingClientRect();
    return {
      left: box.left - bounds.left - clearance / 2,
      top: box.top - bounds.top - clearance / 2,
      right: box.right - bounds.left + clearance / 2,
      bottom: box.bottom - bounds.top + clearance / 2
    };
  });
  const offsets = [[0, 0]];
  for (const distance of [8, 16, 24, 32]) {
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
      tool.x = (x + dx) / bounds.width;
      tool.y = (y + dy) / bounds.height;
      obstacles.push({
        left: x + dx - clearance,
        top: y + dy - clearance,
        right: x + dx + clearance,
        bottom: y + dy + clearance
      });
      place(tool.dot, tool.x, tool.y);
    }
  }
  drawMap();
}

function drawMap() {
  const { width, height } = field.getBoundingClientRect();
  if (!context || !width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  const cx = width / 2;
  const cy = height / 2;

  context.lineWidth = 1;
  context.strokeStyle = "#293241";
  context.setLineDash([2, 6]);
  for (const radius of [.17, .32, .47]) {
    context.beginPath();
    context.ellipse(cx, cy, width * radius, height * radius, 0, 0, 2 * Math.PI);
    context.stroke();
  }
  context.setLineDash([]);
  context.beginPath();
  context.moveTo(cx, 0);
  context.lineTo(cx, height);
  context.moveTo(0, cy);
  context.lineTo(width, cy);
  context.stroke();

  for (const direction of directions) {
    const x = direction.x * width;
    const y = direction.y * height;
    const selected = direction === active;
    context.strokeStyle = direction.color + (active && !selected ? "28" : "92");
    context.lineWidth = selected ? 2 : 1;
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(x, y);
    context.stroke();
    context.strokeStyle = direction.color + (active ? selected ? "64" : "15" : "42");
    context.lineWidth = 1;
    context.beginPath();
    for (const tool of direction.tools) {
      context.moveTo(x, y);
      context.lineTo(tool.x * width, tool.y * height);
    }
    context.stroke();
  }
}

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
