
import React, { useState } from "react";
import axios from "axios";
import {
  ResponsiveContainer,
  BarChart, Bar,
  LineChart, Line,
  AreaChart, Area,
  PieChart, Pie, Cell,
  ScatterChart, Scatter,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from "recharts";
import {
  FileSpreadsheet, Activity, Database, RefreshCw, BarChart3
} from "lucide-react";

const API = "https://finance-dashboard-200o.onrender.com";

const chartTypes = [
  "bar", "pie", "donut", "line", "area", "scatter"
];

const chartColors = [
  "#38bdf8", "#818cf8", "#c084fc",
  "#34d399", "#fbbf24", "#fb7185",
  "#2dd4bf", "#a3e635"
];

function isIdColumn(column = "") {
  return /(^id$|_id$|^id_|employee.?id|customer.?id|account.?no|transaction.?id|record.?id)/i.test(
    String(column).trim()
  );
}

function getPreferredCategory(columns = []) {
  const preferred = [
    "department", "job_role", "job role", "category", "gender",
    "attrition", "product", "region", "month", "date"
  ];

  const usable = columns.filter((column) => !isIdColumn(column));
  for (const keyword of preferred) {
    const match = usable.find((column) =>
      String(column).toLowerCase().includes(keyword)
    );
    if (match) return match;
  }
  return usable[0] || "";
}

function getPreferredMetric(columns = []) {
  const usable = columns.filter((column) => !isIdColumn(column));
  const preferred = [
    "monthly_income", "salary", "revenue", "sales", "amount",
    "balance", "quantity", "age", "training_hours"
  ];

  for (const keyword of preferred) {
    const match = usable.find((column) =>
      String(column).toLowerCase().includes(keyword)
    );
    if (match) return match;
  }
  return usable[0] || "";
}

function getDashboardTitle(columns = []) {
  const names = columns.join(" ").toLowerCase();

  if (/employee|department|attrition|job_role|performance rating/.test(names))
    return "HR Analysis";
  if (/withdrawal|deposit|balance|transaction|account no|credit|debit/.test(names))
    return "Finance Analysis";
  if (/revenue|invoice|customer|product|unit_price|sales/.test(names))
    return "Sales Analysis";
  if (/inventory|stock|supplier|warehouse|reorder/.test(names))
    return "Inventory Analysis";

  return "Dataset Analysis";
}

export default function App() {
  const [dashboard, setDashboard] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [xColumn, setXColumn] = useState("");
  const [yColumn, setYColumn] = useState("");
  const [chartType, setChartType] = useState("bar");
  const [customChart, setCustomChart] = useState(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState("");

  async function uploadFile() {
