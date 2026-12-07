const form = document.querySelector("#login-form");
const password = document.querySelector("#password");
const submit = document.querySelector("#submit");
const error = document.querySelector("#error");

function getSafeNextPath() {
  const requested = new URLSearchParams(location.search).get("next");
  return requested === "/admin.html" ? requested : "/admin.html";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  error.textContent = "";
  submit.disabled = true;

  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ password: password.value })
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || "Anmeldung fehlgeschlagen.");
    }
    location.replace(getSafeNextPath());
  } catch (loginError) {
    error.textContent = loginError.message || "Anmeldung fehlgeschlagen. Bitte später erneut versuchen.";
    password.focus();
    password.select();
  } finally {
    submit.disabled = false;
  }
});
