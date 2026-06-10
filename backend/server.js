const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = Number(process.env.PORT || 3000);
const DATA_FILE = path.join(__dirname, "data", "appointments.json");
const RECYCLER_FILE = path.join(__dirname, "data", "recyclers.json");
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");

const recycleCategories = [
  { id: "appliance", name: "家电", description: "冰箱、洗衣机、空调、电视等大件家电" },
  { id: "furniture", name: "家具", description: "沙发、床垫、柜子、桌椅等旧家具" },
  { id: "digital", name: "数码设备", description: "手机、电脑、显示器、打印机等电子设备" },
  { id: "metal", name: "金属纸品", description: "废铁、铝材、纸箱、书本等可回收物" }
];

const statusMap = {
  pending: "待确认",
  scheduled: "已预约",
  assigned: "已派单",
  completed: "已完成",
  cancelled: "已取消"
};

function ensureRecyclerFile() {
  if (!fs.existsSync(path.dirname(RECYCLER_FILE))) {
    fs.mkdirSync(path.dirname(RECYCLER_FILE), { recursive: true });
  }
  if (!fs.existsSync(RECYCLER_FILE)) {
    const seed = [
      {
        id: "RC20260610001",
        name: "周师傅",
        phone: "13612345678",
        serviceAreas: ["浦东新区", "黄浦区", "静安区"],
        categories: ["appliance", "furniture", "metal"],
        status: "active",
        note: "从业 5 年，熟悉大家电搬运",
        createdAt: "2026-06-01T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z"
      },
      {
        id: "RC20260610002",
        name: "李师傅",
        phone: "13787654321",
        serviceAreas: ["徐汇区", "长宁区", "闵行区"],
        categories: ["furniture", "digital", "metal"],
        status: "active",
        note: "擅长数码产品鉴定",
        createdAt: "2026-06-02T00:00:00.000Z",
        updatedAt: "2026-06-02T00:00:00.000Z"
      },
      {
        id: "RC20260610003",
        name: "王师傅",
        phone: "13811112222",
        serviceAreas: ["杨浦区", "虹口区", "宝山区"],
        categories: ["appliance", "digital"],
        status: "inactive",
        note: "家中有事暂停接单",
        createdAt: "2026-06-03T00:00:00.000Z",
        updatedAt: "2026-06-08T00:00:00.000Z"
      }
    ];
    fs.writeFileSync(RECYCLER_FILE, JSON.stringify(seed, null, 2));
  }
}

function readRecyclers() {
  ensureRecyclerFile();
  return JSON.parse(fs.readFileSync(RECYCLER_FILE, "utf8"));
}

function writeRecyclers(recyclers) {
  fs.writeFileSync(RECYCLER_FILE, JSON.stringify(recyclers, null, 2));
}

function createRecyclerId() {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = String(now.getTime()).slice(-5);
  return `RC${datePart}${suffix}`;
}

function validateRecycler(payload) {
  const errors = [];
  if (!String(payload.name || "").trim()) {
    errors.push("师傅姓名不能为空");
  }
  const phone = String(payload.phone || "").trim();
  if (!phone) {
    errors.push("联系电话不能为空");
  } else if (!/^1[3-9]\d{9}$/.test(phone)) {
    errors.push("联系电话必须是 11 位大陆手机号");
  }
  if (!Array.isArray(payload.serviceAreas) || payload.serviceAreas.length === 0) {
    errors.push("请至少填写一个服务区域");
  }
  if (!Array.isArray(payload.categories) || payload.categories.length === 0) {
    errors.push("请至少选择一个回收品类");
  } else if (payload.categories.some(cid => !recycleCategories.some(c => c.id === cid))) {
    errors.push("回收品类包含非法值");
  }
  return errors;
}

