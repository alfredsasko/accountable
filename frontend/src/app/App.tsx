import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import Shell from '@/app/Shell'
import { queryClient as defaultClient } from '@/app/queryClient'
import AuthGate from '@/features/auth/AuthGate'
import { useMode } from '@/lib/mode'
import DashboardPage from '@/features/dashboard/DashboardPage'
import PipelinePage from '@/features/pipeline/PipelinePage'
import DealsPage from '@/features/deals/DealsPage'
import DealPage from '@/features/deals/DealPage'
import ContactsPage from '@/features/contacts/ContactsPage'
import ContactPage from '@/features/contacts/ContactPage'
import OrganizationsPage from '@/features/organizations/OrganizationsPage'
import OrganizationPage from '@/features/organizations/OrganizationPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<DashboardPage />} />
        <Route path="pipeline" element={<PipelinePage />} />
        <Route path="deals" element={<DealsPage />} />
        <Route path="deals/:id" element={<DealPage />} />
        <Route path="contacts" element={<ContactsPage />} />
        <Route path="contacts/:id" element={<ContactPage />} />
        <Route path="organizations" element={<OrganizationsPage />} />
        <Route path="organizations/:id" element={<OrganizationPage />} />
        <Route path="*" element={<DashboardPage />} />
      </Route>
    </Routes>
  )
}

export function Messages() {
  // Sonner draws its own colors, so it takes the mode from us. Its dark toast is
  // black, so the background is set to the panel color to match the other panels.
  const mode = useMode()
  return (
    <Toaster
      theme={mode}
      position="bottom-right"
      duration={4000}
      toastOptions={{
        className: 'toast',
        style: { fontFamily: 'var(--sans)', color: 'var(--ink)', background: 'var(--panel)', fontSize: '14px' },
      }}
    />
  )
}

export default function App({ client = defaultClient }: { client?: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <AuthGate>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
        {/* Inside the gate, so a message naming a record never shows on the sign-in screen */}
        <Messages />
      </AuthGate>
    </QueryClientProvider>
  )
}
