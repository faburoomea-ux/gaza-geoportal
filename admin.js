const form = document.getElementById("f"), status = document.getElementById("status"), list = document.getElementById("layers");
const field = (n) => form.elements[n];
field("repo").value = localStorage.getItem("repo") || "";

async function gh(path, options = {}) {
  localStorage.setItem("repo", field("repo").value.trim());
  const res = await fetch(`https://api.github.com/repos/${field("repo").value.trim()}/contents/${path}`, {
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
  status.textContent = "جارٍ النشر…";
  try {
    const file = field("file").files[0];
    if (file.size > 20 * 1024 * 1024) throw new Error("الملف أكبر من 20 ميجابايت. بسّط الهندسة أو قسّمه.");
    const text = await file.text();
    let type;
    try { type = JSON.parse(text).type; } catch { /* يعالج أدناه */ }
    if (type !== "FeatureCollection") throw new Error("الملف يجب أن يكون GeoJSON من نوع FeatureCollection.");
    const { sha, rows } = await catalog();
    const id = String(Date.now()), path = `data/${id}.geojson`;
    await put(path, text, `add layer ${id}`);
    const value = (n) => field(n).value.trim();
    rows.unshift({ id, title: value("title"), category: value("category"), province: value("province"), source: value("source"), date: new Date().toISOString().slice(0, 10), file: path });
    await put("data/catalog.json", JSON.stringify(rows, null, 2), `catalog: add ${id}`, sha);
    status.textContent = "تم النشر. تظهر الطبقة على الموقع خلال دقيقة تقريباً.";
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
      del.textContent = "حذف من الموقع";
      del.onclick = async () => {
        if (del.textContent !== "تأكيد الحذف") return (del.textContent = "تأكيد الحذف");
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
