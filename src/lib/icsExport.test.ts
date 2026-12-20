import { describe, expect, it } from "vitest"
import { generateIcs } from "./icsExport"

function ics(title: string, notes: string) {
  const startTime = new Date(2026, 8, 17, 12, 30)
  const endTime = new Date(2026, 8, 17, 22, 30)
  return generateIcs([
    { key: "thu", label: "Do", shift: { startTime, endTime, title, notes } },
  ])
}

describe("generateIcs", () => {
  it("escapes line breaks and special characters", () => {
    const out = ics("Arbeiten, Flora", "Cleaning\nStunden: 10,00; ok")
    expect(out).toContain("SUMMARY:Arbeiten\\, Flora\r\n")
    expect(out).toContain("DESCRIPTION:Cleaning\\nStunden: 10\\,00\\; ok\r\n")
  })

  it("folds long lines at 75 bytes without losing text", () => {
    const notes = "Bühnenprobe für Überstunden ".repeat(8).trim()
    const out = ics("Titel", notes)
    for (const line of out.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    }
    expect(out.replaceAll("\r\n ", "")).toContain(`DESCRIPTION:${notes}`)
  })
})
