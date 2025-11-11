//https://chatgpt.com/c/690ed875-203c-8320-b909-c39ed977195f
//Q1
db.daily_intake.aggregate([
    //Convert string to double
     {
    $addFields: {
      Daily_calorie_carbohydrates_num: { $toDouble: "$Daily_calorie_carbohydrates" }
    }
    },
    //Find minimum carb and maximum of the country
    {
    $group: { 
        _id: "$Entity",
        mincarb : {$min:"$Daily_calorie_carbohydrates_num"},
        maxcarb : {$max: "$Daily_calorie_carbohydrates_num"},

    }},
    //Show
    {
    $project: {
        _id: 1,
        carb_increase : {$subtract: ["$maxcarb","$mincarb"]}
    }},
    { $sort: { carb_increase: -1 } },
    { $limit: 10 }
    ]
);

// Q2
db.daily_intake.aggregate([
  // 1) Cast strings to numbers we can average
  {
    $addFields: {
      Year_num: { $toInt: "$Year" },
      carb_num: { $toDouble: "$Daily_calorie_carbohydrates" },
      fat_num: { $toDouble: "$Daily_calorie_fat" },
      animal_num: { $toDouble: "$Daily_calorie_animal_protein" },
      vegetal_num: { $toDouble: "$Daily_calorie_vegetal_protein" }
    }
  },

  // 2) Sort newest first inside each country
  { $sort: { Entity: 1, Year_num: -1 } },

  // 3) Keep ONLY the last 10 rows per country
  {
    $group: {
      _id: "$Entity",
      last10: {
        $push: {
          y: "$Year_num",
          carb: "$carb_num",
          fat: "$fat_num",
          animal: "$animal_num",
          vegetal: "$vegetal_num"
        }
      }
    }
  },
  { $project: { last10: { $slice: ["$last10", 10] } } },

  // 4) Average over those 10 (or fewer) rows
  { $unwind: "$last10" },
  {
    $group: {
      _id: "$_id",
      avg_carb:   { $avg: "$last10.carb" },
      avg_fat:    { $avg: "$last10.fat" },
      avg_animal: { $avg: "$last10.animal" },
      avg_vegetal:{ $avg: "$last10.vegetal" }
    }
  },

  // 5) Pretty output
  {
    $project: {
      _id: "$_id",
      Country: "$_id",
      avg_carb:   { $round: ["$avg_carb", 2] },
      avg_fat:    { $round: ["$avg_fat", 2] },
      avg_animal_protein: { $round: ["$avg_animal", 2] },
      avg_vegetal_protein: { $round: ["$avg_vegetal", 2] }
    }
  },
  { $sort: { Country: 1 } }
]);

//Q3
db.daily_intake.aggregate([
    //Convert string to double
     {
    $addFields: {
      Daily_calorie_animal_protein_num: { $toDouble: "$Daily_calorie_animal_protein" },
      Daily_calorie_vegetal_protein_num: { $toDouble: "$Daily_calorie_vegetal_protein"}}
    },
    //Find minimum and maximum animal and vegetal of the country
    {
    $group: { 
        _id: "$Entity",
        minani : {$min:"$Daily_calorie_animal_protein_num"},
        maxani : {$max:"$Daily_calorie_animal_protein_num"},
        minveg : {$min:"$Daily_calorie_vegetal_protein_num"},
        maxveg : {$max:"$Daily_calorie_vegetal_protein_num"}
    }},
    //Show
    {
    $project: {
        _id: 1,
        animal_protein_change : {$subtract: ["$maxani","$minani"]},
        vegetal_protein_drop : {$subtract: ["$maxveg","$minveg"]},
  
    }
    },
    { $sort: {animal_protein_change:-1} },
    { $limit: 10 }
    ]
);

