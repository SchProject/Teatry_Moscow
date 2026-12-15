// ===== app.js =====
// Логика приложения. Страницы разделены на экраны и разделены
// «ветвлениями» — вложенными вкладками внутри страницы театра.
// Навигация построена на hash-маршрутах, чтобы у каждой страницы
// был свой адрес и работали кнопки «Назад/Вперёд» браузера.

let currentTheaterId = null;       // открытый театр
let currentTab = "about";          // активная вкладка театра: about | schedule
let currentSort = "age";           // сортировка списка: age | day

// ---------- Сортировка ----------
// age — от младшего возраста (0+ → 12+)
// day — по дню ближайшего спектакля: сегодня → завтра → …,
//       внутри дня — по времени; при равенстве — по алфавиту.
// Сортировка детерминированная: при повторном рендере порядок не «пляшет».

let dayDiffCache = null; // «сегодня» считается один раз за рендер

function resetDayCache() {
  dayDiffCache = new Date();
  dayDiffCache.setHours(0, 0, 0, 0);
}

// Ключ ближайшего спектакля театра: [дней до спектакля, минуты, название]
function nextShowKey(t) {
  const src = upcoming(t);
  if (!src.length) return null;
  let best = null;
  for (const s of src) {
    const ms = new Date(s.date + "T00:00:00") - dayDiffCache;
    const days = Math.floor(ms / 86400000);
    if (days < 0) continue;                       // прошедшие даты не учитываем
    const key = [days, +((s.time || "00:00").replace(":", "")), s.title];
    if (!best || key[0] < best[0] ||
        (key[0] === best[0] && key[1] < best[1]) ||
        (key[0] === best[0] && key[1] === best[1] && key[2] < best[2])) {
      best = key;
    }
  }
  return best;
}

function sortTheaters(list) {
  resetDayCache();
  const cache = new Map();
  const keyOf = t => {
    if (!cache.has(t.id)) cache.set(t.id, nextShowKey(t));
    return cache.get(t.id);
  };
  return [...list].sort((x, y) => {
    if (currentSort === "age") {
      const d = (x.age ?? 0) - (y.age ?? 0);
      return d !== 0 ? d : x.name.localeCompare(y.name, "ru");
    }
    const kx = keyOf(x), ky = keyOf(y);
    if (!kx || !ky) return !kx ? 1 : !ky ? -1 : 0;   // без дат — в конец списка
    for (let i = 0; i < 3; i++) {                     // день → время → название
      if (kx[i] !== ky[i]) return kx[i] < ky[i] ? -1 : 1;
    }
    return 0;
  });
}

// ---------- Реальные афиши: открытый API KudaGo ----------
// Запрашиваем театральные события Москвы на ближайшие 21 день и сопоставляем
// их с театрами базы по названию площадки. Если запрос не удался (нет сети,
// API недоступен) — показываем демонстрационное расписание из data.js.
const KUDAGO_API = "https://kudago.com/public-api/v1.4/events/";
const REAL_DAYS = 21;
let realEventsLoaded = false;

function normName(s) {
  return (s || "").toLowerCase()
    .replace(/[«»"']/g, "")
    .replace(/им\.?|имени/g, "")
    .replace(/[^a-zа-яё0-9]/g, "");
}

async function loadRealEvents() {
  const since = Math.floor(Date.now() / 1000);
  const until = since + REAL_DAYS * 86400;
  const fields = "id,title,age_restriction,dates,place,site_url";
  const base = `${KUDAGO_API}?location=msk&categories=theatre&order_by=actual` +
               `&fields=${fields}&expand=place&page_size=50`;
  const events = [];
  let url = `${base}&actual_since=${since}&actual_until=${until}`;
  for (let page = 0; page < 4 && url; page++) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("API " + resp.status);
    const data = await resp.json();
    events.push(...(data.results || []));
    url = data.next;
  }

  THEATERS.forEach(t => t.kudagoEvents = []);
  const normTheater = new Map(THEATERS.map(t => [normName(t.name), t]));
  events.forEach(ev => {
    const pn = normName((ev.place || {}).title);
    if (!pn) return;
    let th = normTheater.get(pn);
    if (!th) {
      for (const [nn, t] of normTheater) {
        if (nn.includes(pn) || pn.includes(nn)) { th = t; break; }
      }
    }
    if (!th) return;
    const d = (ev.dates && ev.dates[0] && ev.dates[0].start)
      ? new Date(ev.dates[0].start * 1000) : null;
    th.kudagoEvents.push({
      date: d ? d.toISOString().slice(0, 10) : null,
      time: d ? d.toTimeString().slice(0, 5) : "",
      title: ev.title,
      age: ev.age_restriction || null,
      url: ev.site_url || null
    });
  });
  realEventsLoaded = true;
  refreshSchedules();
}

// ---------- Автоматическое обновление расписаний ----------
// Даты демо-расписания вычисляются от текущей недели; если загружены
// реальные афиши — они используются вместо демо.
function nearestDateForDow(dow) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return new Date(today.getTime() + ((dow - today.getDay() + 7) % 7) * 86400000);
}

