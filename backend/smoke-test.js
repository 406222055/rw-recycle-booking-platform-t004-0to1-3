const { server } = require("./server");
const fs = require("fs");
const path = require("path");

const PORT = 3100;
const baseUrl = `http://127.0.0.1:${PORT}`;
const dataFile = path.join(__dirname, "data", "appointments.json");
const recyclerFile = path.join(__dirname, "data", "recyclers.json");
const dataSnapshot = fs.existsSync(dataFile) ? fs.readFileSync(dataFile, "utf8") : null;
const recyclerSnapshot = fs.existsSync(recyclerFile) ? fs.readFileSync(recyclerFile, "utf8") : null;

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.message || `HTTP ${response.status}`);
  }
  return body.data || body;
}

async function run() {
  await new Promise(resolve => server.listen(PORT, "127.0.0.1", resolve));

  const health = await request("/api/health");
  if (health.status !== "ok") {
    throw new Error("健康检查失败");
  }

  const categories = await request("/api/categories");
  if (!Array.isArray(categories) || categories.length === 0) {
    throw new Error("品类查询失败");
  }

  const allRecyclers = await request("/api/recyclers");
  if (!Array.isArray(allRecyclers)) {
    throw new Error("师傅列表查询失败");
  }

  const activeRecyclers = await request("/api/recyclers?activeOnly=true");
  if (!activeRecyclers.every(r => r.status === "active")) {
    throw new Error("可接单师傅筛选失败");
  }
  if (activeRecyclers.length === 0) {
    throw new Error("无可用可接单师傅数据");
  }

  const createdRecycler = await request("/api/recyclers", {
    method: "POST",
    body: JSON.stringify({
      name: "测试师傅",
      phone: "13500008888",
      serviceAreas: ["测试区"],
      categories: ["digital", "metal"],
      status: "active",
      note: "smoke test"
    })
  });

  if (createdRecycler.name !== "测试师傅" || !createdRecycler.id) {
    throw new Error("新增师傅档案失败");
  }

  const updatedRecycler = await request(`/api/recyclers/${createdRecycler.id}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...createdRecycler,
      status: "inactive",
      note: "已更新"
    })
  });

  if (updatedRecycler.status !== "inactive" || updatedRecycler.note !== "已更新") {
    throw new Error("更新师傅档案失败");
  }

  const created = await request("/api/appointments", {
    method: "POST",
    body: JSON.stringify({
      customerName: "测试用户",
      phone: "13700003333",
      address: "测试路 1 号",
      category: "digital",
      itemDescription: "旧笔记本电脑一台",
      preferredDate: "2026-06-15",
      preferredTime: "14:00-18:00",
      note: "测试预约"
    })
  });

  const updated = await request(`/api/appointments/${created.id}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "assigned",
      recyclerId: activeRecyclers[0].id,
      estimatedAmount: 88
    })
  });

  if (updated.status !== "assigned") {
    throw new Error("预约状态更新失败");
  }
  if (updated.recyclerId !== activeRecyclers[0].id) {
    throw new Error("预约关联师傅ID失败");
  }
  if (!updated.recycler || updated.recycler.phone !== activeRecyclers[0].phone) {
    throw new Error("预约未正确带出师傅详情");
  }

  const appointments = await request("/api/appointments?keyword=测试用户");
  if (!appointments.some(item => item.id === created.id)) {
    throw new Error("预约查询失败");
  }

  try {
    await request(`/api/recyclers/${createdRecycler.id}`, { method: "DELETE" });
  } catch (error) {
    console.log("删除师傅被拒绝，符合预期：", error.message);
  }

  console.log(`smoke ok: appointment=${created.id}, recycler=${createdRecycler.id}`);
}

run()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    server.close();
    if (dataSnapshot !== null) {
      fs.writeFileSync(dataFile, dataSnapshot);
    }
    if (recyclerSnapshot !== null) {
      fs.writeFileSync(recyclerFile, recyclerSnapshot);
    }
  });