function normalizeRecycler(payload) {
  const now = new Date().toISOString();
  return {
    id: createRecyclerId(),
    name: String(payload.name).trim(),
    phone: String(payload.phone).trim(),
    serviceAreas: Array.isArray(payload.serviceAreas) ? payload.serviceAreas.map(s => String(s).trim()).filter(Boolean) : [],
    categories: Array.isArray(payload.categories) ? payload.categories : [],
    status: payload.status === "inactive" ? "inactive" : "active",
    note: String(payload.note || "").trim(),
    createdAt: now,
    updatedAt: now
  };
}

function enrichRecycler(recycler) {
  const categoryNames = (recycler.categories || [])
    .map(cid => recycleCategories.find(c => c.id === cid))
    .filter(Boolean)
    .map(c => c.name);
  return {
    ...recycler,
    statusName: recycler.status === "active" ? "可接单" : "已停用",
    categoryNames
  };
}

function findRecyclerById(id) {
  return readRecyclers().find(r => r.id === id);
}

function ensureDataFile() {
  if (!fs.existsSync(path.dirname(DATA_FILE))) {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const seed = [
      {
        id: "AP20260610001",
        customerName: "林女士",
        phone: "13800001111",
        address: "浦东新区民生路 1288 号",
        category: "appliance",
        itemDescription: "双门冰箱一台，可正常通电，电梯房",
        preferredDate: "2026-06-12",
        preferredTime: "09:00-12:00",
        status: "assigned",
        recyclerId: "RC20260610001",
        recyclerName: "周师傅",
        estimatedAmount: 120,
        note: "师傅已电话确认上门时间",
        createdAt: "2026-06-10T09:10:00.000Z",
        updatedAt: "2026-06-10T10:20:00.000Z"
      },
      {
        id: "AP20260610002",
        customerName: "陈先生",
        phone: "13900002222",
        address: "徐汇区漕溪北路 45 号",
        category: "furniture",
        itemDescription: "三人沙发一套，需要两人搬运",
        preferredDate: "2026-06-13",
        preferredTime: "14:00-18:00",
        status: "pending",
        recyclerId: "",
        recyclerName: "",
        estimatedAmount: 0,
        note: "",
        createdAt: "2026-06-10T11:02:00.000Z",
        updatedAt: "2026-06-10T11:02:00.000Z"
      }
    ];
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2));
  }
}

function readAppointments() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function writeAppointments(appointments) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(appointments, null, 2));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(payload));
}

function sendError(res, statusCode, message, details = []) {
  sendJson(res, statusCode, { message, details });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error("请求内容过大"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("JSON 格式不正确"));
      }
    });
    req.on("error", reject);
  });
}

function createId() {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = String(now.getTime()).slice(-5);
  return `AP${datePart}${suffix}`;
}

function validateAppointment(payload) {
  const errors = [];
  const requiredFields = [
    ["customerName", "联系人"],
    ["phone", "联系电话"],
    ["address", "上门地址"],
    ["category", "回收品类"],
    ["itemDescription", "物品说明"],
    ["preferredDate", "预约日期"],
    ["preferredTime", "预约时段"]
  ];

  requiredFields.forEach(([field, label]) => {
    if (!String(payload[field] || "").trim()) {
      errors.push(`${label}不能为空`);
    }
  });

  if (payload.phone && !/^1[3-9]\d{9}$/.test(String(payload.phone).trim())) {
    errors.push("联系电话必须是 11 位大陆手机号");
  }

  if (payload.category && !recycleCategories.some(item => item.id === payload.category)) {
    errors.push("回收品类不存在");
  }

  return errors;
}

function normalizeAppointment(payload) {
  const now = new Date().toISOString();
  return {
    id: createId(),
    customerName: String(payload.customerName).trim(),
    phone: String(payload.phone).trim(),
    address: String(payload.address).trim(),
    category: String(payload.category).trim(),
    itemDescription: String(payload.itemDescription).trim(),
    preferredDate: String(payload.preferredDate).trim(),
    preferredTime: String(payload.preferredTime).trim(),
    status: "pending",
    recyclerId: "",
    recyclerName: "",
    estimatedAmount: 0,
    note: String(payload.note || "").trim(),
    createdAt: now,
    updatedAt: now
  };
}