// Q4
db.daily_intake.aggregate([
  // 1. Keep only the 5 countries
  {
    $match: {
      Entity: { $in: ["United States", "India", "Germany", "Brazil", "Japan"] }
    }
  },

  // 2. Make Year and Daily_calorie_fat numeric
  {
    $addFields: {
      YearNum: { $toInt: "$Year" },
      fat: { $toDouble: "$Daily_calorie_fat" }
    }
  },

  // 3. Order within each country by year
  { $sort: { Entity: 1, YearNum: 1 } },

  // 4. Get previous year's fat for each country (lag)
  {
    $setWindowFields: {
      partitionBy: "$Entity",
      sortBy: { YearNum: 1 },
      output: {
        prev_year_fat: {
          $shift: {
            output: "$fat",
            by: -1        // previous row in the partition
          }
        }
      }
    }
  },

  // 5. Compute year-over-year change
  {
    $addFields: {
      fat_change: {
        $cond: [
          { $ne: ["$prev_year_fat", null] },
          { $subtract: ["$fat", "$prev_year_fat"] },
          null
        ]
      }
    }
  },

  // 6. Ignore first year (no previous year to compare)
  {
    $match: {
      prev_year_fat: { $ne: null }
    }
  },

  // 7. For each country, keep row with max fat_change
  {
    $sort: { Entity: 1, fat_change: -1 }
  },
  {
    $group: {
      _id: "$Entity",
      Year: { $first: "$YearNum" },
      Daily_calorie_fat: { $first: "$fat" },
      prev_year_fat: { $first: "$prev_year_fat" },
      fat_change: { $first: "$fat_change" }
    }
  },

  // 8. Final shape
  {
    $project: {
      _id: 1,
      Entity: "$_id",
      Year: 1,
      Daily_calorie_fat: 1,
      prev_year_fat: 1,
      fat_change: 1
    }
  },
  { $sort: { Entity: 1 } }
]);

//Q5
db.simulated_food_intake_2015_2020.aggregate(
    [
        {
            $addFields: {
              Daily_calorie_animal_protein_num: { $toDouble: "$Daily_calorie_animal_protein" },
              Daily_calorie_vegetal_protein_num: { $toDouble: "$Daily_calorie_vegetal_protein"},
              Daily_calorie_fat_num: { $toDouble: "$Daily_calorie_fat"},
              Daily_calorie_carbohydrates_num: { $toDouble: "$Daily_calorie_carbohydrates"}
            }
        },
        
        {
    $group: { 
        _id: "$Month",
        avg_animal_protein:{$avg: "$Daily_calorie_animal_protein_num"},
        avg_vegetal_protein:{$avg: "$Daily_calorie_vegetal_protein_num"},
        avg_fat:{$avg: "$Daily_calorie_fat_num"},
        avg_carbohydrate:{$avg: "$Daily_calorie_carbohydrates_num"}
    }
        },
        {
    $project: {
        _id: 1,
        avg_animal_protein :1,
        avg_vegetal_protein:1,
        avg_fat:1,
        avg_carbohydrate:1
        
    }
        },
        
    {$sort: {avg_animal_protein:-1,avg_vegetal_protein:-1,avg_fat:-1,avg_carbohydrate:-1} }
        
    ]);
    
//Q6
db.simulated_food_intake_2015_2020.aggregate([
  // only the 5 countries
  {$match:{Entity:{$in:["United States","India","Germany","Brazil","Japan"]}}},

  // cast
  {$addFields:{
    m: {$toInt:"$Month"},
    fat: {$toDouble:"$Daily_calorie_fat"},
    ani: {$toDouble:"$Daily_calorie_animal_protein"},
    veg: {$toDouble:"$Daily_calorie_vegetal_protein"},
    carb:{$toDouble:"$Daily_calorie_carbohydrates"}
  }},

  // average by country x month across 2015–2020
  {$group:{
    _id:{e:"$Entity", m:"$m"},
    avg_fat:{$avg:"$fat"},
    avg_ani:{$avg:"$ani"},
    avg_veg:{$avg:"$veg"},
    avg_carb:{$avg:"$carb"}
  }},

  // for each macro, keep the month with the biggest average
  {$facet:{
    fatTop:[
      {$sort:{"_id.e":1, avg_fat:-1}},
      {$group:{_id:"$_id.e", peak_month_fat:{$first:"$_id.m"}}}
    ],
    aniTop:[
      {$sort:{"_id.e":1, avg_ani:-1}},
      {$group:{_id:"$_id.e", peak_month_animal_protein:{$first:"$_id.m"}}}
    ],
    vegTop:[
      {$sort:{"_id.e":1, avg_veg:-1}},
      {$group:{_id:"$_id.e", peak_month_vegetal_protein:{$first:"$_id.m"}}}
    ],
    carbTop:[
      {$sort:{"_id.e":1, avg_carb:-1}},
      {$group:{_id:"$_id.e", peak_month_carbohydrates:{$first:"$_id.m"}}}
    ]
  }},

  // stitch back together
  {$project:{
    rows:{
      $map:{
        input:"$fatTop", as:"f",
        in:{
          _id: "$$f._id",
          Entity:"$$f._id",
          peak_month_fat:"$$f.peak_month_fat",
          peak_month_animal_protein:{
            $arrayElemAt:["$aniTop.peak_month_animal_protein",
              {$indexOfArray:["$aniTop._id","$$f._id"]}]},
          peak_month_vegetal_protein:{
            $arrayElemAt:["$vegTop.peak_month_vegetal_protein",
              {$indexOfArray:["$vegTop._id","$$f._id"]}]},
          peak_month_carbohydrates:{
            $arrayElemAt:["$carbTop.peak_month_carbohydrates",
              {$indexOfArray:["$carbTop._id","$$f._id"]}]}
        }
      }
    }
  }},
  {$unwind:"$rows"},
  {$replaceRoot:{newRoot:"$rows"}},
  {$sort:{Entity:1}}
]);
        
