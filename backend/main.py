from io import BytesIO
import json
import re

import numpy as np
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


def clean_dataframe(data: pd.DataFrame) -> pd.DataFrame:
    data.columns = data.columns.astype(str).str.strip()
    data = data.dropna(how="all").dropna(axis=1, how="all")
    if data.empty or len(data.columns) == 0:
        raise ValueError("The uploaded file has no usable data.")

    columns, seen = [], {}
    for col in data.columns:
        if col not in seen:
            seen[col] = 0
            columns.append(col)
        else:
            seen[col] += 1
            columns.append(f"{col}_{seen[col]}")
    data.columns = columns
    return data


def is_identifier_column(column_name):
    name = re.sub(r"[^a-z0-9]", "", str(column_name).lower())
    exact = {
        "id", "employeeid", "customerid", "productid", "orderid",
        "transactionid", "accountid", "userid", "recordid", "invoiceid",
        "studentid", "supplierid", "vendorid", "departmentid", "empid",
        "empno", "employeenumber", "customernumber", "accountnumber",
        "transactionnumber", "ordernumber", "invoicenumber", "referenceid",
        "referenceno"
    }
    if name in exact:
        return True
    return name.endswith(("id", "code", "number", "no"))


def json_safe(value):
    if value is None:
        return None
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    if isinstance(value, (pd.Timestamp,)):
        return value.isoformat()
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return None if not np.isfinite(value) else float(value)
    if isinstance(value, (np.bool_,)):
        return bool(value)
    return value


def detect_columns(data):
    numeric = [
        c for c in data.select_dtypes(include="number").columns
        if not is_identifier_column(c)
    ]
    dates = []
    for c in data.columns:
        if c in numeric:
            continue
        name = str(c).lower()
        if any(word in name for word in ("date", "time", "month", "year")):
            parsed = pd.to_datetime(data[c], errors="coerce")
            if parsed.notna().sum() > 0:
                dates.append(c)
    categorical = [
        c for c in data.columns
        if c not in numeric and c not in dates and not is_identifier_column(c)
    ]
    return numeric, categorical, dates


def get_filter_metadata(data):
    numeric, categorical, dates = detect_columns(data)
    categories = {}
    for col in categorical:
        vals = data[col].dropna().astype(str).unique().tolist()
        categories[col] = sorted(vals[:250], key=str.lower)

    numeric_ranges = {}
    for col in numeric:
        series = pd.to_numeric(data[col], errors="coerce").dropna()
        if not series.empty:
            numeric_ranges[col] = {
                "min": float(series.min()),
                "max": float(series.max())
            }

    date_ranges = {}
    for col in dates:
        series = pd.to_datetime(data[col], errors="coerce").dropna()
        if not series.empty:
            date_ranges[col] = {
                "min": series.min().date().isoformat(),
                "max": series.max().date().isoformat()
            }

    return {
        "categorical_columns": categorical,
        "date_columns": dates,
        "numeric_columns": numeric,
        "category_values": categories,
        "numeric_ranges": numeric_ranges,
        "date_ranges": date_ranges
    }


def apply_filters(data, filters):
    result = data.copy()
    if not isinstance(filters, dict):
        return result

    category_column = filters.get("category_column")
    category_value = filters.get("category_value")
    if category_column in result.columns and category_value not in (None, "", "All"):
        result = result[result[category_column].astype(str) == str(category_value)]

    date_column = filters.get("date_column")
    if date_column in result.columns:
        dates = pd.to_datetime(result[date_column], errors="coerce")
        start = filters.get("date_from")
        end = filters.get("date_to")
        if start:
            result = result[dates >= pd.to_datetime(start)]
            dates = pd.to_datetime(result[date_column], errors="coerce")
        if end:
            result = result[dates <= (pd.to_datetime(end) + pd.Timedelta(days=1) - pd.Timedelta(microseconds=1))]

    numeric_column = filters.get("numeric_column")
    if numeric_column in result.columns:
        values = pd.to_numeric(result[numeric_column], errors="coerce")
        minimum = filters.get("numeric_min")
        maximum = filters.get("numeric_max")
        if minimum not in (None, ""):
            result = result[values >= float(minimum)]
            values = pd.to_numeric(result[numeric_column], errors="coerce")
        if maximum not in (None, ""):
            result = result[values <= float(maximum)]

    search = str(filters.get("search", "")).strip().lower()
    if search:
        mask = result.astype(str).apply(
            lambda col: col.str.lower().str.contains(re.escape(search), na=False)
        ).any(axis=1)
        result = result[mask]

    return result


