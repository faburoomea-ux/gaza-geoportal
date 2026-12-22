const $ = (id) => document.getElementById(id);
const PROVINCES = { all: "كل القطاع", NGZ: "شمال غزة", GZA: "غزة", DYB: "دير البلح", KYN: "خانيونس", RFH: "رفح" };

const map = L.map("map", { zoomControl: false }).setView([31.42, 34.38], 11);
L.control.zoom({ position: "topleft" }).addTo(map);
L.control.scale({ imperial: false }).addTo(map);
const esri = (name) => L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/${name}/MapServer/tile/{z}/{y}/{x}`, { attribution: "Tiles &copy; Esri", maxNativeZoom: name.startsWith("Canvas") ? 16 : 18, maxZoom: 19 });
const bases = {
  "خريطة الشوارع": L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap contributors" }).addTo(map),
  "صور فضائية (Esri)": esri("World_Imagery"),
  "رمادي فاتح (Esri)": esri("Canvas/World_Light_Gray_Base"),
};
L.control.layers(bases, null, { position: "topright" }).addTo(map);

let datasets = [];
let province = "all", activeId = null, activeLayer = null, timer;

const toast = (text) => { $("toast").textContent = text; clearTimeout(timer); timer = setTimeout(() => ($("toast").textContent = ""), 3500); };
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text || "", className: cls || "" });
const button = (text, cls, onclick) => Object.assign(el("button", text, cls), { onclick });
// توحيد الحروف العربية ليعمل البحث مع الهمزات والمسافات
const norm = (s) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/خان يونس/g, "خانيونس");

function render() {
  const q = norm($("q").value.trim());
  const items = datasets.filter((d) =>
    (province === "all" || d.province === province || d.province === "all") &&
    norm(`${d.title} ${d.category} ${PROVINCES[d.province]}`).includes(q));
  $("count").textContent = items.length ? `عدد الطبقات: ${items.length}` : "لا توجد نتائج. امسح البحث أو اختر «كل القطاع».";
  $("list").replaceChildren(...items.map((d) => {
    const card = el("article", "", d.id === activeId ? "on" : "");
    const row = el("div", "", "row");
    row.append(button(d.id === activeId ? "إخفاء" : "عرض على الخريطة", "btn", () => toggle(d)), button("تنزيل", "btn line", () => download(d)));
    card.append(el("h3", d.title), el("div", `${d.category}، ${PROVINCES[d.province]}، المصدر: ${d.source}، ${d.date}`, "meta"), row);
    return card;
  }));
}

async function toggle(d) {
  if (activeLayer) map.removeLayer(activeLayer);
  activeLayer = null;
  if (activeId === d.id) { activeId = null; return render(); }
  activeId = d.id; render();
  try {
    const res = await fetch(d.file);
    if (!res.ok) throw new Error();
    const data = await res.json();
    if (activeId !== d.id) return;
    if (activeLayer) map.removeLayer(activeLayer);
    const style = { color: "#0b3a6f", weight: 2, fillColor: "#0a9396", fillOpacity: 0.55 };
    activeLayer = L.geoJSON(data, {
      style,
      pointToLayer: (f, ll) => L.circleMarker(ll, { ...style, radius: 7 }),
      onEachFeature: (f, layer) => {
        const rows = Object.entries(f.properties || {}).map(([k, v]) => el("div", `${k}: ${v ?? ""}`));
        if (rows.length) { const box = el("div"); box.append(...rows); layer.bindPopup(box); }
      },
    }).addTo(map);
    map.fitBounds(activeLayer.getBounds(), { maxZoom: 15 });
  } catch {
    if (activeId === d.id) { activeId = null; render(); }
    toast("تعذّرت المعاينة: لا يتوفر ملف GeoJSON صالح.");
  }
}

function download(d) {
  Object.assign(document.createElement("a"), { href: d.file, download: `${d.title}.geojson` }).click();
}

function setProvince(code) {
  province = code;
  [...$("provinces").children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.code === code));
  render();
}
Object.entries(PROVINCES).forEach(([code, name]) => {
  const b = button(name, "", () => setProvince(code));
  b.dataset.code = code;
  $("provinces").append(b);
});
$("q").oninput = render;

$("aiBtn").onclick = () => ($("ai").hidden = !$("ai").hidden);
$("aiClose").onclick = () => ($("ai").hidden = true);
$("aiForm").onsubmit = (e) => {
  e.preventDefault();
  const text = $("aiInput").value.trim();
  if (!text) return;
  const t = norm(text).replace(/قطاع غزه/g, "");
  const code = ["NGZ", "DYB", "KYN", "RFH", "GZA"].find((c) => t.includes(norm(PROVINCES[c])));
  const words = t.split(/\s+/).map((w) => w.replace(/^(ال|بال|وال)/, "")).filter((w) => w.length > 2);
  const hit = datasets.find((d) => (!code || d.province === code || d.province === "all") && words.some((w) => norm(`${d.title} ${d.category}`).includes(w)));
  $("msgs").append(el("p", text, "me"), el("p", hit ? `وجدت «${hit.title}» وعرضتها على الخريطة.` : "لا توجد طبقة مطابقة. جرّب كلمة أخرى مثل «مدارس»."));
  if (hit) { $("q").value = ""; setProvince(code || "all"); if (activeId !== hit.id) toggle(hit); }
  $("msgs").scrollTop = $("msgs").scrollHeight;
  e.target.reset();
};

setProvince("all");
fetch("data/catalog.json", { cache: "no-cache" })
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((rows) => { datasets = rows; render(); })
  .catch(() => toast("تعذّر تحميل الكتالوج. افتح الموقع من رابط الاستضافة، لا من الملف مباشرة."));
