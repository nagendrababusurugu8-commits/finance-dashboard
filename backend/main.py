
from io import BytesIO
import json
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
