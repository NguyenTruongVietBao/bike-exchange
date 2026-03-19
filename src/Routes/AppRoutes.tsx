import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import AdminDashboard from '../components/Admin/AdminDashboard';
import AdminLayout from '../components/Admin/AdminLayout';
import ManagementDisputes from '../components/Admin/Manager/ManagementDisputes';
import ManagementWithdrawal from '../components/Admin/Manager/ManagementWithdrawal';
import ManagerBike from '../components/Admin/Manager/ManagerBike';
import ManagerBrand from '../components/Admin/Manager/ManagerBrand';
import ManagerBuyer from '../components/Admin/Manager/ManagerBuyer';
import ManagerCategories from '../components/Admin/Manager/ManagerCategories';
import ManagerComponent from '../components/Admin/Manager/ManagerComponent';
import ManagerCustomer from '../components/Admin/Manager/ManagerCustomer';
import ManagerInspector from '../components/Admin/Manager/ManagerInspector';
import ManagerInventory from '../components/Admin/Manager/ManagerInventory';
import ManagerOrder from '../components/Admin/Manager/ManagerOrder';
import ManagerPayment from '../components/Admin/Manager/ManagerPayment';
import ManagerPosts from '../components/Admin/Manager/ManagerPosts';
import ManagerReport from '../components/Admin/Manager/ManagerReport';
import ManagerStaff from '../components/Admin/Manager/ManagerStaff';
import ManagerTransactions from '../components/Admin/Manager/ManagerTransactions';
import ManagerUsers from '../components/Admin/Manager/ManagerUsers';
import BikedetailPage from '../components/Buyer/BikedetailPage';
import BuyerPage from '../components/Buyer/BuyerPage';
import ChatPage from '../components/Buyer/ChatPage';
import DisputeDetailPage from '../components/Buyer/DisputeDetailPage';
import OrderDetailPage from '../components/Buyer/OrderDetailPage';
import OrderReviewPage from '../components/Buyer/OrderReviewPage';
import PaymentSuccess from '../components/Buyer/PaymentSuccess';
import ProfilePage from '../components/Buyer/Profilepage';
import SellerProfileView from '../components/Buyer/SellerProfileView';
import GuestLayout from '../components/home/Layout';
import Login from '../components/home/Login';
import Register from '../components/home/Register';
import VerifyEmail from '../components/home/VerifyEmail';
import CreateReport from '../components/Inspector/CreateReport';
import InspectorDashboard from '../components/Inspector/InspectorDashboard';
import InspectorLayout from '../components/Inspector/InspectorLayout';
import ManagerInspected from '../components/Inspector/ManagerInspected';
import ManagerInspection from '../components/Inspector/ManagerInspection';
import ManagerInspectionReport from '../components/Inspector/ManagerInspectionReport';
import ManagerInspectionStatus from '../components/Inspector/ManagerInspectionStatus';
import SellerOrderDetailPage from '../components/Seller/SellerOrderDetailPage';
import SellerPage from '../components/Seller/SellerPage';

function PrivateRoute({
  redirectTo = '/login',
  roles = [],
}: {
  redirectTo?: string;
  roles?: string[];
}) {
  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  })();

  if (!user) return <Navigate to={redirectTo} replace />;
  if (roles.length > 0 && !roles.includes(user.role)) {
    const home = ROLE_HOME[user.role] ?? '/';
    return <Navigate to={home} replace />;
  }
  return <Outlet />;
}

const ROLE_HOME: Record<string, string> = {
  ADMIN: '/admin',
  INSPECTOR: '/inspector',
};

const getRoleHome = (role?: string | null) => {
  if (!role) return '/';
  return ROLE_HOME[role] ?? '/';
};

interface AppRoutesProps {
  user: { role: string } | null;
  onLogout: () => void;
}

