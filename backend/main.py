
from io import BytesIO
import re

import pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="DataPro Dynamic Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

df = pd.DataFrame()


# --------------------------------------------------
# DATA CLEANING
# --------------------------------------------------

def clean_dataframe(data):
    data.columns = data.columns.astype(str).str.strip()
    data = data.dropna(how="all").dropna(axis=1, how="all")

    if data.empty or len(data.columns) == 0:
        raise ValueError("The uploaded file has no usable data.")

    # Remove duplicate column names safely
    columns = []
    seen = {}

    for col in data.columns:
        if col not in seen:
            seen[col] = 0
            columns.append(col)
        else:
            seen[col] += 1
            columns.append(f"{col}_{seen[col]}")

    data.columns = columns

    return data


def make_json_safe(data):
    return data.astype(object).where(pd.notna(data), None)


# --------------------------------------------------
# IDENTIFY ID COLUMNS
# --------------------------------------------------

def is_identifier_column(column_name):
    name = re.sub(r"[^a-z0-9]", "", str(column_name).lower())

    exact_names = {
        "id",
        "employeeid",
        "customerid",
        "productid",
        "orderid",
        "transactionid",
        "accountid",
        "userid",
        "recordid",
        "invoiceid",
        "studentid",
        "supplierid",
        "vendorid",
        "departmentid",
        "empid",
        "empno",
        "employeenumber",
        "customernumber",
        "accountnumber",
        "transactionnumber",
        "ordernumber",
        "invoicenumber",
        "referenceid",
        "referenceno",
    }

    if name in exact_names:
        return True

    endings = (
        "id",
        "code",
        "number",
        "no",
    )

    return name.endswith(endings)


# --------------------------------------------------
# DETECT COLUMN TYPES
# --------------------------------------------------

def get_column_types():
    numeric_columns = []
    date_columns = []
    categorical_columns = []
    identifier_columns = []

    for col in df.columns:
        if is_identifier_column(col):
            identifier_columns.append(col)
            continue

        series = df[col]

        if pd.api.types.is_numeric_dtype(series):
            numeric_columns.append(col)
            continue

        # Detect date/time columns
        parsed_dates = pd.to_datetime(series, errors="coerce")
        valid_count = parsed_dates.notna().sum()

        date_name = any(
            word in col.lower()
            for word in ["date", "time"]
        )

        if valid_count > 0 and (
            date_name or valid_count / max(len(series), 1) >= 0.8
        ):
            date_columns.append(col)
        else:
            categorical_columns.append(col)

    return (
        numeric_columns,
        date_columns,
        categorical_columns,
        identifier_columns,
    )


# --------------------------------------------------
# DEFAULT AGGREGATION
# --------------------------------------------------

def get_default_aggregation(column_name):
    name = column_name.lower()

    average_keywords = [
        "age",
        "salary",
        "income",
        "score",
        "rating",
        "percentage",
        "percent",
        "rate",
        "price",
        "unit_cost",
        "unit_price",
        "duration",
        "hours",
    ]

    if any(word in name for word in average_keywords):
        return "average"

    return "sum"


# --------------------------------------------------
# DASHBOARD DATA
# --------------------------------------------------

def get_dashboard_data():
    if df.empty:
        return {
            "uploaded": False,
            "message": "Please upload a CSV or Excel file.",
        }

    (
        numeric_columns,
        date_columns,
        categorical_columns,
        identifier_columns,
    ) = get_column_types()

    kpis = []

    for col in numeric_columns[:8]:
        values = pd.to_numeric(df[col], errors="coerce").dropna()

        if not values.empty:
            kpis.append({
                "name": col,
                "sum": round(float(values.sum()), 2),
                "average": round(float(values.mean()), 2),
            })

    chart = {
        "title": "Dataset Summary",
        "labels": [],
        "values": [],
        "value_name": "",
        "aggregation": "sum",
    }

    if numeric_columns and (categorical_columns or date_columns):
        category_col = (
            categorical_columns[0]
            if categorical_columns
            else date_columns[0]
        )

        value_col = numeric_columns[0]
        aggregation = get_default_aggregation(value_col)

        working = pd.DataFrame({
            "category": df[category_col].fillna("Unknown").astype(str),
            "value": pd.to_numeric(df[value_col], errors="coerce"),
        }).dropna(subset=["value"])

        grouped = working.groupby("category")["value"]

        if aggregation == "average":
            result = grouped.mean()
        else:
            result = grouped.sum()

        result = result.sort_values(ascending=False).head(10)

        chart = {
            "title": f"{value_col} by {category_col}",
            "labels": [str(x) for x in result.index],
            "values": [round(float(x), 2) for x in result.values],
            "value_name": value_col,
            "aggregation": aggregation,
        }

    elif numeric_columns:
        value_col = numeric_columns[0]
        values = pd.to_numeric(df[value_col], errors="coerce").dropna()

        chart = {
            "title": f"{value_col} Distribution",
            "labels": [str(i + 1) for i in range(len(values.head(10)))],
            "values": [round(float(x), 2) for x in values.head(10)],
            "value_name": value_col,
            "aggregation": "none",
        }

    preview = make_json_safe(df.head(100)).to_dict(orient="records")

    return {
        "uploaded": True,
        "row_count": int(len(df)),
        "column_count": int(len(df.columns)),
        "columns": df.columns.tolist(),
        "numeric_columns": numeric_columns,
        "date_columns": date_columns,
        "categorical_columns": categorical_columns,
        "identifier_columns": identifier_columns,
        "kpis": kpis,
        "chart": chart,
        "preview": preview,
    }


