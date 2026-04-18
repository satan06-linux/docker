"""
CVD Ensemble Predictor
======================
Loads all 5 trained models from ml/model/ and runs the full
inference pipeline.

Pipeline:
  vitals -> scaler -> PCA(12) ->
    XGBoost        (p_xgb)
    CNN+TCN hybrid (p_hyb)
    DBN            (p_dbn)
    -> Highway Network blending (p_blend)  [70%]
  HR sequence -> BiLSTM trend              [30%]
  -> Rule engine overrides (SpO2, HR, age)
  -> severity: HIGH / MODERATE / LOW
"""

import warnings
import numpy as np
from pathlib import Path

warnings.filterwarnings("ignore")

MODEL_DIR = Path(__file__).resolve().parent / "model"

_loaded  = False
_scaler  = None
_pca     = None
_xgb     = None
_hybrid  = None
_dbn     = None
_highway = None
_bilstm  = None
_device  = None

SEQ_LEN = 20
BLEND_W = 0.70
LSTM_W  = 0.30

FEATURE_NAMES = [
    "age", "sex", "cp", "trestbps", "chol",
    "fbs", "restecg", "thalach", "exang",
    "oldpeak", "slope", "ca", "thal"
]


def _load_all():
    global _loaded, _scaler, _pca, _xgb, _hybrid, _dbn, _highway, _bilstm, _device

    if _loaded:
        return True

    try:
        import torch
        import torch.nn as nn
        import joblib

        _device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

        # ── Preprocessing ──────────────────────────────────────────
        _scaler = joblib.load(MODEL_DIR / "scaler.pkl")
        _pca    = joblib.load(MODEL_DIR / "pca.pkl")
        N_PCA   = _pca.n_components_   # 12

        # ── XGBoost ────────────────────────────────────────────────
        _xgb = joblib.load(MODEL_DIR / "xgboost_vitals.pkl")

        # ── CNN+TCN Hybrid ─────────────────────────────────────────
        # Exact architecture from state dict:
        # cnn: ModuleList of 2 CNNBlocks (1->32, 32->64)
        # tcn: ModuleList of 3 TCNBlocks (1->32 dil1, 32->64 dil2, 64->64 dil4)
        # classifier: Linear(128,64) ReLU Dropout Linear(64,1) Sigmoid
        class CNNBlock(nn.Module):
            def __init__(self, in_ch, out_ch, kernel=3):
                super().__init__()
                self.net = nn.Sequential(
                    nn.Conv1d(in_ch, out_ch, kernel, padding=kernel // 2),
                    nn.ReLU(),
                    nn.BatchNorm1d(out_ch),
                    nn.Dropout(0.2),
                )
            def forward(self, x): return self.net(x)

        class TCNBlock(nn.Module):
            def __init__(self, n_in, n_out, ks=3, dilation=1):
                super().__init__()
                pad = (ks - 1) * dilation
                self.conv1     = nn.Conv1d(n_in,  n_out, ks, padding=pad, dilation=dilation)
                self.conv2     = nn.Conv1d(n_out, n_out, ks, padding=pad, dilation=dilation)
                self.bn1       = nn.BatchNorm1d(n_out)
                self.bn2       = nn.BatchNorm1d(n_out)
                self.relu      = nn.ReLU()
                self.drop      = nn.Dropout(0.2)
                self.downsample = nn.Conv1d(n_in, n_out, 1) if n_in != n_out else None
            def forward(self, x):
                r = x
                x = self.drop(self.relu(self.bn1(self.conv1(x))))
                x = self.drop(self.relu(self.bn2(self.conv2(x))))
                if self.downsample: r = self.downsample(r)
                # Trim to match residual length
                min_len = min(x.shape[-1], r.shape[-1])
                return self.relu(x[..., :min_len] + r[..., :min_len])

        class HybridCNNTCN(nn.Module):
            def __init__(self):
                super().__init__()
                self.cnn = nn.ModuleList([CNNBlock(1, 32), CNNBlock(32, 64)])
                self.tcn = nn.ModuleList([
                    TCNBlock(1,  32, dilation=1),
                    TCNBlock(32, 64, dilation=2),
                    TCNBlock(64, 64, dilation=4),
                ])
                self.classifier = nn.Sequential(
                    nn.Linear(128, 64), nn.ReLU(), nn.Dropout(0.3),
                    nn.Linear(64, 1),  nn.Sigmoid(),
                )
            def forward(self, x):
                # x: (batch, 1, features)
                c = x
                for block in self.cnn:
                    c = block(c)
                t = x
                for block in self.tcn:
                    t = block(t)
                # Global avg pool both branches -> concat
                c = c.mean(dim=-1)   # (batch, 64)
                t = t.mean(dim=-1)   # (batch, 64)
                out = torch.cat([c, t], dim=1)  # (batch, 128)
                return self.classifier(out).squeeze(-1)

        _hybrid = HybridCNNTCN().to(_device)
        _hybrid.load_state_dict(
            torch.load(MODEL_DIR / "hybrid_cnn_tcn.pt",
                       map_location=_device, weights_only=False)
        )
        _hybrid.eval()

        # ── DBN ────────────────────────────────────────────────────
        # rbms: 3 RBMs (12->128, 128->64, 64->32)
        # classifier: Linear(12,128) ReLU Drop Linear(128,64) ReLU Drop
        #             Linear(64,32) ReLU Drop Linear(32,1) Sigmoid
        class RBM(nn.Module):
            def __init__(self, n_vis, n_hid):
                super().__init__()
                self.W      = nn.Parameter(torch.randn(n_hid, n_vis) * 0.01)
                self.h_bias = nn.Parameter(torch.zeros(n_hid))
                self.v_bias = nn.Parameter(torch.zeros(n_vis))
            def forward(self, v):
                return torch.sigmoid(v @ self.W.t() + self.h_bias)

        class DBN(nn.Module):
            def __init__(self, n_features=12, hidden=(128, 64, 32)):
                super().__init__()
                self.rbms = nn.ModuleList()
                in_s = n_features
                for h in hidden:
                    self.rbms.append(RBM(in_s, h))
                    in_s = h
                layers, in_s = [], n_features
                for h in hidden:
                    layers += [nn.Linear(in_s, h), nn.ReLU(), nn.Dropout(0.3)]
                    in_s = h
                layers += [nn.Linear(in_s, 1), nn.Sigmoid()]
                self.classifier = nn.Sequential(*layers)
            def forward(self, x):
                if x.dim() == 3: x = x.squeeze(1)
                return self.classifier(x).squeeze(-1)

        _dbn = DBN(N_PCA).to(_device)
        _dbn.load_state_dict(
            torch.load(MODEL_DIR / "dbn_model.pt",
                       map_location=_device, weights_only=False)
        )
        _dbn.eval()

        # ── Highway Network ────────────────────────────────────────
        # input_proj: Linear(3,32)
        # highway: 3 × HighwayLayer(32)
        # out: Linear(32,16) ReLU Linear(16,1) Sigmoid
        class HighwayLayer(nn.Module):
            def __init__(self, size):
                super().__init__()
                self.H = nn.Linear(size, size)
                self.T = nn.Linear(size, size)
                nn.init.constant_(self.T.bias, -1)
            def forward(self, x):
                return torch.relu(self.H(x)) * torch.sigmoid(self.T(x)) \
                       + x * (1 - torch.sigmoid(self.T(x)))

        class HighwayNetwork(nn.Module):
            def __init__(self, n_inputs=3, n_layers=3, hidden=32):
                super().__init__()
                self.input_proj = nn.Linear(n_inputs, hidden)
                self.highway    = nn.Sequential(
                    *[HighwayLayer(hidden) for _ in range(n_layers)]
                )
                self.out = nn.Sequential(
                    nn.Linear(hidden, 16), nn.ReLU(),
                    nn.Dropout(0.2),
                    nn.Linear(16, 1),      nn.Sigmoid(),
                )
            def forward(self, x):
                x = torch.relu(self.input_proj(x))
                x = self.highway(x)
                return self.out(x).squeeze(-1)

        _highway = HighwayNetwork().to(_device)
        _highway.load_state_dict(
            torch.load(MODEL_DIR / "highway_network.pt",
                       map_location=_device, weights_only=False)
        )
        _highway.eval()

        # ── BiLSTM HR Trend ────────────────────────────────────────
        # lstm: BiLSTM(1, 64, 2 layers) -> hidden 128
        # attn: Linear(128, 1)
        # classifier: Linear(128,32) ReLU Linear(32,1) Sigmoid
        class HRTrendLSTM(nn.Module):
            def __init__(self, input_size=1, hidden=64, n_layers=2):
                super().__init__()
                self.lstm = nn.LSTM(input_size, hidden, n_layers,
                                    batch_first=True, bidirectional=True,
                                    dropout=0.3)
                self.attn = nn.Linear(hidden * 2, 1)
                self.classifier = nn.Sequential(
                    nn.Linear(hidden * 2, 32), nn.ReLU(),
                    nn.Dropout(0.3),
                    nn.Linear(32, 1), nn.Sigmoid(),
                )
            def forward(self, x):
                out, _ = self.lstm(x)              # (batch, seq, 128)
                w = torch.softmax(self.attn(out), dim=1)
                ctx = (w * out).sum(dim=1)         # (batch, 128)
                return self.classifier(ctx).squeeze(-1)

        _bilstm = HRTrendLSTM().to(_device)
        _bilstm.load_state_dict(
            torch.load(MODEL_DIR / "bilstm_hr_trend.pt",
                       map_location=_device, weights_only=False)
        )
        _bilstm.eval()

        _loaded = True
        print(f"[MLPredictor] All 5 models loaded on {_device}")
        return True

    except Exception as e:
        print(f"[MLPredictor] Load failed: {e}")
        return False


# ── Rule engine ───────────────────────────────────────────────────────────────
def _rule_engine(prob, spo2=None, hr=None, age=None):
    score, reason = float(prob), None
    if spo2 is not None and spo2 < 90:
        score  = 1.0
        reason = f"CRITICAL: SpO2 {spo2}% — immediate emergency"
    elif spo2 is not None and spo2 < 95:
        score  = max(score, 0.75)
        reason = f"WARNING: SpO2 {spo2}% below 95%"
    if hr is not None and (hr > 150 or hr < 40):
        score  = max(score, 0.85)
        reason = f"CRITICAL: HR {hr} bpm outside safe range"
    elif hr is not None and (hr > 120 or hr < 50):
        score  = max(score, 0.65)
    if age is not None and age > 75:
        score  = min(score + 0.15, 1.0)
    return score, reason


def _severity_label(score):
    if score >= 0.85:   return "HIGH",     "CRITICAL — Call 108 immediately"
    elif score >= 0.65: return "HIGH",     "HIGH — Visit ER within 2 hours"
    elif score >= 0.40: return "MODERATE", "MODERATE — Doctor within 48 hours"
    else:               return "LOW",      "LOW — Monitor vitals"


def _build_vitals_vector(vitals, age):
    hr       = float(vitals.get("heart_rate", 75))
    est_bp   = 110 + (hr - 70) * 0.5
    est_chol = 180 + (age - 40) * 1.2
    return np.array([
        float(age), 0.0, 3.0, est_bp, est_chol,
        0.0, 0.0, hr, 0.0, 0.0, 1.0, 0.0, 2.0,
    ], dtype=np.float32).reshape(1, -1)


def _synthesize_hr_sequence(hr, age):
    np.random.seed(42)
    noise = np.random.randn(SEQ_LEN) * 3.0
    trend = np.linspace(0, 2.0 if hr > 90 else -1.0, SEQ_LEN)
    seq   = hr + trend + noise
    return ((seq - 80.0) / 15.0).astype(np.float32)


# ── Main predict ──────────────────────────────────────────────────────────────
def predict(symptoms, vitals, age):
    if not _load_all():
        return None

    import torch

    spo2 = vitals.get("spo2")
    hr   = float(vitals.get("heart_rate", 75))

    # Preprocess
    raw_vec    = _build_vitals_vector(vitals, age)
    scaled_vec = _scaler.transform(raw_vec)
    pca_vec    = _pca.transform(scaled_vec)          # (1, 12)

    # XGBoost
    p_xgb = float(_xgb.predict_proba(pca_vec)[0, 1])

    # Hybrid CNN+TCN — input shape (1, 1, 12)
    with torch.no_grad():
        t     = torch.FloatTensor(pca_vec).unsqueeze(0).to(_device)
        p_hyb = float(_hybrid(t).cpu().item())

    # DBN — input shape (1, 12)
    with torch.no_grad():
        t     = torch.FloatTensor(pca_vec).to(_device)
        p_dbn = float(_dbn(t).cpu().item())

    # Highway blending
    with torch.no_grad():
        meta    = torch.FloatTensor([[p_hyb, p_dbn, p_xgb]]).to(_device)
        p_blend = float(_highway(meta).cpu().item())

    # BiLSTM HR trend — input shape (1, 20, 1)
    hr_seq = _synthesize_hr_sequence(hr, age)
    with torch.no_grad():
        t      = torch.FloatTensor(hr_seq).unsqueeze(0).unsqueeze(-1).to(_device)
        p_lstm = float(_bilstm(t).cpu().item())

    # Weighted ensemble
    final_prob = BLEND_W * p_blend + LSTM_W * p_lstm

    # Rule overrides
    final_prob, rule_reason = _rule_engine(final_prob, spo2=spo2, hr=hr, age=age)

    severity, action = _severity_label(final_prob)
    score      = int(round(final_prob * 100))
    confidence = round(final_prob, 2)

    reason = (
        f"CVD ensemble: XGB={p_xgb:.2f} CNN+TCN={p_hyb:.2f} "
        f"DBN={p_dbn:.2f} blend={p_blend:.2f} BiLSTM={p_lstm:.2f} -> {final_prob:.2f}"
    )
    if rule_reason:
        reason += f" | {rule_reason}"

    return {
        "severity":   severity,
        "score":      score,
        "confidence": confidence,
        "reason":     reason,
        "action":     action,
        "model":      "cvd_ensemble",
        "scores": {
            "xgboost": round(p_xgb,   3),
            "cnn_tcn": round(p_hyb,   3),
            "dbn":     round(p_dbn,   3),
            "blend":   round(p_blend, 3),
            "bilstm":  round(p_lstm,  3),
            "final":   round(final_prob, 3),
        },
    }


def is_model_available():
    required = ["scaler.pkl", "pca.pkl", "xgboost_vitals.pkl",
                "hybrid_cnn_tcn.pt", "dbn_model.pt",
                "highway_network.pt", "bilstm_hr_trend.pt"]
    return all((MODEL_DIR / f).exists() for f in required)


def get_model_info():
    if not is_model_available():
        return {"available": False, "message": "Model files missing from ml/model/"}
    if not _load_all():
        return {"available": False, "message": "Model load failed — check logs"}
    return {
        "available": True,
        "models":    ["XGBoost", "CNN+TCN", "DBN", "HighwayNetwork", "BiLSTM"],
        "device":    str(_device),
        "pipeline":  "scaler -> PCA(12) -> ensemble(70%) + BiLSTM(30%) -> rule_engine",
    }
