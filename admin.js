const form = document.getElementById("f"), status = document.getElementById("status"), list = document.getElementById("layers");
const login = document.getElementById("login");
const field = (n) => login.elements[n] || form.elements[n];
field("repo").value = store.get("repo") || "";

async function gh(path, options = {}) {
  const res = await fetch(`https://api.github.com/repos/${field("repo").value.trim()}${path === null ? "" : "/contents/" + path}`, {
    ...options, cache: "no-store",
    headers: { Authorization: `Bearer ${field("token").value.trim()}`, Accept: "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error({ 401: "المفتاح غير صحيح أو منتهي.", 403: "المفتاح لا يملك صلاحية الكتابة.", 404: "المستودع غير موجود أو المفتاح لا يصل إليه." }[res.status] || `خطأ من GitHub (${res.status}). حاول مرة أخرى.`);
  return res.json();
}
const encode = (text) => {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(bin);
};
const put = (path, text, message, sha) => gh(path, { method: "PUT", body: JSON.stringify({ message, content: encode(text), sha }) });
async function catalog() {
  const f = await gh("data/catalog.json");
  const bytes = Uint8Array.from(atob(f.content.replace(/\n/g, "")), (c) => c.charCodeAt(0));
  return { sha: f.sha, rows: JSON.parse(new TextDecoder().decode(bytes)) };
}

form.onsubmit = async (e) => {
  e.preventDefault();
  const button = e.submitter;
  button.disabled = true;
  status.textContent = tr("busy", "جارٍ النشر…");
  try {
    const file = field("file").files[0];
    if (file.size > 20 * 1024 * 1024) throw new Error("الملف أكبر من 20 ميجابايت. بسّط الهندسة أو قسّمه.");
    const text = await file.text();
    let type;
    let geo;
    try { geo = JSON.parse(text); type = geo.type; } catch { /* يعالج أدناه */ }
    if (type !== "FeatureCollection") throw new Error("الملف يجب أن يكون GeoJSON من نوع FeatureCollection.");
    if (!inGaza(geo)) throw new Error(tr("bad", "إحداثيات الملف ليست WGS84 (EPSG:4326) داخل غزة. أعد تصديره من QGIS."));
    const { sha, rows } = await catalog();
    const id = String(Date.now()), path = `data/${id}.geojson`;
    await put(path, text, `add layer ${id}`);
    const value = (n) => field(n).value.trim();
    rows.unshift({ id, title: value("title"), category: value("category"), province: value("province"), source: value("source"), date: new Date().toISOString().slice(0, 10), file: path });
    await put("data/catalog.json", JSON.stringify(rows, null, 2), `catalog: add ${id}`, sha);
    status.textContent = tr("done", "تم النشر. تظهر الطبقة على الموقع خلال دقيقة تقريباً.");
    ["title", "category", "source", "file"].forEach((n) => (field(n).value = ""));
  } catch (err) { status.textContent = err.message; }
  button.disabled = false;
};

async function showLayers() {
  try {
    const { sha, rows } = await catalog();
    list.hidden = false;
    list.replaceChildren(rows.length ? "" : "لا توجد طبقات منشورة.", ...rows.map((d) => {
      const item = document.createElement("article"), del = document.createElement("button");
      del.className = "btn line";
      del.textContent = tr("del", "حذف");
      del.onclick = async () => {
        if (!del.dataset.sure) { del.dataset.sure = "1"; return (del.textContent = tr("confirm", "تأكيد الحذف")); }
        del.disabled = true;
        try {
          await put("data/catalog.json", JSON.stringify(rows.filter((r) => r.id !== d.id), null, 2), `catalog: remove ${d.id}`, sha);
          const f = await gh(d.file);
          await gh(d.file, { method: "DELETE", body: JSON.stringify({ message: `delete ${d.id}`, sha: f.sha }) });
          showLayers();
        } catch (err) { status.textContent = err.message; }
      };
      item.append(d.title, del);
      return item;
    }));
  } catch (err) { status.textContent = err.message; }
}
document.getElementById("show").onclick = showLayers;

// الدخول: GitHub نفسه يتحقق من المفتاح وصلاحية الكتابة. لا يُحفظ المفتاح
login.onsubmit = async (e) => {
  e.preventDefault();
  try {
    const repo = await gh(null);
    if (!repo.permissions?.push) throw new Error(tr("denied", "المفتاح لا يملك صلاحية الكتابة."));
    store.set("repo", field("repo").value.trim());
    login.hidden = true; form.hidden = false; status.textContent = "";
  } catch (err) { status.textContent = err.message; }
};
document.getElementById("logout").onclick = () => location.reload();
initPrefs();
