import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { useState } from 'react'
import { adminFinanceApi, queryKeys, type PayoutRequest } from '@/api'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { ReviewDialog, type Decision } from '@/components/ui/ReviewDialog'
import { EmptyState } from '@/components/ui/States'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/toastContext'
import { useListParams } from '@/hooks/useListParams'
import { formatMoney } from '@/lib/format'
import { PayoutsTable } from '../finance/PayoutsTable'

type StatusTab = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'all'

export function AdminPayoutsPage() {
  const queryClient = useQueryClient()
  const notify = useToast()
  const { values, page, setFilter, setPage } = useListParams(['status'] as const)
  const status = (values.status || 'pending') as StatusTab
  const [review, setReview] = useState<{ payout: PayoutRequest; decision: Decision } | null>(null)
  const filters = { status: status === 'all' ? '' : status, page }
  const query = useQuery({ queryKey: queryKeys.finance.payouts('admin', filters), queryFn: () => adminFinanceApi.payouts(filters), placeholderData: keepPreviousData })

  const decide = useMutation({
    mutationFn: ({ id, decision, notes }: { id: number; decision: Decision; notes: string }) =>
      decision === 'approve' ? adminFinanceApi.approvePayout(id, notes) : adminFinanceApi.rejectPayout(id, notes),
    onSuccess: (payout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      notify(`Payout #${payout.id} ${payout.status}.`)
      setReview(null)
    },
  })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader title="Payout requests" description="Approving writes a single payout entry to the organizer's ledger; rejecting leaves the balance untouched." />
      <Tabs
        tabs={[
          { value: 'pending', label: 'Pending' },
          { value: 'approved', label: 'Approved' },
          { value: 'rejected', label: 'Rejected' },
          { value: 'cancelled', label: 'Withdrawn' },
          { value: 'all', label: 'All' },
        ]}
        value={status}
        onChange={(value) => setFilter('status', value)}
      />
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="wallet" title={status === 'pending' ? 'Nothing to review' : 'No payout requests'} />
            ) : (
              <>
                <PayoutsTable
                  rows={data.results}
                  showOrganizer
                  actions={(p) =>
                    p.status === 'pending' ? (
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="success" onClick={() => setReview({ payout: p, decision: 'approve' })}>
                          Approve
                        </Button>
                        <Button size="sm" variant="ghost" className="text-danger" onClick={() => setReview({ payout: p, decision: 'reject' })}>
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-dim">{p.reviewed_by ?? ''}</span>
                    )
                  }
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
          title={`${review.decision === 'approve' ? 'Approve' : 'Reject'} ${formatMoney(review.payout.amount)} for ${review.payout.organizer_name}?`}
          description={
            review.decision === 'approve'
              ? `Paid to ${review.payout.payout_account_detail.provider_name} · ${review.payout.payout_account_detail.account_number}. The balance is re-checked on approval.`
              : 'The amount becomes available to the organizer again.'
          }
          pending={decide.isPending}
          error={decide.error}
          onConfirm={(notes) => decide.mutate({ id: review.payout.id, decision: review.decision, notes })}
          onClose={() => {
            decide.reset()
            setReview(null)
          }}
        />
      )}
    </div>
  )
}