# --------------------------------------------------
# HOME
# --------------------------------------------------

@app.get("/")
def home():
    return {"message": "DataPro Dashboard API is running"}


# --------------------------------------------------
# UPLOAD CSV / EXCEL
# --------------------------------------------------

@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    global df

    filename = (file.filename or "").lower()
    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty."
        )

    try:
        if filename.endswith(".csv"):
            try:
                new_df = pd.read_csv(BytesIO(content))
            except UnicodeDecodeError:
                new_df = pd.read_csv(BytesIO(content), encoding="latin1")

        elif filename.endswith((".xlsx", ".xls")):
            new_df = pd.read_excel(BytesIO(content))

        else:
            raise HTTPException(
                status_code=400,
                detail="Please upload a CSV or Excel file."
            )

        df = clean_dataframe(new_df)

        return get_dashboard_data()

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail=f"Unable to read this file: {str(error)}"
        )


# --------------------------------------------------
# DASHBOARD
# --------------------------------------------------

@app.get("/dashboard")
def dashboard():
    return get_dashboard_data()


# --------------------------------------------------
# DYNAMIC CHART BUILDER
# --------------------------------------------------

@app.get("/chart")
def create_chart(
    x_column: str,
    y_column: str,
    chart_type: str = "bar",
    aggregation: str = "sum",
):
    if df.empty:
        raise HTTPException(
            status_code=400,
            detail="Please upload a dataset first."
        )

    if x_column not in df.columns or y_column not in df.columns:
        raise HTTPException(
            status_code=400,
            detail="Selected columns were not found."
        )

    if is_identifier_column(y_column):
        raise HTTPException(
            status_code=400,
            detail="ID columns cannot be used as chart values."
        )

    chart_type = chart_type.lower()
    aggregation = aggregation.lower()

    allowed_types = [
        "bar",
        "line",
        "area",
        "pie",
        "donut",
        "scatter",
    ]

    allowed_aggregations = [
        "sum",
        "average",
        "mean",
        "count",
        "min",
        "max",
    ]

    if chart_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Unsupported chart type."
        )

    if aggregation not in allowed_aggregations:
        raise HTTPException(
            status_code=400,
            detail="Unsupported aggregation. Use sum, average, count, min or max."
        )

    if not pd.api.types.is_numeric_dtype(df[y_column]):
        raise HTTPException(
            status_code=400,
            detail="Please select a numeric column for the Y Axis."
        )

    x_values = df[x_column]
    y_values = pd.to_numeric(df[y_column], errors="coerce")

    # Scatter chart: numeric X and Y values
    if chart_type == "scatter":
        if not pd.api.types.is_numeric_dtype(df[x_column]):
            raise HTTPException(
                status_code=400,
                detail="Scatter chart requires numeric columns for both axes."
            )

        valid = pd.DataFrame({
            "x": pd.to_numeric(x_values, errors="coerce"),
            "y": y_values,
        }).dropna()

        data = [
            {
                "x": float(row.x),
                "y": float(row.y),
            }
            for row in valid.head(500).itertuples(index=False)
        ]

        return {
            "title": f"{y_column} vs {x_column}",
            "chart_type": chart_type,
            "data": data,
            "x_column": x_column,
            "y_column": y_column,
            "aggregation": "none",
        }

    # Prepare data for grouped charts
    working = pd.DataFrame({
        "category": x_values.fillna("Unknown").astype(str),
        "value": y_values,
    })

    grouped = working.groupby("category", dropna=False)

    # Apply selected aggregation
    if aggregation == "sum":
        result = grouped["value"].sum(min_count=1)

    elif aggregation in ["average", "mean"]:
        result = grouped["value"].mean()

    elif aggregation == "count":
        result = grouped.size()

    elif aggregation == "min":
        result = grouped["value"].min()

    elif aggregation == "max":
        result = grouped["value"].max()

    result = result.dropna()

    if result.empty:
        raise HTTPException(
            status_code=400,
            detail="No valid chart data is available for these columns."
        )

    result = result.sort_values(ascending=False).head(20)

    return {
        "title": f"{y_column} by {x_column}",
        "chart_type": chart_type,
        "labels": result.index.tolist(),
        "values": [round(float(v), 2) for v in result.values],
        "x_column": x_column,
        "y_column": y_column,
        "aggregation": aggregation,
    }
