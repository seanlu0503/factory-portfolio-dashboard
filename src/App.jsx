import { useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "factory-production-dashboard:v1";

const initialOrders = [
  {
    id: "MO-260709-001",
    product: "伺服馬達外殼 A12",
    line: "A 線",
    stage: "加工",
    status: "inProgress",
    qty: 1200,
    done: 768,
    yieldRate: 98.2,
    machine: "CNC-03",
    owner: "林班長",
    due: "16:30",
    delayReason: "",
  },
  {
    id: "MO-260709-002",
    product: "感測器固定座 B04",
    line: "A 線",
    stage: "品檢",
    status: "qc",
    qty: 900,
    done: 900,
    yieldRate: 96.8,
    machine: "QC-02",
    owner: "黃品管",
    due: "15:20",
    delayReason: "",
  },
  {
    id: "MO-260709-003",
    product: "鋁合金端蓋 C21",
    line: "B 線",
    stage: "備料",
    status: "waiting",
    qty: 600,
    done: 180,
    yieldRate: 99.1,
    machine: "MAT-01",
    owner: "陳生管",
    due: "18:00",
    delayReason: "缺料待補",
  },
  {
    id: "MO-260709-004",
    product: "電控箱面板 D09",
    line: "B 線",
    stage: "加工",
    status: "delayed",
    qty: 420,
    done: 210,
    yieldRate: 94.7,
    machine: "LASER-01",
    owner: "吳技術員",
    due: "14:45",
    delayReason: "換線延遲",
  },
  {
    id: "MO-260709-005",
    product: "包裝組件 E18",
    line: "C 線",
    stage: "完成",
    status: "done",
    qty: 1500,
    done: 1500,
    yieldRate: 99.4,
    machine: "PKG-05",
    owner: "許組長",
    due: "13:10",
    delayReason: "",
  },
  {
    id: "MO-260711-026",
    product: "輸送帶支架 F02",
    line: "C 線",
    stage: "異常",
    status: "abnormal",
    qty: 760,
    done: 418,
    yieldRate: 92.6,
    machine: "PRESS-04",
    owner: "許組長",
    due: "17:20",
    delayReason: "油壓異常警報",
    downtime: 76,
  },
];

const shifts = {
  早班: { target: 6000, outputRate: 1, note: "早班重點：追蹤 B 線換線與 C 線 PRESS-04 檢修。" },
  中班: { target: 5400, outputRate: 0.82, note: "中班重點：承接早班延遲工單，確認備料與品檢人力。" },
  晚班: { target: 4200, outputRate: 0.64, note: "晚班重點：降低換線等待，整理隔日交接與異常原因。" },
};

const stages = ["待生產", "備料", "加工", "品檢", "完成"];

const statusMeta = {
  waiting: { label: "待生產", tone: "slate" },
  inProgress: { label: "加工中", tone: "blue" },
  qc: { label: "品檢中", tone: "cyan" },
  done: { label: "已完成", tone: "green" },
  delayed: { label: "延遲", tone: "amber" },
  abnormal: { label: "異常", tone: "red" },
};

const machineStates = [
  { name: "CNC-03", line: "A 線", state: "加工中", load: 82, tone: "green" },
  { name: "QC-02", line: "A 線", state: "品檢中", load: 71, tone: "cyan" },
  { name: "LASER-01", line: "B 線", state: "換線延遲", load: 46, tone: "amber" },
  { name: "PRESS-04", line: "C 線", state: "停機檢修", load: 22, tone: "red" },
];

const abnormalReasons = [
  { label: "刀具磨耗", value: 38 },
  { label: "尺寸偏差", value: 24 },
  { label: "來料短缺", value: 18 },
  { label: "設備警報", value: 13 },
  { label: "人員待命", value: 7 },
];

const delayReasonMeta = [
  { label: "換線延遲", value: 32 },
  { label: "設備警報", value: 26 },
  { label: "缺料待補", value: 22 },
  { label: "品檢等待", value: 12 },
  { label: "人員調度", value: 8 },
];

const aiSteps = [
  "Gemini 協助拆解生產現場需求與資料欄位",
  "Codex 協助建立前端原型、互動流程與假資料",
  "Claude 協助校正文案，讓作品描述更像求職專案",
];

const nextStatus = {
  waiting: "inProgress",
  inProgress: "qc",
  qc: "done",
  delayed: "inProgress",
  abnormal: "inProgress",
  done: "done",
};

function loadOrders() {
  if (typeof window === "undefined") return initialOrders;

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const parsed = stored ? JSON.parse(stored) : null;
    return Array.isArray(parsed) && parsed.length ? normalizeOrders(parsed) : initialOrders;
  } catch {
    return initialOrders;
  }
}