function enrichAppointment(appointment) {
  const category = recycleCategories.find(item => item.id === appointment.category);
  let recycler = null;
  if (appointment.recyclerId) {
    const raw = findRecyclerById(appointment.recyclerId);
    if (raw) {
      recycler = enrichRecycler(raw);
    }
  }
  return {
    ...appointment,
    categoryName: category ? category.name : appointment.category,
    statusName: statusMap[appointment.status] || appointment.status,
    recycler
  };
}

function filterAppointments(appointments, searchParams) {
  const status = searchParams.get("status");
  const keyword = String(searchParams.get("keyword") || "").trim().toLowerCase();

  return appointments.filter(appointment => {
    const statusMatched = !status || status === "all" || appointment.status === status;
    const keywordMatched =
      !keyword ||
      appointment.customerName.toLowerCase().includes(keyword) ||
      appointment.phone.includes(keyword) ||
      appointment.address.toLowerCase().includes(keyword) ||
      appointment.itemDescription.toLowerCase().includes(keyword);
    return statusMatched && keywordMatched;
  });
}

async function handleApi(req, res, url) {
  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  if (url.pathname === "/api/health" && req.method === "GET") {
    sendJson(res, 200, { status: "ok" });
    return;
  }

  if (url.pathname === "/api/categories" && req.method === "GET") {
    sendJson(res, 200, { data: recycleCategories });
    return;
  }

  if (url.pathname === "/api/appointments" && req.method === "GET") {
    const appointments = filterAppointments(readAppointments(), url.searchParams)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(enrichAppointment);
    sendJson(res, 200, { data: appointments });
    return;
  }

  if (url.pathname === "/api/appointments" && req.method === "POST") {
    const payload = await readBody(req);
    const errors = validateAppointment(payload);
    if (errors.length > 0) {
      sendError(res, 400, "预约信息未填写完整", errors);
      return;
    }

    const appointments = readAppointments();
    const appointment = normalizeAppointment(payload);
    appointments.push(appointment);
    writeAppointments(appointments);
    sendJson(res, 201, { data: enrichAppointment(appointment) });
    return;
  }

  const appointmentMatch = url.pathname.match(/^\/api\/appointments\/([^/]+)$/);
  if (appointmentMatch && req.method === "PATCH") {
    const id = decodeURIComponent(appointmentMatch[1]);
    const payload = await readBody(req);
    const appointments = readAppointments();
    const index = appointments.findIndex(item => item.id === id);

    if (index === -1) {
      sendError(res, 404, "预约单不存在");
      return;
    }

    const nextStatus = String(payload.status || appointments[index].status).trim();
    if (!statusMap[nextStatus]) {
      sendError(res, 400, "预约状态不正确");
      return;
    }

    const nextRecyclerId = String(payload.recyclerId ?? appointments[index].recyclerId ?? "").trim();
    let nextRecyclerName = String(payload.recyclerName ?? appointments[index].recyclerName ?? "").trim();
    if (nextRecyclerId) {
      const r = findRecyclerById(nextRecyclerId);
      if (r) {
        if (r.status !== "active") {
          sendError(res, 400, "该师傅已停用，无法派单");
          return;
        }
        nextRecyclerName = r.name;
      } else {
        sendError(res, 400, "师傅不存在");
        return;
      }
    }

    appointments[index] = {
      ...appointments[index],
      status: nextStatus,
      recyclerId: nextRecyclerId,
      recyclerName: nextRecyclerName,
      estimatedAmount: Number(payload.estimatedAmount ?? appointments[index].estimatedAmount ?? 0),
      note: String(payload.note ?? appointments[index].note ?? "").trim(),
      updatedAt: new Date().toISOString()
    };

    writeAppointments(appointments);
    sendJson(res, 200, { data: enrichAppointment(appointments[index]) });
    return;
  }

  if (url.pathname === "/api/recyclers" && req.method === "GET") {
    const status = url.searchParams.get("status");
    const activeOnly = url.searchParams.get("activeOnly");
    let recyclers = readRecyclers();
    if (status) {
      recyclers = recyclers.filter(r => r.status === status);
    } else if (activeOnly === "true" || activeOnly === "1") {
      recyclers = recyclers.filter(r => r.status === "active");
    }
    const keyword = String(url.searchParams.get("keyword") || "").trim().toLowerCase();
    if (keyword) {
      recyclers = recyclers.filter(r =>
        r.name.toLowerCase().includes(keyword) ||
        r.phone.includes(keyword) ||
        r.serviceAreas.some(a => a.toLowerCase().includes(keyword))
      );
    }
    sendJson(res, 200, { data: recyclers.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(enrichRecycler) });
    return;
  }

  if (url.pathname === "/api/recyclers" && req.method === "POST") {
    const payload = await readBody(req);
    const errors = validateRecycler(payload);
    if (errors.length > 0) {
      sendError(res, 400, "师傅信息未填写完整", errors);
      return;
    }
    const recyclers = readRecyclers();
    const recycler = normalizeRecycler(payload);
    recyclers.push(recycler);
    writeRecyclers(recyclers);
    sendJson(res, 201, { data: enrichRecycler(recycler) });
    return;
  }

  const recyclerMatch = url.pathname.match(/^\/api\/recyclers\/([^/]+)$/);
  if (recyclerMatch && req.method === "PATCH") {
    const id = decodeURIComponent(recyclerMatch[1]);
    const payload = await readBody(req);
    const recyclers = readRecyclers();
    const index = recyclers.findIndex(r => r.id === id);
    if (index === -1) {
      sendError(res, 404, "师傅不存在");
      return;
    }
    const merged = { ...recyclers[index], ...payload };
    const errors = validateRecycler(merged);
    if (errors.length > 0) {
      sendError(res, 400, "师傅信息校验失败", errors);
      return;
    }
    recyclers[index] = {
      ...recyclers[index],
      name: String(merged.name).trim(),
      phone: String(merged.phone).trim(),
      serviceAreas: Array.isArray(merged.serviceAreas) ? merged.serviceAreas.map(s => String(s).trim()).filter(Boolean) : recyclers[index].serviceAreas,
      categories: Array.isArray(merged.categories) ? merged.categories : recyclers[index].categories,
      status: merged.status === "inactive" ? "inactive" : "active",
      note: String(merged.note ?? recyclers[index].note ?? "").trim(),
      updatedAt: new Date().toISOString()
    };
    writeRecyclers(recyclers);
    sendJson(res, 200, { data: enrichRecycler(recyclers[index]) });
    return;
  }

  if (recyclerMatch && req.method === "DELETE") {
    const id = decodeURIComponent(recyclerMatch[1]);
    const recyclers = readRecyclers();
    const index = recyclers.findIndex(r => r.id === id);
    if (index === -1) {
      sendError(res, 404, "师傅不存在");
      return;
    }
    const appointments = readAppointments();
    if (appointments.some(a => a.recyclerId === id)) {
      sendError(res, 400, "该师傅存在关联预约单，无法删除");
      return;
    }
    recyclers.splice(index, 1);
    writeRecyclers(recyclers);
    sendJson(res, 200, { ok: true });
    return;
  }

  sendError(res, 404, "接口不存在");
}

function serveStatic(req, res, url) {
  const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(FRONTEND_DIR, requestedPath));

  if (!filePath.startsWith(FRONTEND_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("页面不存在");
      return;
    }

    const ext = path.extname(filePath);
    const contentTypes = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8"
    };
    res.writeHead(200, { "Content-Type": contentTypes[ext] || "application/octet-stream" });
    res.end(content);
  });
}

ensureRecyclerFile();
ensureDataFile();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    sendError(res, 500, error.message || "服务异常");
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`旧物回收预约平台已启动：http://localhost:${PORT}`);
  });
}

module.exports = { server };
