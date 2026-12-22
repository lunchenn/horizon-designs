const list = document.querySelector("#list");
const form = document.querySelector("#edit-form");
const message = document.querySelector("#message");
const empty = document.querySelector("#empty");
const emptyDetail = document.querySelector("#empty-detail");
const search = document.querySelector("#search");
const statusFilter = document.querySelector("#filter-status");
const editMessage = document.querySelector("#edit-message");
const saveButton = document.querySelector("#save");
const deleteButton = document.querySelector("#delete-inquiry");
const couponForm = document.querySelector("#coupon-form");
const couponMessage = document.querySelector("#coupon-message");
const couponList = document.querySelector("#coupon-list");
const couponEmpty = document.querySelector("#coupon-empty");
const couponSaveButton = document.querySelector("#coupon-save");
const couponPanel = document.querySelector("#coupons-panel");
const couponAdvanced = document.querySelector(".coupon-advanced");
const inquiriesPanel = document.querySelector("#inquiries-panel");
const pricesPanel = document.querySelector("#prices-panel");
const pricesMessage = document.querySelector("#prices-message");
let inquiries = [];
let coupons = [];
let catalogProducts = [];
let catalogExtras = [];
let selectedNumber = "";
const defaultPrices = {
  price_semi: 200,
  price_full: 320,
  price_extra_fender: 19,
  price_extra_swing: 22,
  price_extra_shroud: 35,
  price_extra_headlights: 20,
  price_express: 15,
  price_luxury: 75
};

function showPricesMessage(text, kind) {
  pricesMessage.textContent = text;
  pricesMessage.className = kind || "";
}

function setPriceFields(settings) {
  const values = { ...defaultPrices, ...(settings || {}) };
  document.querySelector("#price-semi").value = values.price_semi;
  document.querySelector("#price-full").value = values.price_full;
  document.querySelector("#price-extra-fender").value = values.price_extra_fender;
  document.querySelector("#price-extra-swing").value = values.price_extra_swing;
  document.querySelector("#price-extra-shroud").value = values.price_extra_shroud;
  document.querySelector("#price-extra-headlights").value = values.price_extra_headlights;
  document.querySelector("#price-express").value = values.price_express;
  document.querySelector("#price-luxury").value = values.price_luxury;
}

async function loadPrices() {
  showPricesMessage("Preise werden geladen …");
  try {
    const response = await fetchAdmin("/api/admin/settings", { headers: { "Accept": "application/json" } });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Preise konnten nicht geladen werden.");
    setPriceFields(data.settings);
    showPricesMessage("");
  } catch (error) {
    setPriceFields(defaultPrices);
    showPricesMessage(error.message, "error");
  }
}

function showCatalogMessage(text, kind) {
  const el = document.querySelector("#catalog-message");
  el.textContent = text;
  el.className = "catalog-message" + (kind ? " " + kind : "");
}

function resetCatalogForm(kind) {
  document.querySelector("#catalog-form").reset();
  document.querySelector("#catalog-edit-id").value = "";
  document.querySelector("#catalog-kind").value = kind || "product";
  document.querySelector("#catalog-type").value = kind || "product";
  document.querySelector("#catalog-image-url").value = "";
  document.querySelector("#catalog-sort").value = "0";
  document.querySelector("#catalog-enabled").checked = true;
  document.querySelector("#catalog-form-title").textContent = (kind || "product") === "extra" ? "Neues Extra" : "Neues Produkt";
  showCatalogMessage("");
}

async function resizeCatalogImage(file) {
  if (!file) return "";
  if (file.size > 8 * 1024 * 1024) throw new Error("Bild darf maximal 8 MB groß sein.");
  const source = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = source;
  });
  const max = 1000;
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.78);
}

