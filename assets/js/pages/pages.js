const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function renderCredits(credits) {
  return (credits || []).map(person => {
    const name = escapeHtml(person.name);
    const role = escapeHtml(person.role);
    const link = person.url
      ? `<a href="${escapeHtml(person.url)}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`
      : `<span>${name}</span>`;
    return `<li><span class="credit-role">${role}</span>${link}</li>`;
  }).join("");
}

function renderPackage(category, index, season) {
  return `<article class="package-card" data-category="${escapeHtml(category.id)}">
    <div class="package-body">
      <div class="package-topline"><span>CLAY AWARDS</span><span>${String(index + 1).padStart(2, "0")} / ${String(season.categories.length).padStart(2, "0")}</span></div>
      <div class="package-emblem" aria-hidden="true"><span>✦</span></div>
      <div class="package-title"><span class="package-kicker">НОМИНАЦИЯ</span><h2>${escapeHtml(category.title)}</h2></div>
      <p class="package-description">${escapeHtml(category.description)}</p>
      <div class="package-bottom"><span>СЕЗОН ${escapeHtml(season.year)}</span><span>ГОЛОС СООБЩЕСТВА</span></div>
    </div>
    <div class="package-flap" aria-hidden="true"><span>CLAY AWARDS · ${escapeHtml(season.year)}</span></div>
    <div class="package-seal" aria-hidden="true">CA</div>
    <button class="vote-button package-vote" data-open-category="${escapeHtml(category.id)}" aria-expanded="false" aria-controls="nominees-panel">
      <span class="vote-label">Участники</span><span class="vote-arrow" aria-hidden="true">↗</span>
    </button>
  </article>`;
}

export function renderHome({ config, season }) {
  const categories = season.categories || [];
  return `<section class="hero" id="home">
    <div class="hero-grid" aria-hidden="true"></div>
    <div class="container hero-content">
      <div class="eyebrow"><span class="live-dot"></span>${escapeHtml(config.tagline)}</div>
      <h1>${escapeHtml(config.heroTitle)}<br><em>${escapeHtml(config.heroAccent)}</em></h1>
      <p class="hero-copy">${escapeHtml(season.description)}</p>
      <div class="hero-actions"><a class="button-primary" href="#nominations">Выбрать номинацию <span>↘</span></a></div>
      <div class="hero-meta">
        <div class="meta-item"><strong>${escapeHtml(season.year)}</strong><span>СЕЗОН</span></div>
        <div class="meta-item"><strong>${categories.length}</strong><span>НОМИНАЦИЙ</span></div>
        <div class="meta-item"><strong>1</strong><span>ГОЛОС В КАЖДОЙ</span></div>
      </div>
    </div>
    <div class="hero-side-note" aria-hidden="true">СОЗДАНО ДЛЯ СООБЩЕСТВА · ${escapeHtml(season.year)}</div>
  </section>
  <section class="nominations-section" id="nominations">
    <div class="container">
      <div class="section-heading">
        <div><div class="eyebrow">КАТЕГОРИИ · ${escapeHtml(season.year)}</div><h2>Выбери свою номинацию</h2></div>
        <p>Открой номинацию, чтобы увидеть участников и выбрать своего фаворита.</p>
      </div>
      <p class="vote-status" id="vote-status" role="status" aria-live="polite"></p>
      <div class="package-grid">${categories.map((category, index) => renderPackage(category, index, season)).join("")}</div>
      <section class="nominees-panel" id="nominees-panel" aria-live="polite" hidden></section>
      <dialog class="vote-dialog" id="vote-dialog" aria-labelledby="vote-dialog-status">
        <div class="vote-dialog-content">
          <span class="loader vote-dialog-spinner" aria-hidden="true"></span>
          <span class="vote-dialog-check" aria-hidden="true" hidden>✓</span>
          <p id="vote-dialog-status" role="status" aria-live="polite">Засчитываем голос…</p>
          <button class="vote-dialog-close" type="button" hidden>Понятно</button>
        </div>
      </dialog>
    </div>
  </section>
  <section class="about-section" id="about">
    <div class="container about-layout">
      <div><div class="eyebrow">О ПРОЕКТЕ</div><h2>${escapeHtml(config.aboutTitle)}</h2><p class="about-copy">${escapeHtml(config.about)}</p></div>
      <div class="credits-panel"><span class="credits-heading">АВТОРЫ И ОРГАНИЗАТОРЫ</span><ul>${renderCredits(config.credits)}</ul></div>
    </div>
    ${season.sponsor ? `<div class="container sponsor-panel">
      <div><span class="sponsor-label">СПОНСОР ГОЛОСОВАНИЯ</span><h3>${escapeHtml(season.sponsor.name)}</h3></div>
      <img src="${escapeHtml(season.sponsor.image)}" alt="${escapeHtml(season.sponsor.imageAlt || season.sponsor.name)}" loading="lazy">
    </div>` : ""}
    <div class="container about-bottom"><span>${escapeHtml(config.brand)} · ${escapeHtml(season.year)}</span><span>${escapeHtml(config.footerNote)}</span></div>
  </section>`;
}
