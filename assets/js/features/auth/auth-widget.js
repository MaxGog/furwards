import { supabase, isSupabaseConfigured } from "../../services/supabase.js";

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
}

export async function initAuthWidget() {
    const slot = document.querySelector("#auth-slot");
    if (!slot) return;

    if (!isSupabaseConfigured) {
        slot.innerHTML = `<span class="auth-demo">Demo</span>`;
        return;
    }

    const dialog = document.querySelector("#auth-dialog");
    if (dialog) {
        const form = dialog.querySelector("form");
        const errorEl = dialog.querySelector(".auth-error");
        const cancelBtn = dialog.querySelector("[data-auth-cancel]");

        cancelBtn?.addEventListener("click", () => dialog.close());

        form?.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (errorEl) errorEl.textContent = "";

            const fd = new FormData(form);
            const email = String(fd.get("email") || "").trim();
            const password = String(fd.get("password") || "");

            const submitBtn = form.querySelector('button[type="submit"]');
            if (submitBtn) submitBtn.disabled = true;

            try {
                let { error } = await supabase.auth.signInWithPassword({ email, password });
                if (error && /invalid.*credentials/i.test(error.message)) {
                    ({ error } = await supabase.auth.signUp({ email, password }));
                }
                if (error) {
                    if (errorEl) errorEl.textContent = error.message;
                    return;
                }
                dialog.close();
                // onAuthStateChange сделает reload
            } catch (err) {
                if (errorEl) errorEl.textContent = err?.message || "Ошибка входа";
            } finally {
                if (submitBtn) submitBtn.disabled = false;
            }
        });
    }

    const render = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        const user = session?.user ?? null;

        if (user) {
            let isAdmin = false;
            try {
                const { data } = await supabase.rpc("is_admin");
                isAdmin = Boolean(data);
            } catch { /* ignore */ }

            const adminLink = isAdmin
                ? `<a class="auth-btn auth-btn--admin" href="./admin.html" title="Админ-панель" aria-label="Админ-панель">
             <span class="auth-icon" aria-hidden="true">⚙</span>
             <span class="auth-btn-text">Админ-панель</span>
           </a>`
                : "";

            slot.innerHTML = `
        <span class="auth-email" title="${escapeHtml(user.email)}">${escapeHtml(user.email)}</span>
        ${adminLink}
        <button class="auth-btn" data-logout>Выйти</button>
      `;
            slot.querySelector("[data-logout]").addEventListener("click", async () => {
                await supabase.auth.signOut();
            });
        } else {
            slot.innerHTML = `<button class="auth-btn" data-login>Войти</button>`;
            slot.querySelector("[data-login]").addEventListener("click", () => {
                dialog?.showModal();
            });
        }
    };

    await render();

    supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
            window.location.reload();
        }
    });
}