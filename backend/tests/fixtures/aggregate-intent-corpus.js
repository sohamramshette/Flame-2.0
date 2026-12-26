function makeSlice(sliceId, heading, headingPath, content, blocks = []) {
  return { sliceId, heading, headingPath, content, blocks, type: blocks.length ? "table" : "section" };
}

const sales = [
  makeSlice(
    "sales-overall-2024",
    "Overall Sales Summary",
    ["Sales", "Annual Summary", "2024"],
    "The overall sales summary for 2024 reports total net sales of $1.2 million across all products.",
    [{ type: "table", caption: "Overall sales summary 2024", headers: ["Product", "Net sales", "Total"] }]
  ),
  makeSlice(
    "sales-electronics-2024",
    "Electronics",
    ["Product Sales", "Electronics", "2024"],
    "Electronics sales in 2024 accounted for $620,000. Electronics products and electronics units made up the largest product category. The total electronics sales amount is listed for this category."
  ),
  makeSlice(
    "sales-furniture-2024",
    "Furniture",
    ["Product Sales", "Furniture", "2024"],
    "Furniture sales in 2024 accounted for $310,000. Furniture products and furniture units formed another product category."
  ),
  makeSlice(
    "sales-overall-2023",
    "Overall Sales Summary",
    ["Sales", "Annual Summary", "2023"],
    "The overall sales summary for 2023 reports total net sales of $980,000 across all products."
  )
];

const medals = [
  makeSlice(
    "medals-overall-sydney-2000",
    "Medal Summary",
    ["Olympic Results", "Overall Medal Summary", "Sydney 2000"],
    "Ukraine earned 3 gold, 10 silver, and 10 bronze medals at Sydney 2000 for an overall total of 23 medals.",
    [{ type: "table", caption: "Overall medal summary, Sydney 2000", headers: ["Country", "Gold", "Silver", "Bronze", "Total"] }]
  ),
  makeSlice(
    "medals-weightlifting",
    "Weightlifting",
    ["Individual Sports", "Weightlifting", "Sydney 2000"],
    "Ukraine competed in weightlifting at Sydney 2000. The weightlifting section records Ukraine's Olympic medals and results. The total weightlifting results include several medal events. Ukraine's weightlifting athletes earned medals at the Olympics."
  ),
  makeSlice(
    "medals-swimming",
    "Swimming",
    ["Individual Sports", "Swimming", "Sydney 2000"],
    "Ukraine swimming results at Sydney 2000 include multiple Olympic medals. This swimming section lists each event and medal result."
  ),
  makeSlice(
    "medals-other-country",
    "Overall Medal Summary",
    ["Olympic Results", "Overall Medal Summary", "Athens 2004"],
    "Australia earned an overall total of 49 medals at Athens 2004."
  )
];

const medalPageReplay = [
  makeSlice(
    "page-overall-medal-summary",
    "Overall Medal Summary",
    ["Olympic Results", "Sydney 2000"],
    "The Sydney 2000 Olympic medal summary organizes Ukraine's medal table by country and category. The total count is reported in the category records.",
    [{ type: "table", caption: "Ukraine medal summary, Sydney 2000", headers: ["Country", "Gold", "Silver", "Bronze", "Total"] }]
  ),
  makeSlice(
    "page-bronze-category",
    "Bronze",
    ["Medal Results", "Sydney 2000"],
    "The Ukraine bronze medal category record for Sydney 2000 notes an overall medal total of 23 in this section.",
    [{ type: "table", caption: "Bronze category, Ukraine, Sydney 2000", headers: ["Athlete", "Event", "Bronze", "Total medals"] }]
  ),
  makeSlice(
    "page-weightlifting-results",
    "Weightlifting",
    ["Individual Sports", "Sydney 2000"],
    "Ukraine's weightlifting results at Sydney 2000 list event medal results and athlete placements. This sports section records weightlifting medals separately from the overall country table."
  ),
  makeSlice(
    "page-athlete-result",
    "Mira Volkov",
    ["Individual Sports", "Weightlifting", "Sydney 2000"],
    "Synthetic fixture record: Mira Volkov of Ukraine competed in weightlifting at Sydney 2000 and earned a bronze medal in the listed event."
  ),
  makeSlice(
    "page-gold-category",
    "Gold",
    ["Medal Results", "Sydney 2000"],
    "The Ukraine gold category lists individual event winners and medal results for Sydney 2000."
  ),
  makeSlice(
    "page-silver-category",
    "Silver",
    ["Medal Results", "Sydney 2000"],
    "The Ukraine silver category lists individual event results for Sydney 2000."
  ),
  makeSlice(
    "page-australia-athens-summary",
    "Overall Medal Summary",
    ["Olympic Results", "Athens 2004"],
    "Australia's overall medal summary for Athens 2004 reports 49 medals."
  ),
  makeSlice(
    "page-ukraine-atlanta-summary",
    "Overall Medal Summary",
    ["Olympic Results", "Atlanta 1996"],
    "Ukraine's overall medal summary for Atlanta 1996 records a different year and medal total."
  )
];