function renderCatalog() {
  const renderList = (containerId, items, kind) => {
    const container = document.querySelector(containerId);
    container.replaceChildren();
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "catalog-row";
      const image = document.createElement("img");
      image.src = item.image_url || "";
      image.alt = "";
      const text = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = item.name;
      const meta = document.createElement("span");
      meta.textContent = "€" + Number(item.price).toFixed(2) + (item.enabled === 1 ? "" : " · inaktiv");
      text.append(name, meta);
      const actions = document.createElement("div");
      actions.className = "catalog-row-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "secondary";
      edit.textContent = "Bearbeiten";
      edit.addEventListener("click", () => editCatalogItem(kind, item));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "danger";
      remove.textContent = "Löschen";
      remove.addEventListener("click", () => deleteCatalogItem(kind, item));
      actions.append(edit, remove);
      row.append(image, text, actions);
      container.append(row);
    });
  };
  renderList("#catalog-products", catalogProducts, "product");
  renderList("#catalog-extras", catalogExtras, "extra");
}

function editCatalogItem(kind, item) {
  document.querySelector("#catalog-edit-id").value = item.id;
  document.querySelector("#catalog-kind").value = kind;
  document.querySelector("#catalog-type").value = kind;
  document.querySelector("#catalog-name").value = item.name;
  document.querySelector("#catalog-price").value = item.price;
  document.querySelector("#catalog-description").value = item.description || "";
  document.querySelector("#catalog-image-url").value = item.image_url || "";
  document.querySelector("#catalog-image-link").value = item.image_url && !item.image_url.startsWith("data:")
    ? item.image_url : "";
  document.querySelector("#catalog-sort").value = item.sort_order || 0;
  document.querySelector("#catalog-enabled").checked = item.enabled === 1;
  document.querySelector("#catalog-form-title").textContent = kind === "extra" ? "Extra bearbeiten" : "Produkt bearbeiten";
  showCatalogMessage(kind === "extra" ? "Extra bearbeiten." : "Produkt bearbeiten.");
}

async function deleteCatalogItem(kind, item) {
  if (!window.confirm((kind === "extra" ? "Extra " : "Produkt ") + item.name + " wirklich löschen?")) return;
  try {
    const response = await fetchAdmin("/api/admin/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ action: "delete", kind, id: item.id })
    });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Eintrag konnte nicht gelöscht werden.");
    await loadCatalog();
  } catch (error) {
    showCatalogMessage(error.message, "error");
  }
}

async function loadCatalog() {
  showCatalogMessage("Katalog wird geladen …");
  try {
    const response = await fetchAdmin("/api/admin/catalog", { headers: { "Accept": "application/json" } });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Katalog konnte nicht geladen werden.");
    catalogProducts = data.products || [];
    catalogExtras = data.extras || [];
    renderCatalog();
    showCatalogMessage("");
  } catch (error) {
    showCatalogMessage(error.message, "error");
  }
}

document.querySelector("#catalog-type").addEventListener("change", function() {
  resetCatalogForm(this.value);
});
document.querySelector("#catalog-new").addEventListener("click", function() {
  resetCatalogForm(document.querySelector("#catalog-type").value);
});
document.querySelector("#catalog-form").addEventListener("submit", async function(event) {
  event.preventDefault();
  const kind = document.querySelector("#catalog-type").value;
  const file = document.querySelector("#catalog-image-file").files[0];
  let imageUrl = document.querySelector("#catalog-image-url").value || document.querySelector("#catalog-image-link").value.trim();
  try {
    if (file) imageUrl = await resizeCatalogImage(file);
  } catch (error) {
    showCatalogMessage(error.message, "error");
    return;
  }
  if (kind === "product" && !imageUrl) {
    showCatalogMessage("Für ein Produkt wird ein Bild benötigt.", "error");
    return;
  }
  const payload = {
    action: "save",
    kind,
    id: document.querySelector("#catalog-edit-id").value,
    name: document.querySelector("#catalog-name").value.trim(),
    description: document.querySelector("#catalog-description").value.trim(),
    price: Number(document.querySelector("#catalog-price").value),
    image_url: imageUrl,
    sort_order: Number(document.querySelector("#catalog-sort").value || 0),
    enabled: document.querySelector("#catalog-enabled").checked
  };
  document.querySelector("#catalog-save").disabled = true;
  showCatalogMessage("Eintrag wird gespeichert …");
  try {
    const response = await fetchAdmin("/api/admin/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Eintrag konnte nicht gespeichert werden.");
    resetCatalogForm(kind);
    await loadCatalog();
    showCatalogMessage("Eintrag gespeichert.", "ok");
  } catch (error) {
    showCatalogMessage(error.message, "error");
  } finally {
    document.querySelector("#catalog-save").disabled = false;
  }
});