//Q7
db.happiness.aggregate([
    {
        $addFields: {
            Happiness_Score_num:{$toDouble: "$Happiness_Score"},
            Economy_GDP_per_Capita_num:{$toDouble: "$Economy_GDP_per_Capita"}
        }
    },
    {
        $project: {
            Country:1,
            Region:1,
            Happiness_Score_num:1,
            Economy_GDP_per_Capita_num:1
        }
    },
        { $sort: { Economy_GDP_per_Capita_num: -1, Happiness_Score_num:1} }
            
    
    ]);
    
//Q8
db.happiness.aggregate([
  // 1) Cast the six drivers + target to numbers
  {
    $addFields: {
      Country: "$Country",
      Region: "$Region",
      gdp:        { $toDouble: "$Economy_GDP_per_Capita" },
      family:     { $toDouble: "$Family" },
      health:     { $toDouble: "$Health_Life_Expectancy" },
      freedom:    { $toDouble: "$Freedom" },
      generosity: { $toDouble: "$Generosity" },
      trust:      { $toDouble: "$Trust_Government_Corruption" },
      Happiness_Score_num: { $toDouble: "$Happiness_Score" }
    }
  },

  // 2) Get global mins/maxes for min-max scaling
  {
    $facet: {
      docs: [
        { $project: { Country:1, Region:1, gdp:1, family:1, health:1, freedom:1, generosity:1, trust:1, Happiness_Score_num:1 } }
      ],
      stats: [
        {
          $group: {
            _id: null,
            gdp_min: { $min: "$gdp" }, gdp_max: { $max: "$gdp" },
            fam_min: { $min: "$family" }, fam_max: { $max: "$family" },
            hl_min:  { $min: "$health" }, hl_max:  { $max: "$health" },
            fr_min:  { $min: "$freedom" }, fr_max:  { $max: "$freedom" },
            ge_min:  { $min: "$generosity" }, ge_max:  { $max: "$generosity" },
            tr_min:  { $min: "$trust" }, tr_max:  { $max: "$trust" }
          }
        }
      ]
    }
  },

  // 3) Compute normalized drivers and the weighted index (equal weights = mean)
  { $unwind: "$stats" },
  { $unwind: "$docs" },
  {
    $project: {
      _id: 0,
      Country: "$docs.Country",
      Region: "$docs.Region",
      Happiness_Score: "$docs.Happiness_Score_num",

      gdp_n: {
        $cond: [{ $eq: ["$stats.gdp_max", "$stats.gdp_min"] }, 0,
          { $divide: [{ $subtract: ["$docs.gdp", "$stats.gdp_min"] }, { $subtract: ["$stats.gdp_max", "$stats.gdp_min"] }] }
        ]
      },
      family_n: {
        $cond: [{ $eq: ["$stats.fam_max", "$stats.fam_min"] }, 0,
          { $divide: [{ $subtract: ["$docs.family", "$stats.fam_min"] }, { $subtract: ["$stats.fam_max", "$stats.fam_min"] }] }
        ]
      },
      health_n: {
        $cond: [{ $eq: ["$stats.hl_max", "$stats.hl_min"] }, 0,
          { $divide: [{ $subtract: ["$docs.health", "$stats.hl_min"] }, { $subtract: ["$stats.hl_max", "$stats.hl_min"] }] }
        ]
      },
      freedom_n: {
        $cond: [{ $eq: ["$stats.fr_max", "$stats.fr_min"] }, 0,
          { $divide: [{ $subtract: ["$docs.freedom", "$stats.fr_min"] }, { $subtract: ["$stats.fr_max", "$stats.fr_min"] }] }
        ]
      },
      generosity_n: {
        $cond: [{ $eq: ["$stats.ge_max", "$stats.ge_min"] }, 0,
          { $divide: [{ $subtract: ["$docs.generosity", "$stats.ge_min"] }, { $subtract: ["$stats.ge_max", "$stats.ge_min"] }] }
        ]
      },
      trust_n: {
        $cond: [{ $eq: ["$stats.tr_max", "$stats.tr_min"] }, 0,
          { $divide: [{ $subtract: ["$docs.trust", "$stats.tr_min"] }, { $subtract: ["$stats.tr_max", "$stats.tr_min"] }] }
        ]
      }
    }
  },
  {
    $addFields: {
      // equal weights -> average of the 6 normalized drivers (range 0..1)
      Predicted_Happiness_Score: {
        $round: [{
          $avg: ["$gdp_n","$family_n","$health_n","$freedom_n","$generosity_n","$trust_n"]
        }, 3]
      }
    }
  },

  // 4) Final tidy table
  {
    $project: {
      Country: 1,
      Region: 1,
      Predicted_Happiness_Score: 1,
      Happiness_Score: { $round: ["$Happiness_Score", 3] }
    }
  },
  { $sort: { Predicted_Happiness_Score: -1, Country: 1 } }
]);

