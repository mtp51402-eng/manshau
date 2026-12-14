import {
  app, auth, db, ready,
  signInWithEmailAndPassword, signOut, onAuthStateChanged, updatePassword, createUserWithEmailAndPassword,
  collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, query, where, serverTimestamp
} from "./firebase-init.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth as getAuth2 } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { registerScreen, toast, esc, go } from "./app.js";

window.__adminUser = null;   // {uid,email}
window.__adminRole = null;   // {role, district, name, mustChangePassword}
let allAlumni = [];          // role-scoped, unfiltered

/* ---------------- ലോഗിൻ ---------------- */
registerScreen("adminLogin", (el) => {
  el.innerHTML = `
    <h1>കമ്മിറ്റി / അഡ്മിൻ ലോഗിൻ</h1>
    <p class="sub">സ്ഥാപനം, ഹുമൈദി സെൻട്രൽ കമ്മിറ്റി, ജില്ലാ കമ്മിറ്റി എന്നിവർക്കുള്ള പ്രവേശനം.</p>
    <form id="loginForm" class="card">
      <label>ഇമെയിൽ</label><input type="email" name="email" required>
      <label>പാസ്‌വേഡ്</label><input type="password" name="password" required>
      <div id="loginErr" class="err" hidden></div>
      <button type="submit" class="btn">ലോഗിൻ</button>
    </form>`;
  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!ready) { toast("Firebase ക്രമീകരിച്ചിട്ടില്ല (config.js നോക്കുക)"); return; }
    const fd = new FormData(e.target);
    const errEl = document.getElementById("loginErr"); errEl.hidden = true;
    try {
      await signInWithEmailAndPassword(auth, fd.get("email"), fd.get("password"));
    } catch (err) {
      errEl.textContent = "ലോഗിൻ പരാജയപ്പെട്ടു: ഇമെയിലോ പാസ്‌വേഡോ തെറ്റാണ്."; errEl.hidden = false;
    }
  });
});

if (ready) {
  onAuthStateChanged(auth, async (user) => {
    if (!user) { window.__adminUser = null; window.__adminRole = null; if (window.__screen && window.__screen.startsWith("admin") && window.__screen !== "adminLogin") go("adminLogin"); return; }
    window.__adminUser = { uid: user.uid, email: user.email };
    try {
      const snap = await getDoc(doc(db, "admins", user.uid));
      if (!snap.exists()) { toast("ഈ അക്കൗണ്ടിന് അഡ്മിൻ അനുമതി ഇല്ല"); await signOut(auth); return; }
      window.__adminRole = snap.data();
      if (window.__adminRole.mustChangePassword) go("adminChangePassword");
      else go("adminDash");
    } catch (err) { toast("റോൾ ലഭ്യമാക്കാൻ കഴിഞ്ഞില്ല"); }
  });
}

/* ---------------- ആദ്യ പാസ്‌വേഡ് മാറ്റൽ ---------------- */
registerScreen("adminChangePassword", (el) => {
  el.innerHTML = `
    <h1>പുതിയ പാസ്‌വേഡ് സെറ്റ് ചെയ്യുക</h1>
    <p class="sub">സുരക്ഷയ്ക്കായി, ആദ്യ ലോഗിനിൽ സ്വന്തമായി ഒരു പാസ്‌വേഡ് സെറ്റ് ചെയ്യണം.</p>
    <form id="pwForm" class="card">
      <label>പുതിയ പാസ്‌വേഡ് (6+ അക്ഷരം)</label><input type="password" name="pw" minlength="6" required>
      <div id="pwErr" class="err" hidden></div>
      <button type="submit" class="btn">സേവ് ചെയ്യുക</button>
    </form>`;
  document.getElementById("pwForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pw = new FormData(e.target).get("pw");
    try {
      await updatePassword(auth.currentUser, pw);
      await updateDoc(doc(db, "admins", auth.currentUser.uid), { mustChangePassword: false });
      window.__adminRole.mustChangePassword = false;
      toast("പാസ്‌വേഡ് സേവ് ചെയ്തു"); go("adminDash");
    } catch (err) {
      document.getElementById("pwErr").textContent = "പിശക്: വീണ്ടും ലോഗിൻ ചെയ്ത് ശ്രമിക്കുക."; document.getElementById("pwErr").hidden = false;
    }
  });
});

