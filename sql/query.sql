/*
Correlation tables (MySQL 8+)
-----------------------------
Outputs Pearson correlations between each macro-calorie measure
and three well-being outcomes (Happiness, Healthy life expectancy,
GDP per capita). Runs twice:
  1. Latest year from daily_intake
  2. Mean of simulated_food_intake_2015_2020
*/

/* ---------- 1) Latest daily intake ---------- */
WITH daily_clean AS (
    SELECT
        Entity,
        CAST(`Year` AS UNSIGNED) AS YearNum,
        CAST(`Daily_calorie_animal_protein`  AS DOUBLE) AS animal_cal,
        CAST(`Daily_calorie_vegetal_protein` AS DOUBLE) AS vegetal_cal,
        CAST(`Daily_calorie_fat`             AS DOUBLE) AS fat_cal,
        CAST(`Daily_calorie_carbohydrates`   AS DOUBLE) AS carb_cal,
        ROW_NUMBER() OVER (
            PARTITION BY Entity
            ORDER BY CAST(`Year` AS UNSIGNED) DESC
        ) AS rn
    FROM daily_intake
    WHERE `Year` <> ''
      AND `Daily_calorie_animal_protein`  <> ''
      AND `Daily_calorie_vegetal_protein` <> ''
      AND `Daily_calorie_fat`             <> ''
      AND `Daily_calorie_carbohydrates`   <> ''
),
daily_latest AS (
    SELECT Entity, animal_cal, vegetal_cal, fat_cal, carb_cal
    FROM daily_clean WHERE rn = 1
),
joined AS (
    SELECT
        d.*,
        h.Happiness_Score        AS happ,
        h.Health_Life_Expectancy AS life,
        h.Economy_GDP_per_Capita AS gdp
    FROM daily_latest d
    JOIN happiness h ON d.Entity = h.Country
    WHERE h.Happiness_Score IS NOT NULL
      AND h.Health_Life_Expectancy IS NOT NULL
      AND h.Economy_GDP_per_Capita IS NOT NULL
),
stats AS (
    SELECT
        COUNT(*) AS n,
        SUM(animal_cal) AS sum_animal, SUM(animal_cal * animal_cal) AS sum_animal2,
        SUM(vegetal_cal) AS sum_vegetal, SUM(vegetal_cal * vegetal_cal) AS sum_vegetal2,
        SUM(fat_cal) AS sum_fat, SUM(fat_cal * fat_cal) AS sum_fat2,
        SUM(carb_cal) AS sum_carb, SUM(carb_cal * carb_cal) AS sum_carb2,
        SUM(happ) AS sum_h, SUM(happ * happ) AS sum_h2,
        SUM(life) AS sum_l, SUM(life * life) AS sum_l2,
        SUM(gdp) AS sum_g, SUM(gdp * gdp) AS sum_g2,
        SUM(animal_cal * happ) AS sum_animal_h,
        SUM(animal_cal * life) AS sum_animal_l,
        SUM(animal_cal * gdp)  AS sum_animal_g,
        SUM(vegetal_cal * happ) AS sum_vegetal_h,
        SUM(vegetal_cal * life) AS sum_vegetal_l,
        SUM(vegetal_cal * gdp)  AS sum_vegetal_g,
        SUM(fat_cal * happ) AS sum_fat_h,
        SUM(fat_cal * life) AS sum_fat_l,
        SUM(fat_cal * gdp)  AS sum_fat_g,
        SUM(carb_cal * happ) AS sum_carb_h,
        SUM(carb_cal * life) AS sum_carb_l,
        SUM(carb_cal * gdp)  AS sum_carb_g
    FROM joined
)
SELECT
    'daily_intake_latest' AS dataset,
    nutrient,
    corr_happiness,
    corr_health,
    corr_gdp
