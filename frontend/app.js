const api = {
  categories: "/api/categories",
  appointments: "/api/appointments",
  recyclers: "/api/recyclers"
};

const statusOptions = [
  ["pending", "待确认"],
  ["scheduled", "已预约"],
  ["assigned", "已派单"],
  ["completed", "已完成"],
  ["cancelled", "已取消"]
];

let recyclerCache = [];

const bookingForm = document.querySelector("#bookingForm");
const categorySelect = document.querySelector("#categorySelect");
const appointmentList = document.querySelector("#appointmentList");
const statusFilter = document.querySelector("#statusFilter");
const keywordInput = document.querySelector("#keywordInput");
const formMessage = document.querySelector("#formMessage");
const summaryTotal = document.querySelector("#summaryTotal");

const tabButtons = document.querySelectorAll(".tab");
const tabPanels = document.querySelectorAll(".tab-panel");

const recyclerForm = document.querySelector("#recyclerForm");
const recyclerFormTitleMain = document.querySelector("#recyclerFormTitleMain");
const recyclerFormMessage = document.querySelector("#recyclerFormMessage");
const recyclerSubmitBtn = document.querySelector("#recyclerSubmitBtn");
const recyclerResetBtn = document.querySelector("#recyclerResetBtn");
const categoryCheckboxes = document.querySelector("#categoryCheckboxes");
const recyclerList = document.querySelector("#recyclerList");
const recyclerCount = document.querySelector("#recyclerCount");
const recyclerStatusFilter = document.querySelector("#recyclerStatusFilter");
const recyclerKeywordInput = document.querySelector("#recyclerKeywordInput");

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const result = await response.json();
  if (!response.ok) {
    const details = Array.isArray(result.details) ? result.details.join("；") : "";
    throw new Error(details || result.message || "请求失败");
  }
  return result.data;
}

tabButtons.forEach(button => {
  button.addEventListener("click", () => {
    const tabName = button.dataset.tab;
    tabButtons.forEach(btn => {
      btn.classList.toggle("active", btn === button);
      btn.setAttribute("aria-selected", btn === button ? "true" : "false");
    });
    tabPanels.forEach(panel => {
      panel.classList.toggle("hidden", panel.dataset.panel !== tabName);
    });
    if (tabName === "recyclers") {
      loadRecyclers();
    }
  });
});

async function loadCategories() {
  const categories = await request(api.categories);
  categorySelect.innerHTML = categories
    .map(category => `<option value="${category.id}">${category.name} - ${category.description}</option>`)
    .join("");
  categoryCheckboxes.innerHTML = categories
    .map(category => `
      <label class="checkbox-item">
        <input type="checkbox" name="categoryIds" value="${category.id}">
        <span>${category.name}</span>
      </label>
    `)
    .join("");
  return categories;
}

async function loadActiveRecyclers() {
  recyclerCache = await request(`${api.recyclers}?activeOnly=true`);
  return recyclerCache;
}

function getAppointmentUrl() {
  const params = new URLSearchParams();
  params.set("status", statusFilter.value);
  if (keywordInput.value.trim()) {
    params.set("keyword", keywordInput.value.trim());
  }
  return `${api.appointments}?${params.toString()}`;
}

async function loadAppointments() {
  const appointments = await request(getAppointmentUrl());
  summaryTotal.textContent = `${appointments.length} 单`;

  if (appointments.length === 0) {
    appointmentList.innerHTML = '<div class="empty">暂无符合条件的预约单</div>';
    return;
  }

  appointmentList.innerHTML = appointments.map(renderAppointment).join("");
}