def make_dashboard(data):
    numeric, categorical, dates = detect_columns(data)
    kpis = []
    for col in numeric[:8]:
        series = pd.to_numeric(data[col], errors="coerce").dropna()
        if not series.empty:
            kpis.append({
                "name": str(col),
                "sum": json_safe(series.sum()),
                "average": json_safe(series.mean())
            })

    chart = {"title": "No suitable category and metric columns found", "labels": [], "values": []}
    if categorical and numeric:
        x, y = categorical[0], numeric[0]
        grouped = data.groupby(x, dropna=False)[y].sum().sort_values(ascending=False).head(12)
        chart = {
            "title": f"{y} by {x}",
            "labels": [str(v) for v in grouped.index],
            "values": [json_safe(v) for v in grouped.values]
        }

    preview = data.head(100).astype(object).where(pd.notna(data.head(100)), None)
    preview_rows = [
        {str(k): json_safe(v) for k, v in row.items()}
        for row in preview.to_dict(orient="records")
    ]

    metadata = get_filter_metadata(data)
    return {
        "row_count": int(len(data)),
        "column_count": int(len(data.columns)),
        "columns": [str(c) for c in data.columns],
        "numeric_columns": numeric,
        "categorical_columns": categorical,
        "date_columns": dates,
        "kpis": kpis,
        "chart": chart,
        "preview": preview_rows,
        "filter_metadata": metadata
    }


def parse_filters(filters):
    if not filters:
        return {}
    try:
        value = json.loads(filters)
        return value if isinstance(value, dict) else {}
    except (json.JSONDecodeError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid filter settings.")


@app.get("/")
def root():
    return {"message": "DataPro Dashboard API is running"}


@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    global df
    filename = (file.filename or "").lower()
    content = await file.read()
    try:
        if filename.endswith(".csv"):
            try:
                data = pd.read_csv(BytesIO(content), encoding="utf-8-sig")
            except UnicodeDecodeError:
                data = pd.read_csv(BytesIO(content), encoding="latin-1")
        elif filename.endswith((".xlsx", ".xls")):
            data = pd.read_excel(BytesIO(content))
        else:
            raise HTTPException(status_code=400, detail="Please upload a CSV or Excel file.")
        df = clean_dataframe(data)
        return make_dashboard(df)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to read this file: {str(exc)}")


@app.get("/dashboard")
def dashboard(filters: str = ""):
    if df.empty:
        raise HTTPException(status_code=400, detail="Please upload a dataset first.")
    selected = apply_filters(df, parse_filters(filters))
    result = make_dashboard(selected)
    # Keep filter choices/ranges based on the original uploaded dataset.
    result["filter_metadata"] = get_filter_metadata(df)
    return result


@app.get("/filter-options")
def filter_options():
    if df.empty:
        raise HTTPException(status_code=400, detail="Please upload a dataset first.")
    return get_filter_metadata(df)


@app.get("/chart")
def chart(
    x_column: str,
    y_column: str,
    chart_type: str = "bar",
    aggregation: str = "sum",
    filters: str = ""
):
    if df.empty:
        raise HTTPException(status_code=400, detail="Please upload a dataset first.")

    selected = apply_filters(df, parse_filters(filters))
    if x_column not in selected.columns or y_column not in selected.columns:
        raise HTTPException(status_code=400, detail="Selected columns are not available.")
    if chart_type not in {"bar", "pie", "donut", "line", "area", "scatter"}:
        raise HTTPException(status_code=400, detail="Unsupported chart type.")

    numeric = pd.to_numeric(selected[y_column], errors="coerce")
    if chart_type == "scatter":
        x_values = pd.to_numeric(selected[x_column], errors="coerce")
        points = pd.DataFrame({"x": x_values, "y": numeric}).dropna().head(2000)
        return {
            "title": f"{y_column} vs {x_column}",
            "chart_type": "scatter",
            "x_column": x_column,
            "y_column": y_column,
            "aggregation": "none",
            "data": [
                {"x": json_safe(x), "y": json_safe(y)}
                for x, y in points.itertuples(index=False, name=None)
            ]
        }

    work = selected[[x_column]].copy()
    work["_value"] = numeric
    work = work.dropna(subset=["_value"])
    if aggregation == "count":
        grouped = work.groupby(x_column, dropna=False)["_value"].count()
    elif aggregation == "average":
        grouped = work.groupby(x_column, dropna=False)["_value"].mean()
    elif aggregation == "min":
        grouped = work.groupby(x_column, dropna=False)["_value"].min()
    elif aggregation == "max":
        grouped = work.groupby(x_column, dropna=False)["_value"].max()
    else:
        aggregation = "sum"
        grouped = work.groupby(x_column, dropna=False)["_value"].sum()

    grouped = grouped.sort_values(ascending=False).head(30)
    return {
        "title": f"{y_column} by {x_column}",
        "chart_type": chart_type,
        "x_column": x_column,
        "y_column": y_column,
        "aggregation": aggregation,
        "labels": [str(v) for v in grouped.index],
        "values": [json_safe(v) for v in grouped.values],
        "data": []
    }