FROM (
    SELECT
        'animal_cal' AS nutrient,
        (n * sum_animal_h - sum_animal * sum_h) / SQRT((n * sum_animal2 - sum_animal * sum_animal) * (n * sum_h2 - sum_h * sum_h)) AS corr_happiness,
        (n * sum_animal_l - sum_animal * sum_l) / SQRT((n * sum_animal2 - sum_animal * sum_animal) * (n * sum_l2 - sum_l * sum_l)) AS corr_health,
        (n * sum_animal_g - sum_animal * sum_g) / SQRT((n * sum_animal2 - sum_animal * sum_animal) * (n * sum_g2 - sum_g * sum_g)) AS corr_gdp
    FROM stats
    UNION ALL
    SELECT
        'vegetal_cal',
        (n * sum_vegetal_h - sum_vegetal * sum_h) / SQRT((n * sum_vegetal2 - sum_vegetal * sum_vegetal) * (n * sum_h2 - sum_h * sum_h)),
        (n * sum_vegetal_l - sum_vegetal * sum_l) / SQRT((n * sum_vegetal2 - sum_vegetal * sum_vegetal) * (n * sum_l2 - sum_l * sum_l)),
        (n * sum_vegetal_g - sum_vegetal * sum_g) / SQRT((n * sum_vegetal2 - sum_vegetal * sum_vegetal) * (n * sum_g2 - sum_g * sum_g))
    FROM stats
    UNION ALL
    SELECT
        'fat_cal',
        (n * sum_fat_h - sum_fat * sum_h) / SQRT((n * sum_fat2 - sum_fat * sum_fat) * (n * sum_h2 - sum_h * sum_h)),
        (n * sum_fat_l - sum_fat * sum_l) / SQRT((n * sum_fat2 - sum_fat * sum_fat) * (n * sum_l2 - sum_l * sum_l)),
        (n * sum_fat_g - sum_fat * sum_g) / SQRT((n * sum_fat2 - sum_fat * sum_fat) * (n * sum_g2 - sum_g * sum_g))
    FROM stats
    UNION ALL
    SELECT
        'carb_cal',
        (n * sum_carb_h - sum_carb * sum_h) / SQRT((n * sum_carb2 - sum_carb * sum_carb) * (n * sum_h2 - sum_h * sum_h)),
        (n * sum_carb_l - sum_carb * sum_l) / SQRT((n * sum_carb2 - sum_carb * sum_carb) * (n * sum_l2 - sum_l * sum_l)),
        (n * sum_carb_g - sum_carb * sum_g) / SQRT((n * sum_carb2 - sum_carb * sum_carb) * (n * sum_g2 - sum_g * sum_g))
    FROM stats
) AS daily_corr

;

/* ---------- 2) Simulated means ---------- */
WITH sim_mean AS (
    SELECT
        Entity,
        AVG(CAST(`Daily_calorie_animal_protein`  AS DOUBLE)) AS animal_cal,
        AVG(CAST(`Daily_calorie_vegetal_protein` AS DOUBLE)) AS vegetal_cal,
        AVG(CAST(`Daily_calorie_fat`             AS DOUBLE)) AS fat_cal,
        AVG(CAST(`Daily_calorie_carbohydrates`   AS DOUBLE)) AS carb_cal
    FROM simulated_food_intake_2015_2020
    WHERE `Daily_calorie_animal_protein`  <> ''
      AND `Daily_calorie_vegetal_protein` <> ''
      AND `Daily_calorie_fat`             <> ''
      AND `Daily_calorie_carbohydrates`   <> ''
    GROUP BY Entity
),
sim_join AS (
    SELECT
        s.*,
        h.Happiness_Score        AS happ,
        h.Health_Life_Expectancy AS life,
        h.Economy_GDP_per_Capita AS gdp
    FROM sim_mean s
    JOIN happiness h ON s.Entity = h.Country
    WHERE h.Happiness_Score IS NOT NULL
      AND h.Health_Life_Expectancy IS NOT NULL
      AND h.Economy_GDP_per_Capita IS NOT NULL
),
sim_stats AS (
    SELECT
        COUNT(*) AS n,
        SUM(animal_cal) AS sum_animal, SUM(animal_cal * animal_cal) AS sum_animal2,
        SUM(vegetal_cal) AS sum_vegetal, SUM(vegetal_cal * vegetal_cal) AS sum_vegetal2,
        SUM(fat_cal) AS sum_fat, SUM(fat_cal * fat_cal) AS sum_fat2,
        SUM(carb_cal) AS sum_carb, SUM(carb_cal * carb_cal) AS sum_carb2,
        SUM(happ) AS sum_h, SUM(happ * happ) AS sum_h2,
        SUM(life) AS sum_l, SUM(life * life) AS sum_l2,
        SUM(gdp) AS sum_g, SUM(gdp * gdp) AS sum_g2,
        SUM(animal_cal * happ) AS sum_animal_h,
        SUM(animal_cal * life) AS sum_animal_l,
        SUM(animal_cal * gdp)  AS sum_animal_g,
        SUM(vegetal_cal * happ) AS sum_vegetal_h,
        SUM(vegetal_cal * life) AS sum_vegetal_l,
        SUM(vegetal_cal * gdp)  AS sum_vegetal_g,
        SUM(fat_cal * happ) AS sum_fat_h,
        SUM(fat_cal * life) AS sum_fat_l,
        SUM(fat_cal * gdp)  AS sum_fat_g,
        SUM(carb_cal * happ) AS sum_carb_h,
        SUM(carb_cal * life) AS sum_carb_l,
        SUM(carb_cal * gdp)  AS sum_carb_g
    FROM sim_join
)
SELECT
    'simulated_mean' AS dataset,
    nutrient,
    corr_happiness,
    corr_health,
    corr_gdp