function refreshSchedules() {
  THEATERS.forEach(t => {
    if (realEventsLoaded && t.kudagoEvents && t.kudagoEvents.length) {
      t.realSchedule = true; // реальные афиши: дата уже в событии
    } else {
      t.realSchedule = false;
      t.schedule.forEach(s => {
        s.date = nearestDateForDow(s.dow).toISOString().slice(0, 10);
      });
    }
  });
  const stamp = document.getElementById("last-updated");
  if (stamp) {
    const real = THEATERS.filter(t => t.realSchedule).length;
    stamp.textContent = real
      ? `Расписание обновлено: ${new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })} • реальные афиши KudaGo для ${real} театров`
      : "Расписание обновлено: " + new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }
  if (currentTheaterId !== null && currentTab === "schedule") showTheater(currentTheaterId, "schedule");
  renderTheaterList("theater-list", THEATERS);
}

// Прошёл ли спектакль: считается прошедшим, только когда с его начала
// прошло 30 минут (представление ещё идёт — в списке остаётся).
const SHOW_GRACE_MINUTES = 30;

function isPast(s) {
  if (!s.date) return false;
  const d = new Date(s.date + "T" + (s.time || "23:59") + ":00");
  d.setMinutes(d.getMinutes() + SHOW_GRACE_MINUTES);
  return d < new Date();
}

// Спектакли, которые ещё не завершились (с начала не прошло 30 минут)
function upcoming(t) {
  return (t.realSchedule ? t.kudagoEvents : t.schedule).filter(s => s.date && !isPast(s));
}

// Ближайший (по дате и времени) спектакль театра
function nearestShow(t) {
  const src = upcoming(t);
  if (!src.length) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const key = s => new Date(s.date + "T00:00:00") - today
                 + +((s.time || "00:00").replace(":", "")) * 60000;
  return src.reduce((a, b) => key(a) <= key(b) ? a : b);
}

function renderTheaterList(listElementId, theaters) {
  const ul = document.getElementById(listElementId);
  ul.innerHTML = "";
  theaters = sortTheaters(theaters);
  if (theaters.length === 0) {
    ul.innerHTML = "<li>Ничего не найдено 🤷</li>";
    return;
  }
  theaters.forEach(t => {
    const li = document.createElement("li");
    li.innerHTML = `
      <h3>${t.name}</h3>
      <div class="meta">📍 ${t.address} • м. ${t.metro}</div>
      ${(() => { const s = nearestShow(t); return s ? `<div class="meta next-show">🎬 ${formatDate(s.date)}, ${s.time} — «${s.title}» • ${t.age ?? 0}+</div>` : ""; })()}
    `;
    li.onclick = () => go(`theater/${t.id}`);
    ul.appendChild(li);
  });
}

// ---------- Страница театра: три ветки ----------
function renderAboutTab(t) {
  return `
    <div class="tab-pane">
      <p class="meta">📍 ${t.address} • м. ${t.metro}</p>
      <p>${t.description}</p>
      <p><a href="${t.site}" target="_blank">Официальный сайт театра ↗</a></p>
      <h3>Что особенного</h3>
      <ul class="feature-list">
        ${t.features.map(f => `<li>${f}</li>`).join("")}
      </ul>
      <p class="meta">🏷 Тип: ${t.kind} • Возраст: <span class="age-badge">${t.age ?? 0}+</span></p>
    </div>`;
}

