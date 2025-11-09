"""
Blue-sky policy analysis utilities.

Loads every dataset in mongodb/ and produces quantitative evidence around the
impact of dietary fat/sugar patterns on happiness, health, and economic
outcomes as well as the prevalence of high-risk menu items.
"""

from __future__ import annotations

from pathlib import Path
from typing import Dict, Iterable

import numpy as np
import pandas as pd

DATA_DIR = Path(__file__).resolve().parent / "mongodb"


def _read_json(name: str, lines: bool = True) -> pd.DataFrame:
    path = DATA_DIR / name
    return pd.read_json(path, lines=lines)


def load_macros() -> pd.DataFrame:
    """Average fat/carbohydrate calories per entity between 2015-2020."""
    df = _read_json("daily_intake.json")
    df["Year"] = pd.to_numeric(df["Year"], errors="coerce")
    df = df[df["Year"].between(2015, 2020)]
    macros = (
        df.groupby("Entity")[["Daily_calorie_fat", "Daily_calorie_carbohydrates"]]
        .mean()
        .rename(
            columns={
                "Daily_calorie_fat": "fat_cal",
                "Daily_calorie_carbohydrates": "carb_cal",
            }
        )
        .dropna()
    )
    return macros


def load_happiness() -> pd.DataFrame:
    """Aggregate happiness, health, and economic indicators."""
    df = _read_json("happiness.json")
    grouped = (
        df.groupby("Country")[
            [
                "Happiness_Score",
                "Health_Life_Expectancy",
                "Economy_GDP_per_Capita",
            ]
        ]
        .mean()
        .rename_axis("Entity")
    )
    return grouped


def combine_macro_sentiment() -> pd.DataFrame:
    macros = load_macros()
    happiness = load_happiness()
    combined = macros.join(happiness, how="inner").dropna()
    return combined


def _fit_linear(features: np.ndarray, target: np.ndarray) -> Dict[str, float]:
    """Return coefficients/intercept/R2 using least squares."""
    ones = np.ones((features.shape[0], 1))
    design = np.hstack([features, ones])
    coef, *_ = np.linalg.lstsq(design, target, rcond=None)
    y_pred = design @ coef
    ss_res = np.sum((target - y_pred) ** 2)
    ss_tot = np.sum((target - target.mean()) ** 2)
    r2 = 1 - ss_res / ss_tot if ss_tot else np.nan
    return {"coef_fat": coef[0], "coef_carb": coef[1], "intercept": coef[2], "r2": r2}


def fit_models(df: pd.DataFrame) -> pd.DataFrame:
    """Fit linear models of outcomes vs fat/carbohydrate calories."""
    features = df[["fat_cal", "carb_cal"]].values
    outcomes = [
        ("Happiness_Score", "Happiness index"),
        ("Health_Life_Expectancy", "Healthy life expectancy"),
        ("Economy_GDP_per_Capita", "GDP per capita"),
    ]
    rows = []
    for col, label in outcomes:
        target = df[col].values
        model = _fit_linear(features, target)
        rows.append(
            {
                "outcome": label,
                "target_column": col,
                "coef_fat": model["coef_fat"],
                "coef_carb": model["coef_carb"],
                "r2": model["r2"],
                "avg_value": target.mean(),
            }
        )
    return pd.DataFrame(rows)


def scenario_impacts(summary: pd.DataFrame, df: pd.DataFrame, reduction: float) -> pd.DataFrame:
    """Estimate mean change in each outcome for a % drop in fat/carb intake."""
    avg_fat = df["fat_cal"].mean()
    avg_carb = df["carb_cal"].mean()
    rows = []
    for _, row in summary.iterrows():
        for nutrient, coef, avg_macro in [
            ("fat_cal", row["coef_fat"], avg_fat),
            ("carb_cal", row["coef_carb"], avg_carb),
        ]:
            delta = coef * (-reduction * avg_macro)
            pct = (delta / row["avg_value"]) * 100 if row["avg_value"] else np.nan
            rows.append(
                {
                    "outcome": row["outcome"],
                    "nutrient": "fat" if nutrient == "fat_cal" else "sugar/carbs",
                    "reduction_pct": reduction * 100,
                    "delta_absolute": delta,
                    "delta_pct": pct,
                }
            )
    impact = pd.DataFrame(rows)
    return impact


