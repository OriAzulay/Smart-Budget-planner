"use client"

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { useTheme } from "@/components/theme/ThemeProvider"
import { CategoryStat, MonthStat } from "@/lib/analysis/analyze"
import { formatMoney, formatPercent } from "./format"

// Recharts takes colors as props, so mirror the theme tokens here.
const chartColors = {
  light: {
    income: "#2A9D8F",
    expense: "#E05D5D",
    primary: "#F4845F",
    fixed: "#2A78D6",
    variable: "#EB6834",
    grid: "#F3DCCB",
    axis: "#7A8B91",
    surface: "#FFFFFF",
    tooltipBg: "#1F4E5F",
    tooltipBorder: "#1F4E5F",
    tooltipText: "#FFF4EA",
  },
  dark: {
    income: "#22D3EE",
    expense: "#FF6B8B",
    primary: "#7C5CFF",
    fixed: "#3987E5",
    variable: "#D95926",
    grid: "#252D5C",
    axis: "#8A90B8",
    surface: "#151B38",
    tooltipBg: "#151B38",
    tooltipBorder: "#252D5C",
    tooltipText: "#E6E8F5",
  },
}

function useChartColors() {
  return chartColors[useTheme().theme]
}

const compact = (n: number) =>
  Math.abs(n) >= 1000 ? `${Math.round(n / 100) / 10}K` : String(Math.round(n))

function useTooltipProps() {
  const colors = useChartColors()
  return {
    contentStyle: {
      backgroundColor: colors.tooltipBg,
      border: `1px solid ${colors.tooltipBorder}`,
      borderRadius: "8px",
      direction: "rtl" as const,
      textAlign: "right" as const,
    },
    labelStyle: { color: colors.tooltipText, fontWeight: 600 },
    itemStyle: { color: colors.tooltipText },
    formatter: (value: number) => formatMoney(value),
  }
}

function ChartFrame({ height = 280, children }: { height?: number; children: React.ReactElement }) {
  return (
    <div dir="ltr" className="w-full">
      <ResponsiveContainer width="100%" height={height}>
        {children}
      </ResponsiveContainer>
    </div>
  )
}

const legendStyle = { direction: "rtl" as const, fontSize: 13 }

export function IncomeExpenseChart({ months }: { months: MonthStat[] }) {
  const colors = useChartColors()
  const tooltip = useTooltipProps()
  const data = months.map((m) => ({
    name: m.shortLabel,
    income: m.income,
    expenses: m.expenses,
    unusual: !!m.unusualMonth,
  }))

  return (
    <ChartFrame height={300}>
      <LineChart data={data} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
        <XAxis dataKey="name" stroke={colors.axis} tickLine={false} fontSize={11} interval={0} padding={{ left: 12, right: 24 }} />
        <YAxis stroke={colors.axis} tickFormatter={compact} tickLine={false} axisLine={false} fontSize={12} width={48} />
        <Tooltip {...tooltip} />
        <Legend wrapperStyle={legendStyle} />
        <Line isAnimationActive={false} type="monotone" dataKey="income" name="הכנסות" stroke={colors.income} strokeWidth={2} dot={{ r: 4, fill: colors.income }} activeDot={{ r: 6 }} />
        <Line isAnimationActive={false}
          type="monotone"
          dataKey="expenses"
          name="הוצאות"
          stroke={colors.expense}
          strokeWidth={2}
          activeDot={{ r: 6 }}
          dot={(props: { cx?: number; cy?: number; index?: number; payload?: { unusual: boolean } }) =>
            props.payload?.unusual ? (
              <circle key={props.index} cx={props.cx} cy={props.cy} r={7} fill={colors.expense} stroke={colors.surface} strokeWidth={2} />
            ) : (
              <circle key={props.index} cx={props.cx} cy={props.cy} r={4} fill={colors.expense} />
            )
          }
        />
      </LineChart>
    </ChartFrame>
  )
}

