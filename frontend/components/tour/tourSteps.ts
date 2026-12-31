// The demo tour as data: which element each step highlights, on which page, and how the
// visitor moves on. Elements are found by their data-tour attribute.

export type TourPage = "home" | "house" | "month" | "analysis" | "users"

export interface TourStep {
  page: TourPage
  /** data-tour value of the highlighted element. Without one the step is centered. */
  target?: string
  title: string
  text: string
  /** Replaces the text when the element is hidden, as the side menu is on phones. */
  hiddenText?: string
  /**
   * "click": the visitor clicks the highlighted link, which opens the next step's page.
   * "enter": pressing Enter in the highlighted field also moves on.
   */
  action?: "click" | "enter"
  /** What to do, shown as a highlighted line. */
  instruction?: string
  /** Part of the full tour only, not of "explain this page". */
  fullOnly?: boolean
  /** Part of "explain this page" only. */
  pageOnly?: boolean
}

export const TOUR_STEPS: TourStep[] = [
  {
    page: "home",
    target: "demo-banner",
    title: "זו גרסת דמו",
    text: "שום דבר לא נשמר, אז אפשר לנסות הכול. \"לחץ כאן עבור דוגמה\" ממלא נתונים, ו\"איפוס הדמו\" מנקה אותם.",
    fullOnly: true,
  },
  {
    page: "home",
    target: "sidebar",
    title: "התפריט הראשי",
    text: "מכאן עוברים בין שלושת האזורים: הדשבורד עם התקציב, ניתוח התוצאות וניהול המשתמשים.",
    hiddenText: "באפליקציה שלושה אזורים: הדשבורד עם התקציב, ניתוח התוצאות וניהול המשתמשים. התפריט שעובר ביניהם מוצג במסך רחב.",
    fullOnly: true,
  },
  {
    page: "home",
    target: "tab-home",
    title: "העמוד הראשי",
    text: "הלשונית \"ראשי\" מסכמת את כל השנה בשתי טבלאות: יתרות חודשיות וסיכום חודשי.",
    fullOnly: true,
  },
  {
    page: "home",
    target: "grid-monthly_balances",
    title: "יתרות חודשיות",
    text: "בכל חודש מזינים את העו\"ש בתחילת החודש ובסופו, את הפיקדון ואת ההשקעות. עמודת הסה\"כ מחושבת לבד.",
  },
  {
    page: "home",
    target: "grid-monthly_balances-cell",
    title: "נסו בעצמכם",
    text: "כך מזינים נתון בכל הטבלאות באפליקציה.",
    action: "enter",
    instruction: "הקלידו מספר בתא המודגש ולחצו Enter",
  },
  {
    page: "home",
    target: "grid-monthly_balances-actions",
    title: "שמירה והתאמה",
    text: "אחרי עריכה לוחצים \"שמירה\". תאים שעוד לא נשמרו מסומנים בכתום. אפשר גם להוסיף שורות ועמודות משלכם.",
  },
  {
    page: "home",
    target: "tab-house",
    title: "הוצאות קבועות",
    text: "כאן עוקבים אחרי תשלומי הבית לאורך השנה.",
    action: "click",
    instruction: "לחצו על הלשונית המודגשת",
    fullOnly: true,
  },
  {
    page: "house",
    target: "grid-fixed_expenses",
    title: "טבלת ההוצאות הקבועות",
    text: "שורה לכל הוצאה, כמו שכירות או חשמל, ועמודה לכל חודש. מזינים את הסכום ששולם, והסיכום בתחתית מחושב לבד.",
  },
  {
    page: "house",
    target: "tab-first-month",
    title: "לשונית לכל חודש",
    text: "הפירוט המלא של ההכנסות וההוצאות נמצא בלשוניות החודשים.",
    action: "click",
    instruction: "לחצו על החודש המודגש",
    fullOnly: true,
  },
  {
    page: "month",
    target: "month-summary",
    title: "החודש במבט אחד",
    text: "ההכנסות, ההוצאות והקיזוז ביניהן מחושבים מהטבלאות שבהמשך העמוד.",
  },
  {
    page: "month",
    target: "month-income",
    title: "הכנסות",
    text: "מזינים סכום ליד כל מקור הכנסה ולוחצים \"שמירה\". בעזרת \"הוסף\" פותחים שורה למקור נוסף.",
  },
  {
    page: "month",
    target: "month-expenses",
    title: "הוצאות קבועות ומשתנות",
    text: "אותו עיקרון: סכום לכל שורה, ואפשר לכתוב הערה לידה.",
  },
  {
    page: "month",
    target: "add-month",
    title: "חודש חדש",
    text: "\"הוסף חודש\" פותח לשונית חדשה עם אותן שורות, והסכומים בה מתחילים מאפס.",
  },
  {
    page: "month",
    target: "nav-analysis",
    title: "ניתוח תוצאות",
    text: "כאן מקבלים תמונה של השנה: מגמות, קטגוריות והתראות.",
    action: "click",
    instruction: "לחצו על \"ניתוח תוצאות\" בתפריט",
    fullOnly: true,
  },
  {
    page: "analysis",
    target: "analysis-upload",
    title: "מעלים קובץ ומקבלים ניתוח",
    text: "בוחרים קובץ Excel, או לוחצים \"נסו עם נתוני דוגמה\". הקובץ נקרא בדפדפן בלבד ולא נשלח לשום מקום. למעלה אפשר להוריד תבנית ריקה.",
  },
  {
    page: "analysis",
    title: "זהו, אפשר להתחיל!",
    text: "רוצים לחזור על ההסבר? הכפתור \"?\" בפינת המסך מפעיל את הסיור מחדש, או מסביר רק את העמוד שבו אתם נמצאים.",
    fullOnly: true,
  },
  {
    page: "users",
    target: "users-table",
    title: "ניהול משתמשים",
    text: "כאן רואים מי משתמש באפליקציה ולאיזה משק בית הוא שייך. בני אותו משק בית חולקים תקציב אחד. \"הוספת משתמש\" פותחת חשבון חדש.",
    pageOnly: true,
  },
]

/** The page a path belongs to, or null when the tour has nothing to say about it. */
export function pageOf(pathname: string): TourPage | null {
  if (pathname === "/dashboard") return "home"
  if (pathname === "/dashboard/house-expenses") return "house"
  if (pathname.startsWith("/dashboard/month/")) return "month"
  if (pathname === "/analysis") return "analysis"
  if (pathname === "/users") return "users"
  return null
}

/** The full tour, or only the explanations of one page. */
export function stepsFor(page: TourPage | null): TourStep[] {
  return page ? TOUR_STEPS.filter((s) => s.page === page && !s.fullOnly) : TOUR_STEPS.filter((s) => !s.pageOnly)
}

/**
 * Where to continue after the visitor changed page: the nearest later step on that page,
 * otherwise its first step. -1 when the page has no steps.
 */
export function stepForPage(steps: TourStep[], page: TourPage | null, current: number): number {
  if (steps[current]?.page === page) return current
  const later = steps.findIndex((s, i) => i > current && s.page === page)
  return later >= 0 ? later : steps.findIndex((s) => s.page === page)
}
