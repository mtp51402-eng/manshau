import { db, ready, collection, addDoc, serverTimestamp } from "./firebase-init.js";

const appEl = document.getElementById("app");
const navEl = document.getElementById("topnav");
const toastEl = document.getElementById("toast");
let toastT = null;
export function toast(msg) {
  toastEl.textContent = msg; toastEl.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2600);
}
export function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

const screens = {};
export function registerScreen(name, fn) { screens[name] = fn; }
export function go(name, data) {
  window.__screen = name;
  Object.keys(navBtns).forEach(k => navBtns[k].classList.toggle("active", k === name || (k === "admin" && name.startsWith("admin"))));
  const fn = screens[name];
  if (fn) fn(appEl, data || {});
  window.scrollTo(0, 0);
}
window.go = go;

const navBtns = {};
function buildNav() {
  navEl.innerHTML = '<button type="button" data-n="home">ഹോം</button><button type="button" data-n="register">രജിസ്ട്രേഷൻ</button><button type="button" data-n="admin">അഡ്മിൻ</button>';
  navEl.querySelectorAll("button").forEach(b => {
    navBtns[b.dataset.n] = b;
    b.addEventListener("click", () => go(b.dataset.n === "admin" ? (window.__adminUser ? "adminDash" : "adminLogin") : b.dataset.n));
  });
}
buildNav();

/* -------- ഹോം സ്ക്രീൻ -------- */
registerScreen("home", (el) => {
  el.innerHTML = `
    <h1>ഹുമൈദിയ കോളേജ്, മാട്ടൂൽ — പൂർവ്വ വിദ്യാർത്ഥി ശൃംഖല</h1>
    <p class="sub">കോളേജിൽ നിന്ന് പഠിച്ചിറങ്ങിയ എല്ലാവരുടെയും വിവരങ്ങൾ ഒരുമിച്ച് ക്രമപ്പെടുത്തി സൂക്ഷിക്കാനും, ജില്ല/താലൂക്ക്/പഞ്ചായത്ത്/ബാച്ച് അടിസ്ഥാനത്തിൽ കണ്ടെത്താനുമുള്ള സംവിധാനം.</p>
    <div class="hcards">
      <button type="button" class="hcard" data-n="register"><span class="ic reg">📝</span><div><b>പൂർവ്വ വിദ്യാർത്ഥി രജിസ്ട്രേഷൻ</b><small>നിങ്ങളുടെ വിവരങ്ങൾ സ്വയം നൽകാം</small></div></button>
      <button type="button" class="hcard" data-n="admin"><span class="ic adm">🔐</span><div><b>കമ്മിറ്റി / അഡ്മിൻ ലോഗിൻ</b><small>സ്ഥാപന / ഹുമൈദി സെൻട്രൽ / ജില്ലാ കമ്മിറ്റി</small></div></button>
    </div>`;
  el.querySelectorAll("[data-n]").forEach(b => b.addEventListener("click", () => go(b.dataset.n === "admin" ? (window.__adminUser ? "adminDash" : "adminLogin") : b.dataset.n)));
});