export function SingleLineChart({
  data,
  name,
  height = 240,
}: {
  data: { name: string; value: number }[]
  name: string
  height?: number
}) {
  const colors = useChartColors()
  const tooltip = useTooltipProps()

  return (
    <ChartFrame height={height}>
      <LineChart data={data} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
        <XAxis dataKey="name" stroke={colors.axis} tickLine={false} fontSize={11} interval="preserveStartEnd" minTickGap={6} padding={{ left: 12, right: 24 }} />
        <YAxis stroke={colors.axis} tickFormatter={compact} tickLine={false} axisLine={false} fontSize={12} width={48} domain={["auto", "auto"]} />
        <Tooltip {...tooltip} />
        <Line isAnimationActive={false} type="monotone" dataKey="value" name={name} stroke={colors.primary} strokeWidth={2} dot={{ r: 4, fill: colors.primary }} activeDot={{ r: 6 }} />
      </LineChart>
    </ChartFrame>
  )
}

// Plain HTML rather than Recharts: horizontal bars growing from the right collide with
// their own labels there, and here every value is always visible without hovering.
export function CategoryBarsChart({ categories }: { categories: CategoryStat[] }) {
  const max = Math.max(...categories.map((c) => c.average), 1)

  return (
    <ul className="space-y-2.5">
      {categories.map((c) => (
        <li key={c.name} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-2 text-sm">
          <span className="truncate" title={c.name}>
            {c.name}
          </span>
          <span className="h-5 min-w-0" aria-hidden="true">
            <span
              className="block h-full rounded-l bg-primary"
              style={{ width: `${Math.max((c.average / max) * 100, 1)}%` }}
            />
          </span>
          <span className="tabular-nums text-muted-foreground whitespace-nowrap text-xs">
            {formatMoney(c.average)} · {formatPercent(c.share)}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function FixedVariableChart({ months }: { months: MonthStat[] }) {
  const colors = useChartColors()
  const tooltip = useTooltipProps()
  const data = months
    .filter((m) => m.hasDetail)
    .map((m) => ({ name: m.shortLabel, fixed: m.fixed, variable: m.variable }))

  return (
    <ChartFrame>
      <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }} barCategoryGap="30%">
        <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
        <XAxis dataKey="name" stroke={colors.axis} tickLine={false} fontSize={11} interval={0} />
        <YAxis stroke={colors.axis} tickFormatter={compact} tickLine={false} axisLine={false} fontSize={12} width={48} />
        <Tooltip {...tooltip} cursor={{ fill: colors.grid, opacity: 0.4 }} />
        <Legend wrapperStyle={legendStyle} />
        <Bar isAnimationActive={false} dataKey="fixed" name="קבועות" stackId="a" fill={colors.fixed} stroke={colors.surface} strokeWidth={2} />
        <Bar isAnimationActive={false} dataKey="variable" name="משתנות" stackId="a" fill={colors.variable} stroke={colors.surface} strokeWidth={2} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFrame>
  )
}

export function IncomeBarsChart({ months, median }: { months: MonthStat[]; median: number }) {
  const colors = useChartColors()
  const tooltip = useTooltipProps()
  const data = months.map((m) => ({ name: m.shortLabel, value: m.income }))

  return (
    <ChartFrame height={240}>
      <BarChart data={data} margin={{ top: 20, right: 16, left: 0, bottom: 0 }} barCategoryGap="30%">
        <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
        <XAxis dataKey="name" stroke={colors.axis} tickLine={false} fontSize={11} interval={0} />
        <YAxis stroke={colors.axis} tickFormatter={compact} tickLine={false} axisLine={false} fontSize={12} width={48} />
        <Tooltip {...tooltip} cursor={{ fill: colors.grid, opacity: 0.4 }} />
        <Bar isAnimationActive={false} dataKey="value" name="הכנסה" fill={colors.income} radius={[4, 4, 0, 0]} />
        <ReferenceLine
          y={median}
          stroke={colors.axis}
          strokeDasharray="4 4"
          label={{ value: `חציון ${formatMoney(median)}`, position: "insideTopRight", fill: colors.axis, fontSize: 12 }}
        />
      </BarChart>
    </ChartFrame>
  )
}
