import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { adminFinanceApi, queryKeys, type PlatformSettings } from '@/api'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { TextField } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryView } from '@/components/ui/QueryView'
import { Alert } from '@/components/ui/States'
import { useToast } from '@/components/ui/toastContext'
import { applyServerErrors } from '@/lib/forms'
import { formatDateTime } from '@/lib/format'

const decimal = (message: string) => z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, message)
const schema = z.object({
  platform_fee_percent: decimal('A percentage like 5 or 7.5.'),
  platform_fee_fixed: decimal('An amount like 0 or 10.00.'),
  minimum_payout_amount: decimal('An amount like 100.00.'),
  currency: z.string().length(3, 'Three-letter code, e.g. ETB.').toUpperCase(),
})
type Values = z.infer<typeof schema>

export function SettingsPage() {
  const query = useQuery({ queryKey: queryKeys.finance.settings, queryFn: adminFinanceApi.settings })
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Platform settings" description="Fees apply to sales made after a change; past ledger entries are never recalculated." />
      <QueryView query={query}>{(settings) => <SettingsForm settings={settings} />}</QueryView>
    </div>
  )
}

function SettingsForm({ settings }: { settings: PlatformSettings }) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [banner, setBanner] = useState<string[]>([])
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      platform_fee_percent: settings.platform_fee_percent ?? '0',
      platform_fee_fixed: settings.platform_fee_fixed ?? '0',
      minimum_payout_amount: settings.minimum_payout_amount ?? '0',
      currency: settings.currency ?? 'ETB',
    },
  })
  const errors = form.formState.errors
  const save = useMutation({
    mutationFn: adminFinanceApi.updateSettings,
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.finance.settings, saved)
      notify('Settings saved.')
    },
    onError: (error) => setBanner(applyServerErrors(error, form.setError, Object.keys(schema.shape))),
  })
  return (
    <Card>
      <CardBody>
        <form
          onSubmit={form.handleSubmit((values) => {
            setBanner([])
            save.mutate(values)
          })}
          className="space-y-5"
          noValidate
        >
          {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Platform fee (%)" inputMode="decimal" hint="Percentage of each sale." error={errors.platform_fee_percent?.message} {...form.register('platform_fee_percent')} />
            <TextField label="Fixed fee per ticket" inputMode="decimal" hint="Added per ticket sold." error={errors.platform_fee_fixed?.message} {...form.register('platform_fee_fixed')} />
            <TextField label="Minimum payout" inputMode="decimal" error={errors.minimum_payout_amount?.message} {...form.register('minimum_payout_amount')} />
            <TextField label="Currency" maxLength={3} error={errors.currency?.message} {...form.register('currency')} />
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <p className="text-xs text-slate-500">
              Last changed {formatDateTime(settings.updated_at)}
              {settings.updated_by ? ` by ${settings.updated_by}` : ''}
            </p>
            <Button type="submit" loading={save.isPending}>
              Save settings
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}
