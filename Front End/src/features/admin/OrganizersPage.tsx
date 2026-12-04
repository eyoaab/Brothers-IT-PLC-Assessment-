import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { useEffect, useState } from 'react'
import { adminApi, queryKeys, type AdminOrganizer } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { ReviewDialog, type Decision } from '@/components/ui/ReviewDialog'
import { EmptyState } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/toastContext'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useListParams } from '@/hooks/useListParams'
import { formatDate } from '@/lib/format'

type StatusTab = 'pending' | 'approved' | 'rejected' | 'all'

export function OrganizersPage() {
  const queryClient = useQueryClient()
  const notify = useToast()
  const { values, page, setFilter, setPage } = useListParams(['status', 'search'] as const)
  const status = (values.status || 'pending') as StatusTab
  const [search, setSearch] = useState(values.search)
  const debounced = useDebouncedValue(search)
  useEffect(() => {
    if (debounced !== values.search) setFilter('search', debounced)
  }, [debounced, values.search, setFilter])
  const [review, setReview] = useState<{ organizer: AdminOrganizer; decision: Decision } | null>(null)

  const filters = { status: status === 'all' ? '' : status, search: values.search, page }
  const query = useQuery({ queryKey: queryKeys.admin.organizers(filters), queryFn: () => adminApi.organizers(filters), placeholderData: keepPreviousData })

  const decide = useMutation({
    mutationFn: ({ id, decision, notes }: { id: number; decision: Decision; notes: string }) =>
      decision === 'approve' ? adminApi.approveOrganizer(id, notes) : adminApi.rejectOrganizer(id, notes),
    onSuccess: (organizer) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'organizers'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      notify(`${organizer.organization_name} ${organizer.status}.`)
      setReview(null)
    },
  })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader title="Organizers" description="Review organizer applications. Only approved organizers can create events and sell tickets." />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Tabs
          tabs={[
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
            { value: 'all', label: 'All' },
          ]}
          value={status}
          onChange={(value) => setFilter('status', value)}
        />
        <div className="relative mb-5 w-full sm:w-72">
          <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 size-4.5 text-dim" />
          <Input type="search" aria-label="Search organizers" placeholder="Name or email" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="users" title={status === 'pending' ? 'No applications waiting' : 'No organizers'} />
            ) : (
              <>
                <Table
                  caption="Organizers"
                  rows={data.results}
                  rowKey={(o) => o.id}
                  columns={[
                    {
                      header: 'Organization',
                      cell: (o) => (
                        <div className="max-w-72">
                          <p className="font-medium text-ink">{o.organization_name}</p>
                          <p className="truncate text-xs text-dim">{o.description || o.website || '—'}</p>
                        </div>
                      ),
                    },
                    {
                      header: 'Contact',
                      hideOnMobile: true,
                      cell: (o) => (
                        <div>
                          <p>{o.user.email}</p>
                          <p className="text-xs text-dim">{o.contact_phone || o.user.phone_number || ''}</p>
                        </div>
                      ),
                    },
                    { header: 'Applied', hideOnMobile: true, cell: (o) => formatDate(o.created_at) },
                    { header: 'Status', cell: (o) => <StatusBadge status={o.status} /> },
                    {
                      header: 'Actions',
                      align: 'right',
                      cell: (o) => (
                        <div className="flex justify-end gap-1">
                          {o.status !== 'approved' && (
                            <Button size="sm" variant="success" onClick={() => setReview({ organizer: o, decision: 'approve' })}>
                              Approve
                            </Button>
                          )}
                          {o.status !== 'rejected' && (
                            <Button size="sm" variant="ghost" className="text-danger" onClick={() => setReview({ organizer: o, decision: 'reject' })}>
                              Reject
                            </Button>
                          )}
                        </div>
                      ),
                    },
                  ]}
                />
                <Pagination data={data} onPageChange={setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
      {review && (
        <ReviewDialog
          decision={review.decision}
          title={`${review.decision === 'approve' ? 'Approve' : 'Reject'} ${review.organizer.organization_name}?`}
          description={review.decision === 'approve' ? 'They will be able to create events and sell tickets.' : 'They will not be able to create events.'}
          pending={decide.isPending}
          error={decide.error}
          onConfirm={(notes) => decide.mutate({ id: review.organizer.id, decision: review.decision, notes })}
          onClose={() => {
            decide.reset()
            setReview(null)
          }}
        />
      )}
    </div>
  )
}
