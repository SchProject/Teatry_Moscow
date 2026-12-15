// ===== app.js =====
// Логика приложения. Страницы разделены на экраны и разделены
// «ветвлениями» — вложенными вкладками внутри страницы театра.
// Навигация построена на hash-маршрутах, чтобы у каждой страницы
// был свой адрес и работали кнопки «Назад/Вперёд» браузера.

const REFRESH_INTERVAL_MS = 60000; // авто-обновление расписания раз в минуту
let currentTheaterId = null;       // открытый театр
let currentTab = "about";          // активная вкладка театра: about | schedule | actors

// ---------- Автоматическое обновление расписаний ----------
// Даты вычисляются от текущего дня: берём ближайший день недели (dow),
// который ещё не прошёл. Расписание всегда показывает ближайшие спектакли.
function nearestDateForDow(dow) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return new Date(today.getTime() + ((dow - today.getDay() + 7) % 7) * 86400000);
}

function refreshSchedules() {
  THEATERS.forEach(t => {
    t.schedule.forEach(s => {
      s.date = nearestDateForDow(s.dow).toISOString().slice(0, 10);
    });
  });
  const stamp = document.getElementById("last-updated");
  if (stamp) {
    stamp.textContent = "Расписание обновлено: " +
      new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }
  if (currentTheaterId !== null && currentTab === "schedule") renderScheduleTab(currentTheaterId);
  renderTheaterList("theater-list", THEATERS);
}

// ---------- Список театров ----------
function renderTheaterList(listElementId, theaters) {
  const ul = document.getElementById(listElementId);
  ul.innerHTML = "";
  if (theaters.length === 0) {
    ul.innerHTML = "<li>Ничего не найдено 🤷</li>";
    return;
  }
  theaters.forEach(t => {
    const li = document.createElement("li");
    li.innerHTML = `
      <h3>${t.name}</h3>
      <div class="meta">📍 ${t.address} • м. ${t.metro}</div>
      <div class="meta next-show">🎬 Ближайший спектакль: ${formatDate(t.schedule[0].date)}, ${t.schedule[0].time} — «${t.schedule[0].title}»</div>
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
      ${t.actors ? "" : (t.actorsNote ? `<p class="meta actors-note">🎭 ${t.actorsNote}</p>` : "")}
    </div>`;
}

function renderScheduleTab(t) {
  const rows = t.schedule.map(s => `
    <tr>
      <td>${formatDate(s.date)}</td>
      <td>${s.time}</td>
      <td>${s.title}</td>
    </tr>`).join("");
  return `
    <div class="tab-pane">
      <table class="schedule-table">
        <tr><th>Дата</th><th>Время</th><th>Спектакль</th></tr>
        ${rows}
      </table>
      <p class="meta">Билеты приобретаются на официальных сайтах театров —
      приложение выполняет только ознакомительную функцию.</p>
    </div>`;
}

function renderActorsTab(t) {
  if (t.actors) {
    return `
      <div class="tab-pane">
        <div class="actors-chips">
          ${t.actors.map(n => `<span class="chip">⭐ ${n}</span>`).join("")}
        </div>
        <p class="meta">Полный состав труппы и исполнители в каждом спектакле —
        на официальном сайте театра.</p>
      </div>`;
  }
  return `<div class="tab-pane"><p class="meta actors-note">🎭 ${t.actorsNote || "Информация о труппе — на сайте театра."}</p></div>`;
}

function showTheater(id, tab) {
  const t = THEATERS.find(x => x.id === id);
  if (!t) return false;
  currentTheaterId = id;
  currentTab = tab || "about";

  const pane = { about: renderAboutTab, schedule: renderScheduleTab, actors: renderActorsTab }[currentTab](t);

  document.getElementById("detail-content").innerHTML = `
    <h2>${t.name}</h2>
    <nav class="subtabs">
      <button class="subtab ${currentTab === "about" ? "active" : ""}"    onclick="go('theater/${t.id}/about')">О театре</button>
      <button class="subtab ${currentTab === "schedule" ? "active" : ""}" onclick="go('theater/${t.id}/schedule')">Расписание</button>
      <button class="subtab ${currentTab === "actors" ? "active" : ""}"   onclick="go('theater/${t.id}/actors')">Актёры</button>
    </nav>
    ${pane}
  `;
  switchScreen("screen-detail");
  return true;
}

function renderScheduleTabOnly(id) { renderScheduleTab; } // (заглушка не используется)

// ---------- Поиск ----------
document.getElementById("search-input").addEventListener("input", e => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) { renderTheaterList("search-results", []); return; }
  const found = THEATERS.filter(t =>
    t.name.toLowerCase().includes(q) ||
    t.description.toLowerCase().includes(q) ||
    t.schedule.some(s => s.title.toLowerCase().includes(q))
  );
  renderTheaterList("search-results", found);
});

// ---------- Маршрутизация (hash) ----------
function go(route) {
  if (("#/" + route) === location.hash) route();
  else location.hash = "#/" + route;
}

function route() {
  const h = location.hash.replace(/^#\/?/, ""); // например: theater/3/schedule
  const parts = h.split("/").filter(Boolean);

  if (parts[0] === "theater" && THEATERS.some(t => t.id === +parts[1])) {
    const tab = ["about", "schedule", "actors"].includes(parts[2]) ? parts[2] : "about";
    document.getElementById("tab-list").classList.remove("active");
    document.getElementById("tab-search").classList.remove("active");
    showTheater(+parts[1], tab);
    return;
  }
  if (parts[0] === "search") {
    currentTheaterId = null;
    switchScreen("screen-search");
    document.getElementById("search-input").value = "";
    renderTheaterList("search-results", []);
    document.getElementById("tab-search").classList.add("active");
    document.getElementById("tab-list").classList.remove("active");
    return;
  }
  // по умолчанию — список театров
  currentTheaterId = null;
  switchScreen("screen-list");
  renderTheaterList("theater-list", THEATERS);
  document.getElementById("tab-list").classList.add("active");
  document.getElementById("tab-search").classList.remove("active");
}

function switchScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
}

// ---------- Верхняя навигация ----------
document.getElementById("tab-list").onclick = () => go("");
document.getElementById("tab-search").onclick = () => go("search");

// ---------- Кнопка обновления ----------
document.getElementById("refresh-btn").onclick = () => {
  const btn = document.getElementById("refresh-btn");
  btn.classList.remove("spin");
  void btn.offsetWidth;
  btn.classList.add("spin");
  refreshSchedules();
};

// ---------- Утилиты ----------
function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "short" });
}

// ---------- Запуск ----------
window.addEventListener("hashchange", route);
refreshSchedules();
route(); // открываем страницу по адресу (или список по умолчанию)
setInterval(refreshSchedules, REFRESH_INTERVAL_MS);