/* ---------------- ഡാഷ്ബോർഡ് ---------------- */
function roleLabel(r) { return (window.ADMIN_ROLES && window.ADMIN_ROLES[r]) || r; }
function scopeNote(role) {
  if (role.role === "super" || role.role === "institution") return "എല്ലാ പൂർവ്വ വിദ്യാർത്ഥികളും (ഹുമൈദിയും മറ്റുള്ളവരും) — എല്ലാ ജില്ലയും";
  if (role.role === "humaidi_central") return "ഹുമൈദി ബിരുദധാരികൾ — എല്ലാ ജില്ലയും";
  return "ഹുമൈദി ബിരുദധാരികൾ — " + role.district + " ജില്ല മാത്രം";
}
async function loadAlumni(role) {
  let snap;
  if (role.role === "super" || role.role === "institution") snap = await getDocs(collection(db, "alumni"));
  else if (role.role === "humaidi_central") snap = await getDocs(query(collection(db, "alumni"), where("degreeType", "==", "humaidi")));
  else snap = await getDocs(query(collection(db, "alumni"), where("degreeType", "==", "humaidi"), where("district", "==", role.district)));
  allAlumni = snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

function filterRows(f) {
  return allAlumni.filter(r =>
    (!f.district || r.district === f.district) &&
    (!f.taluk || (r.taluk || "").toLowerCase().includes(f.taluk.toLowerCase())) &&
    (!f.panchayat || (r.panchayat || "").toLowerCase().includes(f.panchayat.toLowerCase())) &&
    (!f.batchYear || String(r.batchYear) === f.batchYear) &&
    (!f.bloodGroup || r.bloodGroup === f.bloodGroup) &&
    (!f.degreeType || r.degreeType === f.degreeType) &&
    (!f.q || (r.name || "").toLowerCase().includes(f.q.toLowerCase()) || (r.phone || "").includes(f.q))
  );
}

registerScreen("adminDash", (el) => {
  const role = window.__adminRole;
  if (!role) { go("adminLogin"); return; }
  el.innerHTML = `
    <div class="row" style="justify-content:space-between;align-items:center">
      <div><h1 style="margin-bottom:2px">ഡാഷ്ബോർഡ്</h1><span class="badge-role">${esc(roleLabel(role.role))}</span></div>
      <div class="row">
        ${(role.role === "super" || role.role === "institution" || role.role === "humaidi_central") ? '<button type="button" class="btn ghost sm" id="goUsers">കമ്മിറ്റി അംഗങ്ങൾ</button>' : ""}
        <button type="button" class="btn ghost sm" id="logoutBtn">ലോഗ്ഔട്ട്</button>
      </div>
    </div>
    <p class="statline">പരിധി: ${esc(scopeNote(role))}</p>
    <div class="card">
      <div class="filters">
        <input id="fq" placeholder="പേര് / ഫോൺ തിരയുക">
        ${(role.role === "super" || role.role === "institution" || role.role === "humaidi_central") ? `<select id="fdistrict"><option value="">എല്ലാ ജില്ലയും</option>${KERALA_DISTRICTS.map(d => `<option>${d}</option>`).join("")}</select>` : ""}
        <input id="ftaluk" placeholder="താലൂക്ക്">
        <input id="fpanchayat" placeholder="പഞ്ചായത്ത്">
        <input id="fbatch" type="number" placeholder="ബാച്ച് വർഷം">
        <select id="fblood"><option value="">എല്ലാ രക്ത ഗ്രൂപ്പും</option>${BLOOD_GROUPS.map(b => `<option>${b}</option>`).join("")}</select>
        ${(role.role === "super" || role.role === "institution") ? `<select id="fdegree"><option value="">എല്ലാ ബിരുദവും</option><option value="humaidi">ഹുമൈദി</option><option value="other">മറ്റ്</option></select>` : ""}
        <button type="button" class="btn sm" id="addAlumnus">+ പുതിയ രേഖ ചേർക്കുക</button>
      </div>
      <div id="tableHost" class="loading">ലോഡ് ചെയ്യുന്നു...</div>
    </div>`;
  document.getElementById("logoutBtn").addEventListener("click", () => signOut(auth));
  const goUsersBtn = document.getElementById("goUsers");
  if (goUsersBtn) goUsersBtn.addEventListener("click", () => go("adminUsers"));
  document.getElementById("addAlumnus").addEventListener("click", () => openAlumnusModal(null));

  function currentFilters() {
    return {
      q: document.getElementById("fq").value.trim(),
      district: role.role === "district" ? role.district : (document.getElementById("fdistrict")?.value || ""),
      taluk: document.getElementById("ftaluk").value.trim(),
      panchayat: document.getElementById("fpanchayat").value.trim(),
      batchYear: document.getElementById("fbatch").value.trim(),
      bloodGroup: document.getElementById("fblood").value,
      degreeType: document.getElementById("fdegree")?.value || (role.role === "humaidi_central" || role.role === "district" ? "humaidi" : "")
    };
  }
  function renderTable() {
    const rows = filterRows(currentFilters());
    const host = document.getElementById("tableHost");
    if (!rows.length) { host.innerHTML = '<p class="statline">ഫലങ്ങളൊന്നും ഇല്ല.</p>'; return; }
    host.innerHTML = `<p class="statline">${rows.length} രേഖകൾ</p><div style="overflow:auto"><table>
      <tr><th>പേര്</th><th>ഫോൺ</th><th>ബാച്ച്</th><th>ജില്ല</th><th>ബിരുദം</th><th>ജോലി</th><th></th></tr>
      ${rows.map(r => `<tr>
        <td>${esc(r.name)}</td><td>${esc(r.phone)}</td><td>${esc(r.batchYear)}</td><td>${esc(r.district)}</td>
        <td><span class="tag ${r.degreeType === "other" ? "other" : ""}">${r.degreeType === "humaidi" ? "ഹുമൈദി" : "മറ്റ്"}</span></td>
        <td>${r.hasJob === "yes" ? esc(r.jobTitle || "ഉണ്ട്") : "ഇല്ല"}</td>
        <td><button type="button" class="btn ghost sm" data-view="${r.id}">കാണുക</button></td>
      </tr>`).join("")}
    </table></div>`;
    host.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => openAlumnusModal(allAlumni.find(a => a.id === b.dataset.view))));
  }
  el.querySelectorAll("#fq,#ftaluk,#fpanchayat,#fbatch").forEach(i => i.addEventListener("input", renderTable));
  el.querySelectorAll("#fdistrict,#fblood,#fdegree").forEach(i => i && i.addEventListener("change", renderTable));

  loadAlumni(role).then(renderTable).catch(err => { document.getElementById("tableHost").innerHTML = '<p class="err">ഡാറ്റ ലഭ്യമാക്കാൻ കഴിഞ്ഞില്ല: ' + esc(err.message) + '</p>'; });
});