function renderScheduleTab(t) {
  const src = upcoming(t)
    .sort((x, y) => { // хронологический порядок: ближайшие спектакли сверху
      const d = x.date.localeCompare(y.date);
      if (d !== 0) return d;
      return (x.time || "").localeCompare(y.time || "");
    });
  const rows = src.map(s => `
    <tr>
      <td>${formatDate(s.date)}</td>
      <td>${s.time || "—"}</td>
      <td>${s.title}${s.age ? ` <span class="age-badge">${s.age}</span>` : ""}${s.url ? ` <a class="ev-link" href="${s.url}" target="_blank">↗</a>` : ""}</td>
    </tr>`).join("");
  return `
    <div class="tab-pane">
      <table class="schedule-table">
        <tr><th>Дата</th><th>Время</th><th>Спектакль</th></tr>
        ${rows}
      </table>
      <p class="meta">${t.realSchedule
        ? "Данные афиш — открытый API KudaGo. Билеты — на сайте театра или по ссылке рядом с спектаклем."
        : "Афиша демонстрационная (учебный проект) — актуальное расписание смотрите на сайте театра."}</p>
    </div>`;
}

function showTheater(id, tab) {
  const t = THEATERS.find(x => x.id === id);
  if (!t) return false;
  currentTheaterId = id;
  currentTab = tab || "about";

  const pane = { about: renderAboutTab, schedule: renderScheduleTab }[currentTab](t);

  document.getElementById("detail-content").innerHTML = `
    <h2>${t.name}</h2>
    <nav class="subtabs">
      <button class="subtab ${currentTab === "about" ? "active" : ""}"    onclick="go('theater/${t.id}/about')">О театре</button>
      <button class="subtab ${currentTab === "schedule" ? "active" : ""}" onclick="go('theater/${t.id}/schedule')">Расписание</button>

    </nav>
    ${pane}
  `;
  switchScreen("screen-detail");
  return true;
}

function renderScheduleTabOnly(id) { renderScheduleTab; } // (заглушка не используется)

// ---------- Умный поиск ----------
// Ищет по названию театра, описанию, типу, метро, названиям спектаклей
// и возрастной метке. Подсвечивает совпадения и показывает счётчик.
function highlight(text, q) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return text;
  return text.slice(0, i) + "<mark>" + text.slice(i, i + q.length) + "</mark>" + text.slice(i + q.length);
}

function smartSearch(q) {
  q = q.trim().toLowerCase();
  if (!q) return { found: [], q: "" };
  const found = THEATERS.filter(t => {
    const inName = t.name.toLowerCase().includes(q);
    const inDesc = t.description.toLowerCase().includes(q);
    const inKind = t.kind.toLowerCase().includes(q);
    const inMetro = t.metro.toLowerCase().includes(q);
    const inAge = ((t.age ?? 0) + "+").includes(q);
    const inShow = t.schedule.some(s => s.title.toLowerCase().includes(q));
    return inName || inDesc || inKind || inMetro || inAge || inShow;
  });
  return { found, q };
}

let searchDebounce = null;
document.getElementById("search-input").addEventListener("input", e => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => runSearch(e.target.value), 150);
});

function runSearch(value) {
  const { found, q } = smartSearch(value);
  const ul = document.getElementById("search-results");
  const count = document.getElementById("search-count");
  if (!q) {
    count.textContent = "";
    renderTheaterList("search-results", []);
    return;
  }
  count.textContent = found.length
    ? `Найдено театров: ${found.length}` + (found.length <= 3 ? " — попробуйте более общий запрос 🙂" : "")
    : "Ничего не найдено. Попробуйте «кукольный», «музыкальный», название метро или возраст 0+";
  ul.innerHTML = "";
  found.sort((x, y) => (x.age ?? 0) - (y.age ?? 0));
  found.forEach(t => {
    const li = document.createElement("li");
    li.innerHTML = `
      <h3>${highlight(t.name, q)} <span class="age-badge">${t.age ?? 0}+</span></h3>
      <div class="meta">📍 ${highlight(t.address, q)} • м. ${highlight(t.metro, q)} • ${t.kind}</div>
      ${(() => { const s = nearestShow(t); return s ? `<div class="meta next-show">🎬 ${formatDate(s.date)}, ${s.time} — «${s.title}»</div>` : ""; })()}
    `;
    li.onclick = () => go(`theater/${t.id}`);
    ul.appendChild(li);
  });
}

