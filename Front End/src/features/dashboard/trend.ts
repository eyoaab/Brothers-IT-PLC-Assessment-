import type { SalesTrendPoint } from '@/api'
import { centsToDecimal, toCents } from '@/lib/format'

/** Helpers that turn the API's weekly sales trend into chart input. */

const weekLabel = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

export const trendLabels = (trend: SalesTrendPoint[]) => trend.map((week) => weekLabel.format(new Date(`${week.week_start}T00:00:00`)))

/** Sum decimal strings exactly (in cents) and return a decimal string. */
export const sumMoney = (amounts: string[]) => centsToDecimal(amounts.reduce((total, amount) => total + toCents(amount), 0))

/** Chart heights only: drawing needs numbers, the figures shown stay exact strings. */
export const plot = (amounts: string[]) => amounts.map((amount) => toCents(amount) / 100)

export const salesTotals = (trend: SalesTrendPoint[]) => plot(trend.map((week) => sumMoney([week.online, week.pos])))

export const bookingTrend = (trend: SalesTrendPoint[]) => trend.map((week) => week.bookings)

export const bookingCount = (trend: SalesTrendPoint[]) => trend.reduce((total, week) => total + week.bookings, 0)

export const channelTrend = (trend: SalesTrendPoint[], channel: 'online' | 'pos') => plot(trend.map((week) => week[channel]))
