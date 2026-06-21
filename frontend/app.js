const form = document.querySelector("#quoteForm");
const list = document.querySelector("#campaignList");
const template = document.querySelector("#campaignTemplate");
const message = document.querySelector("#message");
const refreshBtn = document.querySelector("#refreshBtn");
const quotePreview = document.querySelector("#quotePreview");
const quoteFormula = document.querySelector("#quoteFormula");
const money = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
const number = new Intl.NumberFormat("zh-CN");

const INITIAL_FORM_STATE = {
  clientName: "星河零售",
  campaignName: "夏季短视频推广",
  channel: "搜索广告",
  startDate: "2026-06-20",
  endDate: "2026-06-30",
  unitPrice: "3.60",
  quotedQuantity: "18000"
};

const statusLabels = {
  quoted: "已报价",
  executing: "执行中",
  settlement_pending: "待确认结算",
  settled: "已结算"
};

function readQuoteForm() {
  const data = new FormData(form);
  const unitPrice = Number(data.get("unitPrice"));
  const quotedQuantity = Number(data.get("quotedQuantity"));
  return {
    clientName: data.get("clientName").trim(),
    campaignName: data.get("campaignName").trim(),
    channel: data.get("channel"),
    startDate: data.get("startDate"),
    endDate: data.get("endDate"),
    unitPrice: unitPrice,
    quotedQuantity: quotedQuantity,
    quoteAmount: Math.round(unitPrice * quotedQuantity * 100) / 100
  };
}

function updatePreview() {
  const payload = readQuoteForm();
  const total = payload.unitPrice * payload.quotedQuantity;
  const validTotal = Number.isFinite(total) ? total : 0;
  quotePreview.textContent = money.format(validTotal);
  const priceText = Number.isFinite(payload.unitPrice) ? money.format(payload.unitPrice) : money.format(0);
  const qtyText = Number.isFinite(payload.quotedQuantity) ? number.format(payload.quotedQuantity) : "0";
  quoteFormula.textContent = `单价 ${priceText} × 数量 ${qtyText} = ${money.format(validTotal)}`;
}

function resetQuoteForm() {
  form.elements.clientName.value = INITIAL_FORM_STATE.clientName;
  form.elements.campaignName.value = INITIAL_FORM_STATE.campaignName;
  form.elements.channel.value = INITIAL_FORM_STATE.channel;
  form.elements.startDate.value = INITIAL_FORM_STATE.startDate;
  form.elements.endDate.value = INITIAL_FORM_STATE.endDate;
  form.elements.unitPrice.value = INITIAL_FORM_STATE.unitPrice;
  form.elements.quotedQuantity.value = INITIAL_FORM_STATE.quotedQuantity;
  updatePreview();
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data;
}

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

async function loadCampaigns() {
  const data = await request("/api/campaigns");
  renderCampaigns(data.campaigns || []);
}

function renderCampaigns(campaigns) {
  list.textContent = "";
  const counts = { quoted: 0, executing: 0, settlement_pending: 0, settled: 0 };
  campaigns.forEach((item) => {
    counts[item.status] = (counts[item.status] || 0) + 1;
    list.appendChild(renderCampaign(item));
  });
  document.querySelector("#quotedCount").textContent = counts.quoted;
  document.querySelector("#executingCount").textContent = counts.executing;
  document.querySelector("#pendingCount").textContent = counts.settlement_pending;
  document.querySelector("#settledCount").textContent = counts.settled;
}

function renderCampaign(item) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.querySelector("h3").textContent = item.campaignName;
  node.querySelector(".meta").textContent = `${item.clientName} · ${item.channel} · ${item.startDate} 至 ${item.endDate}`;

  const pill = node.querySelector(".status-pill");
  pill.textContent = statusLabels[item.status] || item.status;
  if (item.status === "settlement_pending") pill.classList.add("pending");
  if (item.status === "settled") pill.classList.add("settled");

  node.querySelector(".settlement-amount").textContent = money.format(item.settlementAmount || 0);
  node.querySelector(".quote-amount").textContent = money.format(item.quoteAmount || 0);
  node.querySelector(".unit-price").textContent = money.format(item.unitPrice || 0);
  node.querySelector(".quoted-qty").textContent = number.format(item.quotedQuantity || 0);
  node.querySelector(".executed-qty").textContent = number.format(item.executedQuantity || 0);
  node.querySelector(".note").textContent = item.executionNote || "尚未登记执行说明。";

  const executionForm = node.querySelector(".execution-form");
  const qty = executionForm.elements.executedQuantity;
  const note = executionForm.elements.executionNote;
  qty.value = item.executedQuantity || "";
  note.value = item.executionNote || "";

  const disabled = item.status === "settled";
  qty.disabled = disabled;
  note.disabled = disabled;
  executionForm.querySelector("button[type='submit']").disabled = disabled;
  node.querySelector(".settle-btn").disabled = disabled || !item.executedQuantity;
  node.querySelector(".confirm-btn").disabled = item.status !== "settlement_pending";

  executionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await request(`/api/campaigns/${item.id}/execution`, {
        method: "PUT",
        body: JSON.stringify({
          executedQuantity: Number(qty.value),
          executionNote: note.value.trim()
        })
      });
      showMessage("执行数据已保存。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  node.querySelector(".settle-btn").addEventListener("click", async () => {
    try {
      await request(`/api/campaigns/${item.id}/settlement`, { method: "POST", body: "{}" });
      showMessage("结算单已生成。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  node.querySelector(".confirm-btn").addEventListener("click", async () => {
    try {
      await request(`/api/campaigns/${item.id}/confirm`, { method: "POST", body: "{}" });
      showMessage("结算已确认。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  return node;
}

form.addEventListener("input", updatePreview);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await request("/api/campaigns", {
      method: "POST",
      body: JSON.stringify(readQuoteForm())
    });
    showMessage("报价已创建。");
    await loadCampaigns();
  } catch (error) {
    showMessage(error.message, true);
  }
});

refreshBtn.addEventListener("click", async () => {
  try {
    resetQuoteForm();
    await loadCampaigns();
    showMessage("数据已刷新，表单已重置。");
  } catch (error) {
    showMessage(error.message, true);
  }
});

updatePreview();
loadCampaigns().catch((error) => showMessage(error.message, true));
