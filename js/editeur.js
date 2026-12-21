// Onglet « Contenu » : ajouter des questions, photos et musiques sans toucher au code.
import { R, set, update, lire, esc, toast, COULEURS } from "./commun.js";
import { S } from "./moteur.js";

const nid = () => "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const lireFichier = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(f); });
async function reduire(fichier) {
  const b = await createImageBitmap(fichier), k = Math.min(1, 1400 / Math.max(b.width, b.height));
  const c = document.createElement("canvas"); c.width = b.width * k; c.height = b.height * k;
  c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", .82);
}
const enregistrer = c => set(R("content"), c).then(() => toast("Enregistré ✔"));

export function editeur(zone) {
  const c = S.content && structuredClone(S.content);
  const ouverts = new Set([...zone.querySelectorAll("details[open]")].map(d => d.dataset.id));
  zone.innerHTML = `<div class="editeur"><div class="carte"><h2>Sauvegarde</h2><div class="actions">
    <label class="btn">📥 Importer un fichier<input type="file" id="import" accept=".json" hidden></label>
    <button class="btn gris" id="export">📤 Exporter</button></div></div></div>`;
  const ed = zone.firstChild;
  zone.querySelector("#import").onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!d.content?.games) throw new Error("fichier non reconnu");
      if (S.content && !confirm("Remplacer tout le contenu actuel ?")) return;
      toast("Import en cours…");
      await set(R("media"), null);
      for (const [k, v] of Object.entries(d.media || {})) await set(R("media/" + k), v);
      await enregistrer(d.content);
    } catch (err) { toast("Import impossible : " + err.message); }
  };
  zone.querySelector("#export").onclick = async () => {
    const blob = new Blob([JSON.stringify({ content: S.content, media: (await lire("media")) || {} })], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "contenu-sauvegarde.json"; a.click();
  };
  if (!c) return;

  c.games.forEach(g => {
    g.items ||= [];
    const carte = document.createElement("div"); carte.className = "carte";
    carte.innerHTML = `<h2>${esc(g.title)}</h2><label>Titre<input data-g="title" value="${esc(g.title)}"></label>
      <label>Durée du chrono (s)<input data-g="duration" type="number" min="5" value="${g.duration}"></label>`;
    carte.querySelectorAll("[data-g]").forEach(i => i.onchange = () => { g[i.dataset.g] = i.type === "number" ? Math.max(5, +i.value) : i.value; enregistrer(c); });
    g.items.forEach((it, n) => carte.append(fiche(c, g, it, n, ouverts)));
    const plus = document.createElement("button"); plus.className = "btn"; plus.textContent = "➕ Ajouter";
    plus.onclick = () => {
      const id = nid(); ouverts.add(id);
      g.items.push(g.type === "quiz" ? { id, question: "Nouvelle question", options: ["A", "B", "C", "D"], correct: 0, revealText: "", revealImg: "" }
        : g.type === "photo" ? { id, img: "", answer: "", caption: "" } : { id, artist: "Artiste", title: "Titre", audio: "", revealImg: "", start: 0, replay: false });
      enregistrer(c);
    };
    carte.append(plus); ed.append(carte);
  });
}

function fiche(c, g, it, n, ouverts) {
  const d = document.createElement("details"); d.dataset.id = it.id; d.open = ouverts.has(it.id);
  const champ = (k, nom, type = "text") => `<label>${nom}<input data-k="${k}" type="${type}" value="${esc(it[k] ?? "")}"></label>`;
  const fichier = (k, nom, accept) => `<label>${nom} ${it[k] ? "✅ présent" : "— aucun"}<input type="file" data-f="${k}" accept="${accept}"></label>${it[k] ? `<div data-apercu="${k}"></div>` : ""}`;
  let h = `<summary>${n + 1}. ${esc(it.question || it.answer || it.caption || (it.artist ? `${it.artist} – ${it.title}` : "Photo"))}${g.type === "blind" && !it.audio ? " ⚠️ audio manquant" : ""}</summary>`;
  if (g.type === "quiz") h += champ("question", "Question") + it.options.map((o, i) => `<label>${COULEURS[i].nom}<input data-o="${i}" value="${esc(o)}"></label>`).join("")
    + `<label>Bonne réponse<select data-k="correct">${COULEURS.map((x, i) => `<option value="${i}" ${i === it.correct ? "selected" : ""}>${x.nom}</option>`).join("")}</select></label>`
    + champ("revealText", "Texte de révélation") + fichier("revealImg", "Image de révélation", "image/*");
  if (g.type === "photo") h += champ("answer", "Bonne réponse (visible par vous)") + champ("caption", "Légende affichée à la révélation") + fichier("img", "Photo", "image/*");
  if (g.type === "blind") h += champ("artist", "Artiste") + champ("title", "Titre") + fichier("audio", "Fichier audio (MP3, 7 Mo max)", "audio/*")
    + champ("start", "Début de l'extrait (secondes)", "number") + `<label><input type="checkbox" data-k="replay" ${it.replay ? "checked" : ""} style="width:auto"> Rejouer le même extrait à chaque phase (sinon la musique continue)</label>` + fichier("revealImg", "Image de révélation", "image/*");
  h += `<div class="actions"><button class="btn petit gris" data-x="-1">↑</button><button class="btn petit gris" data-x="1">↓</button><button class="btn petit danger" data-x="0">Supprimer</button></div>`;
  d.innerHTML = h;

  const apercus = () => d.querySelectorAll("[data-apercu]").forEach(async z => {
    if (z.innerHTML) return;
    z.innerHTML = " ";
    const v = await lire("media/" + it[z.dataset.apercu]);
    if (v) z.innerHTML = z.dataset.apercu === "audio" ? `<audio controls src="${v}"></audio>` : `<img class="apercu" src="${v}" alt="">`;
  });
  d.ontoggle = () => d.open && apercus();
  if (d.open) apercus();
  d.querySelectorAll("[data-k]").forEach(i => i.onchange = () => {
    const k = i.dataset.k;
    it[k] = i.type === "checkbox" ? i.checked : i.type === "number" || k === "correct" ? +i.value : i.value; enregistrer(c);
  });
  d.querySelectorAll("[data-o]").forEach(i => i.onchange = () => { it.options[+i.dataset.o] = i.value; enregistrer(c); });
  d.querySelectorAll("[data-f]").forEach(i => i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    if (i.dataset.f === "audio" && f.size > 7e6) return toast("Fichier trop lourd (7 Mo max) : raccourcissez-le.");
    toast("Envoi…");
    try {
      const id = nid();
      await set(R("media/" + id), i.dataset.f === "audio" ? await lireFichier(f) : await reduire(f));
      it[i.dataset.f] = id; await enregistrer(c);
    } catch (e) { toast("Échec : " + e.message); }
  });
  d.querySelectorAll("[data-x]").forEach(b => b.onclick = () => {
    const x = +b.dataset.x;
    if (!x) { if (!confirm("Supprimer ?")) return; g.items.splice(n, 1); }
    else { const m = n + x; if (m < 0 || m >= g.items.length) return; [g.items[n], g.items[m]] = [g.items[m], g.items[n]]; }
    enregistrer(c);
  });
  return d;
}
