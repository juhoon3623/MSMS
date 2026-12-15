const navLinks = [...document.querySelectorAll("[data-route]")];
const screens = navLinks.map((link) => document.getElementById(link.dataset.route));
const details = document.getElementById("details");
const form = document.getElementById("measurement-form");
const pointSelect = form.elements.point;
const saveButton = form.querySelector('button[type="submit"]');
const saveStatus = document.getElementById("save-status");
let database;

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
  if (activeScreen.id === "home" && guide.open) rememberGuide();
  if (moveFocus) {
    activeScreen.querySelector("[tabindex]").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function formatMeasurement(value) {
  return value === null ? "미측정" : `${value.toLocaleString("ko-KR")} cm`;
}

const schoolSelect = document.getElementById("school");
const stopSelect = document.getElementById("stop");
const place = document.getElementById("place");
const instruction = document.getElementById("instruction");
const position = document.getElementById("position");
let measurements = [];
let records = [];
let detailPoint;
let stop;
let journeyKey;
let pickedLocation;

// Project a tap onto the closest segment and order it between its landmarks.
function pickLocation(event) {
  if (!stop.trace) return;
  const rect = event.currentTarget.getBoundingClientRect();
  const trace = fitTrace(stop.trace);
  let best;
  for (let i = 1; i < trace.length; i++) {
    const [x, y] = trace[i-1];
    const dx = trace[i][0] - x;
    const dy = trace[i][1] - y;
    const vx = dx * rect.width / 500;
    const vy = dy * rect.height / 300;
    const px = event.clientX - rect.left - x * rect.width / 500;
    const py = event.clientY - rect.top - y * rect.height / 300;
    const fraction = Math.max(0, Math.min(1, (px * vx + py * vy) / (vx * vx + vy * vy)));
    const distance = Math.hypot(px - fraction * vx, py - fraction * vy);
    if (distance > 18 || distance >= (best?.distance ?? Infinity)) continue;
    const anchors = [0, ...stop.landmarks.map(([vertex]) => vertex), trace.length - 1];
    const next = anchors.findIndex(vertex => vertex >= i);
    const start = anchors[next - 1];
    const order = next - 1 + (i - 1 + fraction - start) / (anchors[next] - start);
    best = { distance, x: x + fraction * dx, y: y + fraction * dy, order };
  }
  if (!best) return;
  pointSelect.value = "";
  fillRegistration();
  pickedLocation = { x: best.x, y: best.y, order: best.order };
  position.value = measurements.find(item => item.order > best.order)?.key ?? "";
  position.disabled = true;
  location.hash = "register";
}

document.getElementById("routes").addEventListener("click", pickLocation);

// Fit the traced walking line without changing its proportions.
function traceFrame(trace) {
  const xs = trace.map(([x]) => x);
  const ys = trace.map(([,y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const scale = Math.min(370 / width, 190 / height);
  const project = ([x,y]) => [
    250 + (x - left - width / 2) * scale,
    150 + (y - top - height / 2) * scale,
  ];
  return { scale, project };
}

function fitTrace(trace) {
  return trace.map(traceFrame(trace).project);
}

// Match the background reference and the four captures at the school gate.
function drawSurroundings() {
  const layer = document.getElementById("surroundings");
  layer.replaceChildren();
  if (!stop.trace) return;
  const { scale, project } = traceFrame(stop.trace);
  const [gateX, gateY] = project(stop.trace[0]);
  const ratio = scale / stop.mapScale;
  const background = document.createElement("img");
  background.src = "jeongdong-map.svg";
  background.alt = "";
  background.style.width = 2000 * ratio / 5 + "%";
  background.style.height = 1300 * ratio / 3 + "%";
  layer.append(background);
  function place(element, x, y) {
    element.style.left = (gateX + (x - 755) * ratio) / 5 + "%";
    element.style.top = (gateY + (y - 221) * ratio) / 3 + "%";
  }
  place(background, -400, -200);
  const labels = [
    [1040, 125, "정동고등학교"], [227, 621, "LG물류센터"],
    [609, 673, "율하시티프라디움"], [973, 433, "지니해피안 실버타운"],
    [1127, 677, "용계로1길"], [stop.id === "lg-opposite" ? 870 : 605, stop.id === "lg-opposite" ? 900 : 786, "반야월로"], [536, 293, "연우사"],
  ];
  for (const [x,y,name] of labels) {
    if (stop.id === "lg-front" && name === "용계로1길") continue;
    const label = document.createElement("span");
    label.textContent = name;
    place(label, x, y);
    label.style.left = "clamp(10%, " + label.style.left + ", 90%)";
    layer.append(label);
  }
}

document.getElementById("show-route").onclick = () => {
  const view = document.getElementById("route-view");
  view.querySelector("h2").focus({ preventScroll: true });
  view.scrollIntoView({ block: "start" });
};

function renderMap(school) {
  const map = document.querySelector(".map");
  const canvas = document.getElementById("routes");
  const path = stop.trace ? fitTrace(stop.trace).flat() : stop.path;
  map.classList.toggle("jeongdong", Boolean(stop.trace));
  drawSurroundings();
  document.querySelector(".dashboard h2").textContent = stop.name + " 방면";
  document.querySelector(".map-hint").textContent = stop.trace
    ? "네이버 지도 도보 검색 기준 · " + stop.distance + "m · " + stop.minutes + "분 · 횡단보도 1회 (교내 구간 포함)"
    : "가상 경로입니다. 번호를 눌러 측정값을 확인하세요.";
  const start = map.querySelector(".start");
  const end = map.querySelector(".end");
  start.textContent = "정문";
  end.textContent = stop.name;
  start.style.left = path[0] / 5 + "%";
  start.style.top = path[1] / 3 + "%";
  end.style.left = path.at(-2) / 5 + "%";
  end.style.top = path.at(-1) / 3 + "%";
  map.setAttribute("aria-label", school.name + " 정문에서 " + stop.name + "까지의 도보 경로");
  const ctx = canvas.getContext("2d");
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, 500, 300);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(path[0], path[1]);
  for (let i = 2; i < path.length; i += 2) ctx.lineTo(path[i], path[i + 1]);
  ctx.strokeStyle = "white";
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.strokeStyle = "#176429";
  ctx.lineWidth = 6;
  ctx.stroke();
  for (const i of [0, path.length - 2]) {
    ctx.beginPath();
    ctx.arc(path[i], path[i+1], 8, 0, Math.PI * 2);
    ctx.fillStyle = "#163300";
    ctx.fill();
  }
}

function selectJourney() {
  const school = schools[schoolSelect.selectedIndex];
  stop = school.stops[stopSelect.selectedIndex];
  journeyKey = school.id + "/" + stop.id + "/";
  document.querySelector(".disclosure").textContent = stop.path
    ? "가상 학교의 경로와 측정값입니다."
    : "정문부터 도보 경로를 표시합니다. 휠체어 통행 여부는 미확인입니다. 번호를 누르면 측정값을 확인하고, 초록색 길을 누르면 해당 위치에 턱이나 좁은 곳을 등록할 수 있습니다.";
  saveStatus.textContent = database ? "" : "이 브라우저에서는 기록을 저장할 수 없습니다.";
  document.querySelector(".buses").hidden = !school.buses;
  const buses = document.getElementById("bus-numbers");
  buses.replaceChildren();
  const busKey = "nurigil.bus." + school.id;
  let preferredBus;
  try {
    preferredBus = localStorage.getItem(busKey);
  } catch {
    // The selection still works for the current screen.
  }
  for (const number of school.buses ?? []) {
    const button = document.createElement("button");
    button.textContent = number;
    button.setAttribute("aria-label", number + "번 버스");
    button.setAttribute("aria-pressed", number === preferredBus);
    button.onclick = () => {
      preferredBus = preferredBus === number ? "" : number;
      for (const item of buses.children) {
        item.setAttribute("aria-pressed", item.textContent === preferredBus);
      }
      try {
        localStorage.setItem(busKey, preferredBus);
      } catch {
        // Keep the current selection visible.
      }
    };
    buses.append(button);
  }
  for (const label of document.querySelectorAll(".journey")) {
    label.textContent = school.name + " 정문 → " + stopSelect.selectedOptions[0].text;
  }
  try {
    localStorage.setItem("nurigil.journey", JSON.stringify([school.id, stop.id]));
  } catch {
    // The browser may block preference storage.
  }
  renderMap(school);
  renderPoints();
}

function populateStops(preferred) {
  const school = schools[schoolSelect.selectedIndex];
  stopSelect.replaceChildren();
  for (const item of school.stops) {
    stopSelect.add(new Option(item.direction ? item.name + " · " + item.direction : item.name, item.id, false, item.id === preferred));
  }
  selectJourney();
}

function openDetails(point, trigger) {
  detailPoint = point;
  document.getElementById("detail-instruction").textContent = point.instruction || "";
  document.getElementById("detail-title").textContent = `${point.id} · ${point.name}`;
  document.getElementById("detail-width").textContent = formatMeasurement(point.width);
  document.getElementById("detail-curb").textContent = formatMeasurement(point.curb);
  document.getElementById("detail-date").textContent = point.date || "미등록";

  const photoFrame = document.getElementById("detail-photo");
  let photoUrl;
  if (point.photo) {
    const photo = document.createElement("img");
    photoUrl = point.photo instanceof Blob ? URL.createObjectURL(point.photo) : null;
    photo.src = photoUrl ?? point.photo;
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
  details.addEventListener("close", () => {
    trigger.classList.remove("selected");
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, { once: true });
}

function pointButton(point, text) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", () => openDetails(point, button));
  return button;
}

function renderPoints() {
  if (stop.path) {
    measurements = stop.points.map(([id,x,y,width,curb,name]) => {
      const key = journeyKey + id;
      const saved = records.find(item => item.id === key);
      return { x, y, width, curb, name, ...saved, key };
    });
  } else {
    const trace = fitTrace(stop.trace);
    const landmarks = stop.landmarks.map(([vertex, name], index) => {
      const key = journeyKey + "landmark/" + vertex;
      const [x,y] = trace[vertex];
      const saved = records.find(item => item.id === key);
      return { name, width: null, curb: null, ...saved, key, x, y, order: index + 1 };
    });
    measurements = records.filter(item => item.id.startsWith(journeyKey + "waypoint/"))
      .concat(landmarks)
      .sort((a, b) => a.order - b.order)
      .map(item => ({ ...item, key: item.key ?? item.id }));
  }

  const markers = document.getElementById("markers");
  const list = document.getElementById("points");
  const itinerary = document.getElementById("itinerary");
  markers.replaceChildren();
  list.replaceChildren();
  itinerary.replaceChildren();
  pointSelect.replaceChildren();
  if (!stop.path) pointSelect.add(new Option("새 지점 추가", ""));
  document.querySelector(".add-point").hidden = Boolean(stop.path);
  document.querySelector(".no-points").hidden = measurements.length > 0;

  function addLabel(text) {
    const label = document.createElement("p");
    label.textContent = text;
    itinerary.append(label);
  }
  addLabel(schoolSelect.selectedOptions[0].text + " 정문");

  for (const [index, point] of measurements.entries()) {
    point.id = String(index + 1);
    const title = point.id + " · " + point.name;
    if (point.x !== undefined) {
      const marker = pointButton(point, point.id);
      marker.className = point.curb > 0 ? "marker raised" : "marker A";
      marker.setAttribute("aria-label", title);
      marker.style.setProperty("--x", point.x / 5);
      marker.style.setProperty("--y", point.y / 3);
      markers.append(marker);
    }
    function makeStep() {
      const button = pointButton(point, point.name);
      const number = document.createElement("span");
      number.className = "step-number";
      number.textContent = point.id;
      button.prepend(number);
      if (point.instruction) {
        const note = document.createElement("small");
        note.textContent = point.instruction;
        button.append(note);
      }
      const summary = document.createElement("small");
      summary.textContent = "턱 " + formatMeasurement(point.curb) + " · 통과 폭 " + formatMeasurement(point.width);
      if (point.curb > 0) summary.className = "curb";
      button.append(summary);
      return button;
    }
    itinerary.append(makeStep());
    const entry = document.createElement("li");
    entry.append(makeStep());
    list.append(entry);
    pointSelect.add(new Option(title, point.key));
  }
  addLabel(stopSelect.selectedOptions[0].text);
  fillRegistration();
}

function selectedPoint() {
  return measurements.find(point => point.key === pointSelect.value);
}

function fillRegistration() {
  const point = selectedPoint();
  pickedLocation = null;
  position.disabled = point?.x !== undefined;
  const fixed = Boolean(stop.path || point?.key.startsWith(journeyKey + "landmark/"));
  document.getElementById("waypoint-fields").hidden = fixed;
  place.required = !fixed;
  place.value = point?.name ?? "";
  instruction.value = point?.instruction ?? "";
  position.replaceChildren();
  for (const item of measurements) {
    if (item !== point) position.add(new Option(item.name + " 전", item.key));
  }
  position.add(new Option("정류장 직전", ""));
  position.value = measurements.find(item => item.order > point?.order)?.key ?? "";
  form.elements.width.value = point?.width ?? "";
  form.elements.curb.value = point?.curb ?? "";
  form.elements.date.value = point?.date ?? "";
  form.elements.photo.value = "";
}

document.querySelector(".add-point").onclick = () => {
  pointSelect.value = "";
  fillRegistration();
};
place.oninput = () => place.setCustomValidity("");
pointSelect.addEventListener("change", fillRegistration);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saveButton.disabled || form.hidden) return;

  const point = selectedPoint();
  const changes = {
    id: point?.key ?? journeyKey + "waypoint/" + crypto.randomUUID(),
    width: form.elements.width.value === "" ? null : form.elements.width.valueAsNumber,
    curb: form.elements.curb.value === "" ? null : form.elements.curb.valueAsNumber,
    date: form.elements.date.value,
  };
  if (!document.getElementById("waypoint-fields").hidden) {
    if (!place.value.trim()) {
      place.setCustomValidity("위치를 입력해 주세요.");
      place.reportValidity();
      return;
    }
    const others = measurements.filter(item => item !== point);
    const next = others[position.selectedIndex];
    const previous = others[position.selectedIndex - 1];
    changes.order = next ? ((previous?.order ?? 0) + next.order) / 2 : (previous?.order ?? 0) + 1;
    if (pickedLocation) Object.assign(changes, pickedLocation);
    else if (point?.x !== undefined) changes.order = point.order;
    changes.name = place.value.trim();
    changes.instruction = instruction.value.trim();
  }
  const [photo] = form.elements.photo.files;
  if (photo) changes.photo = photo;

  saveButton.disabled = true;
  saveStatus.textContent = "저장 중입니다.";
  try {
    const saved = await saveMeasurement(database, changes);
    records = records.filter(item => item.id !== saved.id);
    records.push(saved);
    if (!saved.id.startsWith(journeyKey)) return;
    renderPoints();
    saveStatus.textContent = "";
    if (location.hash === "#register") location.hash = "home";
  } catch {
    saveStatus.textContent = "저장하지 못했습니다. 브라우저 저장 공간을 확인하고 다시 시도해 주세요.";
  } finally {
    saveButton.disabled = false;
  }
});

document.getElementById("edit").onclick = () => {
  details.close();
  pointSelect.value = detailPoint.key;
  fillRegistration();
  location.hash = "register";
};

async function initialize() {
  let preferred = [];
  try {
    const stored = JSON.parse(localStorage.getItem("nurigil.journey"));
    if (Array.isArray(stored)) preferred = stored;
  } catch {
    // Use the first available journey.
  }
  for (const school of schools) {
    schoolSelect.add(new Option(school.name, school.id, false, school.id === preferred[0]));
  }
  schoolSelect.disabled = true;
  stopSelect.disabled = true;
  try {
    database = await openMeasurementDatabase();
    records = await readMeasurements(database);
    saveButton.disabled = false;
  } catch {
    database = null;
  }
  populateStops(preferred[1]);
  schoolSelect.onchange = () => populateStops();
  stopSelect.onchange = selectJourney;
  schoolSelect.disabled = false;
  stopSelect.disabled = false;
}

const guide = document.getElementById("guide");
function rememberGuide() {
  try {
    localStorage.setItem("nurigil.guideSeen", "true");
  } catch {
    // The guide remains usable when browser storage is blocked.
  }
}

try {
  guide.open = !localStorage.getItem("nurigil.guideSeen");
} catch {
  guide.open = true;
}

showScreen(false);
window.addEventListener("hashchange", () => showScreen(true));
initialize();
