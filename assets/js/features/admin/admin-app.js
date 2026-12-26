import { supabase, isSupabaseConfigured } from "../../services/supabase.js";
import {
    adminListSeasons, adminGetSeason, adminListFursonas,
    adminCreateSeason, adminUpdateSeason,
    adminCreateCategory, adminUpdateCategory,
    adminAddNominee, adminSetNomineeApproved, adminDeleteNominee,
    adminCreateFursona,
    adminVoteResults, adminPublishSeason,
    adminOpenVoting, adminCloseVoting, adminArchiveSeason, adminUnpublishResults,
    adminGetFursonaParticipation
} from "../../services/admin-repository.js";
import {
    renderLogin, renderNoAccess, renderNotFound,
    renderSeasonsList, renderSeasonDetail, renderFursonasList, renderPublish,
    renderFursonaDetail,
    setAdminEmail
} from "./admin-page.js";

const app = document.querySelector("#admin-app");


function toast(message, kind = "error") {
    const el = document.createElement("div");
    el.className = `admin-toast admin-toast--${kind}`;
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 5000);
}

function formToObject(form) {
    const fd = new FormData(form);
    const obj = {};
    for (const [k, v] of fd.entries()) {
        obj[k] = typeof v === "string" ? v.trim() : v;
    }
    if (form.querySelector('input[name="is_active"]')) {
        obj.is_active = form.querySelector('input[name="is_active"]').checked;
    }
    return obj;
}

function localToIso(value) {
    if (!value) return null;
    const d = new Date(value);
    return isNaN(d) ? null : d.toISOString();
}

async function ensureAdmin() {
    if (!isSupabaseConfigured) {
        app.innerHTML = `<section class="admin-message"><h1>Supabase не настроен</h1><p>Заполни config.js.</p></section>`;
        return false;
    }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
        app.innerHTML = renderLogin();
        return false;
    }
    const { data: isAdmin, error } = await supabase.rpc("is_admin");
    if (error || !isAdmin) {
        app.innerHTML = renderNoAccess();
        return false;
    }
    setAdminEmail(session.user.email);
    return true;
}

const FILTER_VALUES = ["draft", "nominations", "voting", "completed", "archived"];

async function viewSeasons(filter = "all") {
    const seasons = await adminListSeasons();
    app.innerHTML = renderSeasonsList(seasons, filter);
}

async function viewFursona(fursonaId) {
    const [fursonas, participations] = await Promise.all([
        adminListFursonas(),
        adminGetFursonaParticipation(fursonaId)
    ]);
    const fursona = fursonas.find(f => f.id === fursonaId);
    if (!fursona) {
        app.innerHTML = renderNotFound();
        return;
    }
    app.innerHTML = renderFursonaDetail(fursona, participations);
}

async function viewSeason(seasonId) {
    const [season, fursonas] = await Promise.all([
        adminGetSeason(seasonId),
        adminListFursonas()
    ]);
    app.innerHTML = renderSeasonDetail(season, fursonas);
}

async function viewFursonas() {
    const fursonas = await adminListFursonas();
    app.innerHTML = renderFursonasList(fursonas);
}

async function viewPublish(seasonId) {
    const season = await adminGetSeason(seasonId);
    const results = await adminVoteResults(seasonId);
    app.innerHTML = renderPublish(season, results);
}

async function renderRoute() {
    if (!(await ensureAdmin())) return;

    const hash = location.hash || "#seasons";
    const [route, id] = hash.slice(1).split("/");

    try {
        if (route === "seasons" || route === "") {
            const filter = id && FILTER_VALUES.includes(id) ? id : "all";
            await viewSeasons(filter);
        }
        else if (route === "season" && id) await viewSeason(id);
        else if (route === "fursona" && id) await viewFursona(id);
        else if (route === "fursonas") await viewFursonas();
        else if (route === "publish" && id) await viewPublish(id);
        else app.innerHTML = renderNotFound();
    } catch (error) {
        console.error(error);
        toast(error?.message ?? "Ошибка загрузки");
    }
}