document.querySelectorAll("[data-admin-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("[data-admin-tab]").forEach((item) => item.classList.toggle("active", item === tab));
    inquiriesPanel.hidden = tab.dataset.adminTab !== "inquiries";
    pricesPanel.hidden = tab.dataset.adminTab !== "prices";
    couponPanel.hidden = tab.dataset.adminTab !== "coupons";
    if (tab.dataset.adminTab === "prices") {
      loadPrices();
      loadCatalog();
    }
    if (tab.dataset.adminTab === "coupons") {
      couponPanel.open = true;
      loadCoupons();
    }
  });
});

document.querySelector("#prices-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    price_semi: Number(document.querySelector("#price-semi").value),
    price_full: Number(document.querySelector("#price-full").value),
    price_extra_fender: Number(document.querySelector("#price-extra-fender").value),
    price_extra_swing: Number(document.querySelector("#price-extra-swing").value),
    price_extra_shroud: Number(document.querySelector("#price-extra-shroud").value),
    price_extra_headlights: Number(document.querySelector("#price-extra-headlights").value),
    price_express: Number(document.querySelector("#price-express").value),
    price_luxury: Number(document.querySelector("#price-luxury").value)
  };
  document.querySelector("#prices-save").disabled = true;
  showPricesMessage("Preise werden gespeichert …");
  try {
    const response = await fetchAdmin("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Preise konnten nicht gespeichert werden.");
    showPricesMessage("Preise gespeichert.", "ok");
  } catch (error) {
    showPricesMessage(error.message, "error");
  } finally {
    document.querySelector("#prices-save").disabled = false;
  }
});

const statusNames = {
  new: "Neu",
  in_progress: "In Bearbeitung",
  waiting_customer: "Warte auf Kunde",
  design_sent: "Entwurf gesendet",
  completed: "Abgeschlossen",
  cancelled: "Abgebrochen"
};

function showMessage(text, kind) {
  message.textContent = text;
  message.className = kind || "";
}

function showEditMessage(text, kind) {
  editMessage.textContent = text;
  editMessage.className = "edit-message" + (kind ? " " + kind : "");
  editMessage.hidden = !text;
}

function getChangedFields(original, payload) {
  if (!original) return [];
  const changed = [];
  if (original.status !== payload.status) {
    changed.push("Status: " + (statusNames[original.status] || original.status) + " → " +
      (statusNames[payload.status] || payload.status));
  }
  if (original.name !== payload.name) changed.push("Name");
  if (original.email !== payload.email) changed.push("E-Mail");
  if ((original.whatsapp || "") !== payload.whatsapp) changed.push("WhatsApp");
  if (original.total !== payload.total) changed.push("Gesamtbetrag");
  if (original.details !== payload.details) changed.push("Anfragedetails");
  if ((original.admin_notes || "") !== payload.admin_notes) changed.push("Interne Notizen");
  if ((original.customer_notes || "") !== payload.customer_notes) changed.push("Kundennotiz");
  return changed;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("de-AT");
}

async function fetchAdmin(url, options) {
  const response = await fetch(url, { ...options, credentials: "same-origin" });
  if (response.status === 401) {
    location.replace("/admin-login.html?next=%2Fadmin.html");
    throw new Error("Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.");
  }
  return response;
}

