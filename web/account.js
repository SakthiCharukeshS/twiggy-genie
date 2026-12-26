const authForm = document.getElementById("auth-form");
const addressForm = document.getElementById("address-form");
const signout = document.getElementById("signout");
const status = document.getElementById("account-status");

async function request(path, payload) {
  const token = sessionStorage.getItem("twiggy.token");
  const headers = token ? {Authorization:"Bearer " + token} : {};
  if (payload) headers["Content-Type"] = "application/json";
  const response = await fetch("/api/account/" + path, {
    method:payload ? "POST" : "GET", headers, body:payload ? JSON.stringify(payload) : undefined
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error ?? "Account request failed");
  return result;
}

async function refreshAccount() {
  const {email,profile,cities} = await request("profile");
  authForm.hidden = Boolean(email);
  addressForm.hidden = !email;
  signout.hidden = !email;
  status.textContent = email
    ? "Signed in · " + (profile.addressLabel ?? "Add your delivery address") + " · " + profile.city
    : "Guest checkout · " + profile.city;
  const fields = addressForm.elements;
  fields.city.replaceChildren(...cities.map(city => new Option(city,city)));
  fields.city.value = profile.city;
  fields.addressLabel.value = profile.addressLabel ?? "";
  fields.diet.value = profile.diet;
  fields.allergens.value = profile.allergens.join(", ");
  fields.budget.value = profile.budget;
  fields.lat.value = profile.address?.lat ?? "";
  fields.lng.value = profile.address?.lng ?? "";
}

function handle(form, action) {
  form.addEventListener("submit",async event => {
    event.preventDefault();
    const buttons = [...form.querySelectorAll("button")];
    buttons.forEach(button => { button.disabled = true; });
    try { await action(event); }
    catch (error) { status.textContent = error.message; }
    finally { buttons.forEach(button => { button.disabled = false; }); }
  });
}

handle(authForm,async event => {
  const input = new FormData(authForm);
  const {token} = await request(event.submitter?.value ?? "login",{
    email:input.get("email"),password:input.get("password")
  });
  sessionStorage.setItem("twiggy.token",token);
  sessionStorage.removeItem("twiggy.order");
  location.reload();
});

handle(addressForm,async () => {
  const input = new FormData(addressForm);
  const lat = input.get("lat"), lng = input.get("lng");
  if (Boolean(lat) !== Boolean(lng)) throw Error("Enter both latitude and longitude or leave both blank");
  await request("profile",{city:input.get("city"),addressLabel:input.get("addressLabel"),
    diet:input.get("diet"),allergens:String(input.get("allergens")).split(",").map(value=>value.trim()).filter(Boolean),
    budget:Number(input.get("budget")),
    address:lat && lng ? {lat:Number(lat),lng:Number(lng)} : undefined});
  sessionStorage.setItem("twiggy.addressSaved","1");
  location.reload();
});

signout.addEventListener("click",async () => {
  try {
    await request("logout",{});
    sessionStorage.removeItem("twiggy.token");
    sessionStorage.removeItem("twiggy.order");
    location.reload();
  } catch (error) { status.textContent = error.message; }
});

window.addEventListener("twiggy-ready",() => {
  if (["/profile","/account"].includes(location.pathname)) document.getElementById("account").open = true;
  if (location.hash === "#account") document.getElementById("account").open = true;
  refreshAccount().then(() => {
    if (sessionStorage.getItem("twiggy.addressSaved")) {
      sessionStorage.removeItem("twiggy.addressSaved");
      document.getElementById("account").open = true;
      status.textContent = "Profile saved. " + status.textContent;
    }
  }).catch(error => { status.textContent = error.message; });
});
document.querySelector('a[href="#account"]')?.addEventListener("click", () => {
  document.getElementById("account").open = true;
});
