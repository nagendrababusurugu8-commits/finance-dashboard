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
  const [filters, setFilters] = useState({});

  const filterOptions = dashboard?.filter_options || [];
  const filterColumns = Object.keys(filterOptions);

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
      setFilters({});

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
