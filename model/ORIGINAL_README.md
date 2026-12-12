# HRV 6h XGBoost · 固定离线模型

保留同目录的 model_pipeline.py，内含反序列化所需的加速度处理类。仅加载可信来源的 joblib。本包在 macOS、Python 3.14 和已安装 libomp 的环境测试。解压进入目录后执行以下命令，输入路径按实际位置修改，输出文件须尚不存在。

```sh
python3 -m pip install -r requirements.txt
python3 predict.py ruta/a/hrv_dataset.csv predictions.csv
```

可传入完整 HRV 数据表，或只含 features.csv 中 99 列的 UTF-8 CSV。列名须一致，排列可变，允许空值，额外字段自动忽略。输出按输入行顺序排列。输入是过去 6 小时的聚合特征，不能直接使用原始传感器流。HR 区间 30–240，hrQuality 50–100。点数据取 [t−6h,t)，五分钟 HRV 片段须完整落入窗口。按项目 Task 3 的 feature_engineering.py 生成特征。

模型文件保存 Task 5 的全样本重拟合管道，含加速度截断、缺失值插补、缺失指示和 XGBoost。来自 78 人的 4,024 条评分。输出为当前自报疲劳量表的连续估计值（量表 1–10，原始回归输出未强制裁剪）。无天气、行为增强或个人评分校准。不要套用 Extended 模型的校准参数。按人分组五折 MAE 1.6435，R² 0.0638，不能用于可靠高疲劳预警。对训练数据执行预测只验证运行流程，不能估计泛化性能。