//Q9
db.mcdonaldata.aggregate([
    {
        $addFields: {
            protien_num:{$toDouble: "$protien"},
            totalfat_num:{$toDouble: "$totalfat"},
            
        }
    },
    {
        $addFields: {
        fat_to_protien_ratio:{
            $cond: { if: { $eq: ["$protien_num",0] }, then:null , //For the case protien = 0.0
            else:{ 
                $divide: ["$totalfat_num","$protien_num"]}
        }
    }
        }
    },

    {
        $project: {
            item:1,
            protien_num:1,
            totalfat_num:1,
            fat_to_protien_ratio:1
        }
    }
    
    ]);

//Q10
db.mcdonaldata.aggregate([
  // 1) Parse numbers out of messy strings like "1,230 mg", "Â 35 g"
  {
    $set: {
      calories_num: {
        $let: {
          vars: { m: { $regexFind: { input: { $toString: "$calories" }, regex: /-?\d+(\.\d+)?/ } } },
          in: { $toDouble: { $ifNull: ["$$m.match", null] } }
        }
      },
      totalfat_num: {
        $let: {
          vars: { m: { $regexFind: { input: { $toString: "$totalfat" }, regex: /-?\d+(\.\d+)?/ } } },
          in: { $toDouble: { $ifNull: ["$$m.match", null] } }
        }
      },
      cholestrol_num: {
        $let: {
          vars: { m: { $regexFind: { input: { $toString: "$cholestrol" }, regex: /-?\d+(\.\d+)?/ } } },
          in: { $toDouble: { $ifNull: ["$$m.match", null] } }
        }
      },
      sodium_num: {
        $let: {
          vars: { m: { $regexFind: { input: { $toString: "$sodium" }, regex: /-?\d+(\.\d+)?/ } } },
          in: { $toDouble: { $ifNull: ["$$m.match", null] } }
        }
      }
    }
  },

  // 2) Flag risk and create a sort helper
  {
    $set: {
      health_flag: {
        $cond: [
          { $or: [
              { $gt: ["$totalfat_num", 30] },
              { $gt: ["$sodium_num", 1000] },
              { $gt: ["$cholestrol_num", 30] }
          ]},
          "⚠ High Risk",
          "✓ Moderate"
        ]
      },
      _risk_order: {
        $cond: [
          { $or: [
              { $gt: ["$totalfat_num", 30] },
              { $gt: ["$sodium_num", 1000] },
              { $gt: ["$cholestrol_num", 30] }
          ]},
          1, 0
        ]
      }
    }
  },

  // 3) Sort: High Risk first, then sodium, fat, cholesterol
  { $sort: { _risk_order: -1, sodium_num: -1, totalfat_num: -1, cholestrol_num: -1 } },

  // 4) Final shape
  {
    $project: {
      _id: 0,
      item: 1,
      calories: "$calories_num",
      totalfat: "$totalfat_num",
      cholestrol: "$cholestrol_num",
      sodium: "$sodium_num",
      health_flag: 1
    }
  }
]);

//Q11
db.burger_king_menu.aggregate([
    {
        $addFields: {
            Weight_Watchers_num:{$toDouble: "$Weight_Watchers"}
        }
    },
    {
        $group: { 
            _id: "$Category",
            Avg_WW_Score:{$avg: "$Weight_Watchers_num"}
        }
    },
    {
        $project: {
            _id:1,
            Avg_WW_Score:1
        }
    },
    {$sort: {Avg_WW_Score:1}}
    ]);
    
