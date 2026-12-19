import { profileDataset } from "../lib/dataEngine";
import type { DataRow, DatasetRecord } from "../types/data";

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function buildRetailDemo(): DatasetRecord {
  const rand = seededRandom(4207);
  const headers = [
    "Order_Date",
    "Region",
    "Product",
    "Category",
    "Channel",
    "Units_Sold",
    "Unit_Price",
    "Revenue",
    "Profit_Margin_Pct",
    "Customer_Rating",
  ];

  const regions = ["North America", "Europe", "Asia-Pacific", "Latin America"];
  const regionWeights = [1.45, 1.15, 1.25, 0.72];
  const products: { name: string; cat: string; price: number; margin: number }[] = [
    { name: "CloudServer Pro", cat: "Hardware", price: 1240, margin: 34 },
    { name: "VisionDisplay 4K", cat: "Hardware", price: 680, margin: 28 },
    { name: "DataPulse Suite", cat: "Software", price: 420, margin: 72 },
    { name: "SecureGate VPN", cat: "Software", price: 290, margin: 68 },
    { name: "DockStation Max", cat: "Accessories", price: 185, margin: 46 },
    { name: "ErgoDesk Studio", cat: "Workspace", price: 540, margin: 38 },
  ];
  const channels = ["Online Store", "Enterprise Direct", "Partner Channel", "Retail"];

  const rows: DataRow[] = [];
  const months = [
    "2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06",
    "2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12",
  ];

  for (let m = 0; m < months.length; m++) {
    const seasonal = m === 10 || m === 11 ? 1.42 : m === 2 || m === 8 ? 1.15 : m === 0 ? 0.84 : 1.0;
    const growth = 1 + m * 0.032;
    for (let i = 0; i < 15; i++) {
      const rIdx = Math.floor(rand() * regions.length);
      const p = products[Math.floor(rand() * products.length)];
      const ch = channels[Math.floor(rand() * channels.length)];
      const day = String(1 + Math.floor(rand() * 27)).padStart(2, "0");
      const units = Math.max(2, Math.round((4 + rand() * 24) * regionWeights[rIdx] * seasonal * growth));
      const revenue = Math.round(units * p.price * (0.94 + rand() * 0.12));
      const margin = Number((p.margin + (rand() - 0.5) * 8).toFixed(1));
      const rating = Number(Math.min(5, Math.max(2.1, 4.15 + (rand() - 0.42) * 1.3)).toFixed(1));

      let regionVal: string | null = regions[rIdx];
      let channelVal: string | null = ch;
      let ratingVal: number | null = rating;

      // Introduce realistic light imperfections for Data Cleaning showcase
      if (i === 4 && m % 4 === 0) regionVal = regionVal.toLowerCase(); // casing inconsistency
      if (i === 9 && m % 3 === 1) channelVal = ` ${ch}  `; // whitespace issue
      if (i === 7 && m % 2 === 0) ratingVal = null; // missing rating

      rows.push({
        Order_Date: `${months[m]}-${day}`,
        Region: regionVal,
        Product: p.name,
        Category: p.cat,
        Channel: channelVal,
        Units_Sold: units,
        Unit_Price: p.price,
        Revenue: revenue,
        Profit_Margin_Pct: margin,
        Customer_Rating: ratingVal,
      });
    }
  }

  // Inject 2 realistic outlier spikes and 3 exact duplicate rows
  rows[22] = { ...rows[22], Units_Sold: 195, Revenue: 248000, Product: "CloudServer Pro", Region: "North America" };
  rows[118] = { ...rows[118], Units_Sold: 168, Revenue: 118500, Product: "VisionDisplay 4K", Region: "Asia-Pacific" };
  rows.push({ ...rows[5] }, { ...rows[14] }, { ...rows[60] });

  const profile = profileDataset(rows, headers);
  return {
    id: "demo_retail_2025",
    name: "Global Retail Sales 2025 (Demo)",
    fileName: "global_retail_sales_2025.csv",
    fileSizeBytes: 24680,
    fileType: "demo",
    isDemo: true,
    uploadedAt: "2026-12-18T10:00:00.000Z",
    rows,
    headers,
    profile,
  };
}

