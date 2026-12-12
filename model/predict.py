"""Frozen offline inference. Pass a CSV with the named 6h features."""
import argparse
import csv
from pathlib import Path
import joblib
import numpy as np

def predict(source, destination):
    bundle = joblib.load(Path(__file__).with_name('hrv_6h_xgb.joblib'))
    cols = bundle['columns']
    with source.open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f)
        missing = set(cols) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f'Missing columns: {sorted(missing)}')
        if len(set(reader.fieldnames)) != len(reader.fieldnames):
            raise ValueError('Duplicate column names')
        x = np.array([[float(r[c]) if r[c].strip() else np.nan for c in cols] for r in reader])
    if not x.size or np.isinf(x).any() or np.isnan(x).all(axis=1).any():
        raise ValueError('Empty input, infinity or entirely missing row')
    pred = bundle['pipeline'].predict(x)
    with destination.open('x', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['input_row','base_fatigue_prediction'])
        writer.writerows(enumerate(map(float,pred),1))

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('input',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    predict(args.input,args.output)