//Q12
db.burger_king_menu.aggregate([
  {
    $addFields: {
      calNum: {
        $toDouble:"$Calories" 
      }
    }
  },
  { $sort: { calNum: -1 } },
  { $limit: 10 },
  { $project: { _id: 0, Item: 1, Category: 1, Calories: "$calNum" } }
]);

//Q13
db.starbucks.aggregate([
    {
        $addFields: {
            calories_num:{$toDouble: "$calories"},
            fat_num:{$toDouble: "$fat"},
            protein_num:{$toDouble: "$protein"}
        }
    },
    {
        $group: { 
            _id: "$type",
            count_item:{$sum: 1},
            avg_calories:{$avg: "$calories_num"},
            avg_fat:{$avg: "$fat_num"},
            avg_protein:{$avg: "$protein_num"}
        }
    },
    {
        $project: {
            _id:1,
            count_item:1,
            avg_calories:1,
            avg_fat:1,
            avg_protein:1
        }
    }
    ]);
    
//Q14
db.starbucks.aggregate([
  {
    $addFields: {
      calories_num: { $toDouble:"$calories" }
    }
  },
  // Average within each type
  {
    $setWindowFields: {
      partitionBy: "$type",
      output: {
        avg_type_calories: { $avg: "$calories_num" }
      }
    }
  },
  // Delta from the type average
  {
    $addFields: {
      delta_from_avg: { $subtract: ["$calories_num", "$avg_type_calories"] }
    }
  },
  // Final shape and neat rounding
  {
    $project: {
      _id: 0,
      item: 1,
      type: 1,
      calories: "$calories_num",
      avg_type_calories: { $round: ["$avg_type_calories", 0] },
      delta_from_avg: { $round: ["$delta_from_avg", 0] }
    }
  },
  // Optional: order by how far above average each item is
  { $sort: { type: 1, delta_from_avg: -1 } }
]);

//Q15
db.happiness.find({})
    .projection({})
    .sort({_id:-1})
    .limit(0)
        
///////////////////////////////////////////////////////////////////
//Q17 
// Use Entity as PK, meaning country is related both fat trends and happiness
// Check if Country related to the question,aka is there a trend
db.daily_intake.aggregate([
  {
    $lookup: {
      from: "happiness",
      localField: "Entity",
      foreignField: "Country",
      as: "happiness"
    }
  },
  {
    $unwind: "$happiness"
  },
  {
    $addFields: {
      Daily_calorie_fat_n: { $toDouble: "$Daily_calorie_fat" },
      Happiness_n: { $toDouble: "$happiness.Happiness_Score" }
    }
  },
  {
    $group: {
      _id: "$Entity",
      avg_fat_intake: { $avg: "$Daily_calorie_fat_n" },
      Happiness: { $avg: "$Happiness_n" }
    }
  },
 
  {
    $project: {
      _id: 1,
      avg_fat_intake: 1,
      Happiness: 1,
    }
  },
  {
    $sort: {avg_fat_intake: 1 }
  }
]);
//Ans: Yes, it is not hard to see that as the avg_fat_intake increases, the Happiness increases in general.

//Q19
//Merge Mcd and BKing as Fast Food, use sim_2015_2020 as main comparison, because it contain more countries not just US
//We mainly compare the calories of the item in the fast food menu with the daily intake calories.
//Check by ratio (on calories) on relationship between Proc.food intake and ff menu
//Check happiness with country (Q17)>> Yes Related
//Check on high risk cal and compare with the data wrt processed food intake.

db.createView(//Create a new collection call FastFoodMenu, which includes both mcd and bking menu (and calories)
    "FastFoodMenu",
    "mcdonaldata",
[
    {
    $unionWith: { coll: "burger_king_menu",  }
    },
    {
        $addFields: {
            item:{$ifNull: [ "$item", "$Item" ]}, // merge bking item and calories data as one same column
            calories:{$ifNull: [ "$calories", "$Calories" ]}
            menu:{$ifNull: [ "$menu", "$Category" ]}
            
        }
        
    },
    
    {
        $project: {
            Item:0,
            Calories:0
            
        }
    },
    {
        $project: {
            _id:"$item",
            calories:1,
            menu:1
        }
    }
    ];

//Find the average calories of fast food of each category(menu) under FastFoodMenu
db.FastFoodMenu.aggregate([
    ////How to remove the A~ in calories
    {
        $addFields: {
            calories_n:{$toDouble: "$calories"}
        }
    },
    {
        $group: { 
            _id: "$menu",
            avg_cal:{$avg: "$calories_n"}
        }
    },
    {
        $project: {
            _id:1,
            avg_cal:1
        }
    }
    }])
db.mcdonaldata.find({"item":"Cheese Lava Burger"})