async function handleSubmit(event) {
    const form = event.target.closest("[data-action]");
    if (!form) return;
    event.preventDefault();

    const action = form.dataset.action;
    const data = formToObject(form);

    try {
        switch (action) {
            case "login": {
                const { error } = await supabase.auth.signInWithPassword({
                    email: data.email, password: data.password
                });
                if (error) throw error;
                location.reload();
                return;
            }
            case "create-season": {
                await adminCreateSeason({
                    year: Number(data.year),
                    title: data.title,
                    slug: data.slug,
                    description: data.description || null,
                    status: "draft"
                });
                toast("Сезон создан", "ok");
                form.reset();
                await renderRoute();
                return;
            }
            case "update-season": {
                const seasonId = form.dataset.seasonId;
                await adminUpdateSeason(seasonId, {
                    title: data.title,
                    description: data.description || null,
                    status: data.status,
                    voting_starts_at: localToIso(data.voting_starts_at),
                    voting_ends_at: localToIso(data.voting_ends_at),
                    venue_kind: data.venue_kind || null,
                    venue_name: data.venue_name || null,
                    venue_address: data.venue_address || null,
                    venue_city: data.venue_city || null,
                    venue_country_code: data.venue_country_code || null,
                    venue_url: data.venue_url || null,
                    ceremony_starts_at: localToIso(data.ceremony_starts_at),
                    ceremony_ends_at: localToIso(data.ceremony_ends_at)
                });
                toast("Сезон обновлён", "ok");
                await renderRoute();
                return;
            }
            case "create-category": {
                await adminCreateCategory({
                    seasonId: form.dataset.seasonId,
                    title: data.title,
                    slug: data.slug,
                    description: data.description || null,
                    icon: data.icon || null,
                    bannerUrl: data.banner_url || null,
                    sortOrder: Number(data.sort_order) || 0
                });
                toast("Категория создана", "ok");
                form.reset();
                await renderRoute();
                return;
            }
            case "update-category": {
                await adminUpdateCategory(form.dataset.categoryId, {
                    title: data.title,
                    description: data.description || null,
                    icon: data.icon || null,
                    banner_url: data.banner_url || null,
                    sort_order: Number(data.sort_order) || 0,
                    is_active: Boolean(data.is_active)
                });
                toast("Категория обновлена", "ok");
                await renderRoute();
                return;
            }
            case "add-nominee": {
                const seasonHash = location.hash; // #season/:id
                const seasonId = seasonHash.split("/")[1];
                await adminAddNominee({
                    seasonId,
                    categoryId: form.dataset.categoryId,
                    fursonaId: data.fursona_id,
                    sortOrder: Number(data.sort_order) || 0,
                    nominationNote: data.nomination_note || null
                });
                toast("Номинант добавлен (ожидает одобрения)", "ok");
                await renderRoute();
                return;
            }
            case "create-fursona": {
                await adminCreateFursona({
                    slug: data.slug,
                    displayName: data.display_name,
                    ownerName: data.owner_name || null,
                    shortBio: data.short_bio || null,
                    fullBio: null,
                    avatarUrl: data.avatar_url || null,
                    bannerUrl: data.banner_url || null,
                    profileUrl: data.profile_url || null
                });
                toast("Фурсона создана", "ok");
                form.reset();
                await renderRoute();
                return;
            }
            default:
                console.warn("unknown action:", action);
        }
    } catch (error) {
        console.error(error);
        toast(error?.message ?? "Ошибка");
    }
}

async function handleClick(event) {
    const el = event.target.closest("[data-action]");
    if (!el || el.tagName === "FORM") return;

    const action = el.dataset.action;

    try {
        switch (action) {
            case "logout": {
                await supabase.auth.signOut();
                location.reload();
                return;
            }
            case "toggle-nominee": {
                event.preventDefault();
                const approved = el.dataset.approved === "true";
                await adminSetNomineeApproved(el.dataset.nomineeId, !approved);
                toast(approved ? "Одобрение снято" : "Номинант одобрен", "ok");
                await renderRoute();
                return;
            }
            case "delete-nominee": {
                event.preventDefault();
                if (!confirm("Удалить номинанта? Если по нему уже есть голоса — удаление будет отклонено.")) return;
                await adminDeleteNominee(el.dataset.nomineeId);
                toast("Номинант удалён", "ok");
                await renderRoute();
                return;
            }
            case "publish-season": {
                event.preventDefault();
                if (!confirm("Опубликовать результаты? Публичные результаты станут видны всем.")) return;
                await adminPublishSeason(el.dataset.seasonId);
                toast("Результаты опубликованы", "ok");
                await renderRoute();
                return;
            }
            case "open-voting": {
                event.preventDefault();
                const seasonId = el.dataset.seasonId;

                const seasons = await adminListSeasons();
                const currentVoting = seasons.find(s => s.status === "voting" && s.id !== seasonId);

                const input = prompt("Сколько дней будет идти голосование?", "7");
                if (input === null) return;
                const days = parseInt(input, 10);
                if (!Number.isFinite(days) || days < 1 || days > 365) {
                    toast("Введите число от 1 до 365");
                    return;
                }

                if (currentVoting) {
                    const proceed = confirm(
                        `Сейчас идёт голосование в сезоне «${currentVoting.title}» (${currentVoting.year}).\n\n` +
                        `При открытии нового голосования этот сезон будет переведён в статус «завершён». Продолжить?`
                    );
                    if (!proceed) return;
                }

                await adminOpenVoting(seasonId, days);
                toast(
                    `Голосование открыто на ${days} дн.` +
                    (currentVoting ? ` Сезон «${currentVoting.title}» закрыт.` : ""),
                    "ok"
                );
                await renderRoute();
                return;
            }
            case "close-voting": {
                event.preventDefault();
                if (!confirm("Закрыть голосование? Пользователи больше не смогут голосовать. Публикация результатов — отдельный шаг.")) return;
                await adminCloseVoting(el.dataset.seasonId);
                toast("Голосование закрыто", "ok");
                await renderRoute();
                return;
            }
            case "archive-season": {
                event.preventDefault();
                if (!confirm("Перевести сезон в архив? Сезон станет доступен только для просмотра.")) return;
                await adminArchiveSeason(el.dataset.seasonId);
                toast("Сезон в архиве", "ok");
                await renderRoute();
                return;
            }
            case "unpublish-season": {
                event.preventDefault();
                if (!confirm("Снять публикацию результатов? Публичные результаты станут недоступны.")) return;
                await adminUnpublishResults(el.dataset.seasonId);
                toast("Публикация снята", "ok");
                await renderRoute();
                return;
            }
        }
    } catch (error) {
        console.error(error);
        toast(error?.message ?? "Ошибка");
    }
}

app.addEventListener("submit", handleSubmit);
app.addEventListener("click", handleClick);
window.addEventListener("hashchange", renderRoute);

renderRoute();