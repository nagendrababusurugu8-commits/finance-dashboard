import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area,
  PieChart, Pie, Cell, ScatterChart, Scatter, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend
} from "recharts";
import {
  FileSpreadsheet, Activity, Database, RefreshCw, BarChart3,
  Search, SlidersHorizontal, X
} from "lucide-react";

const API = "https://finance-dashboard-200o.onrender.com";
const chartTypes = ["bar", "pie", "donut", "line", "area", "scatter"];
const chartColors = ["#38bdf8", "#818cf8", "#c084fc", "#34d399", "#fbbf24", "#fb7185", "#2dd4bf", "#a3e635"];

function getDashboardTitle(columns = []) {
  const names = columns.join(" ").toLowerCase();
  if (/employee|department|attrition|job_role|performance rating/.test(names)) return "HR Analysis";
  if (/withdrawal|deposit|balance|transaction|account no|credit|debit/.test(names)) return "Finance Analysis";
  if (/revenue|invoice|customer|product|unit_price|sales/.test(names)) return "Sales Analysis";
  if (/inventory|stock|supplier|warehouse|reorder/.test(names)) return "Inventory Analysis";
  return "Dataset Analysis";
}

function defaultFilters() {
  return {
    category_column: "", category_value: "",
    date_column: "", date_from: "", date_to: "",
    numeric_column: "", numeric_min: "", numeric_max: "",
    search: ""
  };
}