function getRequestedOrderId() {
  if (typeof window === "undefined") return initialOrders[0].id;

  const orderId = new URLSearchParams(window.location.search).get("orderId");
  return initialOrders.some((order) => order.id === orderId) ? orderId : initialOrders[0].id;
}

function normalizeOrders(orders) {
  return orders.map((order) =>
    order.machine === "PRESS-04"
      ? {
          ...order,
          id: "MO-260711-026",
          owner: "許組長",
          delayReason: "油壓異常警報",
          downtime: order.downtime ?? 76,
        }
      : order,
  );
}

const dispatchBaseUrl = "https://seanlu0503.github.io/factory-incident-dispatch-system/";

function getIncidentContext(order) {
  if (order.status === "abnormal") {
    return {
      title: "設備風險",
      type: "設備故障",
      severity: "停線",
      tone: "red",
      message: `${order.machine} 出現「${order.delayReason}」，已停機 ${order.downtime ?? 76} 分鐘，目前工單進度 ${Math.round((order.done / order.qty) * 100)}%。`,
      action: "建立維修派工",
      linkedIncidentId: "INC-260711-003",
    };
  }

  if (order.status === "delayed") {
    return {
      title: "交期風險",
      type: "換線延遲",
      severity: "急件",
      tone: "amber",
      message: `${order.id} 因「${order.delayReason}」落後預定交期 ${order.due}。`,
      action: "建立異常回報",
    };
  }

  return {
    title: "品質風險",
    type: "品質異常",
    severity: "急件",
    tone: "amber",
    message: `${order.id} 目前良率 ${order.yieldRate}%，低於設定標準 97.0%。`,
    action: "建立品質異常單",
  };
}

function buildDispatchUrl(order) {
  const incident = getIncidentContext(order);
  const params = new URLSearchParams({
    source: "production-dashboard",
    workOrder: order.id,
    line: order.line,
    machine: order.machine,
    type: incident.type,
    severity: incident.severity,
    reporter: order.owner,
    description: `由生產追蹤 Dashboard 發現：${incident.message}`,
    incidentId: incident.linkedIncidentId ?? "",
  });
  return `${dispatchBaseUrl}?${params.toString()}`;
}

function buildCaseUrl(order) {
  return `${buildDispatchUrl(order)}#effectiveness`;
}

