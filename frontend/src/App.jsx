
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

const chartTypes = ["bar", "pie", "donut", "line", "area", "scatter"];

const chartColors = [
  "#38bdf8", "#818cf8", "#c084fc",
  "#34d399", "#fbbf24", "#fb7185",
  "#2dd4bf", "#a3e635"
];

function isIdColumn(column = "") {
  return /(^id$|_id$|^id_|employee.?id|customer.?id|account.?no|transaction.?id|record.?id|order.?id)/i.test(
    String(column).trim()
  );
}

function getPreferredCategory(columns = []) {
  const preferred = [
    "department", "job_role", "job role", "category",
    "gender", "attrition", "product", "region", "month", "date"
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
    "monthly_income", "salary", "revenue", "sales",
    "amount", "balance", "quantity", "age", "training_hours"
  ];

  for (const keyword of preferred) {
    const match = usable.find((column) =>
      String(column).toLowerCase().includes(keyword)
    );
    if (match) return match;
  }

  return usable[0] || "";
}

function getDefaultAggregation(column = "") {
  const name = column.toLowerCase();

  const averageKeywords = [
    "age", "salary", "income", "score", "rating",
    "percentage", "percent", "rate", "price",
    "duration", "hours"
  ];

  return averageKeywords.some((word) => name.includes(word))
    ? "average"
    : "sum";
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
  const [aggregation, setAggregation] = useState("sum");

  const [customChart, setCustomChart] = useState(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState("");

  const numericColumns = (dashboard?.numeric_columns || [])
    .filter((column) => !isIdColumn(column));

  const xOptions = chartType === "scatter"
    ? numericColumns
    : [
        ...(dashboard?.categorical_columns || []),
        ...(dashboard?.date_columns || [])
      ].filter((column) => !isIdColumn(column));

  function resetChart() {
    setCustomChart(null);
    setChartError("");
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];

    setSelectedFile(file || null);
    setError("");
    setSuccess("");
  }

  async function uploadFile() {
    if (!selectedFile) {
      setError("Please select a CSV or Excel file first.");
      return;
    }

    const formData = new FormData();
    formData.append("file", selectedFile);

    setLoading(true);
    setError("");
    setSuccess("");
    resetChart();

    try {
      const response = await axios.post(
        `${API}/upload`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data"
          }
        }
      );

      const data = response.data;

      setDashboard(data);

      const categoryOptions = [
        ...(data.categorical_columns || []),
        ...(data.date_columns || [])
      ].filter((column) => !isIdColumn(column));

      const numericOptions = (data.numeric_columns || [])
        .filter((column) => !isIdColumn(column));

      const defaultX = getPreferredCategory(categoryOptions);
      const defaultY = getPreferredMetric(numericOptions);

      setXColumn(defaultX);
      setYColumn(defaultY);
      setAggregation(getDefaultAggregation(defaultY));

      setSuccess("Dataset uploaded successfully!");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to upload the file. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function generateChart() {
    if (!xColumn || !yColumn) {
      setChartError("Please select both X Axis and Y Axis.");
      return;
    }

    setChartLoading(true);
    setChartError("");
    setCustomChart(null);

    try {
      const params = new URLSearchParams({
        x_column: xColumn,
        y_column: yColumn,
        chart_type: chartType,
        aggregation: chartType === "scatter" ? "sum" : aggregation
      });

      const response = await axios.get(
        `${API}/chart?${params.toString()}`
      );

      setCustomChart(response.data);
    } catch (err) {
      setChartError(
        err.response?.data?.detail ||
        "Unable to generate chart."
      );
    } finally {
      setChartLoading(false);
    }
  }

  function goHome() {
    setDashboard(null);
    setSelectedFile(null);
    setCustomChart(null);
    setError("");
    setSuccess("");
    setChartError("");
    setXColumn("");
    setYColumn("");
    setAggregation("sum");
    setChartType("bar");
  }

  async function refreshDashboard() {
    if (!dashboard) return;

    setLoading(true);
    setError("");

    try {
      const response = await axios.get(`${API}/dashboard`);
      setDashboard(response.data);
      resetChart();
    } catch (err) {
      setError("Unable to refresh dashboard.");
    } finally {
      setLoading(false);
    }
  }

  const pieData = customChart?.labels?.map((label, index) => ({
    name: label,
    value: customChart.values[index]
  })) || [];

  function renderChart() {
    if (!customChart) return null;

    if (customChart.chart_type === "scatter") {
      return (
        <ResponsiveContainer width="100%" height={350}>
          <ScatterChart>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="x" name={customChart.x_column} />
            <YAxis dataKey="y" name={customChart.y_column} />
            <Tooltip cursor={{ strokeDasharray: "3 3" }} />
            <Legend />
            <Scatter
              name={customChart.y_column}
              data={customChart.data}
              fill="#38bdf8"
            />
          </ScatterChart>
        </ResponsiveContainer>
      );
    }

    if (customChart.chart_type === "pie" ||
        customChart.chart_type === "donut") {
      return (
        <ResponsiveContainer width="100%" height={350}>
          <PieChart>
            <Pie
              data={pieData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={125}
              innerRadius={customChart.chart_type === "donut" ? 65 : 0}
              paddingAngle={3}
              label
            >
              {pieData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={chartColors[index % chartColors.length]}
                />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      );
    }

    const chartData = customChart.labels.map((label, index) => ({
      name: label,
      value: customChart.values[index]
    }));

    if (customChart.chart_type === "line") {
      return (
        <ResponsiveContainer width="100%" height={350}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#38bdf8"
              strokeWidth={3}
            />
          </LineChart>
        </ResponsiveContainer>
      );
    }

    if (customChart.chart_type === "area") {
      return (
        <ResponsiveContainer width="100%" height={350}>
          <AreaChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#818cf8"
              fill="#818cf8"
              fillOpacity={0.35}
            />
          </AreaChart>
        </ResponsiveContainer>
      );
    }

    return (
      <ResponsiveContainer width="100%" height={350}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="name" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Bar
            dataKey="value"
            fill="#38bdf8"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Database size={25} />
          <span>DataPro</span>
        </div>

        {dashboard && (
          <div className="header-actions">
            <button onClick={goHome} className="secondary-button">
              Home
            </button>

            <button
              onClick={refreshDashboard}
              className="secondary-button"
              disabled={loading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
        )}
      </header>

      <main className="main-content">
        {!dashboard ? (
          <section className="upload-section">
            <div className="hero">
              <div className="hero-icon">
                <BarChart3 size={35} />
              </div>

              <h1>Dynamic Business Intelligence</h1>

              <p>
                Upload your dataset and explore meaningful insights
                with automatic analysis and interactive charts.
              </p>
            </div>

            <div className="panel upload-panel">
              <div className="section-heading">
                <FileSpreadsheet size={24} />
                <h2>Upload Your Dataset</h2>
              </div>

              <p className="muted">
                Supported formats: CSV, XLSX and Excel
              </p>

              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileChange}
                className="file-input"
              />

              {selectedFile && (
                <p className="file-name">
                  Selected: {selectedFile.name}
                </p>
              )}

              <button
                className="upload-button"
                onClick={uploadFile}
                disabled={loading}
              >
                <FileSpreadsheet size={18} />
                {loading ? "Uploading..." : "Upload Dataset"}
              </button>

              {error && <p className="error-message">{error}</p>}
              {success && <p className="success-message">{success}</p>}
            </div>
          </section>
        ) : (
          <section className="dashboard-section">
            <div className="dashboard-heading">
              <div>
                <p className="eyebrow">DATA ANALYTICS</p>
                <h1>
                  {getDashboardTitle(dashboard.columns)} Dashboard
                </h1>
                <p className="muted">
                  Explore your uploaded dataset and generate charts.
                </p>
              </div>

              <div className="connection-status">
                <Activity size={16} />
                API Connected
              </div>
            </div>

            {error && <p className="error-message">{error}</p>}

            <div className="kpi-grid">
              <div className="glass-card">
                <Database size={23} />
                <p>Total Records</p>
                <h2>{dashboard.row_count?.toLocaleString()}</h2>
              </div>

              <div className="glass-card">
                <FileSpreadsheet size={23} />
                <p>Total Columns</p>
                <h2>{dashboard.column_count}</h2>
              </div>

              <div className="glass-card">
                <BarChart3 size={23} />
                <p>Numeric Columns</p>
                <h2>{dashboard.numeric_columns?.length || 0}</h2>
              </div>

              <div className="glass-card">
                <Activity size={23} />
                <p>Category Columns</p>
                <h2>{dashboard.categorical_columns?.length || 0}</h2>
              </div>
            </div>

            {dashboard.kpis?.length > 0 && (
              <div className="panel">
                <h2>Dataset Metrics</h2>

                <div className="kpi-grid">
                  {dashboard.kpis.map((item) => (
                    <div className="glass-card" key={item.name}>
                      <p>{item.name}</p>
                      <h2>{Number(item.sum).toLocaleString()}</h2>
                      <small>
                        Average: {Number(item.average).toLocaleString()}
                      </small>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="panel chart-builder">
              <div className="section-heading">
                <BarChart3 size={24} />
                <h2>Dynamic Chart Builder</h2>
              </div>

              <p className="muted">
                Select your data and chart type.
              </p>

              <div className="chart-selectors">
                <div>
                  <label>X Axis</label>
                  <select
                    value={xColumn}
                    onChange={(e) => {
                      setXColumn(e.target.value);
                      resetChart();
                    }}
                  >
                    <option value="">Select X Axis</option>
                    {xOptions.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label>Y Axis</label>
                  <select
                    value={yColumn}
                    onChange={(e) => {
                      const value = e.target.value;
                      setYColumn(value);
                      setAggregation(getDefaultAggregation(value));
                      resetChart();
                    }}
                  >
                    <option value="">Select Y Axis</option>
                    {numericColumns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                </div>

                {chartType !== "scatter" && (
                  <div>
                    <label>Aggregation</label>
                    <select
                      value={aggregation}
                      onChange={(e) => {
                        setAggregation(e.target.value);
                        resetChart();
                      }}
                    >
                      <option value="sum">Sum</option>
                      <option value="average">Average</option>
                      <option value="count">Count</option>
                      <option value="min">Minimum</option>
                      <option value="max">Maximum</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="chart-type-buttons">
                {chartTypes.map((type) => (
                  <button
                    key={type}
                    className={chartType === type ? "active" : ""}
                    onClick={() => {
                      setChartType(type);
                      resetChart();
                    }}
                  >
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </button>
                ))}
              </div>

              <button
                className="upload-button generate-button"
                onClick={generateChart}
                disabled={chartLoading || !xColumn || !yColumn}
              >
                <BarChart3 size={18} />
                {chartLoading ? "Generating..." : "Generate Chart"}
              </button>

              {chartError && (
                <p className="error-message">{chartError}</p>
              )}
            </div>

            {customChart && (
              <div className="panel custom-chart">
                <h2>{customChart.title}</h2>

                <p className="muted">
                  {customChart.aggregation !== "none" &&
                    `Aggregation: ${customChart.aggregation}`}
                </p>

                {renderChart()}
              </div>
            )}

            {dashboard.chart?.labels?.length > 0 && (
              <div className="panel">
                <h2>Automatic Dataset Overview</h2>
                <p className="muted">{dashboard.chart.title}</p>

                <ResponsiveContainer width="100%" height={300}>
                  <BarChart
                    data={dashboard.chart.labels.map((label, index) => ({
                      name: label,
                      value: dashboard.chart.values[index]
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" fill="#818cf8" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="panel transactions-panel">
              <h2>Dataset Preview</h2>
              <p className="muted">
                Showing up to 100 records.
              </p>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      {dashboard.columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {dashboard.preview?.map((row, index) => (
                      <tr key={index}>
                        {dashboard.columns.map((column) => (
                          <td key={column}>
                            {row[column] == null
                              ? "-"
                              : String(row[column])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