/* ---------------- അലുമ്നസ് മോഡൽ (കാണുക / തിരുത്തുക / ചേർക്കുക) ---------------- */
function openAlumnusModal(rec) {
  const isNew = !rec;
  const v = rec || {};
  const role = window.__adminRole;
  const bg = document.createElement("div"); bg.className = "modalbg";
  bg.innerHTML = `<div class="modal">
    <div class="modalhead"><h2 style="margin:0">${isNew ? "പുതിയ രേഖ" : esc(v.name)}</h2><button type="button" class="closex">✕</button></div>
    <form id="aForm">
      <label>പേര് *</label><input name="name" required value="${esc(v.name)}">
      <div class="grid2">
        <div><label>ഫോൺ *</label><input name="phone" required value="${esc(v.phone)}"></div>
        <div><label>ഇമെയിൽ</label><input type="email" name="email" value="${esc(v.email)}"></div>
      </div>
      <div class="grid2">
        <div><label>സ്ഥലം *</label><input name="place" required value="${esc(v.place)}"></div>
        <div><label>പോസ്റ്റ് ഓഫീസ്</label><input name="postOffice" value="${esc(v.postOffice)}"></div>
        <div><label>പഞ്ചായത്ത് *</label><input name="panchayat" required value="${esc(v.panchayat)}"></div>
        <div><label>താലൂക്ക് *</label><input name="taluk" required value="${esc(v.taluk)}"></div>
        <div><label>ജില്ല *</label><select name="district" required ${role.role === "district" ? "disabled" : ""}>${KERALA_DISTRICTS.map(d => `<option ${d === (v.district || role.district) ? "selected" : ""}>${d}</option>`).join("")}</select></div>
        <div><label>സംസ്ഥാനം</label><input name="state" value="${esc(v.state || "കേരളം")}"></div>
      </div>
      <label>ബിരുദ വിഭാഗം *</label>
      <div class="radiorow">
        <label><input type="radio" name="degreeType" value="humaidi" ${v.degreeType === "humaidi" || !v.degreeType ? "checked" : ""} ${role.role === "district" || role.role === "humaidi_central" ? "disabled" : ""}> ഹുമൈദി</label>
        <label><input type="radio" name="degreeType" value="other" ${v.degreeType === "other" ? "checked" : ""} ${role.role === "district" || role.role === "humaidi_central" ? "disabled" : ""}> മറ്റ്</label>
      </div>
      <label>ബാച്ച് വർഷം *</label><input name="batchYear" type="number" required value="${esc(v.batchYear)}">
      <label>മതപരമായി പഠിച്ചത്</label><textarea name="religiousEdu">${esc(v.religiousEdu)}</textarea>
      <label>ഭൗതികപരമായി പഠിച്ചത്</label><textarea name="secularEdu">${esc(v.secularEdu)}</textarea>
      <label>മറ്റ് കോഴ്സുകൾ</label><textarea name="otherCourses">${esc(v.otherCourses)}</textarea>
      <div class="grid2">
        <div><label>രക്ത ഗ്രൂപ്പ്</label><select name="bloodGroup"><option value="">—</option>${BLOOD_GROUPS.map(b => `<option ${b === v.bloodGroup ? "selected" : ""}>${b}</option>`).join("")}</select></div>
        <div><label>വൈവാഹിക നില</label>
          <div class="radiorow">
            <label><input type="radio" name="marital" value="married" ${v.marital === "married" ? "checked" : ""}> വിവാഹിതം</label>
            <label><input type="radio" name="marital" value="unmarried" ${v.marital === "unmarried" ? "checked" : ""}> അല്ല</label>
          </div>
        </div>
      </div>
      <label>മക്കൾ</label><input type="number" min="0" name="childrenCount" value="${esc(v.childrenCount || 0)}">
      <label>ജോലി ഉണ്ടോ?</label>
      <div class="radiorow">
        <label><input type="radio" name="hasJob" value="yes" ${v.hasJob === "yes" ? "checked" : ""}> ഉണ്ട്</label>
        <label><input type="radio" name="hasJob" value="no" ${v.hasJob === "no" ? "checked" : ""}> ഇല്ല</label>
      </div>
      <div class="grid2">
        <div><label>ജോലി / തസ്തിക</label><input name="jobTitle" value="${esc(v.jobTitle)}"></div>
        <div><label>ജോലി സ്ഥലം</label><input name="jobLocation" value="${esc(v.jobLocation)}"></div>
      </div>
      <div class="row" style="margin-top:18px">
        <button type="submit" class="btn" style="flex:1">${isNew ? "ചേർക്കുക" : "സേവ് ചെയ്യുക"}</button>
        ${!isNew ? '<button type="button" class="btn danger" id="delBtn" style="flex:0 0 auto">🗑️</button>' : ""}
      </div>
    </form>
  </div>`;
  document.body.appendChild(bg);
  bg.querySelector(".closex").addEventListener("click", () => bg.remove());
  bg.addEventListener("click", (e) => { if (e.target === bg) bg.remove(); });
  const delBtn = bg.querySelector("#delBtn");
  if (delBtn) delBtn.addEventListener("click", async () => {
    if (!confirm("ഈ രേഖ ഡിലീറ്റ് ചെയ്യണോ?")) return;
    await deleteDoc(doc(db, "alumni", rec.id));
    allAlumni = allAlumni.filter(a => a.id !== rec.id);
    bg.remove(); toast("ഡിലീറ്റ് ചെയ്തു"); go("adminDash");
  });
  bg.querySelector("#aForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    data.childrenCount = Number(data.childrenCount || 0);
    data.batchYear = Number(data.batchYear);
    if (role.role === "district") { data.district = role.district; data.degreeType = "humaidi"; }
    if (role.role === "humaidi_central") data.degreeType = "humaidi";
    data.updatedAt = serverTimestamp();
    try {
      if (isNew) { data.createdAt = serverTimestamp(); data.source = "admin"; await setDoc(doc(collection(db, "alumni")), data); }
      else await updateDoc(doc(db, "alumni", rec.id), data);
      toast("സേവ് ചെയ്തു"); bg.remove(); go("adminDash");
    } catch (err) { toast("പിശക്: " + err.message); }
  });
}