function renderAppointment(item) {
  const statusClass = item.status === "pending" || item.status === "completed" || item.status === "cancelled"
    ? item.status
    : "";
  const amount = Number(item.estimatedAmount || 0);

  const recyclerOptions = recyclerCache
    .map(r => `<option value="${r.id}" ${item.recyclerId === r.id ? "selected" : ""}>${r.name} · ${r.phone} · ${r.serviceAreas.join("、")}</option>`)
    .join("");

  const recyclerDetail = item.recycler
    ? `<div class="recycler-detail">
         <span>📞 ${item.recycler.phone}</span>
         <span>📍 ${item.recycler.serviceAreas.join("、")}</span>
         <span class="badge small ${item.recycler.status}">${item.recycler.statusName}</span>
       </div>`
    : "";

  return `
    <article class="appointment-card" data-id="${item.id}">
      <div class="card-top">
        <div>
          <h3>${item.customerName} · ${item.categoryName}</h3>
          <p>${item.itemDescription}</p>
        </div>
        <span class="badge ${statusClass}">${item.statusName}</span>
      </div>
      <div class="meta">
        <p><strong>联系信息</strong>${item.phone}<br>${item.address}</p>
        <p><strong>预约时间</strong>${item.preferredDate}<br>${item.preferredTime}</p>
        <p><strong>处理信息</strong>${item.recyclerName || "未派单"}<br>估价 ${amount.toFixed(2)} 元</p>
      </div>
      ${recyclerDetail}
      <div class="card-actions">
        <select data-role="status">
          ${statusOptions.map(([value, label]) => `<option value="${value}" ${item.status === value ? "selected" : ""}>${label}</option>`).join("")}
        </select>
        <select data-role="recyclerId">
          <option value="">-- 请选择回收师傅 --</option>
          ${recyclerOptions}
        </select>
        <input data-role="estimatedAmount" type="number" min="0" step="1" value="${amount}" placeholder="估价">
        <button type="button" data-role="save">保存</button>
      </div>
      ${item.note ? `<p class="message">${item.note}</p>` : ""}
    </article>
  `;
}

function showFormMessage(text, isError = false, target = formMessage) {
  target.textContent = text;
  target.classList.toggle("error", isError);
}

