import { useNavigate } from 'react-router-dom'
import type { Booking } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { Table, type Column } from '@/components/ui/Table'
import { formatDateTime, formatMoney } from '@/lib/format'

type ColumnKey = 'reference' | 'event' | 'customer' | 'channel' | 'seller' | 'tickets' | 'total' | 'status' | 'date'

const ALL: Record<ColumnKey, Column<Booking>> = {
  reference: { header: 'Reference', cell: (b) => <span className="font-mono text-xs font-medium text-slate-900">{b.reference}</span> },
  event: { header: 'Event', cell: (b) => <span className="block max-w-56 truncate">{b.event.title}</span> },
  customer: { header: 'Customer', hideOnMobile: true, cell: (b) => b.customer_name || b.customer_email || '—' },
  channel: { header: 'Channel', hideOnMobile: true, cell: (b) => <StatusBadge status={b.channel} /> },
  seller: { header: 'Sold by', hideOnMobile: true, cell: (b) => b.point_of_sale_name || 'Online' },
  tickets: { header: 'Tickets', align: 'right', hideOnMobile: true, cell: (b) => b.ticket_count },
  total: { header: 'Total', align: 'right', cell: (b) => formatMoney(b.total_amount) },
  status: { header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
  date: { header: 'Date', hideOnMobile: true, cell: (b) => <span className="whitespace-nowrap">{formatDateTime(b.created_at)}</span> },
}

export function BookingsTable({ bookings, columns }: { bookings: Booking[]; columns: ColumnKey[] }) {
  const navigate = useNavigate()
  return (
    <Table
      caption="Bookings"
      rows={bookings}
      rowKey={(b) => b.id}
      onRowClick={(b) => navigate(`/app/bookings/${b.id}`)}
      columns={columns.map((key) => ALL[key])}
    />
  )
}