export default function App() {
  const [dashboard, setDashboard] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filters, setFilters] = useState(defaultFilters());
  const [xColumn, setXColumn] = useState("");
  const [yColumn, setYColumn] = useState("");
  const [chartType, setChartType] = useState("bar");
  const [aggregation, setAggregation] = useState("sum");
  const [customChart, setCustomChart] = useState(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState("");

  const metadata = dashboard?.filter_metadata || {};
  const numericColumns = metadata.numeric_columns || dashboard?.numeric_columns || [];
  const categoricalColumns = metadata.categorical_columns || dashboard?.categorical_columns || [];
  const dateColumns = metadata.date_columns || dashboard?.date_columns || [];
  const filterParams = (value) => JSON.stringify(value || filters);

  const refreshFilteredDashboard = async (nextFilters = filters) => {
    if (!dashboard) return;
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(`${API}/dashboard`, {
        params: { filters: filterParams(nextFilters) }
      });
      setDashboard(response.data);
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to apply filters.");
    } finally {
      setLoading(false);
    }
  };

  const updateFilter = (key, value) => {
    const next = { ...filters, [key]: value };
    setFilters(next);
    refreshFilteredDashboard(next);
    setCustomChart(null);
  };

  const clearFilters = () => {
    const empty = defaultFilters();
    setFilters(empty);
    refreshFilteredDashboard(empty);
    setCustomChart(null);
  };

  async function handleUpload() {
    if (!selectedFile) {
      setError("Please select a CSV or Excel file first.");
      return;
    }
    const formData = new FormData();
    formData.append("file", selectedFile);
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const response = await axios.post(`${API}/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setDashboard(response.data);
      setFilters(defaultFilters());
      const cats = response.data.categorical_columns || [];
      const nums = response.data.numeric_columns || [];
      setXColumn(cats[0] || response.data.date_columns?.[0] || "");
      setYColumn(nums[0] || "");
      setAggregation("sum");
      setCustomChart(null);
      setSuccess("Dataset uploaded successfully!");
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to upload the file. Please try again.");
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
    try {
      const response = await axios.get(`${API}/chart`, {
        params: {
          x_column: xColumn,
          y_column: yColumn,
          chart_type: chartType,
          aggregation: chartType === "scatter" ? "sum" : aggregation,
          filters: filterParams(filters)
        }
      });
      setCustomChart(response.data);
    } catch (err) {
      setChartError(err.response?.data?.detail || "Unable to generate chart.");
    } finally {
      setChartLoading(false);
    }
  }

  function goHome() {
    setDashboard(null);
    setSelectedFile(null);
    setFilters(defaultFilters());
    setCustomChart(null);
    setError("");
    setSuccess("");
    setChartError("");
  }

  async function refreshDashboard() {
    if (!dashboard) return;
    await refreshFilteredDashboard(filters);
    setCustomChart(null);
  }

  const chartData = useMemo(() => {
    if (!customChart?.labels) return [];
    return customChart.labels.map((label, index) => ({
      name: label,
      value: customChart.values[index]
    }));
  }, [customChart]);

  function renderChart() {
    if (!customChart) return null;
    if (customChart.chart_type === "scatter") {
      return (
        <ResponsiveContainer width="100%" height={350}>
          <ScatterChart>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="x" name={customChart.x_column} />
            <YAxis dataKey="y" name={customChart.y_column} />
            <Tooltip />
            <Legend />
            <Scatter name={customChart.y_column} data={customChart.data} fill="#38bdf8" />
          </ScatterChart>
        </ResponsiveContainer>
      );
    }
    if (customChart.chart_type === "pie" || customChart.chart_type === "donut") {
      return (
        <ResponsiveContainer width="100%" height={350}>
          <PieChart>
            <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%"
              outerRadius={125} innerRadius={customChart.chart_type === "donut" ? 65 : 0}
              paddingAngle={3} label>
              {chartData.map((entry, index) => (
                <Cell key={index} fill={chartColors[index % chartColors.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      );
    }
    if (customChart.chart_type === "line") {
      return (
        <ResponsiveContainer width="100%" height={350}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis />
            <Tooltip /><Legend />
            <Line type="monotone" dataKey="value" stroke="#38bdf8" strokeWidth={3} />
          </LineChart>
        </ResponsiveContainer>
      );
    }
    if (customChart.chart_type === "area") {
      return (
        <ResponsiveContainer width="100%" height={350}>
          <AreaChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis />
            <Tooltip /><Legend />
            <Area type="monotone" dataKey="value" stroke="#818cf8" fill="#818cf8" fillOpacity={0.35} />
          </AreaChart>
        </ResponsiveContainer>
      );
    }
    return (
      <ResponsiveContainer width="100%" height={350}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis />
          <Tooltip /><Legend />
          <Bar dataKey="value" fill="#38bdf8" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  const categoryValues = filters.category_column
    ? (metadata.category_values?.[filters.category_column] || [])
    : [];
  const numericRange = filters.numeric_column
    ? metadata.numeric_ranges?.[filters.numeric_column]
    : null;
  const dateRange = filters.date_column
    ? metadata.date_ranges?.[filters.date_column]
    : null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Database size={25} /><span>DataPro</span></div>
        {dashboard && (
          <div className="header-actions">
            <button onClick={goHome} className="secondary-button">Home</button>
            <button onClick={refreshDashboard} className="secondary-button" disabled={loading}>
              <RefreshCw size={16} /> Refresh
            </button>
          </div>
        )}
      </header>

      <main className="main-content">
        {!dashboard ? (
          <section className="upload-section">
            <div className="hero">
              <div className="hero-icon"><BarChart3 size={35} /></div>
              <div className="hero-copy">
                <h1>Dynamic Business Intelligence</h1>
                <p>Upload your dataset and explore meaningful insights with automatic analysis and interactive charts.</p>
              </div>
            </div>
            <div className="panel upload-panel">
              <div className="section-heading">
                <FileSpreadsheet size={28} />
                <div><h2>Upload Your Dataset</h2><p className="muted">Select your file to start exploring your data.</p></div>
              </div>
              <p className="muted supported-formats">Supported formats: CSV, XLSX and Excel</p>
              <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => setSelectedFile(e.target.files?.[0] || null)} className="file-input" />
              {selectedFile && <p className="file-name">Selected: {selectedFile.name}</p>}
              <button className="upload-button" onClick={handleUpload} disabled={loading}>
                <FileSpreadsheet size={18} /> {loading ? "Uploading..." : "Upload Dataset"}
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
                <h1>{getDashboardTitle(dashboard.columns)} Dashboard</h1>
                <p className="muted">Explore your uploaded dataset and generate charts.</p>
              </div>
              <div className="connection-status"><Activity size={16} /> API Connected</div>
            </div>

            {error && <p className="error-message">{error}</p>}

            <div className="panel filters-panel">
              <div className="section-heading">
                <SlidersHorizontal size={23} />
                <div><h2>Dynamic Filters</h2><p className="muted">Choose filters to update dashboard data.</p></div>
              </div>
              <div className="chart-selectors filter-grid">
                <div>
                  <label>Category</label>
                  <select value={filters.category_column} onChange={(e) => updateFilter("category_column", e.target.value)}>
                    <option value="">Select category column</option>
                    {categoricalColumns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label>Category Value</label>
                  <select value={filters.category_value} onChange={(e) => updateFilter("category_value", e.target.value)} disabled={!filters.category_column}>
                    <option value="">All</option>
                    {categoryValues.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label>Date Column</label>
                  <select value={filters.date_column} onChange={(e) => updateFilter("date_column", e.target.value)}>
                    <option value="">Select date column</option>
                    {dateColumns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label>From Date</label>
                  <input type="date" min={dateRange?.min} max={dateRange?.max} value={filters.date_from}
                    onChange={(e) => updateFilter("date_from", e.target.value)} disabled={!filters.date_column} />
                </div>
                <div>
                  <label>To Date</label>
                  <input type="date" min={dateRange?.min} max={dateRange?.max} value={filters.date_to}
                    onChange={(e) => updateFilter("date_to", e.target.value)} disabled={!filters.date_column} />
                </div>
                <div>
                  <label>Numeric Column</label>
                  <select value={filters.numeric_column} onChange={(e) => {
                    const col = e.target.value;
                    const range = metadata.numeric_ranges?.[col];
                    const next = { ...filters, numeric_column: col, numeric_min: range?.min ?? "", numeric_max: range?.max ?? "" };
                    setFilters(next); refreshFilteredDashboard(next); setCustomChart(null);
                  }}>
                    <option value="">Select numeric column</option>
                    {numericColumns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label>Minimum Value</label>
                  <input type="number" value={filters.numeric_min} min={numericRange?.min} max={numericRange?.max}
                    onChange={(e) => updateFilter("numeric_min", e.target.value)} disabled={!filters.numeric_column} />
                </div>
                <div>
                  <label>Maximum Value</label>
                  <input type="number" value={filters.numeric_max} min={numericRange?.min} max={numericRange?.max}
                    onChange={(e) => updateFilter("numeric_max", e.target.value)} disabled={!filters.numeric_column} />
                </div>
                <div>
                  <label>Search All Columns</label>
                  <div className="search-filter">
                    <Search size={17} />
                    <input type="search" placeholder="Search records..." value={filters.search}
                      onChange={(e) => updateFilter("search", e.target.value)} />
                  </div>
                </div>
              </div>
              <button type="button" className="secondary-button clear-filters" onClick={clearFilters}>
                <X size={16} /> Clear Filters
              </button>
            </div>

            <div className="kpi-grid">
              <div className="glass-card"><Database size={23} /><p>Total Records</p><h2>{dashboard.row_count?.toLocaleString()}</h2></div>
              <div className="glass-card"><FileSpreadsheet size={23} /><p>Total Columns</p><h2>{dashboard.column_count}</h2></div>
              <div className="glass-card"><BarChart3 size={23} /><p>Numeric Columns</p><h2>{dashboard.numeric_columns?.length || 0}</h2></div>
              <div className="glass-card"><Activity size={23} /><p>Category Columns</p><h2>{dashboard.categorical_columns?.length || 0}</h2></div>
            </div>

            {dashboard.kpis?.length > 0 && (
              <div className="panel">
                <h2>Dataset Metrics</h2>
                <div className="kpi-grid">
                  {dashboard.kpis.map((item) => (
                    <div className="glass-card" key={item.name}>
                      <p>{item.name}</p><h2>{Number(item.sum).toLocaleString()}</h2>
                      <small>Average: {Number(item.average).toLocaleString()}</small>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="panel chart-builder">
              <div className="section-heading"><BarChart3 size={24} /><h2>Dynamic Chart Builder</h2></div>
              <p className="muted">Select your data and chart type.</p>
              <div className="chart-selectors">
                <div><label>X Axis</label><select value={xColumn} onChange={(e) => { setXColumn(e.target.value); setCustomChart(null); }}>
                  <option value="">Select X Axis</option>
                  {[...categoricalColumns, ...dateColumns, ...(chartType === "scatter" ? numericColumns : [])].map((c) => <option key={c} value={c}>{c}</option>)}
                </select></div>
                <div><label>Y Axis</label><select value={yColumn} onChange={(e) => { setYColumn(e.target.value); setCustomChart(null); }}>
                  <option value="">Select Y Axis</option>{numericColumns.map((c) => <option key={c} value={c}>{c}</option>)}
                </select></div>
                {chartType !== "scatter" && <div><label>Aggregation</label><select value={aggregation} onChange={(e) => setAggregation(e.target.value)}>
                  <option value="sum">Sum</option><option value="average">Average</option><option value="count">Count</option><option value="min">Minimum</option><option value="max">Maximum</option>
                </select></div>}
              </div>
              <div className="chart-type-buttons">
                {chartTypes.map((type) => <button key={type} type="button"
                  className={`chart-type ${chartType === type ? "active" : ""}`}
                  aria-pressed={chartType === type} onClick={() => { setChartType(type); setCustomChart(null); }}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}{chartType === type && <span className="chart-selected-mark"> ✓</span>}
                </button>)}
              </div>
              <button className="upload-button generate-button" onClick={generateChart} disabled={chartLoading || !xColumn || !yColumn}>
                <BarChart3 size={18} /> {chartLoading ? "Generating..." : "Generate Chart"}
              </button>
              {chartError && <p className="error-message">{chartError}</p>}
            </div>

            {customChart && <div className="panel custom-chart"><h2>{customChart.title}</h2>
              <p className="muted">{customChart.aggregation !== "none" && `Aggregation: ${customChart.aggregation}`}</p>{renderChart()}</div>}

            {dashboard.chart?.labels?.length > 0 && <div className="panel">
              <h2>Automatic Dataset Overview</h2><p className="muted">{dashboard.chart.title}</p>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={dashboard.chart.labels.map((label, index) => ({ name: label, value: dashboard.chart.values[index] }))}>
                  <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis /><Tooltip />
                  <Bar dataKey="value" fill="#818cf8" />
                </BarChart>
              </ResponsiveContainer>
            </div>}

            <div className="panel transactions-panel">
              <h2>Dataset Preview</h2><p className="muted">Showing up to 100 filtered records.</p>
              <div className="table-wrapper"><table>
                <thead><tr>{dashboard.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
                <tbody>{dashboard.preview?.map((row, index) => <tr key={index}>
                  {dashboard.columns.map((column) => <td key={column}>{row[column] == null ? "-" : String(row[column])}</td>)}
                </tr>)}</tbody>
              </table></div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
