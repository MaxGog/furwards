import { supabase, isSupabaseConfigured } from "../../services/supabase.js";

export async function initAuthWidget() {
    const slot = document.querySelector("#auth-slot");
    if (!slot) return;

    if (!isSupabaseConfigured) {
        slot.innerHTML = `<span class="muted">Demo</span>`;
        return;
    }

    const render = async () => {
        const { data: { user } } = await supabase.auth.getUser();

        if (user) {
            slot.innerHTML = `
        <span class="muted" title="${user.email}">${user.email}</span>
        <button class="button-secondary" data-logout>Выйти</button>
      `;
            slot.querySelector("[data-logout]").addEventListener("click", async () => {
                await supabase.auth.signOut();
            });
        } else {
            slot.innerHTML = `<button class="button-secondary" data-login>Войти</button>`;
            slot.querySelector("[data-login]").addEventListener("click", async () => {
                const email = prompt("Email:");
                const password = prompt("Пароль:");
                if (!email || !password) return;

                let { error } = await supabase.auth.signInWithPassword({ email, password });
                if (error && /invalid.*credentials/i.test(error.message)) {
                    ({ error } = await supabase.auth.signUp({ email, password }));
                }
                if (error) { alert(error.message); return; }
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