function buildSaasDemo(): DatasetRecord {
  const rand = seededRandom(8891);
  const headers = [
    "Month",
    "Plan_Tier",
    "Region",
    "Industry",
    "Active_Accounts",
    "MRR_USD",
    "Seats",
    "Support_Tickets",
    "NPS_Score",
    "Churned",
  ];
  const plans = [
    { name: "Starter", mrr: 79, seats: 4 },
    { name: "Growth", mrr: 299, seats: 14 },
    { name: "Business", mrr: 749, seats: 35 },
    { name: "Enterprise", mrr: 2400, seats: 110 },
  ];
  const regions = ["North America", "Europe", "Asia-Pacific"];
  const industries = ["FinTech", "Healthcare", "E-Commerce", "Manufacturing", "SaaS"];
  const months = [
    "2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06",
    "2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12",
  ];

  const rows: DataRow[] = [];
  for (let m = 0; m < months.length; m++) {
    for (let i = 0; i < 12; i++) {
      const p = plans[i % plans.length];
      const reg = regions[Math.floor(rand() * regions.length)];
      const ind = industries[Math.floor(rand() * industries.length)];
      const accounts = Math.max(4, Math.round((12 + rand() * 30) * (1 + m * 0.04) / (p.mrr > 1000 ? 3 : 1)));
      const seats = Math.round(accounts * p.seats * (0.85 + rand() * 0.3));
      const mrr = Math.round(accounts * p.mrr * (0.95 + rand() * 0.12));
      const tickets = Math.max(0, Math.round(accounts * (0.18 + rand() * 0.25)));
      const nps = Math.round(Math.min(92, Math.max(18, 62 - tickets * 0.65 + (rand() - 0.3) * 24)));
      const churned = tickets > 16 || nps < 34 ? "Yes" : rand() < 0.09 ? "Yes" : "No";

      rows.push({
        Month: `${months[m]}-01`,
        Plan_Tier: p.name,
        Region: reg,
        Industry: ind,
        Active_Accounts: accounts,
        MRR_USD: mrr,
        Seats: seats,
        Support_Tickets: tickets,
        NPS_Score: i === 5 && m % 3 === 0 ? null : nps,
        Churned: churned,
      });
    }
  }
  rows.push({ ...rows[10] }, { ...rows[42] });

  return {
    id: "demo_saas_2025",
    name: "SaaS Subscription & Churn (Demo)",
    fileName: "saas_subscriptions_churn_2025.xlsx",
    fileSizeBytes: 18940,
    fileType: "demo",
    isDemo: true,
    uploadedAt: "2026-12-17T14:30:00.000Z",
    rows,
    headers,
    profile: profileDataset(rows, headers),
  };
}

function buildSupplyChainDemo(): DatasetRecord {
  const rand = seededRandom(3319);
  const headers = [
    "Ship_Date",
    "Warehouse",
    "Supplier",
    "Product_Line",
    "Units_Shipped",
    "Shipping_Cost",
    "Lead_Time_Days",
    "Defect_Rate_Pct",
    "On_Time",
  ];
  const warehouses = ["Chicago Hub", "Rotterdam Port", "Singapore Central", "Austin Depot"];
  const suppliers = ["Apex Components", "Nordic Logistics", "Pacific Freight", "MetroSteel Corp"];
  const lines = ["Electronics", "Packaging", "Precision Parts", "Battery Cells"];
  const months = ["2025-03", "2025-04", "2025-05", "2025-06", "2025-07", "2025-08", "2025-09", "2025-10"];

  const rows: DataRow[] = [];
  for (let m = 0; m < months.length; m++) {
    for (let i = 0; i < 15; i++) {
      const wh = warehouses[Math.floor(rand() * warehouses.length)];
      const sup = suppliers[Math.floor(rand() * suppliers.length)];
      const line = lines[Math.floor(rand() * lines.length)];
      const units = Math.round(180 + rand() * 820);
      const leadTime = Number(Math.max(1.8, (sup === "Pacific Freight" ? 8.2 : 4.4) + (rand() - 0.35) * 4).toFixed(1));
      const shipCost = Math.round(units * (2.6 + leadTime * 0.42 + rand() * 1.1));
      const defect = Number(Math.max(0.2, (line === "Battery Cells" ? 2.4 : 1.0) + (rand() - 0.35) * 1.8).toFixed(2));
      const onTime = leadTime <= 7.2 ? "Yes" : "No";
      const day = String(1 + Math.floor(rand() * 27)).padStart(2, "0");

      rows.push({
        Ship_Date: `${months[m]}-${day}`,
        Warehouse: wh,
        Supplier: sup,
        Product_Line: line,
        Units_Shipped: units,
        Shipping_Cost: shipCost,
        Lead_Time_Days: leadTime,
        Defect_Rate_Pct: defect,
        On_Time: onTime,
      });
    }
  }

  return {
    id: "demo_supply_2025",
    name: "Supply Chain Logistics (Demo)",
    fileName: "supply_chain_logistics_2025.csv",
    fileSizeBytes: 15210,
    fileType: "demo",
    isDemo: true,
    uploadedAt: "2026-12-16T09:15:00.000Z",
    rows,
    headers,
    profile: profileDataset(rows, headers),
  };
}

export function getDemoDatasets(): DatasetRecord[] {
  return [buildRetailDemo(), buildSaasDemo(), buildSupplyChainDemo()];
}