export default function AppRoutes({ user, onLogout }: AppRoutesProps) {
  const defaultHome = getRoleHome(user?.role);

  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={user ? <Navigate to={defaultHome} replace /> : <Login />} />
      <Route
        path="/register"
        element={user ? <Navigate to={defaultHome} replace /> : <Register />}
      />
      <Route path="/verify" element={<VerifyEmail />} />
      <Route path="/payment-success" element={<PaymentSuccess />} />
      <Route path="/bikes/:id" element={<BikedetailPage />} />
      <Route path="/sellers/:sellerId" element={<SellerProfileView />} />

      {/* Profile – chỉ BUYER và SELLER */}
      <Route element={<PrivateRoute roles={['BUYER', 'SELLER']} />}>
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/chat/:recipientId" element={<ChatPage />} />
      </Route>

      {/* Order detail - new route + backward-compatible alias */}
      <Route element={<PrivateRoute roles={['BUYER', 'SELLER']} />}>
        <Route path="/orders/:id" element={<OrderDetailPage />} />
        <Route path="/order-detail/:id" element={<OrderDetailPage />} />
        <Route path="/orders/:id/review" element={<OrderReviewPage />} />
        <Route path="/orders/:id/dispute" element={<DisputeDetailPage />} />
      </Route>

      {/* Root – homepage cho guest / buyer / seller; admin & inspector về dashboard riêng */}
      <Route
        path="/"
        element={
          !user ? (
            <GuestLayout />
          ) : user.role === 'ADMIN' ? (
            <Navigate to="/admin" replace />
          ) : user.role === 'INSPECTOR' ? (
            <Navigate to="/inspector" replace />
          ) : (
            <GuestLayout />
          )
        }
      />

      {/* Admin */}
      <Route element={<PrivateRoute roles={['ADMIN']} />}>
        <Route path="/admin" element={<AdminLayout user={user} onLogout={onLogout} />}>
          <Route index element={<AdminDashboard />} />
          <Route path="posts" element={<ManagerPosts />} />
          <Route path="staff" element={<ManagerStaff />} />
          <Route path="inventory" element={<ManagerInventory />} />
          <Route path="customers" element={<ManagerCustomer />} />
          <Route path="buyers" element={<ManagerBuyer />} />
          <Route path="inspectors" element={<ManagerInspector />} />
          <Route path="payments" element={<ManagerPayment />} />
          <Route path="reports" element={<ManagerReport />} />
          <Route path="users" element={<ManagerUsers />} />
          <Route path="categories" element={<ManagerCategories />} />
          <Route path="brands" element={<ManagerBrand />} />
          <Route path="components" element={<ManagerComponent />} />
          <Route path="disputes" element={<ManagementDisputes />} />
          <Route path="bikes" element={<ManagerBike />} />
          <Route path="orders" element={<ManagerOrder />} />
          <Route path="transactions" element={<ManagerTransactions />} />
          <Route path="withdrawals" element={<ManagementWithdrawal />} />
          <Route path="inspection-status" element={<ManagerInspectionStatus />} />
        </Route>
      </Route>

      {/* Seller */}
      <Route element={<PrivateRoute roles={['SELLER']} />}>
        <Route path="/seller" element={<SellerPage />} />
        <Route path="/seller/orders/:id" element={<SellerOrderDetailPage />} />
      </Route>

      {/* Inspector */}
      <Route element={<PrivateRoute roles={['INSPECTOR']} />}>
        <Route path="/inspector" element={<InspectorLayout user={user} onLogout={onLogout} />}>
          <Route index element={<InspectorDashboard />} />
          <Route path="inspections" element={<ManagerInspection />} />
          <Route path="status" element={<ManagerInspectionStatus />} />
          <Route path="reports" element={<ManagerInspectionReport />} />
          <Route path="create-report" element={<CreateReport />} />
          <Route path="reports-list" element={<ManagerInspected />} />
        </Route>
      </Route>

      {/* Buyer */}
      <Route element={<PrivateRoute roles={['BUYER', 'SELLER']} />}>
        <Route path="/buyer" element={<BuyerPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to={user ? defaultHome : '/login'} replace />} />
    </Routes>
  );
}
