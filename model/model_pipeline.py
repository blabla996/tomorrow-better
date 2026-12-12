"""Fixed training recipes. Keep fitted transforms importable for joblib."""
import numpy as np
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge
from sklearn.ensemble import RandomForestRegressor
from sklearn.dummy import DummyRegressor
from xgboost import XGBRegressor

SEED=20261212
METHODS=('mean','median','ridge','forest','xgb')


class AccelerationClip(TransformerMixin,BaseEstimator):
    """Learn limits only on the training rows, only for accelerometer values."""
    def __init__(self,indices):
        self.indices=indices

    def fit(self,X,y=None):
        self.bounds_=np.nanquantile(X[:,self.indices],[.01,.99],axis=0)
        return self

    def transform(self,X):
        x=X.copy()
        x[:,self.indices]=np.clip(x[:,self.indices],*self.bounds_)
        return x


def pipeline(method,columns):
    clip=AccelerationClip(tuple(i for i,c in enumerate(columns)
                                if c.startswith('acc_') and '_n_' not in c))
    steps=[('clip',clip),('fill',SimpleImputer(strategy='median',keep_empty_features=True,add_indicator=True))]
    if method in ('mean','median'):
        model=DummyRegressor(strategy=method)
    elif method=='ridge':
        steps.append(('standardize',StandardScaler()))
        model=Ridge(alpha=100)
    elif method=='forest':
        model=RandomForestRegressor(n_estimators=120,max_features=.4,min_samples_leaf=10,
                                    max_depth=10,n_jobs=5,random_state=SEED)
    elif method=='xgb':
        model=XGBRegressor(n_estimators=120,max_depth=3,learning_rate=.04,min_child_weight=10,
                           subsample=.85,colsample_bytree=.8,reg_lambda=5,n_jobs=4,
                           tree_method='hist',random_state=SEED,objective='reg:squarederror')
    else:
        raise ValueError(method)
    return Pipeline(steps+[('model',model)])
