const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

let currentAdminEmail = "";
export function setAdminEmail(email) {
  currentAdminEmail = String(email ?? "");
}

const STATUS_LABELS = {
    draft: "черновик",
    nominations: "номинации",
    voting: "голосование",
    completed: "завершён",
    archived: "архив"
};

export function renderLogin() {
    return `
    <section class="admin-login">
      <div class="admin-login-card">
        <h1>Админка Furwards</h1>
        <form data-action="login" class="admin-form">
          <label>Email <input name="email" type="email" required autocomplete="email"></label>
          <label>Пароль <input name="password" type="password" required autocomplete="current-password"></label>
          <button type="submit" class="admin-btn">Войти</button>
        </form>
      </div>
    </section>`;
}

export function renderNoAccess() {
  return `
    <section class="admin-message">
      <h1>Нет доступа</h1>
      <p>Эта страница доступна только администраторам.</p>
      <div class="admin-actions">
        <a class="admin-btn admin-btn--ghost" href="./index.html">← На сайт</a>
        <button class="admin-btn admin-btn--ghost" data-action="logout">Выйти</button>
      </div>
    </section>`;
}

export function renderNotFound() {
    return `
    <section class="admin-message">
      <h1>Не найдено</h1>
      <p>Такой страницы в админке нет.</p>
      <a href="#seasons" class="admin-btn">К сезонам</a>
    </section>`;
}

function renderShell({ active, content }) {
  const tabs = [
    { id: "seasons", label: "Сезоны", hash: "#seasons" },
    { id: "fursonas", label: "Фурсоны", hash: "#fursonas" }
  ];
  const email = currentAdminEmail;
  return `
    <div class="admin-shell">
      <nav class="admin-sidebar">
        <div class="admin-brand">FURWARDS · ADMIN</div>
        ${tabs.map(t => `<a href="${t.hash}" class="${t.id === active ? "active" : ""}">${t.label}</a>`).join("")}
        <div class="admin-sidebar-footer">
          ${email ? `<div class="admin-email" title="${escapeHtml(email)}">${escapeHtml(email)}</div>` : ""}
          <a class="admin-sidebar-link" href="./index.html">← На сайт</a>
          <button class="admin-logout" data-action="logout">Выйти</button>
        </div>
      </nav>
      <div class="admin-main">${content}</div>
    </div>`;
}

const FILTER_VALUES = ["draft", "nominations", "voting", "completed", "archived"];

function formatVotingWindow(s) {
  const fmt = iso => iso
    ? new Date(iso).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" })
    : "?";
  if (!s.voting_starts_at && !s.voting_ends_at) return "—";
  return `${fmt(s.voting_starts_at)} — ${fmt(s.voting_ends_at)}`;
}

export function renderSeasonsList(seasons, filter = "all") {
  const filtered = filter === "all"
    ? seasons
    : seasons.filter(s => s.status === filter);

  const rows = filtered.map(s => `
    <tr>
      <td><a href="#season/${escapeHtml(s.id)}">${escapeHtml(s.title)}</a></td>
      <td>${s.year}</td>
      <td><span class="admin-badge ${s.status === "voting" ? "admin-badge--ok" : "admin-badge--muted"}">${STATUS_LABELS[s.status] ?? s.status}</span></td>
      <td>${formatVotingWindow(s)}</td>
      <td>${s.categories_count}</td>
      <td>${s.nominees_count}</td>
      <td>${s.results_published_at ? new Date(s.results_published_at).toLocaleDateString() : "—"}</td>
    </tr>`).join("");

  const filtersHtml = [
    { value: "all", label: "Все", count: seasons.length },
    ...FILTER_VALUES.map(v => ({
      value: v,
      label: STATUS_LABELS[v],
      count: seasons.filter(s => s.status === v).length
    })).filter(f => f.count > 0)
  ].map(f => {
    const href = f.value === "all" ? "#seasons" : `#seasons/${f.value}`;
    const active = filter === f.value;
    return `<a class="admin-filter${active ? " active" : ""}" href="${href}">${f.label} (${f.count})</a>`;
  }).join("");

  return renderShell({
    active: "seasons",
    content: `
      <h1>Сезоны</h1>
      <div class="admin-filters">${filtersHtml}</div>

      ${filtered.length
        ? `<table class="admin-table">
            <thead>
              <tr>
                <th>Название</th><th>Год</th><th>Статус</th>
                <th>Голосование</th><th>Категорий</th><th>Номинантов</th>
                <th>Публикация</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>`
        : `<p class="admin-muted">Сезонов с этим статусом нет.</p>`}

      <h2>Создать сезон</h2>
      <form data-action="create-season" class="admin-form">
        <div class="admin-row">
          <label>Год <input name="year" type="number" min="2000" max="2200" required placeholder="2027"></label>
          <label>Slug <input name="slug" required placeholder="2027"></label>
        </div>
        <label>Название <input name="title" required placeholder="CLAY AWARDS 2027"></label>
        <label>Описание <textarea name="description"></textarea></label>
        <div class="admin-actions"><button type="submit" class="admin-btn">Создать</button></div>
      </form>`
  });
}

