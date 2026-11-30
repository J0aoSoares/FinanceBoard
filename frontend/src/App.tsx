import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { RequireAdmin } from './auth/RequireAdmin';
import { AppLayout } from './components/layout/AppLayout';
import { SettingsLayout } from './components/layout/SettingsLayout';
import { LoginPage } from './features/auth/LoginPage';
import { BillsPage } from './features/bills/BillsPage';
import { CardsPage } from './features/cards/CardsPage';
import { CategoriesPage } from './features/categories/CategoriesPage';
import { CompaniesPage } from './features/companies/CompaniesPage';
import { ClientsPage } from './features/clients/ClientsPage';
import { ClientDetailPage } from './features/clients/ClientDetailPage';
import { ProjectsPage } from './features/projects/ProjectsPage';
import { ProjectDetailPage } from './features/projects/ProjectDetailPage';
import { CashflowReportPage } from './features/reports/CashflowReportPage';
import { ProjectResultsReportPage } from './features/reports/ProjectResultsReportPage';
import { ReportsLayout } from './features/reports/ReportsLayout';
import { WithholdingsReportPage } from './features/reports/WithholdingsReportPage';
import { ReceivablesPage } from './features/receivables/ReceivablesPage';
import { ProjectBillingsPage } from './features/project-billings/ProjectBillingsPage';
import { SuppliersPage } from './features/suppliers/SuppliersPage';
import { UsersPage } from './features/users/UsersPage';
import { PaymentMethodsPage } from './features/payment-methods/PaymentMethodsPage';
import { CardSpendingReportPage } from './features/reports/CardSpendingReportPage';

function RedirectKeepingSearch({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={{ pathname: to, search }} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/bills" replace />} />
          <Route path="/bills" element={<BillsPage />} />
          <Route path="/receivables" element={<ReceivablesPage />} />
          <Route path="/project-billings" element={<ProjectBillingsPage />} />
          <Route path="/reports" element={<ReportsLayout />}>
            <Route index element={<CashflowReportPage />} />
            <Route path="cashflow" element={<CashflowReportPage />} />
            <Route path="withholdings" element={<WithholdingsReportPage />} />
            <Route
              path="project-results"
              element={<ProjectResultsReportPage />}
            />
            <Route path="card-spending" element={<CardSpendingReportPage />} />
            <Route
              path="project-costs"
              element={<RedirectKeepingSearch to="/reports/project-results" />}
            />
          </Route>
        </Route>

        <Route element={<SettingsLayout />}>
          <Route path="/companies" element={<CompaniesPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:id" element={<ProjectDetailPage />} />
          <Route path="/clients" element={<ClientsPage />} />
          <Route path="/clients/:id" element={<ClientDetailPage />} />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/cards" element={<CardsPage />} />
          <Route element={<RequireAdmin />}>
            <Route path="/payment-methods" element={<PaymentMethodsPage />} />
            <Route path="/users" element={<UsersPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/bills" replace />} />
    </Routes>
  );
}