FROM (
    SELECT
        'animal_cal' AS nutrient,
        (n * sum_animal_h - sum_animal * sum_h) / SQRT((n * sum_animal2 - sum_animal * sum_animal) * (n * sum_h2 - sum_h * sum_h)) AS corr_happiness,
        (n * sum_animal_l - sum_animal * sum_l) / SQRT((n * sum_animal2 - sum_animal * sum_animal) * (n * sum_l2 - sum_l * sum_l)) AS corr_health,
        (n * sum_animal_g - sum_animal * sum_g) / SQRT((n * sum_animal2 - sum_animal * sum_animal) * (n * sum_g2 - sum_g * sum_g)) AS corr_gdp
    FROM sim_stats
    UNION ALL
    SELECT
        'vegetal_cal',
        (n * sum_vegetal_h - sum_vegetal * sum_h) / SQRT((n * sum_vegetal2 - sum_vegetal * sum_vegetal) * (n * sum_h2 - sum_h * sum_h)),
        (n * sum_vegetal_l - sum_vegetal * sum_l) / SQRT((n * sum_vegetal2 - sum_vegetal * sum_vegetal) * (n * sum_l2 - sum_l * sum_l)),
        (n * sum_vegetal_g - sum_vegetal * sum_g) / SQRT((n * sum_vegetal2 - sum_vegetal * sum_vegetal) * (n * sum_g2 - sum_g * sum_g))
    FROM sim_stats
    UNION ALL
    SELECT
        'fat_cal',
        (n * sum_fat_h - sum_fat * sum_h) / SQRT((n * sum_fat2 - sum_fat * sum_fat) * (n * sum_h2 - sum_h * sum_h)),
        (n * sum_fat_l - sum_fat * sum_l) / SQRT((n * sum_fat2 - sum_fat * sum_fat) * (n * sum_l2 - sum_l * sum_l)),
        (n * sum_fat_g - sum_fat * sum_g) / SQRT((n * sum_fat2 - sum_fat * sum_fat) * (n * sum_g2 - sum_g * sum_g))
    FROM sim_stats
    UNION ALL
    SELECT
        'carb_cal',
        (n * sum_carb_h - sum_carb * sum_h) / SQRT((n * sum_carb2 - sum_carb * sum_carb) * (n * sum_h2 - sum_h * sum_h)),
        (n * sum_carb_l - sum_carb * sum_l) / SQRT((n * sum_carb2 - sum_carb * sum_carb) * (n * sum_l2 - sum_l * sum_l)),
        (n * sum_carb_g - sum_carb * sum_g) / SQRT((n * sum_carb2 - sum_carb * sum_carb) * (n * sum_g2 - sum_g * sum_g))
    FROM sim_stats
) AS sim_corr;
