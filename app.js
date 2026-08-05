/* ============================================================
   Taller Tlacuilos · Directorio de bodegas de arte
   Campos: proyecto, diseñador/x, asistente, teléfono.
   Datos en la nube (Cloudflare KV vía /api/projects) con
   respaldo local automático si la API no responde.
   ============================================================ */

(function () {
  "use strict";

  const API = "/api/projects";
  const STORAGE_KEY = "tlacuilos.bodegas.v1";

  let items = [];
  let query = "";
  let deleteTargetId = null;
  let mode = "cargando";

  const $ = (sel) => document.querySelector(sel);
  const uid = () => "p_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }
  const telHref = (p) => "tel:" + String(p || "").replace(/[^\d+]/g, "");
  const waHref = (p) => "https://wa.me/" + String(p || "").replace(/\D/g, "");
  const mapsHref = (a) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(String(a || ""));

  /* ---------- Respaldo local ---------- */
  const local = (() => {
    let memory = null, usable = true;
    try { localStorage.setItem("__t__", "1"); localStorage.removeItem("__t__"); }
    catch (e) { usable = false; }
    return {
      read() {
        if (usable) { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch (e) { return []; } }
        return memory || [];
      },
      write(d) {
        if (usable) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); return; } catch (e) {} }
        memory = d;
      }
    };
  })();

  /* ---------- Toasts ---------- */
  function toast(msg, kind) {
    const el = document.createElement("div");
    el.className = "toast" + (kind ? " toast--" + kind : "");
    el.textContent = msg;
    $("#toasts").appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0"; el.style.transform = "translateY(6px)";
      el.style.transition = "opacity .2s, transform .2s";
      setTimeout(() => el.remove(), 220);
    }, 2400);
  }

  /* ---------- API ---------- */
  async function apiList() {
    const r = await fetch(API, { headers: { "Accept": "application/json" } });
    if (!r.ok) throw new Error("api");
    return r.json();
  }
  async function apiSend(method, body) {
    const r = await fetch(API, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) {
      let msg = "Error del servidor";
      try { const e = await r.json(); if (e && e.error) msg = e.error; } catch (_) {}
      throw new Error(msg);
    }
    return r.json();
  }

  async function boot() {
    try { items = await apiList(); mode = "nube"; }
    catch (e) { items = local.read(); mode = "local"; }
    setBadge();
    render();
  }
  async function refresh() {
    if (mode === "nube") {
      try { items = await apiList(); } catch (e) { toast("No se pudo actualizar desde la nube", "err"); }
    } else { items = local.read(); }
    render();
  }

  function setBadge() {
    const b = $("#modeBadge");
    if (!b) return;
    if (mode === "nube") { b.textContent = "● Nube"; b.className = "mode mode--cloud"; b.title = "Sincronizado entre dispositivos."; }
    else { b.textContent = "● Local"; b.className = "mode mode--local"; b.title = "Sin conexión con la base de datos. Se guarda solo en este navegador."; }
  }

  /* ---------- Render ---------- */
  const grid = $("#grid");
  const emptyEl = $("#empty");
  const noResultsEl = $("#noResults");

  function filtered() {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((p) =>
      (p.name || "").toLowerCase().includes(q) ||
      (p.address || "").toLowerCase().includes(q) ||
      (p.designer || "").toLowerCase().includes(q) ||
      (p.assistant || "").toLowerCase().includes(q) ||
      (p.phone || "").toLowerCase().includes(q)
    );
  }

  const copyIcon = '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2m0 16H8V7h11z"/></svg>';
  const waIcon = '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15l-1.4 5 5.1-1.3A10 10 0 1 0 12 2m0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20m4.4-6c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.8 1-.3.2-.5.1a6.5 6.5 0 0 1-1.9-1.2 7.2 7.2 0 0 1-1.3-1.7c-.1-.2 0-.4.1-.5l.4-.4.2-.4v-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.6.3 2.7 2.7 0 0 0-.9 2 4.7 4.7 0 0 0 1 2.5 10.7 10.7 0 0 0 4.1 3.6c1.4.6 2 .7 2.7.6a2.3 2.3 0 0 0 1.5-1.1 1.9 1.9 0 0 0 .1-1.1c0-.1-.2-.2-.4-.3"/></svg>';

  function valueRow(label, val) {
    if (val) {
      return `<div class="link-row">
        <span class="link-row__label">${label}</span>
        <span class="value"><span class="value__text">${escapeHtml(val)}</span></span>
      </div>`;
    }
    return `<div class="link-row">
      <span class="link-row__label">${label}</span>
      <span class="value is-empty"><span class="value__text">Sin dato</span></span>
    </div>`;
  }

  function phoneRow(phone) {
    if (!phone) {
      return `<div class="link-row">
        <span class="link-row__label">Teléfono de contacto</span>
        <span class="value is-empty"><span class="value__text">Sin dato</span></span>
      </div>`;
    }
    const p = escapeHtml(phone);
    return `<div class="link-row">
      <span class="link-row__label">Teléfono de contacto</span>
      <div class="link-row__main phone-actions">
        <a class="link" href="${escapeHtml(telHref(phone))}" title="Llamar ${p}">
          <span class="link__text">${p}</span>
          <span class="link__ext" aria-hidden="true">📞</span>
        </a>
        <a class="copybtn wabtn" href="${escapeHtml(waHref(phone))}" target="_blank" rel="noopener noreferrer" title="Abrir WhatsApp" aria-label="WhatsApp">${waIcon}</a>
        <button class="copybtn" type="button" data-copy="${p}" title="Copiar teléfono" aria-label="Copiar teléfono">${copyIcon}</button>
      </div>
    </div>`;
  }

  const mapsIcon = '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7m0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5"/></svg>';

  function addressRow(addr) {
    if (!addr) {
      return `<div class="link-row">
        <span class="link-row__label">Dirección / Ubicación</span>
        <div class="addr"><div class="addr__text is-empty">Sin dato</div></div>
      </div>`;
    }
    const a = escapeHtml(addr);
    return `<div class="link-row">
      <span class="link-row__label">Dirección / Ubicación</span>
      <div class="addr">
        <div class="addr__text">${a}</div>
        <div class="addr__actions">
          <a class="link" href="${escapeHtml(mapsHref(addr))}" target="_blank" rel="noopener noreferrer" title="Abrir en Google Maps">
            <span class="link__text">Ver en Maps</span>
            <span class="link__ext" aria-hidden="true">↗</span>
          </a>
          <button class="copybtn" type="button" data-copy="${a}" title="Copiar dirección" aria-label="Copiar dirección">${copyIcon}</button>
        </div>
      </div>
    </div>`;
  }

  function cardHtml(p) {
    return `<article class="card" data-id="${p.id}">
      <div class="card__head"><h3 class="card__title">${escapeHtml(p.name)}</h3></div>
      <div class="card__body">
        ${addressRow(p.address)}
        ${valueRow("Diseñador/x", p.designer)}
        ${valueRow("Asistente", p.assistant)}
        ${phoneRow(p.phone)}
      </div>
      <div class="card__foot">
        <button class="btn btn--ghost" data-edit="${p.id}">Editar</button>
        <button class="btn btn--danger" data-del="${p.id}">Eliminar</button>
      </div>
    </article>`;
  }

  function render() {
    $("#statTotal").textContent = items.length;
    const list = filtered();
    const hasItems = items.length > 0;
    const hasResults = list.length > 0;
    emptyEl.hidden = hasItems;
    noResultsEl.hidden = !(hasItems && !hasResults);
    grid.hidden = !hasResults;
    grid.innerHTML = list.map(cardHtml).join("");
  }

  /* ---------- Modal ---------- */
  const modal = $("#modal");
  const form = $("#projectForm");
  const fId = $("#projectId");
  const fName = $("#fName");
  const fAddress = $("#fAddress");
  const fDesigner = $("#fDesigner");
  const fAssistant = $("#fAssistant");
  const fPhone = $("#fPhone");

  function openModal(item) {
    clearErrors();
    if (item) {
      $("#dialogTitle").textContent = "Editar registro";
      fId.value = item.id;
      fName.value = item.name || "";
      fAddress.value = item.address || "";
      fDesigner.value = item.designer || "";
      fAssistant.value = item.assistant || "";
      fPhone.value = item.phone || "";
    } else {
      $("#dialogTitle").textContent = "Nuevo registro";
      form.reset();
      fId.value = "";
    }
    modal.hidden = false;
    setTimeout(() => fName.focus(), 40);
  }
  function closeModal() { modal.hidden = true; }
  function clearErrors() {
    document.querySelectorAll(".field").forEach((f) => f.classList.remove("invalid"));
    document.querySelectorAll(".field__error").forEach((e) => (e.textContent = ""));
  }
  function setError(input, msg) {
    const field = input.closest(".field");
    field.classList.add("invalid");
    const err = field.querySelector(".field__error");
    if (err) err.textContent = msg;
  }
  function setSaving(on) {
    const btn = $("#btnSave");
    btn.disabled = on;
    btn.textContent = on ? "Guardando…" : "Guardar";
  }

  async function submit(e) {
    e.preventDefault();
    clearErrors();
    const name = fName.value.trim();
    if (!name) { setError(fName, "El nombre de proyecto es obligatorio."); return; }
    const data = {
      name,
      address: fAddress.value.trim(),
      designer: fDesigner.value.trim(),
      assistant: fAssistant.value.trim(),
      phone: fPhone.value.trim()
    };
    const editingId = fId.value;
    setSaving(true);
    try {
      if (mode === "nube") {
        if (editingId) await apiSend("PUT", { id: editingId, ...data });
        else await apiSend("POST", data);
        await refresh();
      } else {
        const list = local.read();
        if (editingId) { const p = list.find((x) => x.id === editingId); if (p) Object.assign(p, data); }
        else { list.unshift({ id: uid(), createdAt: Date.now(), ...data }); }
        local.write(list);
        await refresh();
      }
      toast(editingId ? "Registro actualizado" : "Registro agregado", "ok");
      closeModal();
    } catch (err) {
      toast(err.message || "No se pudo guardar", "err");
    } finally { setSaving(false); }
  }

  /* ---------- Eliminar ---------- */
  const confirmEl = $("#confirm");
  function askDelete(id) {
    const p = items.find((x) => x.id === id);
    if (!p) return;
    deleteTargetId = id;
    $("#confirmName").textContent = p.name;
    confirmEl.hidden = false;
    setTimeout(() => $("#btnConfirmNo").focus(), 40);
  }
  async function doDelete() {
    const id = deleteTargetId;
    $("#btnConfirmYes").disabled = true;
    try {
      if (mode === "nube") { await apiSend("DELETE", { id }); await refresh(); }
      else { local.write(local.read().filter((x) => x.id !== id)); await refresh(); }
      toast("Registro eliminado");
    } catch (err) { toast(err.message || "No se pudo eliminar", "err"); }
    finally { $("#btnConfirmYes").disabled = false; confirmEl.hidden = true; deleteTargetId = null; }
  }

  /* ---------- Copiar ---------- */
  async function copyText(btn) {
    const val = btn.getAttribute("data-copy");
    try { await navigator.clipboard.writeText(val); }
    catch (e) {
      const ta = document.createElement("textarea");
      ta.value = val; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (_) {}
      ta.remove();
    }
    btn.classList.add("copied");
    toast("Copiado", "ok");
    setTimeout(() => btn.classList.remove("copied"), 1200);
  }

  /* ---------- Respaldo / Restauración ---------- */
  function exportData() {
    if (!items.length) { toast("No hay registros para respaldar", "err"); return; }
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tlacuilos-bodegas-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Respaldo descargado", "ok");
  }
  async function importData(file) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data)) throw new Error("formato");
        const clean = data.filter((x) => x && typeof x.name === "string").map((x) => ({
          name: String(x.name),
          address: x.address ? String(x.address) : "",
          designer: x.designer ? String(x.designer) : "",
          assistant: x.assistant ? String(x.assistant) : "",
          phone: x.phone ? String(x.phone) : ""
        }));
        if (!clean.length) throw new Error("vacío");
        if (mode === "nube") { for (const it of clean) await apiSend("POST", it); }
        else { local.write(clean.map((x) => ({ id: uid(), createdAt: Date.now(), ...x }))); }
        await refresh();
        toast(`Se restauraron ${clean.length} registros`, "ok");
      } catch (err) { toast("El archivo no es un respaldo válido", "err"); }
    };
    reader.readAsText(file);
  }

  /* ---------- Eventos ---------- */
  $("#btnNew").addEventListener("click", () => openModal(null));
  $("#btnEmptyNew").addEventListener("click", () => openModal(null));
  $("#btnCloseModal").addEventListener("click", closeModal);
  $("#btnCancel").addEventListener("click", closeModal);
  form.addEventListener("submit", submit);
  $("#btnConfirmNo").addEventListener("click", () => { confirmEl.hidden = true; deleteTargetId = null; });
  $("#btnConfirmYes").addEventListener("click", doDelete);
  $("#search").addEventListener("input", (e) => { query = e.target.value; render(); });
  $("#btnExport").addEventListener("click", exportData);
  $("#btnImport").addEventListener("click", () => $("#importFile").click());
  $("#importFile").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) importData(f); e.target.value = ""; });

  grid.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit]");
    const delBtn = e.target.closest("[data-del]");
    const copyBtn = e.target.closest("[data-copy]");
    if (editBtn) return openModal(items.find((p) => p.id === editBtn.dataset.edit));
    if (delBtn) return askDelete(delBtn.dataset.del);
    if (copyBtn && !copyBtn.disabled) return copyText(copyBtn);
  });

  [modal, confirmEl].forEach((ov) => ov.addEventListener("click", (e) => { if (e.target === ov) ov.hidden = true; }));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { modal.hidden = true; confirmEl.hidden = true; } });

  render();
  boot();
})();
