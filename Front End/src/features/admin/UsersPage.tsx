import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { useEffect, useState } from 'react'
import { adminApi, queryKeys, type Role } from '@/api'
import { ROLE_LABELS } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useAuth'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { useToast } from '@/components/ui/toastContext'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useListParams } from '@/hooks/useListParams'
import { formatDate } from '@/lib/format'

export function UsersPage() {
  const me = useCurrentUser()
  const queryClient = useQueryClient()
  const notify = useToast()
  const { values, page, setFilter, setPage } = useListParams(['search', 'role', 'is_active'] as const)
  const [search, setSearch] = useState(values.search)
  const debounced = useDebouncedValue(search)
  useEffect(() => {
    if (debounced !== values.search) setFilter('search', debounced)
  }, [debounced, values.search, setFilter])
  const filters = { ...values, page }
  const query = useQuery({ queryKey: queryKeys.admin.users(filters), queryFn: () => adminApi.users(filters), placeholderData: keepPreviousData })
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) => adminApi.setUserActive(id, active),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      notify(`${user.email} ${user.is_active ? 'activated' : 'deactivated — all sessions signed out'}.`)
    },
    onError: () => notify('Could not change this account.', 'error'),
  })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader title="Users" description="Every account on the platform. Deactivating an account signs it out immediately." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 size-4.5 text-dim" />
          <Input type="search" aria-label="Search users" placeholder="Name or email" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="Role" value={values.role} onChange={(e) => setFilter('role', e.target.value)}>
          <option value="">All roles</option>
          {(Object.keys(ROLE_LABELS) as Role[]).map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </Select>
        <Select aria-label="Status" value={values.is_active} onChange={(e) => setFilter('is_active', e.target.value)}>
          <option value="">Any status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </Select>
      </div>
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="users" title="No users match" />
            ) : (
              <>
                <Table
                  caption="Users"
                  rows={data.results}
                  rowKey={(u) => u.id}
                  columns={[
                    {
                      header: 'User',
                      cell: (u) => (
                        <div>
                          <p className="font-medium text-ink">{[u.first_name, u.last_name].filter(Boolean).join(' ') || '—'}</p>
                          <p className="text-xs text-dim">{u.email}</p>
                        </div>
                      ),
                    },
                    { header: 'Role', cell: (u) => <Badge>{ROLE_LABELS[u.role]}</Badge> },
                    { header: 'Joined', hideOnMobile: true, cell: (u) => formatDate(u.date_joined) },
                    { header: 'Status', cell: (u) => <Badge tone={u.is_active ? 'green' : 'neutral'}>{u.is_active ? 'Active' : 'Inactive'}</Badge> },
                    {
                      header: 'Actions',
                      align: 'right',
                      cell: (u) =>
                        u.id === me.id ? (
                          <span className="text-xs text-dim">You</span>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className={u.is_active ? 'text-danger' : undefined}
                            loading={toggle.isPending && toggle.variables?.id === u.id}
                            onClick={() => toggle.mutate({ id: u.id, active: !u.is_active })}
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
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
    </div>
  )
}
