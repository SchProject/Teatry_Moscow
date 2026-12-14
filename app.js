// ===== app.js =====
// Логика приложения: три экрана — «список», «описание театра», «поиск».

// ---------- Экран «Список театров» ----------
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
    `;
    li.onclick = () => showTheater(t.id);
    ul.appendChild(li);
  });
}

// ---------- Экран «Описание театра» ----------
function showTheater(id) {
  const t = THEATERS.find(x => x.id === id);
  if (!t) return;

  let rows = t.schedule.map(s => `
    <tr><td>${formatDate(s.date)}</td><td>${s.time}</td><td>${s.title}</td></tr>
  `).join("");

  document.getElementById("detail-content").innerHTML = `
    <h2>${t.name}</h2>
    <p class="meta">📍 ${t.address} • м. ${t.metro}</p>
    <p>${t.description}</p>
    <p><a href="${t.site}" target="_blank">Официальный сайт театра ↗</a></p>
    <h3>Расписание спектаклей</h3>
    <table class="schedule-table">
      <tr><th>Дата</th><th>Время</th><th>Спектакль</th></tr>
      ${rows}
    </table>
    <p class="meta">Билеты приобретаются на официальных сайтах театров —
    приложение выполняет только ознакомительную функцию.</p>
  `;

  switchScreen("screen-detail");
}

// ---------- Экран «Поиск» ----------
document.getElementById("search-input").addEventListener("input", e => {
  const q = e.target.value.trim().toLowerCase();
  const found = THEATERS.filter(t =>
    t.name.toLowerCase().includes(q) ||
    t.description.toLowerCase().includes(q) ||
    t.schedule.some(s => s.title.toLowerCase().includes(q))
  );
  renderTheaterList("search-results", found);
});

// ---------- Переключение экранов ----------
function switchScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
}

function showList() { switchScreen("screen-list"); }

document.getElementById("tab-list").onclick = () => {
  switchScreen("screen-list");
  document.getElementById("tab-list").classList.add("active");
  document.getElementById("tab-search").classList.remove("active");
};
document.getElementById("tab-search").onclick = () => {
  switchScreen("screen-search");
  document.getElementById("search-input").value = "";
  document.getElementById("search-results").innerHTML = "";
  document.getElementById("tab-search").classList.add("active");
  document.getElementById("tab-list").classList.remove("active");
};

// ---------- Утилиты ----------
function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "short" });
}

// ---------- Запуск ----------
renderTheaterList("theater-list", THEATERS);
