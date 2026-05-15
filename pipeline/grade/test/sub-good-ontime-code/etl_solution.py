import pandas as pd

def etl_pipeline(filepath):
    df = pd.read_csv(filepath)
    df = df.dropna(subset=["value"])
    df["value"] = df["value"].astype(float)
    return df.describe()
