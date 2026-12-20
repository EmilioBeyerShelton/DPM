import type { Area, AreaConfig, SubArea } from "@/types/workPlanTypes"
import type { TextNode } from "@/lib/workPlanMapper"
import { parseDate } from "@/lib/shiftMapper"

const DAYS_PER_WEEK = 7

/** Area ids indexed by Date.getDay() (0 = Sunday). */
const AREA_ID_BY_WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const TIME_SUM = /^\d+(,\d+)?$/

const centerX = (n: TextNode) => n.x + n.width / 2
const rightX = (n: TextNode) => n.x + n.width
const mid = (a: number, b: number) => (a + b) / 2

/**
 * Works out where everything is on the plan from its own labels, so the result
 * follows the table when it moves, is scaled, or its columns change width.
 *
 *  - columns: the weekly dates and the "Anf" / "Ende" / "Std." / "Ü-Anf" /
 *    "Ü-Std." headers, which appear once per day
 *  - rows:    the "Ü-Anf" header line and the hours printed below it
 *
 * Returns an AreaConfig in PDF points (y from the bottom of the page), or null
 * when the labels are not there as expected. It never guesses.
 */
export function detectAreas(textNodes: TextNode[]): AreaConfig | null {
  const nodes = textNodes.filter((n) => n.page === 1)

  /** Nodes matching the test, left to right; null unless there is one per day. */
  function perDay(test: (str: string) => boolean): TextNode[] | null {
    const found = nodes.filter((n) => test(n.str.trim()))
    return found.length === DAYS_PER_WEEK
      ? found.sort((a, b) => a.x - b.x)
      : null
  }

  const dates = perDay((s) => parseDate(s) !== undefined)
  const starts = perDay((s) => s === "Anf")
  const ends = perDay((s) => s === "Ende")
  const sums = perDay((s) => s === "Std.")
  const overStarts = perDay((s) => s === "Ü-Anf")
  const overSums = perDay((s) => s === "Ü-Std.")
  if (!dates || !starts || !ends || !sums || !overStarts || !overSums) {
    return null
  }

  // ── Columns ───────────────────────────────────────────────────────────────
  // The border between two days lies in the gap between their header labels.
  const borders: number[] = []
  for (let i = 1; i < DAYS_PER_WEEK; i++) {
    borders.push(mid(rightX(overSums[i - 1]), overStarts[i].x))
  }
  const left = overStarts[0].x - (borders[0] - rightX(overSums[0]))
  const right = rightX(overSums[6]) + (overStarts[6].x - borders[5])
  const edges = [left, ...borders, right]

  // ── Rows (baselines, y grows upwards) ─────────────────────────────────────
  const dateY = dates[0].y
  const headerY = starts[0].y
  const overHeaderY = overStarts[0].y

  // First line of hours under the header = working time, printed even on days
  // off ("0,00"). The status line ("F", "Standby") sits between the two.
  const workY = Math.max(
    ...nodes
      .filter(
        (n) =>
          n.y < overHeaderY &&
          centerX(n) > mid(centerX(ends[0]), centerX(sums[0])) &&
          centerX(n) < edges[1] &&
          TIME_SUM.test(n.str.trim())
      )
      .map((n) => n.y)
  )
  if (!Number.isFinite(workY) || dateY <= headerY) return null

  const rowH = (overHeaderY - workY) / 2
  const work = { bottom: workY - rowH / 2, top: workY + rowH / 2 }
  const status = { bottom: work.top, top: overHeaderY - rowH / 2 }

  // Show times: the first line below the dates. Free text may follow, down to
  // the "Status" line, which sits one row above "Anf" / "Ende".
  const eventsBottom = headerY + rowH * 1.5
  const showsY = Math.max(
    ...nodes
      .filter(
        (n) =>
          n.y < dateY - dates[0].height / 2 &&
          n.y > eventsBottom &&
          centerX(n) > left &&
          centerX(n) < right
      )
      .map((n) => n.y)
  )
  const hasShows = Number.isFinite(showsY)
  const dateBottom = hasShows ? mid(dateY, showsY) : dateY - rowH / 2

  const overtime = { bottom: work.bottom - rowH, top: work.bottom }
  const showsBottom = hasShows ? showsY - (dateBottom - showsY) : dateBottom
  const areaBottom = overtime.bottom
  const areaTop = dateY + rowH * 2

  // ── Boxes ─────────────────────────────────────────────────────────────────
  const boxes: Area[] = dates.map((dateNode, i) => {
    const x = edges[i]
    const w = edges[i + 1] - x
    const startEnd = mid(centerX(starts[i]), centerX(ends[i])) - x
    const endSum = mid(centerX(ends[i]), centerX(sums[i])) - x

    const sub = (
      id: string,
      row: { bottom: number; top: number },
      from = 0,
      to = w
    ): SubArea => ({
      id,
      x: from,
      y: row.bottom - areaBottom,
      w: to - from,
      h: row.top - row.bottom,
    })

    const subBoxes = [
      sub("day-name", { bottom: dateY + rowH / 2, top: areaTop }),
      sub("date", { bottom: dateBottom, top: dateY + rowH / 2 }),
      sub("start-time", work, 0, startEnd),
      sub("end-time", work, startEnd, endSum),
      sub("time-sum", work, endSum, w),
      sub("notes-2", status),
      sub("overtime-start", overtime, 0, startEnd),
      sub("overtime-end", overtime, startEnd, endSum),
      sub("overtime-sum", overtime, endSum, w),
    ]
    if (hasShows) {
      subBoxes.push(sub("notes", { bottom: showsBottom, top: dateBottom }))
    }
    if (showsBottom > eventsBottom) {
      subBoxes.push(sub("events", { bottom: eventsBottom, top: showsBottom }))
    }

    return {
      id: AREA_ID_BY_WEEKDAY[parseDate(dateNode.str)!.getDay()],
      x,
      y: areaBottom,
      w,
      h: areaTop - areaBottom,
      subBoxes,
    }
  })
  if (new Set(boxes.map((b) => b.id)).size !== DAYS_PER_WEEK) return null

  // Employee name: status line, between the "Nr." and "Add" columns.
  const nr = nodes.find((n) => n.str.trim() === "Nr.")
  const add = nodes.find((n) => n.str.trim() === "Add")
  if (nr && add) {
    boxes.unshift({
      id: "Employee",
      x: rightX(nr),
      y: status.bottom,
      w: add.x - rightX(nr),
      h: status.top - status.bottom,
    })
  }

  return { boxes }
}