bookingForm.addEventListener("submit", async event => {
  event.preventDefault();
  showFormMessage("正在提交...");

  const payload = Object.fromEntries(new FormData(bookingForm).entries());
  try {
    await request(api.appointments, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    bookingForm.reset();
    showFormMessage("预约已提交，平台会尽快确认。");
    await loadAppointments();
  } catch (error) {
    showFormMessage(error.message, true);
  }
});

appointmentList.addEventListener("click", async event => {
  const button = event.target.closest('[data-role="save"]');
  if (!button) {
    return;
  }

  const card = button.closest(".appointment-card");
  const id = card.dataset.id;
  const payload = {
    status: card.querySelector('[data-role="status"]').value,
    recyclerId: card.querySelector('[data-role="recyclerId"]').value,
    estimatedAmount: card.querySelector('[data-role="estimatedAmount"]').value
  };

  button.disabled = true;
  button.textContent = "保存中";

  try {
    await request(`${api.appointments}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
    await loadAppointments();
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "保存";
  }
});

statusFilter.addEventListener("change", loadAppointments);
keywordInput.addEventListener("input", () => {
  window.clearTimeout(keywordInput.searchTimer);
  keywordInput.searchTimer = window.setTimeout(loadAppointments, 250);
});

function getRecyclerFormData() {
  const formData = new FormData(recyclerForm);
  const categoryIds = Array.from(recyclerForm.querySelectorAll('input[name="categoryIds"]:checked'))
    .map(el => el.value);
  const serviceAreasText = String(formData.get("serviceAreasText") || "").trim();
  const serviceAreas = serviceAreasText
    ? serviceAreasText.split(/[,，、;；\s]+/).map(s => s.trim()).filter(Boolean)
    : [];
  return {
    id: formData.get("id") || "",
    name: formData.get("name") || "",
    phone: formData.get("phone") || "",
    serviceAreas,
    categories: categoryIds,
    status: formData.get("status") || "active",
    note: formData.get("note") || ""
  };
}

function resetRecyclerForm() {
  recyclerForm.reset();
  recyclerForm.elements.id.value = "";
  recyclerFormTitleMain.textContent = "新增回收师傅";
  recyclerSubmitBtn.textContent = "保存师傅档案";
  showFormMessage("", false, recyclerFormMessage);
}

recyclerResetBtn.addEventListener("click", resetRecyclerForm);

recyclerForm.addEventListener("submit", async event => {
  event.preventDefault();
  showFormMessage("正在保存...", false, recyclerFormMessage);
  const payload = getRecyclerFormData();
  try {
    if (payload.id) {
      await request(`${api.recyclers}/${encodeURIComponent(payload.id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      showFormMessage("师傅档案已更新", false, recyclerFormMessage);
    } else {
      await request(api.recyclers, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      showFormMessage("师傅档案已新增", false, recyclerFormMessage);
    }
    resetRecyclerForm();
    await Promise.all([loadRecyclers(), loadActiveRecyclers()]);
  } catch (error) {
    showFormMessage(error.message, true, recyclerFormMessage);
  }
});

function getRecyclerUrl() {
  const params = new URLSearchParams();
  if (recyclerStatusFilter.value !== "all") {
    params.set("status", recyclerStatusFilter.value);
  }
  if (recyclerKeywordInput.value.trim()) {
    params.set("keyword", recyclerKeywordInput.value.trim());
  }
  const qs = params.toString();
  return qs ? `${api.recyclers}?${qs}` : api.recyclers;
}

async function loadRecyclers() {
  const recyclers = await request(getRecyclerUrl());
  recyclerCount.textContent = `${recyclers.length} 人`;

  if (recyclers.length === 0) {
    recyclerList.innerHTML = '<div class="empty">暂无师傅档案</div>';
    return;
  }

  recyclerList.innerHTML = recyclers.map(renderRecycler).join("");
}

function renderRecycler(item) {
  const statusClass = item.status === "active" ? "active" : "inactive";
  return `
    <article class="recycler-card" data-id="${item.id}">
      <div class="card-top">
        <div>
          <h3>${item.name} <span class="badge small ${statusClass}">${item.statusName}</span></h3>
          <p>📞 ${item.phone}</p>
        </div>
        <div class="recycler-actions">
          <button type="button" data-role="toggleStatus" class="secondary">${item.status === "active" ? "停用" : "启用"}</button>
          <button type="button" data-role="edit">编辑</button>
          <button type="button" data-role="delete" class="danger">删除</button>
        </div>
      </div>
      <div class="meta">
        <p><strong>服务区域</strong>${item.serviceAreas.join("、")}</p>
        <p><strong>擅长品类</strong>${(item.categoryNames || []).join("、") || "未设置"}</p>
        ${item.note ? `<p><strong>备注</strong>${item.note}</p>` : ""}
      </div>
    </article>
  `;
}

function fillRecyclerForm(item) {
  recyclerForm.elements.id.value = item.id;
  recyclerForm.elements.name.value = item.name;
  recyclerForm.elements.phone.value = item.phone;
  recyclerForm.elements.serviceAreasText.value = (item.serviceAreas || []).join("、");
  recyclerForm.elements.status.value = item.status;
  recyclerForm.elements.note.value = item.note || "";
  const checkboxes = recyclerForm.querySelectorAll('input[name="categoryIds"]');
  checkboxes.forEach(cb => {
    cb.checked = (item.categories || []).includes(cb.value);
  });
  recyclerFormTitleMain.textContent = "编辑回收师傅";
  recyclerSubmitBtn.textContent = "更新师傅档案";
  recyclerForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

recyclerList.addEventListener("click", async event => {
  const card = event.target.closest(".recycler-card");
  if (!card) return;
  const id = card.dataset.id;
  const editBtn = event.target.closest('[data-role="edit"]');
  const deleteBtn = event.target.closest('[data-role="delete"]');
  const toggleBtn = event.target.closest('[data-role="toggleStatus"]');

  const list = await request(api.recyclers);
  const item = list.find(r => r.id === id);
  if (!item) {
    alert("师傅不存在");
    return;
  }

  if (editBtn) {
    fillRecyclerForm(item);
    return;
  }

  if (toggleBtn) {
    try {
      const nextStatus = item.status === "active" ? "inactive" : "active";
      await request(`${api.recyclers}/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ ...item, status: nextStatus })
      });
      await Promise.all([loadRecyclers(), loadActiveRecyclers()]);
    } catch (error) {
      alert(error.message);
    }
    return;
  }

  if (deleteBtn) {
    if (!confirm(`确认删除「${item.name}」吗？`)) return;
    try {
      await request(`${api.recyclers}/${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      await Promise.all([loadRecyclers(), loadActiveRecyclers()]);
    } catch (error) {
      alert(error.message);
    }
  }
});

recyclerStatusFilter.addEventListener("change", loadRecyclers);
recyclerKeywordInput.addEventListener("input", () => {
  window.clearTimeout(recyclerKeywordInput.searchTimer);
  recyclerKeywordInput.searchTimer = window.setTimeout(loadRecyclers, 250);
});

async function bootstrap() {
  const today = new Date().toISOString().slice(0, 10);
  bookingForm.elements.preferredDate.min = today;
  bookingForm.elements.preferredDate.value = today;
  await loadCategories();
  await Promise.all([loadAppointments(), loadActiveRecyclers()]);
}

bootstrap().catch(error => {
  appointmentList.innerHTML = `<div class="empty">${error.message}</div>`;
});
