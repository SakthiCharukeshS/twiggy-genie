const form = document.querySelector("#signin-form");
const status = document.querySelector("#signin-status");
const switchButton = document.querySelector("#mode-switch");
const submit = document.querySelector("#signin-submit");
const title = document.querySelector("#modal-signin-title, #signin-title");
const description = document.querySelector("#modal-signin-description, #signin-description");
if (!form || !status || !switchButton || !submit) {
  // The app page does not always render the account modal.
} else {
let signup = false;

switchButton.addEventListener("click", () => {
  signup = !signup;
  title.textContent = signup ? "Join the café." : "Welcome back.";
  description.textContent = signup
    ? "Create an account to save your delivery details and preferences."
    : "Sign in to save your delivery details and food preferences.";
  form.elements.password.autocomplete = signup ? "new-password" : "current-password";
  submit.textContent = signup ? "Create account" : "Sign in";
  switchButton.textContent = signup ? "Already have an account? Sign in" : "Create an account";
  status.textContent = "";
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  submit.disabled = switchButton.disabled = true;
  status.textContent = signup ? "Creating your account…" : "Signing in…";
  try {
    const input = new FormData(form);
    const response = await fetch("/api/account/" + (signup ? "signup" : "login"), {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({email: input.get("email"), password: input.get("password")})
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error ?? "Sign in failed");
    sessionStorage.setItem("twiggy.token", result.token);
    sessionStorage.removeItem("twiggy.order");
    location.assign(signup ? "/app#account" : "/app");
  } catch (error) {
    status.textContent = error.message;
    submit.disabled = switchButton.disabled = false;
  }
});
}