def load_fast_food_profiles() -> pd.DataFrame:
    """Combine menu macros for McDonald's, Burger King, Starbucks."""

    def clean_numeric(series: pd.Series) -> pd.Series:
        return (
            pd.to_numeric(
                series.astype(str)
                .str.replace("\u00a0", "", regex=False)
                .str.replace("Â", "", regex=False)
                .str.replace(r"[^\d.\-]", "", regex=True),
                errors="coerce",
            )
        )

    frames: Iterable[pd.DataFrame] = []

    # McDonald's
    mcd = _read_json("mcdonaldata.json")
    for col in ["calories", "totalfat", "sugar"]:
        mcd[col] = clean_numeric(mcd[col])
    frames.append(
        pd.DataFrame(
            {
                "brand": "McDonald's",
                "item": mcd["item"],
                "calories": mcd["calories"],
                "fat_g": mcd["totalfat"],
                "sugar_g": mcd["sugar"],
            }
        )
    )

    # Burger King
    bk = _read_json("burger_king_menu.json")
    for col in ["Calories", "Fat_g", "Sugars_g"]:
        bk[col] = pd.to_numeric(bk[col], errors="coerce")
    frames.append(
        pd.DataFrame(
            {
                "brand": "Burger King",
                "item": bk["Item"],
                "calories": bk["Calories"],
                "fat_g": bk["Fat_g"],
                "sugar_g": bk["Sugars_g"],
            }
        )
    )

    # Starbucks (carbs as sugar proxy)
    sb = _read_json("starbucks.json")
    for col in ["calories", "fat", "carb"]:
        sb[col] = pd.to_numeric(sb[col], errors="coerce")
    frames.append(
        pd.DataFrame(
            {
                "brand": "Starbucks",
                "item": sb["item"],
                "calories": sb["calories"],
                "fat_g": sb["fat"],
                "sugar_g": sb["carb"],  # bakery carb load as sugar proxy
            }
        )
    )

    menu = pd.concat(frames, ignore_index=True).dropna(subset=["calories"])
    menu["high_fat"] = menu["fat_g"] >= 30
    menu["high_sugar"] = menu["sugar_g"] >= 30
    return menu


def fast_food_summary(menu: pd.DataFrame) -> pd.DataFrame:
    summary = (
        menu.groupby("brand")
        .agg(
            total_items=("item", "count"),
            avg_calories=("calories", "mean"),
            pct_high_fat=("high_fat", "mean"),
            pct_high_sugar=("high_sugar", "mean"),
        )
        .assign(
            pct_high_fat=lambda d: d["pct_high_fat"] * 100,
            pct_high_sugar=lambda d: d["pct_high_sugar"] * 100,
        )
        .reset_index()
    )
    return summary


def sugary_item_examples(menu: pd.DataFrame, n: int = 5) -> pd.DataFrame:
    return (
        menu.sort_values("sugar_g", ascending=False)[
            ["brand", "item", "calories", "fat_g", "sugar_g"]
        ]
        .head(n)
    )


def seasonal_spikes(entities: Iterable[str]) -> pd.DataFrame:
    df = _read_json("simulated_food_intake_2015_2020.json")
    df = df[df["Entity"].isin(entities)]
    pivot = (
        df.groupby(["Entity", "Month"])[["Daily_calorie_fat", "Daily_calorie_carbohydrates"]]
        .mean()
        .reset_index()
    )
    peak_rows = []
    for metric, label in [
        ("Daily_calorie_fat", "Peak fat month"),
        ("Daily_calorie_carbohydrates", "Peak carb month"),
    ]:
        idx = pivot.groupby("Entity")[metric].idxmax()
        chunk = pivot.loc[idx, ["Entity", "Month"]].copy()
        chunk["metric"] = label
        peak_rows.append(chunk)
    peaks = (
        pd.concat(peak_rows)
        .assign(
            Month=lambda d: d["Month"].astype(int).map(
                {i: pd.Timestamp(i, 1, 1).strftime("%B") for i in range(1, 13)}
            )
        )
        .pivot(index="Entity", columns="metric", values="Month")
        .reset_index()
    )
    return peaks


def main() -> Dict[str, pd.DataFrame]:
    combined = combine_macro_sentiment()
    summary = fit_models(combined)
    impact5 = scenario_impacts(summary, combined, reduction=0.05)
    impact10 = scenario_impacts(summary, combined, reduction=0.10)

    menu = load_fast_food_profiles()
    menu_summary = fast_food_summary(menu)
    sugary_examples = sugary_item_examples(menu, n=7)

    peak_table = seasonal_spikes(
        ["United States", "India", "Germany", "Brazil", "Japan"]
    )

    outputs = {
        "combined": combined,
        "regression_summary": summary,
        "impact_5pct": impact5,
        "impact_10pct": impact10,
        "fast_food_summary": menu_summary,
        "high_sugar_examples": sugary_examples,
        "seasonal_peaks": peak_table,
    }

    # Display concise console view
    pd.set_option("display.max_columns", 10)
    print("\n=== Joined macro + wellbeing sample ===")
    print(combined.head())
    print("\n=== Regression summary ===")
    print(summary)
    print("\n=== Impact of 5% reduction ===")
    print(impact5)
    print("\n=== Impact of 10% reduction ===")
    print(impact10)
    print("\n=== Fast-food risk summary ===")
    print(menu_summary)
    print("\n=== Highest sugar/fat menu items ===")
    print(sugary_examples)
    print("\n=== Seasonal peaks ===")
    print(peak_table)

    return outputs


if __name__ == "__main__":
    main()