const population = [
  makeSlice(
    "population-saskatchewan-2016",
    "Saskatchewan Population Summary",
    ["2016 Census", "Province Summary"],
    "The 2016 census records Saskatchewan's overall population as 1,098,352, compared with 1,033,381 in 2011.",
    [{ type: "table", caption: "Overall population summary, Saskatchewan, 2016", headers: ["Province", "Population", "Census year"] }]
  ),
  makeSlice(
    "population-regina-2016",
    "Regina",
    ["Census Subdivisions", "Saskatchewan", "2016 Census"],
    "Regina's population in the 2016 census was 215,106. Regina is a Saskatchewan census subdivision with population counts for 2016."
  ),
  makeSlice(
    "population-saskatoon-2016",
    "Saskatoon",
    ["Census Subdivisions", "Saskatchewan", "2016 Census"],
    "Saskatoon's population in the 2016 census was 246,376. Saskatoon is a Saskatchewan census subdivision with population counts for 2016."
  ),
  makeSlice(
    "population-canada-2016",
    "Canada Population Summary",
    ["2016 Census", "National Summary"],
    "The overall population of Canada in the 2016 census was 35,151,728."
  )
];

const expenses = [
  makeSlice(
    "expenses-total-2023",
    "Annual Operating Expense Summary",
    ["Financial Statements", "Annual Summary", "2023"],
    "The 2023 annual report records total operating expenses of $20.0 billion across all line items.",
    [{ type: "table", caption: "Total operating expenses, 2023 annual report", headers: ["Expense category", "Amount", "Total"] }]
  ),
  makeSlice(
    "expenses-salaries-2023",
    "Salaries and Benefits",
    ["Operating Expenses", "Line Items", "2023"],
    "Salaries and benefits were $11.2 billion in 2023. This operating expense line item includes wages, benefits, and payroll costs."
  ),
  makeSlice(
    "expenses-rent-2023",
    "Facilities and Rent",
    ["Operating Expenses", "Line Items", "2023"],
    "Facilities and rent expenses were $2.1 billion in 2023, reported as a separate operating expense line item."
  ),
  makeSlice(
    "expenses-total-2022",
    "Annual Operating Expense Summary",
    ["Financial Statements", "Annual Summary", "2022"],
    "The 2022 annual report records total operating expenses of $18.7 billion across all line items."
  )
];

const rainfall = [
  makeSlice(
    "rainfall-annual-2025",
    "Annual Rainfall Summary",
    ["Climate Records", "Annual Summary", "2025"],
    "The annual summary reports total rainfall of 1,000 millimeters in 2025 across all months.",
    [{ type: "table", caption: "Annual rainfall summary, 2025", headers: ["Year", "Rainfall", "Total"] }]
  ),
  makeSlice(
    "rainfall-july-2025",
    "July",
    ["Monthly Climate Records", "2025"],
    "Rainfall in July 2025 measured 120 millimeters. The monthly July climate record compares rainfall with other months."
  ),
  makeSlice(
    "rainfall-march-2025",
    "March",
    ["Monthly Climate Records", "2025"],
    "Rainfall in March 2025 measured 55 millimeters in the monthly climate record."
  ),
  makeSlice(
    "rainfall-annual-2024",
    "Annual Rainfall Summary",
    ["Climate Records", "Annual Summary", "2024"],
    "The annual summary reports total rainfall of 920 millimeters in 2024 across all months."
  )
];

