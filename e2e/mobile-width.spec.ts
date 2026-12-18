import { test, expect, type Page } from '@playwright/test'

/**
 * Every main page must fit a phone screen. A page fails when visible content
 * runs past the right edge of the 375 px screen, whether that makes the page
 * scroll sideways or gets cut off by a container. Content inside a box that
 * is meant to scroll sideways (like the recruitment board) is fine.
 */

const EMAIL = process.env.E2E_EMAIL
const PASSWORD = process.env.E2E_PASSWORD
const SLUG = process.env.E2E_SLUG || 'qa-teszt-kft'

const PUBLIC_PAGES = ['/', '/pricing', '/signup', '/job-assistant']

const ALL_SIGNED_IN_PAGES = [
  'Home',
  'time-clock',
  'time-clock/manager',
  'absences',
  'absences/calendar',
  'performance',
  'performance/team',
  'openedpositions',
  'openedpositions/analytics',
  'medical-certificate/list',
  'medical-certificate/upload',
  'happiness-dashboard',
  'users-creation',
  'tickets',
  'subscription',
]

// E2E_PAGES=happiness-dashboard,users-creation checks only those pages.
const SIGNED_IN_PAGES = process.env.E2E_PAGES
  ? process.env.E2E_PAGES.split(',').map((p) => p.trim()).filter(Boolean)
  : ALL_SIGNED_IN_PAGES

/** Waits for the page to settle, then lists visible content past the screen edge. */
async function measure(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
  // Loading spinners are replaced by the real content after data arrives.
  await page.waitForTimeout(1500)
  // Compare with the phone's real width, not window.innerWidth: a phone
  // browser zooms out to fit a page that is too wide, and innerWidth then
  // grows with it (502 px instead of 375), hiding the problem.
  const phoneWidth = page.viewportSize()!.width
  return page.evaluate((width) => {
    const scrollWidth = document.documentElement.scrollWidth
    const offenders: string[] = []
    document.querySelectorAll('body *').forEach((el) => {
      const r = el.getBoundingClientRect()
      // Tiny or empty boxes (screen-reader-only text, focus traps) don't count.
      if (r.width < 4 || r.height < 4 || r.right <= width + 1) return
      const style = getComputedStyle(el)
      if (style.position === 'fixed' || style.visibility === 'hidden' || style.opacity === '0') return
      // Only leaf-ish elements: text, controls and images, not wrappers.
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
      const isControl = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|IMG|svg)$/.test(el.tagName)
      if (!hasText && !isControl) return
      // Fine when it sits in a box made to scroll sideways.
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p !== document.documentElement && p !== document.body) return
      }
      const text = (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)
      offenders.push(`<${el.tagName.toLowerCase()}> "${text}" ends at ${Math.round(r.right)}px`)
    })
    return { width, scrollWidth, offenders }
  }, phoneWidth)
}

function problems(r: { width: number; scrollWidth: number; offenders: string[] }): string | null {
  if (r.offenders.length === 0 && r.scrollWidth <= r.width + 1) return null
  const lines = r.offenders.slice(0, 8).join('\n    ')
  return `${r.scrollWidth}px wide on a ${r.width}px phone; ${r.offenders.length} element(s) past the edge:\n    ${lines}`
}

async function expectFitsPhone(page: Page, path: string) {
  const p = problems(await measure(page))
  expect(p, `${path}: ${p}`).toBeNull()
}

test.describe('public pages fit a phone', () => {
  for (const path of PUBLIC_PAGES) {
    test(path, async ({ page }) => {
      await page.goto(path)
      await expectFitsPhone(page, path)
    })
  }

  test(`/jobs/${SLUG}/openedpositions (candidate view)`, async ({ page }) => {
    await page.goto(`/jobs/${SLUG}/openedpositions`)
    await expectFitsPhone(page, `/jobs/${SLUG}/openedpositions`)
  })
})

test.describe('signed-in pages fit a phone', () => {
  test.skip(!EMAIL || !PASSWORD, 'Set E2E_EMAIL and E2E_PASSWORD to check signed-in pages')

  test('all main pages', async ({ page }) => {
    test.setTimeout(300_000)
    await page.goto(`/jobs/${SLUG}/Home`)
    await page.getByRole('button', { name: 'Bejelentkezés' }).first().click()
    await page.locator('input[type="email"]').fill(EMAIL!)
    await page.locator('input[type="password"]').fill(PASSWORD!)
    await page.locator('input[type="password"]').press('Enter')
    await expect(page.locator('input[type="password"]')).toHaveCount(0, { timeout: 30_000 })

    const failures: string[] = []
    for (const sub of SIGNED_IN_PAGES) {
      const path = `/jobs/${SLUG}/${sub}`
      await page.goto(path)
      const p = problems(await measure(page))
      if (process.env.E2E_SCREENSHOTS) {
        await page.screenshot({ path: `test-results/mobile-${sub.replace(/\//g, '_')}.png` })
      }
      if (p) failures.push(`${path}: ${p}`)
    }
    expect(failures, `Pages wider than the phone:\n${failures.join('\n')}`).toEqual([])
  })
})
