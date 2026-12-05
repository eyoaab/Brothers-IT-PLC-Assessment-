import { zodResolver } from '@hookform/resolvers/zod'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { organizerFinanceApi, queryKeys, type PayoutAccount } from '@/api'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { Checkbox, SelectField, TextField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { Alert, EmptyState } from '@/components/ui/States'
import { useToast } from '@/components/ui/toastContext'
import { applyServerErrors } from '@/lib/forms'
import { formatMoney } from '@/lib/format'
import { PayoutsTable } from './PayoutsTable'

export function PayoutsPage() {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [page, setPage] = useState(1)
  const balance = useQuery({ queryKey: queryKeys.finance.balance, queryFn: organizerFinanceApi.balance })
  const accounts = useQuery({ queryKey: queryKeys.finance.payoutAccounts, queryFn: organizerFinanceApi.payoutAccounts })
  const payouts = useQuery({
    queryKey: queryKeys.finance.payouts('organizer', { page }),
    queryFn: () => organizerFinanceApi.payouts({ page }),
    placeholderData: keepPreviousData,
  })
  const cancel = useMutation({
    mutationFn: organizerFinanceApi.cancelPayout,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
      notify('Payout request withdrawn.')
    },
    onError: () => notify('This request can no longer be withdrawn.', 'error'),
  })

  usePageRecovery(payouts.error, page, setPage)
  return (
    <div>
      <PageHeader title="Payouts" description="Request your earnings. An administrator reviews every request." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Payout history" />
            <QueryView query={payouts}>
              {(data) =>
                data.results.length === 0 ? (
                  <EmptyState icon="wallet" title="No payout requests yet" message="Submit a request once you have an available balance." />
                ) : (
                  <>
                    <PayoutsTable
                      rows={data.results}
                      actions={(p) =>
                        p.status === 'pending' ? (
                          <Button variant="ghost" size="sm" loading={cancel.isPending && cancel.variables === p.id} onClick={() => cancel.mutate(p.id)}>
                            Withdraw
                          </Button>
                        ) : null
                      }
                    />
                    <Pagination data={data} onPageChange={setPage} />
                  </>
                )
              }
            </QueryView>
          </Card>
          <QueryView query={accounts}>{(data) => <PayoutAccounts accounts={data.results} />}</QueryView>
        </div>
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader title="Request a payout" />
            <CardBody>
              {balance.data && accounts.data ? (
                <PayoutRequestForm available={balance.data.available_balance} currency={balance.data.currency} accounts={accounts.data.results.filter((a) => a.is_active !== false)} />
              ) : (
                <p className="text-sm text-dim">Loading…</p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}

const requestSchema = z.object({
  payout_account: z.string().min(1, 'Choose where to send the money.'),
  amount: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Enter an amount like 1500 or 1500.50.'),
})
type RequestValues = z.infer<typeof requestSchema>

export function PayoutRequestForm({ available, currency, accounts }: { available: string; currency: string; accounts: PayoutAccount[] }) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [banner, setBanner] = useState<string[]>([])
  const defaultAccount = accounts.find((a) => a.is_default) ?? accounts[0]
  const form = useForm<RequestValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: { payout_account: defaultAccount ? String(defaultAccount.id) : '', amount: '' },
  })
  const submit = useMutation({
    mutationFn: (values: RequestValues) => organizerFinanceApi.requestPayout(Number(values.payout_account), values.amount),
    onSuccess: (payout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      notify(`Payout of ${formatMoney(payout.amount, currency)} requested.`)
      form.reset({ payout_account: form.getValues('payout_account'), amount: '' })
    },
    onError: (error) => setBanner(applyServerErrors(error, form.setError, ['payout_account', 'amount'])),
  })

  if (accounts.length === 0) {
    return <Alert tone="info">Add a payout account first. Requests are paid to one of your registered accounts.</Alert>
  }

  return (
    <form
      onSubmit={form.handleSubmit((values) => {
        setBanner([])
        submit.mutate(values)
      })}
      className="space-y-4"
      noValidate
    >
      <div className="rounded-xl bg-surface-2 px-4 py-3">
        <p className="text-xs text-dim">Available balance</p>
        <p className="text-xl font-semibold tabular-nums">{formatMoney(available, currency)}</p>
      </div>
      {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
      <SelectField label="Payout account" error={form.formState.errors.payout_account?.message} {...form.register('payout_account')}>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.provider_name} · {a.account_number}
          </option>
        ))}
      </SelectField>
      <TextField
        label={`Amount (${currency})`}
        inputMode="decimal"
        placeholder="0.00"
        error={form.formState.errors.amount?.message}
        hint="The server checks the amount against your available balance."
        {...form.register('amount')}
      />
      <Button type="submit" block loading={submit.isPending}>
        Submit request
      </Button>
    </form>
  )
}