const earthquake = [
  makeSlice(
    "earthquake-impact-1906",
    "Earthquake Impact Summary",
    ["Historical Events", "San Francisco", "1906"],
    "The overall impact summary for the 1906 San Francisco earthquake combines damage and casualty reports from shaking and subsequent fires.",
    [{ type: "table", caption: "Overall impact summary, San Francisco earthquake, 1906", headers: ["Impact", "Reported total", "Source"] }]
  ),
  makeSlice(
    "earthquake-fires-1906",
    "Fires",
    ["Historical Events", "San Francisco", "1906"],
    "The fires after the 1906 San Francisco earthquake destroyed buildings across several districts. This account focuses on fire damage and individual fire events."
  ),
  makeSlice(
    "earthquake-aftershocks-1906",
    "Aftershocks",
    ["Historical Events", "San Francisco", "1906"],
    "Aftershocks followed the 1906 San Francisco earthquake. This section lists individual aftershock events and their recorded times."
  ),
  makeSlice(
    "earthquake-impact-1989",
    "Earthquake Impact Summary",
    ["Historical Events", "Loma Prieta", "1989"],
    "The overall impact summary for the 1989 Loma Prieta earthquake combines damage and casualty reports."
  )
];

const revenue = [
  makeSlice(
    "revenue-northstar-division-2024",
    "Northstar Division",
    ["Business Units", "Revenue by Division", "2024"],
    "The Northstar division's total revenue for 2024 is $840 million, reported in its category section."
  ),
  makeSlice(
    "revenue-generic-summary-2024",
    "Overall Revenue Summary",
    ["Annual Report", "Consolidated Results", "2024"],
    "The overall 2024 revenue summary covers all divisions, including Northstar, but does not state the Northstar category amount."
  ),
  makeSlice(
    "revenue-northstar-division-2023",
    "Northstar Division",
    ["Business Units", "Revenue by Division", "2023"],
    "The Northstar division's total revenue for 2023 was $790 million."
  ),
  makeSlice(
    "revenue-2024-line-item",
    "Northstar Services",
    ["Business Units", "Revenue by Division", "2024"],
    "Northstar services revenue in 2024 was $260 million, a line item within the division."
  )
];

