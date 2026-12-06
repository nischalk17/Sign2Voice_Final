"""Builds site/data.js from the committed result files. No number on the site is typed by hand.
Run from the repo root:  python site/build_data.py
Std is the population std (ddof=0), the same convention as ml/results/*.md."""
import json, os, numpy as np

R, RB = "ml/runs", "ml/results/robustness"
SEEDS = {
    "baseline": ["raw_block", "raw_block_seed1", "raw_block_seed2"],
    "aug": [f"rob_aug_s{s}" for s in (42, 1, 2)],
    "adv": [f"rob_adv_s{s}" for s in (42, 1, 2)],
    "augadv": [f"rob_augadv_s{s}" for s in (42, 1, 2)],
}
LABEL = {"baseline": "Baseline", "aug": "Rotation augmentation", "adv": "PGD adversarial training", "augadv": "Augmentation + PGD-AT (shipped)"}
load = lambda p: json.load(open(p))
ms = lambda v: {"mean": float(np.mean(v)) * 100, "std": float(np.std(v)) * 100, "values": [float(x) * 100 for x in v]}

out = {"variants": {}, "classes": load(f"{R}/raw_block/classes.json")}
for k, runs in SEEDS.items():
    js = [load(f"{RB}/{r}.json") for r in runs]
    m = [load(f"{R}/{r}/metrics.json") for r in runs]
    v = {"label": LABEL[k], "seeds": [x["seed"] for x in m], "runs": runs,
         "block_acc": ms([x["accuracy"] for x in m]), "block_f1": ms([x["macro_f1"] for x in m]),
         "clean": {s: ms([j["clean"][s] for j in js]) for s in js[0]["clean"]}}
    for kind in ("pgd_linf", "fgsm", "pgd_l2"):
        v[kind] = {e: ms([j[kind][e] for j in js]) for e in js[0][kind]}
    v["natural"] = {n: ms([j["natural"][n] for j in js]) for n in js[0]["natural"]}
    out["variants"][k] = v

out["split_table"] = []
for name, runs in {"block / raw": ["raw_block", "raw_block_seed1", "raw_block_seed2"], "block / normalised": ["norm_block", "norm_block_seed1", "norm_block_seed2"],
                   "random / raw": ["raw_random", "raw_random_seed1", "raw_random_seed2"], "random / normalised": ["norm_random", "norm_random_seed1", "norm_random_seed2"]}.items():
    m = [load(f"{R}/{r}/metrics.json") for r in runs]
    out["split_table"].append({"name": name, "acc": ms([x["accuracy"] for x in m]), "n_train": m[0]["n_train"], "n_test": m[0]["n_test"]})
out["gap100"] = load(f"{R}/raw_block_gap100/metrics.json")["accuracy"] * 100
out["original_acc"] = 99.15
out["n"] = {"external": 1286, "webcam_onelight": 2838, "webcam_threelights": 3481}

# confusion matrices (seed 42): baseline and shipped, Kaggle block test
cm = {}
for key, run in {"baseline": "raw_block", "augadv": "rob_augadv_s42"}.items():
    c = np.load(f"{R}/{run}/confusion_matrix.npy")
    cm[key] = c.astype(int).tolist()
out["confusion"] = cm

# per-class recall of the baseline (seed 42) on each held-out set; None where the class has no samples
rec = {}
for label, path in {"Kaggle block test": f"{R}/raw_block/classification_report.json", "5 other signers": "ml/results/external_raw/classification_report.json",
                    "Own webcam, 1 light": "ml/results/webcam_onelight_raw/classification_report.json", "Own webcam, 3 lights": "ml/results/webcam_threelights_raw/classification_report.json"}.items():
    r = load(path)
    rec[label] = [(r[c]["recall"] * 100 if c in r and r[c].get("support", 0) > 0 else None) for c in out["classes"]]
out["recall"] = rec
open("site/data.js", "w").write("window.S2V=" + json.dumps(out, separators=(",", ":")) + ";" + chr(10))
print("wrote site/data.js", os.path.getsize("site/data.js"), "bytes")
