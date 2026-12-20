export interface DayEntry {
  date?: string
  startTime?: string
  endTime?: string
  timeSum?: string
  /** Show times, e.g. "14:30-17:30~19:30-22:30" */
  notes?: string
  /** Status line, e.g. "F" or "Standby" */
  notes2?: string
  /** Weekday or the name of a holiday, e.g. "Silvester" */
  dayName?: string
  /** Free text below the show times, one line per line in the PDF */
  events?: string
  overtimeStart?: string
  overtimeEnd?: string
  overtimeSum?: string
}

export interface ShiftDTO {
  date?: Date
  startTime?: Date
  endTime?: Date
  timeSum?: number
  /** ICS event title (VEVENT SUMMARY). */
  title?: string
  /** ICS event description (VEVENT DESCRIPTION), may span several lines. */
  notes?: string
}

export interface WorkPlanEntry {
  employee?: string
  schedule: Partial<
    Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", DayEntry>
  >
  notes?: string
}

export interface SubArea {
  id: string
  /** X offset relative to the parent area's origin */
  x: number
  /**
   * Y offset relative to the parent area's origin, in the same
   * up/down convention as the parent (y from top for legacy canvas-pixel
   * configs, y from bottom for PDF-point configs).
   */
  y: number
  w: number
  h: number
}

export interface Area {
  id: string
  /** X position in PDF points from left */
  x: number
  /** Y position in PDF points from top of page */
  y: number
  w: number
  h: number
  subBoxes?: SubArea[]
}

export interface AreaConfig {
  /**
   * Present when coordinates are canvas pixels from BoundingBoxEditor.
   * Contains the CSS render width used when boxes were drawn.
   * If absent, x/y/w/h are already in PDF points.
   */
  pdfWidth?: number
  /** PDF page native width in points (required when pdfWidth is present) */
  pageNativeWidth?: number
  /** PDF page native height in points (required when pdfWidth is present) */
  pageNativeHeight?: number
  boxes: Area[]
}
