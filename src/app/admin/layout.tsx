import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import AdminSessionProvider from '@/components/admin/AdminSessionProvider'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session?.user?.id || session.user.active === false) {
    redirect('/login?callbackUrl=/admin')
  }
  if (!session.user.roles?.includes('Administrador')) {
    return <div style={{ padding: 24 }}>No tienes acceso de administrador</div>
  }
  return <AdminSessionProvider>{children}</AdminSessionProvider>
}