function downloadCsv(fileName, headers, rows) {
  const escapeCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const content = `\uFEFF${[headers, ...rows].map((row) => row.map(escapeCell).join(",")).join("\n")}`;
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function ProgressBar({ value, tone = "blue" }) {
  return (
    <div className="progress" aria-label={`完成率 ${value}%`}>
      <span className={`progress-fill ${tone}`} style={{ width: `${value}%` }} />
    </div>
  );
}

function BarChart({ data }) {
  const max = Math.max(...data.map((item) => item.value));
  return (
    <div className="bar-chart">
      {data.map((item) => (
        <div className="bar-row" key={item.label}>
          <span>{item.label}</span>
          <div className="bar-track">
            <span style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
          <strong>{item.value}%</strong>
        </div>
      ))}
    </div>
  );
}

function StatusPill({ status }) {
  const meta = statusMeta[status];
  return <span className={`pill ${meta.tone}`}>{meta.label}</span>;
}

export function App() {
  const [orders, setOrders] = useState(loadOrders);
  const [lineFilter, setLineFilter] = useState("全部產線");
  const [statusFilter, setStatusFilter] = useState("全部狀態");
  const [shift, setShift] = useState("早班");
  const [selectedOrder, setSelectedOrder] = useState(getRequestedOrderId);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchLine = lineFilter === "全部產線" || order.line === lineFilter;
      const matchStatus =
        statusFilter === "全部狀態" || statusMeta[order.status].label === statusFilter;
      return matchLine && matchStatus;
    });
  }, [lineFilter, orders, statusFilter]);

  const selected = orders.find((order) => order.id === selectedOrder) ?? orders[0];
  const shiftMeta = shifts[shift];
  const totalQty = Math.round(orders.reduce((sum, order) => sum + order.qty, 0) * shiftMeta.outputRate);
  const doneOrders = orders.filter((order) => order.status === "done").length;
  const delayedOrders = orders.filter((order) => order.status === "delayed").length;
  const abnormalOrders = orders.filter((order) => order.status === "abnormal").length;
  const lowYieldOrders = orders.filter((order) => order.yieldRate < 97).length;
  const avgYield = (
    orders.reduce((sum, order) => sum + order.yieldRate, 0) / orders.length
  ).toFixed(1);
  const targetRate = Math.round((totalQty / shiftMeta.target) * 100);

  const stageCounts = stages.map((stage) => {
    const count = orders.filter((order) => order.stage === stage).length;
    return { stage, count };
  });

  const riskAlerts = orders
    .filter((order) => order.status === "delayed" || order.status === "abnormal" || order.yieldRate < 97)
    .map((order) => ({ order, ...getIncidentContext(order) }));

  const dailySummary = [
    `${shift}目前產出 ${totalQty.toLocaleString()} 件，達成率約 ${targetRate}%。`,
    delayedOrders > 0 || abnormalOrders > 0
      ? `主要風險集中在延遲工單與異常機台，建議主管先追蹤 B 線換線、C 線 PRESS-04 狀態。`
      : "目前未見重大延遲或設備異常，可維持正常排程。",
    avgYield < 97
      ? "平均良率低於標準值，需安排品管確認低良率工單。"
      : "平均良率高於標準值，品質狀況穩定。",
  ];

  function advanceOrder(orderId) {
    setOrders((current) =>
      current.map((order) => {
        if (order.id !== orderId) return order;
        const status = nextStatus[order.status];
        const stage =
          status === "inProgress"
            ? "加工"
            : status === "qc"
              ? "品檢"
              : status === "done"
                ? "完成"
                : order.stage;
        const done =
          status === "done" ? order.qty : Math.min(order.qty, order.done + Math.round(order.qty * 0.18));
        return { ...order, status, stage, done };
      }),
    );
  }

  function exportOrders() {
    downloadCsv(
      "production-orders.csv",
      ["工單編號", "產品", "產線", "製程站點", "狀態", "計畫數量", "完成數量", "完成率", "良率", "機台", "負責人", "交期", "異常原因", "停機分鐘"],
      filteredOrders.map((order) => [
        order.id,
        order.product,
        order.line,
        order.stage,
        statusMeta[order.status].label,
        order.qty,
        order.done,
        `${Math.round((order.done / order.qty) * 100)}%`,
        `${order.yieldRate}%`,
        order.machine,
        order.owner,
        order.due,
        order.delayReason,
        order.downtime ?? 0,
      ]),
    );
  }

  function resetDemo() {
    setOrders(initialOrders);
    setLineFilter("全部產線");
    setStatusFilter("全部狀態");
    setShift("早班");
    setSelectedOrder(getRequestedOrderId());
    window.localStorage.removeItem(STORAGE_KEY);
  }

  return (
    <main className="app-shell">
      <section className="intro-band">
        <div>
          <p className="eyebrow">資管夜間部學生｜AI 協作開發｜智慧製造作品集</p>
          <h1>
            <span>工廠生產製程追蹤</span>
            <span className="headline-en">Dashboard</span>
          </h1>
          <p className="intro-copy">
            模擬生產現場的工單、機台、異常與良率資料，將 MES / 生產管理概念整理成
            一個可展示、可操作的求職作品。
          </p>
        </div>
        <div className="tool-stack" aria-label="AI 協作工具">
          <span>Gemini 構思</span>
          <span>Codex 實作</span>
          <span>Claude 文案校正</span>
        </div>
      </section>

      <section className="case-journey" aria-label="跨系統案例路徑">
        <div className="case-summary">
          <p className="section-label">Connected Case｜MO-260711-026</p>
          <strong>PRESS-04 停機後，Dashboard 聚焦同一張急件工單的交期與現場影響。</strong>
          <span>本頁負責第 2 步：將排程風險轉成主管可判讀的預警，並交接給派工處理。</span>
        </div>
        <ol>
          <li><a href="https://seanlu0503.github.io/factory-production-scheduling-system/?case=press-04" target="_blank" rel="noreferrer"><span>01</span><b>排程風險</b></a></li>
          <li className="current"><span>02</span><b>現場預警</b></li>
          <li><a href="https://seanlu0503.github.io/factory-incident-dispatch-system/?source=production-dashboard&incidentId=INC-260711-003#review" target="_blank" rel="noreferrer"><span>03</span><b>派工改善</b></a></li>
        </ol>
      </section>

      <section className="dashboard-grid" aria-label="生產製程追蹤介面">
        <aside className="side-panel">
          <div className="brand-block">
            <span className="brand-mark">M</span>
            <div>
              <strong>Manufacturing Demo</strong>
              <small>Portfolio Workbench</small>
            </div>
          </div>

          <nav className="nav-list" aria-label="作品功能">
            <a href="#overview" className="active">總覽</a>
            <a href="#alerts">異常提醒</a>
            <a href="#workflow">工單流程</a>
            <a href="#quality">品質良率</a>
            <a href="#ai">AI 協作紀錄</a>
          </nav>

          <div className="ai-card" id="ai">
            <h2>AI 協作流程</h2>
            <ol>
              {aiSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </aside>

        <section className="workbench" id="overview">
          <header className="toolbar">
            <div>
              <p className="section-label">今日早班｜2026/07/09</p>
              <h2>生產現場即時狀態</h2>
            </div>
            <div className="filters">
              <label>
                班別
                <select value={shift} onChange={(event) => setShift(event.target.value)}>
                  {Object.keys(shifts).map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label>
                產線
                <select value={lineFilter} onChange={(event) => setLineFilter(event.target.value)}>
                  <option>全部產線</option>
                  <option>A 線</option>
                  <option>B 線</option>
                  <option>C 線</option>
                </select>
              </label>
              <label>
                狀態
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option>全部狀態</option>
                  {Object.values(statusMeta).map((meta) => (
                    <option key={meta.label}>{meta.label}</option>
                  ))}
                </select>
              </label>
              <div className="save-controls">
                <small>變更會保存在此瀏覽器</small>
                <button type="button" onClick={exportOrders}>匯出目前工單 CSV</button>
                <button type="button" onClick={resetDemo}>重設展示資料</button>
              </div>
            </div>
          </header>

          <div className="kpi-grid">
            <article>
              <span>今日生產數</span>
              <strong>{totalQty.toLocaleString()}</strong>
              <small>目標 {shiftMeta.target.toLocaleString()} 件</small>
            </article>
            <article>
              <span>完成工單</span>
              <strong>{doneOrders}</strong>
              <small>共 {orders.length} 張工單</small>
            </article>
            <article>
              <span>延遲工單</span>
              <strong>{delayedOrders}</strong>
              <small>B 線換線待確認</small>
            </article>
            <article>
              <span>異常機台</span>
              <strong>{abnormalOrders}</strong>
              <small>PRESS-04 停機</small>
            </article>
            <article>
              <span>平均良率</span>
              <strong>{avgYield}%</strong>
              <small>標準值 97.0%</small>
            </article>
          </div>

          <section className="summary-grid" aria-label="今日風險與生產日報">
            <article className="panel shift-summary">
              <div className="panel-heading">
                <div>
                  <p className="section-label">Daily Brief</p>
                  <h3>{shift}生產日報摘要</h3>
                </div>
                <span>{targetRate}% 達成</span>
              </div>
              <p>{shiftMeta.note}</p>
              <ul>
                {dailySummary.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>

            <article className="panel risk-panel" id="alerts">
              <div className="panel-heading">
                <div>
                  <p className="section-label">Risk Alerts</p>
                  <h3>今日風險提醒</h3>
                </div>
                <span>{riskAlerts.length} 項</span>
              </div>
              <div className="risk-list">
                {riskAlerts.map((alert) => (
                  <div className={`risk-card ${alert.tone}`} key={alert.title}>
                    <div className="risk-card-heading">
                      <div>
                        <strong>{alert.title}</strong>
                        <span>{alert.order.id}｜{alert.order.machine}</span>
                      </div>
                      <StatusPill status={alert.order.status} />
                    </div>
                    <p>{alert.message}</p>
                    <div className="risk-actions">
                      <button type="button" onClick={() => setSelectedOrder(alert.order.id)}>
                        查看工單
                      </button>
                      <a href={buildDispatchUrl(alert.order)} target="_blank" rel="noreferrer">
                        {alert.action}
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>

          <div className="content-grid">
            <section className="panel workflow-panel" id="workflow">
              <div className="panel-heading">
                <div>
                  <p className="section-label">Process Flow</p>
                  <h3>製程進度看板</h3>
                </div>
                <span>{filteredOrders.length} 張符合條件</span>
              </div>
              <div className="stage-board">
                {stageCounts.map((item) => (
                  <div className="stage" key={item.stage}>
                    <span>{item.stage}</span>
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
              <div className="order-table" role="table" aria-label="工單列表">
                <div className="table-row table-head" role="row">
                  <span>工單</span>
                  <span>產品</span>
                  <span>產線</span>
                  <span>進度</span>
                  <span>狀態</span>
                  <span>操作</span>
                </div>
                {filteredOrders.map((order) => {
                  const progress = Math.round((order.done / order.qty) * 100);
                  return (
                    <div
                      className={`table-row ${selected.id === order.id ? "selected" : ""}`}
                      key={order.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedOrder(order.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          setSelectedOrder(order.id);
                        }
                      }}
                    >
                      <span>{order.id}</span>
                      <span>{order.product}</span>
                      <span>{order.line}</span>
                      <span>
                        <ProgressBar
                          value={progress}
                          tone={order.status === "abnormal" ? "red" : order.status === "delayed" ? "amber" : "blue"}
                        />
                        <small>{progress}%</small>
                      </span>
                      <span><StatusPill status={order.status} /></span>
                      <span>
                        <button
                          className="advance-button"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            advanceOrder(order.id);
                          }}
                        >
                          推進
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <aside className="panel detail-panel">
              <div className="panel-heading">
                <div>
                  <p className="section-label">Selected Order</p>
                  <h3>工單明細</h3>
                </div>
                <StatusPill status={selected.status} />
              </div>
              <dl className="detail-list">
                <div>
                  <dt>工單編號</dt>
                  <dd>{selected.id}</dd>
                </div>
                <div>
                  <dt>負責人</dt>
                  <dd>{selected.owner}</dd>
                </div>
                <div>
                  <dt>機台</dt>
                  <dd>{selected.machine}</dd>
                </div>
                <div>
                  <dt>交期</dt>
                  <dd>{selected.due}</dd>
                </div>
                <div>
                  <dt>延遲 / 異常原因</dt>
                  <dd>{selected.delayReason || "無"}</dd>
                </div>
              </dl>
              <div className="yield-box">
                <span>目前良率</span>
                <strong>{selected.yieldRate}%</strong>
                <ProgressBar value={selected.yieldRate} tone={selected.yieldRate < 97 ? "amber" : "green"} />
              </div>
              <button type="button" className="primary-action" onClick={() => advanceOrder(selected.id)}>
                推進此工單狀態
              </button>
              {(selected.status === "delayed" || selected.status === "abnormal" || selected.yieldRate < 97) && (
                <div className="dispatch-callout">
                  <strong>此工單需要異常處理</strong>
                  <p>此案例已串聯派工系統中的同一張異常單，可查看從維修、驗收到改善追蹤的完整處理結果。</p>
                  <a href={buildDispatchUrl(selected)} target="_blank" rel="noreferrer">
                    前往派工系統
                  </a>
                  {selected.machine === "PRESS-04" && (
                    <a className="case-link" href={buildCaseUrl(selected)} target="_blank" rel="noreferrer">
                      查看完整處理案例
                    </a>
                  )}
                </div>
              )}
            </aside>
          </div>

          <div className="bottom-grid" id="quality">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="section-label">Machine Status</p>
                  <h3>機台稼動狀態</h3>
                </div>
              </div>
              <div className="machine-list">
                {machineStates.map((machine) => (
                  <article key={machine.name}>
                    <div>
                      <strong>{machine.name}</strong>
                      <span>{machine.line}｜{machine.state}</span>
                    </div>
                    <ProgressBar value={machine.load} tone={machine.tone} />
                    <b>{machine.load}%</b>
                  </article>
                ))}
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="section-label">Quality Insight</p>
                  <h3>異常原因排行</h3>
                </div>
              </div>
              <BarChart data={abnormalReasons} />
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="section-label">Delay Reason</p>
                  <h3>工單延遲原因</h3>
                </div>
              </div>
              <BarChart data={delayReasonMeta} />
            </section>

            <section className="panel project-note">
              <div className="panel-heading">
                <div>
                  <p className="section-label">Portfolio Value</p>
                  <h3>履歷可強調能力</h3>
                </div>
              </div>
              <ul>
                <li>能把工廠現場資料轉成可視化管理介面</li>
                <li>理解工單、製程站點、機台狀態與品質指標</li>
                <li>能用 AI 協作完成需求整理、原型開發與展示文案</li>
              </ul>
            </section>
          </div>
        </section>
      </section>
    </main>
  );
}