/* ---------------- കമ്മിറ്റി അംഗങ്ങൾ (യൂസർ മാനേജ്മെന്റ്) ---------------- */
function addableRole(myRole) {
  if (myRole === "super") return "institution";
  if (myRole === "institution") return "humaidi_central";
  if (myRole === "humaidi_central") return "district";
  return null;
}
registerScreen("adminUsers", (el) => {
  const role = window.__adminRole;
  const nextRole = addableRole(role.role);
  el.innerHTML = `
    <div class="row" style="justify-content:space-between;align-items:center">
      <h1>കമ്മിറ്റി അംഗങ്ങൾ</h1>
      <button type="button" class="btn ghost sm" id="backDash">◂ ഡാഷ്ബോർഡ്</button>
    </div>
    ${nextRole ? `<div class="card">
      <h2 style="margin-top:0">പുതിയ ${esc(roleLabel(nextRole))} ചേർക്കുക</h2>
      <form id="newAdminForm">
        <label>പേര്</label><input name="name" required>
        <label>ഇമെയിൽ</label><input type="email" name="email" required>
        <label>തുടക്ക പാസ്‌വേഡ് (6+ അക്ഷരം)</label><input type="password" name="pw" minlength="6" required>
        ${nextRole === "district" ? `<label>ജില്ല</label><select name="district" required>${KERALA_DISTRICTS.map(d => `<option>${d}</option>`).join("")}</select>` : ""}
        <div id="newAdminErr" class="err" hidden></div>
        <button type="submit" class="btn">ചേർക്കുക</button>
      </form>
    </div>` : ""}
    <div class="card"><h2 style="margin-top:0">നിലവിലെ അംഗങ്ങൾ</h2><div id="userList" class="loading">ലോഡ് ചെയ്യുന്നു...</div></div>`;
  document.getElementById("backDash").addEventListener("click", () => go("adminDash"));

  const form = document.getElementById("newAdminForm");
  if (form) form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const errEl = document.getElementById("newAdminErr"); errEl.hidden = true;
    try {
      // പ്രാഥമിക അഡ്മിന്റെ ലോഗിൻ നിലനിർത്താൻ ഒരു secondary Firebase app ഉപയോഗിച്ചാണ് പുതിയ യൂസറെ ഉണ്ടാക്കുന്നത്
      const secondary = initializeApp(window.FIREBASE_CONFIG, "secondary-" + Date.now());
      const secAuth = getAuth2(secondary);
      const cred = await createUserWithEmailAndPassword(secAuth, fd.get("email"), fd.get("pw"));
      const uid = cred.user.uid;
      await secAuth.signOut();
      await setDoc(doc(db, "admins", uid), {
        name: fd.get("name"), email: fd.get("email"), role: nextRole,
        district: nextRole === "district" ? fd.get("district") : null,
        createdBy: role, mustChangePassword: true, createdAt: serverTimestamp()
      });
      toast("ചേർത്തു"); form.reset(); loadUsers();
    } catch (err) { errEl.textContent = "പിശക്: " + err.message; errEl.hidden = false; }
  });

  async function loadUsers() {
    const host = document.getElementById("userList");
    try {
      const snap = await getDocs(collection(db, "admins"));
      let list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (role.role === "humaidi_central") list = list.filter(u => u.role === "district");
      else if (role.role === "institution") list = list.filter(u => u.role === "humaidi_central" || u.role === "district");
      else if (role.role === "super") list = list.filter(u => u.role !== "super");
      if (!list.length) { host.innerHTML = '<p class="statline">ആരെയും ചേർത്തിട്ടില്ല.</p>'; return; }
      host.innerHTML = `<table><tr><th>പേര്</th><th>ഇമെയിൽ</th><th>റോൾ</th><th>ജില്ല</th></tr>
        ${list.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(roleLabel(u.role))}</td><td>${esc(u.district || "—")}</td></tr>`).join("")}
      </table>`;
    } catch (err) { host.innerHTML = '<p class="err">ലഭ്യമാക്കാൻ കഴിഞ്ഞില്ല: ' + esc(err.message) + '</p>'; }
  }
  loadUsers();
});