/* -------- രജിസ്ട്രേഷൻ ഫോം -------- */
function districtOptions(sel) {
  return KERALA_DISTRICTS.map(d => `<option ${d === sel ? "selected" : ""}>${d}</option>`).join("");
}
function bloodOptions(sel) {
  return ["", ...BLOOD_GROUPS].map(b => `<option ${b === sel ? "selected" : ""}>${b}</option>`).join("");
}
function regFormHtml(v) {
  v = v || {};
  return `
    <h1>പൂർവ്വ വിദ്യാർത്ഥി രജിസ്ട്രേഷൻ</h1>
    <p class="sub">എല്ലാ വിവരങ്ങളും കൃത്യമായി പൂരിപ്പിക്കുക. ഇത് ജില്ലാ/സ്ഥാപന കമ്മിറ്റികൾക്ക് ലഭ്യമാകും.</p>
    <form id="regForm" class="card" autocomplete="off">
      <h2 style="margin-top:0">അടിസ്ഥാന വിവരങ്ങൾ</h2>
      <label>പൂർണ്ണമായ പേര് *</label><input name="name" required value="${esc(v.name)}">
      <div class="grid2">
        <div><label>ഫോൺ നമ്പർ *</label><input name="phone" required value="${esc(v.phone)}"></div>
        <div><label>ഇമെയിൽ <small>(ഐച്ഛികം)</small></label><input type="email" name="email" value="${esc(v.email)}"></div>
      </div>

      <h2>സ്ഥലം</h2>
      <label>വീട്ടുപേര് / സ്ഥലം *</label><input name="place" required value="${esc(v.place)}">
      <div class="grid2">
        <div><label>പോസ്റ്റ് ഓഫീസ്</label><input name="postOffice" value="${esc(v.postOffice)}"></div>
        <div><label>പഞ്ചായത്ത് / മുനിസിപ്പാലിറ്റി *</label><input name="panchayat" required value="${esc(v.panchayat)}"></div>
        <div><label>താലൂക്ക് *</label><input name="taluk" required value="${esc(v.taluk)}"></div>
        <div><label>ജില്ല *</label><select name="district" required><option value="">തിരഞ്ഞെടുക്കുക</option>${districtOptions(v.district)}</select></div>
        <div><label>സംസ്ഥാനം</label><input name="state" value="${esc(v.state || "കേരളം")}"></div>
      </div>

      <h2>വിദ്യാഭ്യാസം</h2>
      <label>ബിരുദ വിഭാഗം *</label>
      <div class="radiorow">
        <label><input type="radio" name="degreeType" value="humaidi" ${v.degreeType === "humaidi" ? "checked" : ""} required> ഹുമൈദി (മത ബിരുദം)</label>
        <label><input type="radio" name="degreeType" value="other" ${v.degreeType === "other" ? "checked" : ""}> മറ്റ് ബിരുദം / കോഴ്സ്</label>
      </div>
      <label>ഏത് വർഷമാണ് പഠിച്ചിറങ്ങിയത് (ബാച്ച്) *</label>
      <input name="batchYear" type="number" min="1960" max="2035" required value="${esc(v.batchYear)}" placeholder="ഉദാ: 2015">
      <label>മതപരമായി പഠിച്ചത് <small>(ഡിഗ്രി/കോഴ്‌സ് പേരുകൾ)</small></label>
      <textarea name="religiousEdu">${esc(v.religiousEdu)}</textarea>
      <label>ഭൗതികപരമായി പഠിച്ചത് <small>(ഡിഗ്രി/കോഴ്‌സ് പേരുകൾ)</small></label>
      <textarea name="secularEdu">${esc(v.secularEdu)}</textarea>
      <label>മറ്റ് കോഴ്സുകൾ / യോഗ്യതകൾ <small>(ഉണ്ടെങ്കിൽ)</small></label>
      <textarea name="otherCourses">${esc(v.otherCourses)}</textarea>

      <h2>വ്യക്തിപരം</h2>
      <div class="grid2">
        <div><label>രക്ത ഗ്രൂപ്പ്</label><select name="bloodGroup">${bloodOptions(v.bloodGroup)}</select></div>
        <div><label>വൈവാഹിക നില *</label>
          <div class="radiorow">
            <label><input type="radio" name="marital" value="married" ${v.marital === "married" ? "checked" : ""} required> വിവാഹിതൻ/വിവാഹിത</label>
            <label><input type="radio" name="marital" value="unmarried" ${v.marital === "unmarried" ? "checked" : ""}> അവിവാഹിതൻ/അവിവാഹിത</label>
          </div>
        </div>
      </div>
      <div id="childrenWrap" ${v.marital === "married" ? "" : "hidden"}>
        <label>മക്കളുടെ എണ്ണം</label><input type="number" min="0" name="childrenCount" value="${esc(v.childrenCount)}">
      </div>

      <h2>തൊഴിൽ</h2>
      <label>നിലവിൽ ജോലി ഉണ്ടോ? *</label>
      <div class="radiorow">
        <label><input type="radio" name="hasJob" value="yes" ${v.hasJob === "yes" ? "checked" : ""} required> ഉണ്ട്</label>
        <label><input type="radio" name="hasJob" value="no" ${v.hasJob === "no" ? "checked" : ""}> ഇല്ല</label>
      </div>
      <div id="jobWrap" ${v.hasJob === "yes" ? "" : "hidden"}>
        <div class="grid2">
          <div><label>ജോലി / തസ്തിക</label><input name="jobTitle" value="${esc(v.jobTitle)}"></div>
          <div><label>ജോലി ചെയ്യുന്ന സ്ഥലം</label><input name="jobLocation" value="${esc(v.jobLocation)}"></div>
        </div>
      </div>

      <button type="submit" class="btn">സമർപ്പിക്കുക</button>
      <p class="help">* അടയാളപ്പെടുത്തിയവ നിർബന്ധമായും പൂരിപ്പിക്കണം.</p>
    </form>`;
}
registerScreen("register", (el, data) => {
  el.innerHTML = regFormHtml(data.prefill);
  const form = document.getElementById("regForm");
  form.querySelectorAll('[name="marital"]').forEach(r => r.addEventListener("change", () => {
    document.getElementById("childrenWrap").hidden = form.marital.value !== "married";
  }));
  form.querySelectorAll('[name="hasJob"]').forEach(r => r.addEventListener("change", () => {
    document.getElementById("jobWrap").hidden = form.hasJob.value !== "yes";
  }));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!ready) { toast("Firebase ക്രമീകരിച്ചിട്ടില്ല (config.js നോക്കുക)"); return; }
    const fd = new FormData(form);
    const rec = Object.fromEntries(fd.entries());
    rec.childrenCount = rec.childrenCount ? Number(rec.childrenCount) : 0;
    rec.batchYear = Number(rec.batchYear);
    rec.source = "self";
    rec.createdAt = serverTimestamp();
    rec.updatedAt = serverTimestamp();
    const btn = form.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = "സമർപ്പിക്കുന്നു...";
    try {
      await addDoc(collection(db, "alumni"), rec);
      el.innerHTML = `<div class="card" style="text-align:center"><h2 style="margin-top:0">✅ നന്ദി!</h2><p>നിങ്ങളുടെ വിവരങ്ങൾ വിജയകരമായി രേഖപ്പെടുത്തി.</p><button type="button" class="btn" data-n="home">ഹോമിലേക്ക്</button></div>`;
      el.querySelector("[data-n]").addEventListener("click", () => go("home"));
    } catch (err) {
      toast("സമർപ്പിക്കാൻ കഴിഞ്ഞില്ല: " + (err && err.message ? err.message : err));
      btn.disabled = false; btn.textContent = "സമർപ്പിക്കുക";
    }
  });
});

go("home");
