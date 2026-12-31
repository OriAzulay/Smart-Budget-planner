// Captures the README screenshots and the tour GIF from a running demo build.
//
//   1. Build the demo:   NEXT_PUBLIC_DEMO_MODE=true npm run build
//   2. Serve it:         npm start -- -p 3001
//   3. Capture:          npm run media
//
// A production build is used because the dev server recompiles and reloads pages mid-capture.
//
// Output goes to docs/media at the repo root. BASE_URL overrides the address.

import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"
import { PNG } from "pngjs"
import gifenc from "gifenc"

const { GIFEncoder, quantize, applyPalette } = gifenc

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3001"
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/media")
const VIEWPORT = { width: 1440, height: 900 }
const GIF_WIDTH = 960
const MONTH = "מרץ 2026" // One of the months the demo's sample data fills.

/** Opens the demo filled with its sample data, or as a first-time visitor sees it. */
async function openDemo(browser, theme, { firstVisit = false } = {}) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    locale: "he-IL",
    colorScheme: theme,
    reducedMotion: "reduce", // No tour animation to catch halfway.
  })
  await context.addInitScript(
    ([t, first]) => {
      localStorage.setItem("theme", t)
      if (first) return
      localStorage.setItem("demo-tour-seen", "1")
      sessionStorage.setItem("demo-sample", "on")
    },
    [theme, firstVisit]
  )
  const page = await context.newPage()
  await page.goto(BASE_URL)
  await page.waitForURL("**/dashboard", { timeout: 60_000 })
  await settle(page)
  return { context, page }
}

/** Waits until the session is known and no table is still loading. */
async function settle(page) {
  await page.waitForLoadState("networkidle")
  await page.getByText(/^(משתמש דמו|בר מוח)$/).first().waitFor({ timeout: 30_000 })
  await page.waitForFunction(() => !document.querySelector("main")?.innerText.includes("טוען"), null, { timeout: 30_000 })
  await page.waitForTimeout(800)
}

async function scrollToHeading(page, text) {
  // "instant" overrides the page's smooth scrolling, which would still be moving at capture time.
  await page
    .getByRole("heading", { name: text, exact: true })
    .first()
    .evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 24, behavior: "instant" }))
  await page.waitForTimeout(400)
}

async function loadSampleAnalysis(page) {
  await page.goto(`${BASE_URL}/analysis`)
  await settle(page)
  await page.getByRole("button", { name: "נסו עם נתוני דוגמה" }).click()
  await page.getByText("החודש האחרון בקובץ").waitFor({ timeout: 60_000 })
  await settle(page)
}

async function openMonth(page, name) {
  await page.getByRole("link", { name }).click()
  await page.waitForURL("**/dashboard/month/**")
  await settle(page)
}

/** Goes from the tour's current step to a later one, doing what each step asks for. */
async function tourTo(page, step) {
  const at = (n) => page.getByText(new RegExp(`^שלב ${n} מתוך`)).waitFor({ timeout: 15_000 })
  const current = async () => Number((await page.locator(".driver-popover-progress-text").innerText()).match(/\d+/)[0])
  for (let n = await current(); n < step; n++) {
    const next = page.getByRole("button", { name: "הבא", exact: true })
    if (await next.count()) await next.click()
    else await page.locator(".driver-active-element").click()
    await at(n + 1)
  }
  await page.waitForTimeout(500)
}

async function startFullTour(page) {
  await page.getByRole("button", { name: "עזרה" }).click()
  await page.getByRole("button", { name: "סיור מלא מההתחלה" }).click()
  await page.locator(".driver-popover").waitFor()
}

async function screenshots(browser, theme) {
  const { context, page } = await openDemo(browser, theme)
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${theme}-${name}.png`) })

  await shot("dashboard")
  await startFullTour(page)
  await tourTo(page, 7)
  await shot("tour")
  await page.keyboard.press("Escape")
  await openMonth(page, MONTH)
  await shot("month")

  await loadSampleAnalysis(page)
  await shot("analysis-banner")
  for (const [heading, name] of [
    ["מגמות לאורך זמן", "analysis-trends"],
    ["ניתוח לפי קטגוריות", "analysis-categories"],
    ["תקציב ותכנון", "analysis-budget"],
  ]) {
    await scrollToHeading(page, heading)
    await shot(name)
  }
  await context.close()
}

function toFrame(buffer) {
  const png = PNG.sync.read(buffer)
  // Box-filter downscale: each output pixel averages the source pixels it covers, so text stays legible.
  const scale = png.width / GIF_WIDTH
  const height = Math.round(png.height / scale)
  const rgba = new Uint8Array(GIF_WIDTH * height * 4)
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor(y * scale)
    const y1 = Math.min(png.height, Math.max(y0 + 1, Math.floor((y + 1) * scale)))
    for (let x = 0; x < GIF_WIDTH; x++) {
      const x0 = Math.floor(x * scale)
      const x1 = Math.min(png.width, Math.max(x0 + 1, Math.floor((x + 1) * scale)))
      const sum = [0, 0, 0, 0]
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const src = (sy * png.width + sx) * 4
          for (let k = 0; k < 4; k++) sum[k] += png.data[src + k]
        }
      }
      const count = (y1 - y0) * (x1 - x0)
      for (let k = 0; k < 4; k++) rgba[(y * GIF_WIDTH + x) * 4 + k] = Math.round(sum[k] / count)
    }
  }
  return { rgba, height }
}

async function tourGif(browser) {
  const { context, page } = await openDemo(browser, "light", { firstVisit: true })
  const frames = []
  const capture = async (delay) => frames.push({ ...toFrame(await page.screenshot()), delay })

  // The guided tour, with the sample data filled in.
  await capture(2200)
  await page.getByRole("button", { name: "התחל עם נתוני דוגמה" }).click()
  await page.locator(".driver-popover").waitFor()
  await settle(page)
  for (const step of [4, 5, 7, 8, 10, 11]) {
    await tourTo(page, step)
    await capture(2200)
  }
  await page.getByRole("button", { name: "דלג על ההדגמה" }).click()

  await page.goto(`${BASE_URL}/analysis`)
  await settle(page)
  await capture(1500)
  await page.getByRole("button", { name: "נסו עם נתוני דוגמה" }).click()
  await page.getByText("החודש האחרון בקובץ").waitFor({ timeout: 60_000 })
  await settle(page)
  await capture(2600)
  for (const heading of ["מגמות לאורך זמן", "ניתוח לפי קטגוריות", "ניתוח הכנסות", "תקציב ותכנון"]) {
    await scrollToHeading(page, heading)
    await capture(2200)
  }
  await context.close()

  const gif = GIFEncoder()
  for (const { rgba, height, delay } of frames) {
    const palette = quantize(rgba, 256)
    gif.writeFrame(applyPalette(rgba, palette), GIF_WIDTH, height, { palette, delay })
  }
  gif.finish()
  await writeFile(path.join(OUT, "tour.gif"), gif.bytes())
}

await mkdir(OUT, { recursive: true })
const browser = await chromium.launch()
try {
  await Promise.all([screenshots(browser, "light"), screenshots(browser, "dark"), tourGif(browser)])
  console.log(`Media written to ${OUT}`)
} finally {
  await browser.close()
}
