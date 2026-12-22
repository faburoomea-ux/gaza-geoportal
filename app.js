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
const VIEWS = { all: [[31.42, 34.38], 11], NGZ: [[31.54, 34.5], 13], GZA: [[31.5, 34.44], 12], DYB: [[31.42, 34.36], 13], KYN: [[31.34, 34.3], 12], RFH: [[31.28, 34.25], 13] };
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
  $("count").textContent = items.length ? `${tr("count", "عدد الطبقات")}: ${items.length}` : tr("none", "لا توجد نتائج. امسح البحث أو اختر «كل القطاع».");
  $("list").replaceChildren(...items.map((d) => {
    const card = el("article", "", d.id === activeId ? "on" : "");
    const row = el("div", "", "row");
    row.append(button(d.id === activeId ? tr("hide", "إخفاء") : tr("show", "عرض على الخريطة"), "btn", () => toggle(d)), button(tr("dl", "تنزيل"), "btn line", () => download(d)));
    card.append(el("h3", d.title), el("div", `${d.category}، ${tr(d.province, PROVINCES[d.province])}، ${tr("source", "المصدر")}: ${d.source}، ${d.date}`, "meta"), row);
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
    if (!inGaza(data)) throw new Error("crs");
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
  } catch (err) {
    if (activeId === d.id) { activeId = null; render(); }
    toast(err.message === "crs" ? tr("bad", "إحداثيات الطبقة ليست WGS84 (EPSG:4326) داخل غزة. أعد تصديرها من QGIS.") : tr("fail", "تعذّر تحميل الملف."));
  }
}

function download(d) {
  Object.assign(document.createElement("a"), { href: d.file, download: `${d.title}.geojson` }).click();
}

function setProvince(code) {
  province = code;
  map.flyTo(...VIEWS[code]);
  [...$("provinces").children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.code === code));
  render();
}
Object.entries(PROVINCES).forEach(([code, name]) => {
  const b = button(name, "", () => setProvince(code));
  b.dataset.t = code;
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
  const code = ["NGZ", "DYB", "KYN", "RFH", "GZA"].find((c) => t.includes(norm(PROVINCES[c])) || t.includes(EN[c].toLowerCase()));
  const words = t.split(/\s+/).map((w) => w.replace(/^(ال|بال|وال)/, "")).filter((w) => w.length > 2);
  const hit = datasets.find((d) => (!code || d.province === code || d.province === "all") && words.some((w) => norm(`${d.title} ${d.category}`).includes(w)));
  $("msgs").append(el("p", text, "me"), el("p", hit ? tr("found", "عرضت على الخريطة: ") + hit.title : tr("nomatch", "لا توجد طبقة مطابقة.")));
  if (hit) { $("q").value = ""; setProvince(code || "all"); if (activeId !== hit.id) toggle(hit); }
  $("msgs").scrollTop = $("msgs").scrollHeight;
  e.target.reset();
};

// موقعي (يُعرض على جهازك فقط)
let me;
$("locate").onclick = () => map.locate({ setView: true, maxZoom: 16 });
map.on("locationfound", (e) => { me?.remove(); me = L.circleMarker(e.latlng, { radius: 8, color: "#d9a52b" }).addTo(map); });
map.on("locationerror", () => toast(tr("noloc", "تعذّر تحديد موقعك.")));

// قياس المسافة: انقر نقاطاً متتالية، واضغط الزر مجدداً للمسح
const ruler = L.polyline([], { color: "#d9a52b", weight: 4 }).addTo(map);
let measuring = false;
$("measure").onclick = () => { measuring = !measuring; ruler.setLatLngs([]).unbindTooltip(); $("measure").setAttribute("aria-pressed", measuring); };
map.on("click", (e) => {
  if (!measuring) return;
  ruler.addLatLng(e.latlng);
  const pts = ruler.getLatLngs();
  const m = pts.slice(1).reduce((sum, p, i) => sum + map.distance(pts[i], p), 0);
  ruler.unbindTooltip().bindTooltip(m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`, { permanent: true }).openTooltip(e.latlng);
});

$("share").onclick = () => {
  const c = map.getCenter();
  const url = `${location.origin}${location.pathname}#${map.getZoom()}/${c.lat.toFixed(5)}/${c.lng.toFixed(5)}`;
  navigator.clipboard.writeText(url).then(() => toast(tr("copied", "نُسخ الرابط")), () => toast(url));
};

setProvince("all");
const [z, lat, lng] = location.hash.slice(1).split("/").map(Number);
if ([z, lat, lng].every(Number.isFinite)) map.setView([lat, lng], z);
initPrefs(render);
fetch("data/catalog.json", { cache: "no-cache" })
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((rows) => { datasets = rows; render(); })
  .catch(() => toast("تعذّر تحميل الكتالوج. افتح الموقع من رابط الاستضافة، لا من الملف مباشرة."));