export const aggregateIntentCorpus = [
  {
    id: "product-sales-total",
    group: "aggregate",
    query: "overall sales total across products 2024",
    expectedSliceId: "sales-overall-2024",
    slices: sales
  },
  {
    id: "product-sales-category",
    group: "non_aggregate",
    query: "electronics sales units 2024",
    expectedSliceId: "sales-electronics-2024",
    slices: sales
  },
  {
    id: "medal-total",
    group: "aggregate",
    query: "Ukraine total medals Sydney 2000 Olympics",
    expectedSliceId: "medals-overall-sydney-2000",
    slices: medals
  },
  {
    id: "medal-sport",
    group: "non_aggregate",
    query: "Ukraine weightlifting medals Sydney 2000 Olympics",
    expectedSliceId: "medals-weightlifting",
    slices: medals
  },
  {
    id: "page-ukraine-total-category-evidence",
    group: "aggregate",
    query: "Ukraine total medals Sydney 2000 Olympics",
    expectedSliceId: "page-bronze-category",
    pageTitle: "Ukraine at the Sydney 2000 Olympics",
    slices: medalPageReplay
  },
  {
    id: "page-ukraine-individual-sport",
    group: "non_aggregate",
    query: "Ukraine weightlifting medal results Sydney 2000",
    expectedSliceId: "page-weightlifting-results",
    pageTitle: "Ukraine at the Sydney 2000 Olympics",
    slices: medalPageReplay
  },
  {
    id: "page-ukraine-athlete-result",
    group: "non_aggregate",
    query: "Mira Volkov Ukraine weightlifting medal 2000",
    expectedSliceId: "page-athlete-result",
    pageTitle: "Ukraine at the Sydney 2000 Olympics",
    slices: medalPageReplay
  },
  {
    id: "page-ukraine-year-specific",
    group: "non_aggregate",
    query: "Ukraine bronze medal Sydney 2000",
    expectedSliceId: "page-bronze-category",
    pageTitle: "Ukraine at the Sydney 2000 Olympics",
    slices: medalPageReplay
  },
  {
    id: "page-ukraine-country-table",
    group: "non_aggregate",
    query: "Ukraine medal table Sydney 2000",
    expectedSliceId: "page-overall-medal-summary",
    pageTitle: "Ukraine at the Sydney 2000 Olympics",
    slices: medalPageReplay
  },
  {
    id: "page-ukraine-medals-no-total",
    group: "non_aggregate",
    query: "Ukraine medals Sydney 2000 Olympics",
    expectedSliceId: "page-overall-medal-summary",
    pageTitle: "Ukraine at the Sydney 2000 Olympics",
    slices: medalPageReplay
  },
  {
    id: "province-population",
    group: "aggregate",
    query: "overall population Saskatchewan 2016 census",
    expectedSliceId: "population-saskatchewan-2016",
    slices: population
  },
  {
    id: "regional-population",
    group: "non_aggregate",
    query: "Regina population Saskatchewan 2016 census",
    expectedSliceId: "population-regina-2016",
    slices: population
  },
  {
    id: "expense-total",
    group: "aggregate",
    query: "total operating expenses 2023 annual report",
    expectedSliceId: "expenses-total-2023",
    slices: expenses
  },
  {
    id: "expense-total-exact",
    group: "aggregate",
    query: 'total "operating expenses" 2023 annual report',
    expectedSliceId: "expenses-total-2023",
    slices: expenses
  },
  {
    id: "expense-line-item",
    group: "non_aggregate",
    query: "salaries benefits operating expenses 2023",
    expectedSliceId: "expenses-salaries-2023",
    slices: expenses
  },
  {
    id: "annual-rainfall",
    group: "aggregate",
    query: "annual rainfall total across months 2025",
    expectedSliceId: "rainfall-annual-2025",
    slices: rainfall
  },
  {
    id: "monthly-rainfall",
    group: "non_aggregate",
    query: "rainfall in July 2025",
    expectedSliceId: "rainfall-july-2025",
    slices: rainfall
  },
  {
    id: "earthquake-impact",
    group: "aggregate",
    query: "overall impact summary 1906 San Francisco earthquake",
    expectedSliceId: "earthquake-impact-1906",
    slices: earthquake
  },
  {
    id: "earthquake-fire-detail",
    group: "non_aggregate",
    query: "fire damage during the 1906 San Francisco earthquake",
    expectedSliceId: "earthquake-fires-1906",
    slices: earthquake
  },
  {
    id: "exact-phrase-hard-negative",
    group: "non_aggregate",
    query: 'Which record contains the exact phrase "Mars Sample Return"?',
    expectedSliceId: "exact-mars-phrase",
    slices: [
      makeSlice("exact-mars-phrase", "Mission Notes", ["Archive"], "The exact phrase Mars Sample Return appears in this mission record."),
      makeSlice("exact-mars-related", "Mars Return", ["Archive"], "Mars return mission planning and sample return discussions are summarized here.")
    ]
  },
  {
    id: "northstar-total-category-evidence",
    group: "aggregate",
    query: "Northstar total revenue 2024",
    expectedSliceId: "revenue-northstar-division-2024",
    pageTitle: "Corporate Annual Report 2024",
    slices: revenue
  },
  {
    id: "northstar-division-no-total",
    group: "non_aggregate",
    query: "Northstar division revenue 2024",
    expectedSliceId: "revenue-northstar-division-2024",
    pageTitle: "Corporate Annual Report 2024",
    slices: revenue
  },
  {
    id: "company-overall-revenue",
    group: "aggregate",
    query: "overall revenue 2024",
    expectedSliceId: "revenue-generic-summary-2024",
    pageTitle: "Corporate Annual Report 2024",
    slices: revenue
  }
];
