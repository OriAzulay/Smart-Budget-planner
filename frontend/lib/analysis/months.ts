// Kept apart from parseWorkbook.ts so code that runs in the middleware (the demo API)
// can use it without pulling exceljs into the Edge bundle.
export const HEBREW_MONTHS = [
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
  "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
]