function renderList() {
  list.replaceChildren();
  inquiries.forEach((inquiry) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "item";
    button.setAttribute("aria-current", String(inquiry.request_number === selectedNumber));
    button.setAttribute("aria-label", inquiry.request_number + ", " + inquiry.name + ", " + statusNames[inquiry.status]);
    button.addEventListener("click", () => selectInquiry(inquiry.request_number));

    const main = document.createElement("div");
    main.className = "item-main";
    const title = document.createElement("strong");
    title.textContent = inquiry.name || "Unbekannter Kunde";
    const number = document.createElement("span");
    number.textContent = inquiry.request_number;
    main.append(title, number);

    const meta = document.createElement("div");
    meta.className = "item-meta";
    const email = document.createElement("span");
    email.textContent = inquiry.email;
    const date = document.createElement("span");
    date.textContent = formatDate(inquiry.created_at);
    meta.append(email, date);

    const badge = document.createElement("span");
    badge.className = "status-badge";
    badge.dataset.status = inquiry.status;
    badge.textContent = statusNames[inquiry.status] || inquiry.status;

    const total = document.createElement("span");
    total.className = "item-total";
    total.textContent = inquiry.total;

    const open = document.createElement("span");
    open.className = "open-label";
    open.textContent = "Details öffnen →";
    button.append(main, meta, total, badge, open);
    list.append(button);
  });
  document.querySelector("#stat-total").textContent = String(inquiries.length);
  document.querySelector("#stat-new").textContent = String(inquiries.filter((item) => item.status === "new").length);
  document.querySelector("#stat-active").textContent = String(
    inquiries.filter((item) => ["in_progress", "waiting_customer", "design_sent"].includes(item.status)).length
  );
  empty.textContent = search.value.trim() || statusFilter.value
    ? "Keine Aufträge für diese Suche gefunden. Ändere den Suchbegriff oder setze den Filter zurück."
    : "Noch keine Aufträge vorhanden. Neue Kundenanfragen erscheinen automatisch hier.";
  empty.hidden = inquiries.length !== 0;
}

function selectInquiry(requestNumber) {
  const inquiry = inquiries.find((item) => item.request_number === requestNumber);
  if (!inquiry) return;

  selectedNumber = requestNumber;
  document.querySelector("#edit-title").textContent = inquiry.name + " · " + inquiry.request_number;
  document.querySelector("#request-number").value = inquiry.request_number;
  document.querySelector("#received-at").textContent = "Eingegangen: " + formatDate(inquiry.created_at);
  document.querySelector("#status").value = inquiry.status;
  document.querySelector("#name").value = inquiry.name;
  document.querySelector("#email").value = inquiry.email;
  document.querySelector("#whatsapp").value = inquiry.whatsapp || "";
  document.querySelector("#total").value = inquiry.total;
  document.querySelector("#details").value = inquiry.details;
  document.querySelector("#admin-notes").value = inquiry.admin_notes;
  document.querySelector("#customer-notes").value = inquiry.customer_notes || "";
  showEditMessage("");
  form.hidden = false;
  emptyDetail.hidden = true;
  renderList();
}

async function loadInquiries() {
  showMessage("Anfragen werden geladen …");
  const params = new URLSearchParams();
  if (search.value.trim()) params.set("q", search.value.trim());
  if (statusFilter.value) params.set("status", statusFilter.value);

  try {
    const response = await fetchAdmin("/api/admin/inquiries?" + params.toString(), {
      headers: { "Accept": "application/json" }
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || "Anfragen konnten nicht geladen werden.");
    }
    inquiries = data.inquiries;
    renderList();
    if (selectedNumber && inquiries.some((item) => item.request_number === selectedNumber)) {
      selectInquiry(selectedNumber);
    } else {
      selectedNumber = "";
      form.hidden = true;
      emptyDetail.hidden = inquiries.length === 0;
    }
    showMessage(inquiries.length === 100 ? "Die neuesten 100 Treffer werden angezeigt." : "");
    return true;
  } catch (error) {
    showMessage(error.message + " Prüfe die Admin-Anmeldung und die D1-Konfiguration.", "error");
    return false;
  }
}