function isoToLocalInput(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    const p = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function renderFursonaOptions(fursonas) {
    return fursonas.map(f => {
        const label = f.owner_name ? `${f.display_name} — ${f.owner_name}` : f.display_name;
        return `<option value="${escapeHtml(f.id)}">${escapeHtml(label)}</option>`;
    }).join("");
}

function renderNomineeRow(n) {
  return `
    <li class="admin-nominee">
      <span><a href="#fursona/${escapeHtml(n.fursona.id)}" title="Открыть фурсону">${escapeHtml(n.fursona.display_name)}</a></span>
      <span class="admin-badge ${n.is_approved ? "admin-badge--ok" : "admin-badge--warn"}">${n.is_approved ? "одобрен" : "ожидает"}</span>
      <button data-action="toggle-nominee" data-nominee-id="${escapeHtml(n.id)}" data-approved="${n.is_approved}">
        ${n.is_approved ? "Снять" : "Одобрить"}
      </button>
      <button data-action="delete-nominee" data-nominee-id="${escapeHtml(n.id)}" class="admin-danger">Удалить</button>
    </li>`;
}

function renderCategoryBlock(category, fursonaOptions) {
    const nominees = category.nominees || [];
    return `
    <details class="admin-category">
      <summary>
        <span class="admin-category-title">${escapeHtml(category.title)}</span>
        <span class="admin-badge ${category.is_active ? "admin-badge--ok" : "admin-badge--muted"}">${category.is_active ? "активна" : "скрыта"}</span>
        <span class="admin-muted">${nominees.length} ном.</span>
      </summary>
      <div class="admin-category-body">
        <form data-action="update-category" data-category-id="${escapeHtml(category.id)}" class="admin-inline-form">
          <input name="title" value="${escapeHtml(category.title)}" required placeholder="Название">
          <input name="description" value="${escapeHtml(category.description ?? "")}" placeholder="Описание">
          <input name="icon" value="${escapeHtml(category.icon ?? "")}" placeholder="Иконка" style="width:80px">
          <input name="sort_order" type="number" value="${category.sort_order}" placeholder="Порядок" style="width:80px">
          <label><input type="checkbox" name="is_active" ${category.is_active ? "checked" : ""}> активна</label>
          <button type="submit">Сохранить</button>
        </form>

        <h4>Номинанты</h4>
        ${nominees.length
            ? `<ul class="admin-nominee-list">${nominees.map(renderNomineeRow).join("")}</ul>`
            : `<p class="admin-muted">Номинантов пока нет.</p>`}

        <form data-action="add-nominee" data-category-id="${escapeHtml(category.id)}" class="admin-inline-form">
          <select name="fursona_id" required>${fursonaOptions}</select>
          <input name="sort_order" type="number" value="0" style="width:80px" placeholder="Порядок">
          <input name="nomination_note" placeholder="Заметка (опц.)">
          <button type="submit">Добавить</button>
        </form>
      </div>
    </details>`;
}

export function renderSeasonDetail(season, fursonas) {
  const categories = season.categories || [];
  const fursonaOptions = renderFursonaOptions(fursonas);

  const isVoting = season.status === "voting";
  const canOpenVoting = season.status !== "archived";
  const canCloseVoting = isVoting;
  const canArchive = season.status === "voting" || season.status === "completed";
  const canUnpublish = Boolean(season.results_published_at);

  const statusBadge = `<span class="admin-badge ${isVoting ? "admin-badge--ok" : "admin-badge--muted"}">${STATUS_LABELS[season.status] ?? season.status}</span>`;

  return renderShell({
    active: "seasons",
    content: `
      <div class="admin-crumbs"><a href="#seasons">Сезоны</a> / ${escapeHtml(season.title)}</div>
      <h1>${escapeHtml(season.title)}</h1>

      <div class="admin-quick-actions">
        <span class="admin-muted">Статус:</span>${statusBadge}
        ${canOpenVoting ? `<button class="admin-btn" data-action="open-voting" data-season-id="${escapeHtml(season.id)}">${isVoting ? "Переоткрыть голосование" : "Открыть голосование"}</button>` : ""}
        ${canCloseVoting ? `<button class="admin-btn admin-btn--ghost" data-action="close-voting" data-season-id="${escapeHtml(season.id)}">Закрыть голосование</button>` : ""}
        ${canArchive ? `<button class="admin-btn admin-btn--ghost" data-action="archive-season" data-season-id="${escapeHtml(season.id)}">В архив</button>` : ""}
        ${canUnpublish ? `<button class="admin-btn admin-btn--ghost" data-action="unpublish-season" data-season-id="${escapeHtml(season.id)}">Снять публикацию</button>` : ""}
      </div>

      <form data-action="update-season" data-season-id="${escapeHtml(season.id)}" class="admin-form">
        <div class="admin-row">
          <label>Название <input name="title" value="${escapeHtml(season.title)}" required></label>
          <label>Статус
            <select name="status" required>
              ${Object.entries(STATUS_LABELS).map(([k, v]) =>
      `<option value="${k}" ${season.status === k ? "selected" : ""}>${v}</option>`
    ).join("")}
            </select>
          </label>
        </div>
        <label>Описание <textarea name="description">${escapeHtml(season.description ?? "")}</textarea></label>
        <div class="admin-row">
          <label>Голосование: старт <input name="voting_starts_at" type="datetime-local" value="${isoToLocalInput(season.voting_starts_at)}"></label>
          <label>Голосование: конец <input name="voting_ends_at" type="datetime-local" value="${isoToLocalInput(season.voting_ends_at)}"></label>
        </div>
        <div class="admin-row">
          <label>Тип церемонии
            <select name="venue_kind">
              <option value="" ${!season.venue_kind ? "selected" : ""}>—</option>
              <option value="online" ${season.venue_kind === "online" ? "selected" : ""}>онлайн</option>
              <option value="offline" ${season.venue_kind === "offline" ? "selected" : ""}>офлайн</option>
              <option value="hybrid" ${season.venue_kind === "hybrid" ? "selected" : ""}>гибрид</option>
            </select>
          </label>
          <label>Название площадки <input name="venue_name" value="${escapeHtml(season.venue_name ?? "")}"></label>
        </div>
        <div class="admin-row">
          <label>Адрес <input name="venue_address" value="${escapeHtml(season.venue_address ?? "")}"></label>
          <label>Город <input name="venue_city" value="${escapeHtml(season.venue_city ?? "")}"></label>
        </div>
        <div class="admin-row">
          <label>Страна (ISO-2) <input name="venue_country_code" value="${escapeHtml(season.venue_country_code ?? "")}" maxlength="2" placeholder="GB"></label>
          <label>URL площадки/стрима <input name="venue_url" value="${escapeHtml(season.venue_url ?? "")}" placeholder="https://..."></label>
        </div>
        <div class="admin-row">
          <label>Церемония: старт <input name="ceremony_starts_at" type="datetime-local" value="${isoToLocalInput(season.ceremony_starts_at)}"></label>
          <label>Церемония: конец <input name="ceremony_ends_at" type="datetime-local" value="${isoToLocalInput(season.ceremony_ends_at)}"></label>
        </div>
        <div class="admin-actions">
          <button type="submit" class="admin-btn">Сохранить</button>
          <a href="#publish/${escapeHtml(season.id)}" class="admin-btn admin-btn--ghost">Публикация →</a>
        </div>
      </form>

      <h2>Категории (${categories.length})</h2>
      ${categories.length
        ? categories.map(c => renderCategoryBlock(c, fursonaOptions)).join("")
        : `<p class="admin-muted">Категорий пока нет.</p>`}

      <h2>Создать категорию</h2>
      <form data-action="create-category" data-season-id="${escapeHtml(season.id)}" class="admin-form">
        <div class="admin-row">
          <label>Название <input name="title" required placeholder="Лучший стример"></label>
          <label>Slug <input name="slug" required placeholder="best-streamer"></label>
        </div>
        <div class="admin-row">
          <label>Иконка <input name="icon" placeholder="🎥"></label>
          <label>Порядок <input name="sort_order" type="number" value="${(categories.length + 1) * 10}"></label>
        </div>
        <label>Описание <textarea name="description"></textarea></label>
        <label>Баннер URL <input name="banner_url" placeholder="https://..."></label>
        <div class="admin-actions"><button type="submit" class="admin-btn">Создать</button></div>
      </form>`
  });
}

export function renderFursonasList(fursonas) {
  const rows = fursonas.map(f => `
    <tr>
      <td><a href="#fursona/${escapeHtml(f.id)}">${escapeHtml(f.display_name)}</a></td>
      <td>${escapeHtml(f.slug)}</td>
      <td>${escapeHtml(f.owner_name ?? "—")}</td>
    </tr>`).join("");

  return renderShell({
    active: "fursonas",
    content: `
      <h1>Фурсоны</h1>
      ${fursonas.length
        ? `<table class="admin-table">
            <thead><tr><th>Имя</th><th>Slug</th><th>Владелец</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>`
        : `<p class="admin-muted">Фурсон пока нет.</p>`}

      <h2>Создать фурсону</h2>
      <form data-action="create-fursona" class="admin-form">
        <div class="admin-row">
          <label>Slug <input name="slug" required placeholder="my-fursona"></label>
          <label>Имя <input name="display_name" required placeholder="Имя персонажа"></label>
        </div>
        <div class="admin-row">
          <label>Владелец <input name="owner_name" placeholder="Автор персонажа"></label>
          <label>Аватар URL <input name="avatar_url" placeholder="https://..."></label>
        </div>
        <label>Короткое описание <textarea name="short_bio"></textarea></label>
        <label>Баннер URL <input name="banner_url" placeholder="https://..."></label>
        <label>Профиль URL <input name="profile_url" placeholder="https://..."></label>
        <div class="admin-actions"><button type="submit" class="admin-btn">Создать</button></div>
      </form>`
  });
}

export function renderFursonaDetail(fursona, participations) {
  const rows = participations.map(p => `
    <tr>
      <td>
        <a href="#season/${escapeHtml(p.season_id)}">${escapeHtml(p.season_title)}</a>
        <span class="admin-muted"> · ${p.season_year}</span>
        <span class="admin-badge ${p.season_status === "voting" ? "admin-badge--ok" : "admin-badge--muted"}">${STATUS_LABELS[p.season_status] ?? p.season_status}</span>
      </td>
      <td>
        ${escapeHtml(p.category_title)}
        ${p.category_is_active ? "" : `<span class="admin-badge admin-badge--muted">скрыта</span>`}
      </td>
      <td>
        <span class="admin-badge ${p.is_approved ? "admin-badge--ok" : "admin-badge--warn"}">${p.is_approved ? "одобрен" : "ожидает"}</span>
      </td>
      <td>${p.vote_count}</td>
    </tr>`).join("");

  return renderShell({
    active: "fursonas",
    content: `
      <div class="admin-crumbs"><a href="#fursonas">Фурсоны</a> / ${escapeHtml(fursona.display_name)}</div>
      <h1>${escapeHtml(fursona.display_name)}</h1>
      <p class="admin-muted">
        Slug: <code>${escapeHtml(fursona.slug)}</code>
        ${fursona.owner_name ? ` · Владелец: ${escapeHtml(fursona.owner_name)}` : ""}
      </p>

      <h2>Участия в номинациях (${participations.length})</h2>
      ${participations.length
        ? `<table class="admin-table">
            <thead>
              <tr>
                <th>Сезон</th>
                <th>Категория</th>
                <th>Номинант</th>
                <th>Голосов</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>`
        : `<p class="admin-muted">Эта фурсона пока не участвует ни в одной номинации.</p>`}
    `
  });
}

export function renderPublish(season, results) {
    const byCategory = new Map();
    for (const r of results) {
        if (!byCategory.has(r.category_id)) byCategory.set(r.category_id, []);
        byCategory.get(r.category_id).push(r);
    }

    const nomineeName = (nomineeId) => {
        for (const c of season.categories || []) {
            for (const n of c.nominees || []) {
                if (n.id === nomineeId) return n.fursona.display_name;
            }
        }
        return nomineeId.slice(0, 8) + "…";
    };

    const cards = (season.categories || []).map(category => {
        const rows = (byCategory.get(category.id) || [])
            .sort((a, b) => Number(b.vote_count) - Number(a.vote_count))
            .map(r => `<div class="admin-result-row"><span>${escapeHtml(nomineeName(r.nominee_id))}</span><span>${r.vote_count}</span></div>`)
            .join("");
        return `
      <div class="admin-publish-card">
        <h3>${escapeHtml(category.title)}</h3>
        ${rows || `<p class="admin-muted">Голосов нет</p>`}
      </div>`;
    }).join("");

    const published = Boolean(season.results_published_at);
    const canPublish = !published && ["voting", "completed"].includes(season.status);

    return renderShell({
        active: "seasons",
        content: `
      <div class="admin-crumbs"><a href="#seasons">Сезоны</a> / <a href="#season/${escapeHtml(season.id)}">${escapeHtml(season.title)}</a> / Публикация</div>
      <h1>Публикация результатов</h1>
      <p class="admin-muted">Статус сезона: <b>${STATUS_LABELS[season.status] ?? season.status}</b>
        ${published ? ` · опубликовано ${new Date(season.results_published_at).toLocaleString()}` : " · ещё не опубликовано"}
      </p>

      ${canPublish
                ? `<button class="admin-btn" data-action="publish-season" data-season-id="${escapeHtml(season.id)}">Опубликовать результаты</button>`
                : !published
                    ? `<p class="admin-muted">Публикация доступна только из статуса «голосование» или «завершён».</p>`
                    : ""}

      <h2>Live-статистика</h2>
      ${season.categories?.length
                ? `<div class="admin-publish">${cards}</div>`
                : `<p class="admin-muted">Категорий нет.</p>`}`
    });
}