function PayoutAccounts({ accounts }: { accounts: PayoutAccount[] }) {
  const [editing, setEditing] = useState<PayoutAccount | 'new' | null>(null)
  return (
    <Card>
      <CardHeader
        title="Payout accounts"
        description="Bank or mobile-money accounts that receive your payouts."
        actions={
          <Button size="sm" variant="secondary" onClick={() => setEditing('new')}>
            <Icon name="plus" className="size-4" />
            Add account
          </Button>
        }
      />
      {accounts.length === 0 ? (
        <EmptyState icon="wallet" title="No payout accounts" message="Add the account you want to be paid to." />
      ) : (
        <ul className="divide-y divide-line">
          {accounts.map((account) => (
            <li key={account.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium text-ink">
                  {account.provider_name}
                  {account.is_default && <Badge tone="blue">Default</Badge>}
                  {account.is_active === false && <Badge>Inactive</Badge>}
                </p>
                <p className="text-xs text-dim">
                  {account.account_name} · {account.account_number} · {account.method === 'mobile_money' ? 'Mobile money' : 'Bank'}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setEditing(account)}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editing && <PayoutAccountDialog account={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </Card>
  )
}

const accountSchema = z.object({
  method: z.enum(['bank', 'mobile_money']),
  provider_name: z.string().min(2, 'Bank or provider name.').max(100),
  account_name: z.string().min(2, 'Name on the account.').max(150),
  account_number: z.string().min(4, 'Account or phone number.').max(50),
  is_default: z.boolean(),
  is_active: z.boolean(),
})
type AccountValues = z.infer<typeof accountSchema>

function PayoutAccountDialog({ account, onClose }: { account?: PayoutAccount; onClose: () => void }) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [banner, setBanner] = useState<string[]>([])
  const form = useForm<AccountValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      method: account?.method ?? 'bank',
      provider_name: account?.provider_name ?? '',
      account_name: account?.account_name ?? '',
      account_number: account?.account_number ?? '',
      is_default: account?.is_default ?? false,
      is_active: account?.is_active ?? true,
    },
  })
  const errors = form.formState.errors
  const save = useMutation({
    mutationFn: (values: AccountValues) => (account ? organizerFinanceApi.updatePayoutAccount(account.id, values) : organizerFinanceApi.createPayoutAccount(values)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.payoutAccounts })
      notify(account ? 'Payout account updated.' : 'Payout account added.')
      onClose()
    },
    onError: (error) => setBanner(applyServerErrors(error, form.setError, Object.keys(accountSchema.shape))),
  })
  const submit = form.handleSubmit((values) => {
    setBanner([])
    save.mutate(values)
  })
  return (
    <Dialog
      open
      onClose={onClose}
      title={account ? 'Edit payout account' : 'Add payout account'}
      icon="wallet"
      description="Where approved payouts are sent: a bank account or mobile money."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
        <SelectField label="Type" {...form.register('method')}>
          <option value="bank">Bank account</option>
          <option value="mobile_money">Mobile money</option>
        </SelectField>
        <TextField label="Bank / provider" placeholder="Commercial Bank of Ethiopia, telebirr…" error={errors.provider_name?.message} {...form.register('provider_name')} />
        <TextField label="Account name" error={errors.account_name?.message} {...form.register('account_name')} />
        <TextField label="Account number" error={errors.account_number?.message} {...form.register('account_number')} />
        <Checkbox label="Use as default" {...form.register('is_default')} />
        {account && <Checkbox label="Active" {...form.register('is_active')} />}
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}