function showCouponMessage(text, kind) {
  couponMessage.textContent = text;
  couponMessage.className = kind || "";
}

function resetCouponForm() {
  couponForm.reset();
  document.querySelector("#coupon-original-code").value = "";
  document.querySelector("#coupon-used-count").value = "0";
  document.querySelector("#coupon-enabled").checked = true;
  couponAdvanced.open = false;
  showCouponMessage("Neuen Gutschein anlegen.");
}

function editCoupon(code) {
  const coupon = coupons.find((item) => item.code === code);
  if (!coupon) return;
  document.querySelector("#coupon-original-code").value = coupon.code;
  document.querySelector("#coupon-code").value = coupon.code;
  document.querySelector("#coupon-percent").value = coupon.discount_percent;
  document.querySelector("#coupon-max-uses").value = coupon.max_uses == null ? "" : coupon.max_uses;
  document.querySelector("#coupon-used-count").value = coupon.used_count;
  document.querySelector("#coupon-enabled").checked = coupon.enabled === 1;
  couponAdvanced.open = true;
  showCouponMessage("Gutschein " + coupon.code + " bearbeiten.");
  couponForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderCoupons() {
  couponList.replaceChildren();
  coupons.forEach((coupon) => {
    const row = document.createElement("tr");
    const limit = coupon.max_uses == null ? "unbegrenzt" : coupon.used_count + " / " + coupon.max_uses;
    const values = [
      coupon.code,
      coupon.discount_percent + "%",
      limit,
      coupon.enabled === 1 ? "Aktiv" : "Inaktiv"
    ];
    values.forEach((value, index) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (index === 3) {
        cell.className = "coupon-status" + (coupon.enabled === 1 ? "" : " off");
      }
      row.append(cell);
    });

    const action = document.createElement("td");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = "Bearbeiten";
    button.addEventListener("click", () => editCoupon(coupon.code));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "danger";
    remove.textContent = "Löschen";
    remove.style.marginLeft = "6px";
    remove.addEventListener("click", () => deleteCoupon(coupon.code));
    action.append(button, remove);
    row.append(action);
    couponList.append(row);
  });
  couponEmpty.hidden = coupons.length !== 0;
}

async function deleteCoupon(code) {
  if (!window.confirm("Gutschein " + code + " wirklich löschen?")) return;
  try {
    const response = await fetchAdmin("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ action: "delete", code })
    });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Gutschein konnte nicht gelöscht werden.");
    await loadCoupons();
    showCouponMessage("Gutschein gelöscht.", "ok");
  } catch (error) {
    showCouponMessage(error.message, "error");
  }
}

