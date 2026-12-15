const navLinks = [...document.querySelectorAll("[data-route]")];
const screens = navLinks.map((link) => document.getElementById(link.dataset.route));
const details = document.getElementById("details");
const form = document.getElementById("measurement-form");
const pointSelect = form.elements.point;

function showScreen(moveFocus) {
  const route = location.hash.slice(1);
  const activeScreen = screens.find((screen) => screen.id === route) ?? screens[0];
  for (const screen of screens) {
    screen.hidden = screen !== activeScreen;
  }
  for (const link of navLinks) {
    if (link.dataset.route === activeScreen.id) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }
  if (moveFocus) activeScreen.querySelector("[tabindex]").focus();
}

function formatMeasurement(value) {
  return value === null ? "미측정" : `${value.toLocaleString("ko-KR")} cm`;
}

function summarize(route, field, aggregate) {
  const values = measurements
    .filter((point) => point.route === route && point[field] !== null)
    .map((point) => point[field]);
  return values.length ? aggregate(...values) : null;
}

function addTableCell(row, value, note, header = false) {
  const cell = document.createElement(header ? "th" : "td");
  if (header) cell.scope = "row";
  const text = document.createElement("strong");
  text.textContent = value;
  cell.append(text);
  if (note) {
    const detail = document.createElement("small");
    detail.textContent = note;
    cell.append(detail);
  }
  row.append(cell);
}

function renderComparison() {
  const rows = routes.map((route) => {
    const row = document.createElement("tr");
    const width = summarize(route.id, "width", Math.min);
    const curb = summarize(route.id, "curb", Math.max);
    row.classList.toggle("partial", Boolean(route.unsurveyed));
    addTableCell(row, `경로 ${route.id}`, route.unsurveyed && "미조사 구간 있음", true);
    addTableCell(row, formatMeasurement(width), route.unsurveyed && width !== null && "조사 구간 기준");
    addTableCell(row, formatMeasurement(curb), route.unsurveyed && curb !== null && "조사 구간 기준");
    return row;
  });
  document.getElementById("comparison").replaceChildren(...rows);
}

function drawMap() {
  const ctx = document.getElementById("routes").getContext("2d");
  ctx.scale(2, 2);
  ctx.lineJoin = "round";

  function line(points, color, width, dash = []) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  }

  for (let x = 50; x < 400; x += 57) line([[x, 10], [x, 270]], "#ddd", 1);
  for (let y = 38; y < 260; y += 50) line([[10, y], [390, y]], "#ddd", 1);

  for (const route of routes) {
    if (route.unsurveyed) {
      for (const surveyed of [route.path, route.surveyedEnd]) {
        line(surveyed, "#666", 6);
        line(surveyed, "#f3f3f3", 2);
      }
      line(route.unsurveyed, "#444", 4, [8, 6]);
    } else {
      line(route.path, "#292929", 5);
    }
  }

  for (const [x, y] of [[52, 144], [350, 142]]) {
    ctx.beginPath();
    ctx.fillStyle = "#292929";
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function openDetails(point, trigger) {
  document.getElementById("detail-title").textContent = `경로 ${point.route} · 측정 지점 ${point.id}`;
  document.getElementById("detail-width").textContent = formatMeasurement(point.width);
  document.getElementById("detail-curb").textContent = formatMeasurement(point.curb);
  document.getElementById("detail-date").textContent = point.date || "미등록";

  const photoFrame = document.getElementById("detail-photo");
  if (point.photo) {
    const photo = document.createElement("img");
    photo.src = point.photo;
    photo.alt = `측정 지점 ${point.id} 현장 사진`;
    photoFrame.replaceChildren(photo);
  } else {
    const label = document.createElement("strong");
    label.textContent = "현장 사진";
    const status = document.createElement("small");
    status.textContent = "사진 미등록";
    photoFrame.replaceChildren(label, status);
  }

  trigger.classList.add("selected");
  details.showModal();
  details.addEventListener("close", () => trigger.classList.remove("selected"), { once: true });
}

function pointButton(point, text) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", () => openDetails(point, button));
  return button;
}

function renderPoints() {
  const markers = document.getElementById("markers");
  const list = document.getElementById("points");
  for (const point of measurements) {
    const marker = pointButton(point, point.id);
    marker.className = "marker";
    marker.setAttribute("aria-label", `경로 ${point.route} 측정 지점 ${point.id}`);
    marker.style.setProperty("--x", point.x / 4);
    marker.style.setProperty("--y", point.y / 2.8);
    markers.append(marker);

    const entry = document.createElement("li");
    entry.append(pointButton(point, `경로 ${point.route} · 측정 지점 ${point.id}`));
    list.append(entry);
    pointSelect.add(new Option(`경로 ${point.route} · ${point.id}`, point.id));
  }
}

function selectedPoint() {
  return measurements.find((point) => point.id === pointSelect.value);
}

function fillRegistration() {
  const point = selectedPoint();
  form.elements.width.value = point.width ?? "";
  form.elements.curb.value = point.curb ?? "";
  form.elements.date.value = point.date;
  form.elements.photo.value = "";
}

pointSelect.addEventListener("change", fillRegistration);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const point = selectedPoint();
  point.width = form.elements.width.value === "" ? null : form.elements.width.valueAsNumber;
  point.curb = form.elements.curb.value === "" ? null : form.elements.curb.valueAsNumber;
  point.date = form.elements.date.value;

  const [photo] = form.elements.photo.files;
  if (photo) {
    if (point.photo) URL.revokeObjectURL(point.photo);
    point.photo = URL.createObjectURL(photo);
  }

  fillRegistration();
  renderComparison();
  location.hash = "list";
});

drawMap();
renderComparison();
renderPoints();
fillRegistration();
showScreen(false);
window.addEventListener("hashchange", () => showScreen(true));