// Быстрые теги
document.querySelectorAll(".qt").forEach(btn => {
  btn.onclick = () => {
    const inp = document.getElementById("search-input");
    inp.value = btn.dataset.q;
    runSearch(inp.value);
  };
});

// ---------- Сортировка ----------
function setSort(mode) {
  currentSort = mode;
  document.querySelectorAll(".sort-btn").forEach(b =>
    b.classList.toggle("active", b.dataset.sort === mode));
  renderTheaterList("theater-list", THEATERS);
  if (!document.getElementById("screen-search").classList.contains("hidden")) {
    const q = document.getElementById("search-input").value.trim().toLowerCase();
    if (q) document.getElementById("search-input").dispatchEvent(new Event("input"));
    else renderTheaterList("search-results", []);
  }
}
document.querySelectorAll(".sort-btn").forEach(b => {
  b.onclick = () => setSort(b.dataset.sort);
});

// ---------- Маршрутизация (hash) ----------
function go(target) {
  if (("#/" + target) === location.hash) route();  // тот же адрес — перерисовать напрямую
  else location.hash = "#/" + target;              // иначе — через hashchange
}

function route() {
  const h = location.hash.replace(/^#\/?/, ""); // например: theater/3/schedule
  const parts = h.split("/").filter(Boolean);

  if (parts[0] === "theater" && THEATERS.some(t => t.id === +parts[1])) {
    const tab = ["about", "schedule"].includes(parts[2]) ? parts[2] : "about";
    document.getElementById("tab-list").classList.remove("active");
    document.getElementById("tab-search").classList.remove("active");
    showTheater(+parts[1], tab);
    return;
  }
  if (parts[0] === "list") { routeList(); return; }
  if (parts[0] === "search") {
    currentTheaterId = null;
    switchScreen("screen-search");
    document.getElementById("search-input").value = "";
    renderTheaterList("search-results", []);
    document.getElementById("tab-search").classList.add("active");
    document.getElementById("tab-list").classList.remove("active");
    return;
  }
  // по умолчанию — ознакомительная страница
  currentTheaterId = null;
  switchScreen("screen-intro");
  renderTheaterList("theater-list", THEATERS);
  document.getElementById("tab-list").classList.add("active");
  document.getElementById("tab-search").classList.remove("active");
}

function switchScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
  // на ознакомительной странице верхнее меню не нужно
  const nav = document.querySelector("header nav");
  const stamp = document.getElementById("last-updated");
  const intro = id === "screen-intro";
  nav.classList.toggle("hidden", intro);
  if (stamp) stamp.classList.toggle("hidden", intro);
}

// ---------- Верхняя навигация ----------
function routeList() {
  currentTheaterId = null;
  switchScreen("screen-list");
  renderTheaterList("theater-list", THEATERS);
  document.getElementById("tab-list").classList.add("active");
  document.getElementById("tab-search").classList.remove("active");
}
document.getElementById("enter-btn").onclick = () => go("list");
document.getElementById("tab-list").onclick = () => go("list");
document.getElementById("tab-search").onclick = () => go("search");

// ---------- Кнопка обновления ----------
document.getElementById("refresh-btn").onclick = () => refreshSchedules();

// ---------- Утилиты ----------
function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "short" });
}

// ---------- Запуск ----------
window.addEventListener("hashchange", route);
// обновление расписания при возвращении на вкладку браузера (не по таймеру)
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshSchedules();
});
refreshSchedules();
route(); // открываем страницу по адресу (или список по умолчанию)
loadRealEvents().catch(e => {
  console.warn("Реальные афиши недоступны, показано демо-расписание:", e.message);
});