async function loadCoupons() {
  try {
    const response = await fetchAdmin("/api/admin/coupons", {
      headers: { "Accept": "application/json" }
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || "Gutscheine konnten nicht geladen werden.");
    }
    coupons = data.coupons;
    renderCoupons();
  } catch (error) {
    showCouponMessage(error.message + " Prüfe die Admin-Anmeldung und die D1-Konfiguration.", "error");
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  saveButton.disabled = true;
  showMessage("Änderungen werden gespeichert …");
  showEditMessage("Änderungen werden gespeichert …");
  const payload = {
    request_number: document.querySelector("#request-number").value,
    status: document.querySelector("#status").value,
    name: document.querySelector("#name").value.trim(),
    email: document.querySelector("#email").value.trim(),
    whatsapp: document.querySelector("#whatsapp").value.trim(),
    total: document.querySelector("#total").value.trim(),
    details: document.querySelector("#details").value,
    admin_notes: document.querySelector("#admin-notes").value,
    customer_notes: document.querySelector("#customer-notes").value
  };
  const original = inquiries.find((item) => item.request_number === payload.request_number);
  const changed = getChangedFields(original, payload);

  try {
    const response = await fetchAdmin("/api/admin/inquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || "Änderungen konnten nicht gespeichert werden.");
    }
    const refreshed = await loadInquiries();
    if (!refreshed) {
      showEditMessage("Änderungen wurden gespeichert, aber die Auftragsliste konnte nicht aktualisiert werden.", "error");
      return;
    }
    let resultMessage = changed.length
      ? "Gespeichert. Geändert: " + changed.join(", ") + "."
      : "Auftrag gespeichert; es wurden keine Feldänderungen erkannt.";
    let resultKind = "ok";
    if (data.customer_notified === true) {
      resultMessage += " Brevo hat die Kunden-E-Mail zum Versand angenommen.";
    } else if (data.customer_notified === false) {
      resultMessage += " Kunden-E-Mail konnte nicht versendet werden; bitte Brevo prüfen.";
      resultKind = "error";
    }
    showMessage(resultMessage, resultKind);
    showEditMessage(resultMessage, resultKind);
  } catch (error) {
    showMessage(error.message, "error");
    showEditMessage(error.message, "error");
  } finally {
    saveButton.disabled = false;
  }
});

deleteButton.addEventListener("click", async () => {
  const requestNumber = document.querySelector("#request-number").value;
  if (!requestNumber || !window.confirm("Auftrag " + requestNumber + " wirklich dauerhaft löschen?")) return;

  deleteButton.disabled = true;
  showMessage("Auftrag wird gelöscht …");
  try {
    const response = await fetchAdmin(
      "/api/admin/inquiries?request_number=" + encodeURIComponent(requestNumber),
      { method: "DELETE", headers: { "Accept": "application/json" } }
    );
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || "Auftrag konnte nicht gelöscht werden.");
    }

    selectedNumber = "";
    form.hidden = true;
    await loadInquiries();
    if (!message.classList.contains("error")) showMessage("Auftrag gelöscht.", "ok");
  } catch (error) {
    showMessage(error.message, "error");
  } finally {
    deleteButton.disabled = false;
  }
});

couponForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!couponForm.reportValidity()) return;

  couponSaveButton.disabled = true;
  showCouponMessage("Gutschein wird gespeichert …");
  const payload = {
    original_code: document.querySelector("#coupon-original-code").value,
    code: document.querySelector("#coupon-code").value.trim().toUpperCase(),
    discount_percent: Number(document.querySelector("#coupon-percent").value),
    max_uses: document.querySelector("#coupon-max-uses").value,
    used_count: Number(document.querySelector("#coupon-used-count").value),
    enabled: document.querySelector("#coupon-enabled").checked
  };

  try {
    const response = await fetchAdmin("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || "Gutschein konnte nicht gespeichert werden.");
    }
    resetCouponForm();
    await loadCoupons();
    if (!couponMessage.classList.contains("error")) showCouponMessage("Gutschein gespeichert.", "ok");
  } catch (error) {
    showCouponMessage(error.message, "error");
  } finally {
    couponSaveButton.disabled = false;
  }
});

document.querySelector("#refresh").addEventListener("click", loadInquiries);
document.querySelector("#logout").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/admin/logout", {
      method: "POST",
      headers: { "Accept": "application/json" },
      credentials: "same-origin"
    });
    if (!response.ok) throw new Error("Abmelden fehlgeschlagen.");
    location.replace("/admin-login.html");
  } catch (error) {
    showMessage(error.message + " Bitte erneut versuchen.", "error");
  }
});
document.querySelector("#coupon-new").addEventListener("click", () => {
  resetCouponForm();
  couponPanel.open = true;
});
search.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    loadInquiries();
  }
});
statusFilter.addEventListener("change", loadInquiries);
loadInquiries();
