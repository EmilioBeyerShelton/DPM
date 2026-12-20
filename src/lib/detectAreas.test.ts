import { describe, expect, it } from "vitest"
import { detectAreas } from "./detectAreas"
import { mapTextNodesToWorkPlan, type TextNode } from "./workPlanMapper"

interface Layout {
  left: number
  dateY: number
  widths: number[]
  scale: number
  /** Extra empty lines between the show times and the column headers */
  gap: number
}

const ORIGINAL: Layout = {
  left: 138,
  dateY: 330,
  widths: Array(7).fill(76.5),
  scale: 1,
  gap: 0,
}

const WEEK = [
  ["14. September 2026", "spielfrei-~-", "F", "", "", "0,00"],
  ["15. September 2026", "-~18:30-21:30", "", "12:30", "21:30", "9,00"],
  ["16. September 2026", "-~18:30-21:30", "F", "", "", "0,00"],
  ["17. September 2026", "-~19:30-22:30", "", "12:30", "22:30", "10,00"],
  ["18. September 2026", "-~19:30-22:30", "", "16:30", "22:30", "6,00"],
  [
    "19. September 2026",
    "14:30-17:30~19:30-22:30",
    "",
    "12:30",
    "22:30",
    "10,00",
  ],
  [
    "20. September 2026",
    "14:00-17:00~19:00-22:00",
    "Standby",
    "12:00",
    "17:00",
    "5,00",
  ],
]

/** Text nodes of a plan, every cell centred, like the Excel export. */
function plan(layout: Partial<Layout> = {}, week = WEEK): TextNode[] {
  const { left, dateY, widths, scale, gap } = { ...ORIGINAL, ...layout }
  const nodes: TextNode[] = []
  function put(str: string, cx: number, y: number, size = 5.5) {
    if (!str) return
    const width = str.length * size * 0.48
    nodes.push({
      page: 1,
      str,
      x: Math.round((cx - width / 2) * scale),
      y: Math.round(y * scale),
      width: Math.round(width * scale),
      height: Math.round(size * scale),
    })
  }

  const headY = dateY - 44 - gap
  put("Nr.", left - 75, headY + 7.5, 4)
  put("Add", left - 10, headY + 7.5, 4)
  put("Beyer Shelton", left - 51, headY - 15.6)
  put("40", left - 10, headY - 23)

  let x = left
  week.forEach(([date, shows, status, start, end, sum], i) => {
    const w = widths[i]
    const [a, b, c, all] = [0.17, 0.51, 0.84, 0.5].map((f) => x + w * f)
    put("Wochentag", all, dateY + 7)
    put(date, all, dateY, 6)
    put(shows, all, dateY - 7)
    put("Status", c, headY + 7, 5)
    put("Anf", a, headY)
    put("Ende", b, headY)
    put("Std.", c, headY)
    put("Ü-Anf", a, headY - 7, 5)
    put("Ü-End", b, headY - 7, 5)
    put("Ü-Std.", c, headY - 7, 5)
    if (i === 3) {
      put("Kids Flug Cleaning", all, dateY - 22.5)
      put("15-17 Uhr", all, dateY - 30)
    }
    put(status, all, headY - 15)
    put(start, a, headY - 22)
    put(end, b, headY - 22)
    put(sum, c, headY - 22.5)
    put("0,00", c, headY - 30, 5)
    x += w
  })
  put("40,00", x + 15, headY - 18, 6)
  return nodes
}

function read(nodes: TextNode[]) {
  const config = detectAreas(nodes)
  expect(config).not.toBeNull()
  return mapTextNodesToWorkPlan(nodes, config!, 595)
}

describe("detectAreas", () => {
  it("reads every field of the week", () => {
    const { employee, schedule } = read(plan())
    expect(employee).toBe("Beyer Shelton")
    const keys = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const
    const rows = keys.map((k) => {
      const d = schedule[k]!
      return [d.date, d.notes, d.notes2, d.startTime, d.endTime, d.timeSum]
    })
    expect(rows).toEqual(WEEK.map((r) => r.map((v) => v || undefined)))
  })

  it("reads the free text, day name and overtime", () => {
    const { schedule } = read(plan())
    expect(schedule.thu).toMatchObject({
      dayName: "Wochentag",
      events: "Kids Flug Cleaning\n15-17 Uhr",
      overtimeSum: "0,00",
    })
    expect(schedule.fri!.events).toBeUndefined()
  })

  it.each<[string, Partial<Layout>]>([
    ["moved", { left: 210, dateY: 480 }],
    ["enlarged", { scale: 1.6 }],
    ["shrunk", { scale: 0.75 }],
    ["uneven columns", { widths: [70, 120, 80, 95, 76, 140, 100] }],
    ["taller header", { gap: 25 }],
  ])("gives the same result when the table is %s", (_name, layout) => {
    expect(read(plan(layout))).toEqual(read(plan()))
  })

  it("returns null when a label is missing", () => {
    const nodes = plan()
    nodes.splice(
      nodes.findIndex((n) => n.str === "Ende"),
      1
    )
    expect(detectAreas(nodes)).toBeNull()
  })

  it("returns null for an unrelated PDF", () => {
    expect(detectAreas([])).toBeNull()
  })
})
