import type { ReactNode } from 'react';
import { AdminShell } from './components/layout/AdminShell';
import { SiteLayout } from './components/layout/SiteLayout';
import AdminCountdownPage from './pages/admin/AdminCountdownPage';
import AdminEventEditorPage from './pages/admin/AdminEventEditorPage';
import AdminEventsPage from './pages/admin/AdminEventsPage';
import AdminInviteAcceptPage from './pages/admin/AdminInviteAcceptPage';
import AdminOrdersPage from './pages/admin/AdminOrdersPage';
import AdminProductsPage from './pages/admin/AdminProductsPage';
import AdminSalesPage from './pages/admin/AdminSalesPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AccountAccessPage from './pages/AccountAccessPage';
import AccountPage from './pages/AccountPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import EventDetailPage from './pages/EventDetailPage';
import HomePage from './pages/HomePage';
import OrderConfirmationPage from './pages/OrderConfirmationPage';
import ProductDetailPage from './pages/ProductDetailPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import ShopPage from './pages/ShopPage';
import VerifyEmailPage from './pages/VerifyEmailPage';

export interface RouteConfig {
  name: string;
  path: string;
  element: ReactNode;
  visible?: boolean;
  /** Browser-accessible route; customer and organizer data are protected by the API. */
  public?: boolean;
}

export const routes: RouteConfig[] = [
  {
    name: 'Conventions',
    path: '/',
    element: (
      <SiteLayout>
        <HomePage />
      </SiteLayout>
    ),
    public: true,
  },
  {
    name: 'Event detail',
    path: '/events/:slug',
    element: (
      <SiteLayout>
        <EventDetailPage />
      </SiteLayout>
    ),
    public: true,
  },
  {
    name: 'Shop',
    path: '/shop',
    element: (
      <SiteLayout>
        <ShopPage />
      </SiteLayout>
    ),
    public: true,
  },
  {
    name: 'Product detail',
    path: '/products/:slug',
    element: (
      <SiteLayout>
        <ProductDetailPage />
      </SiteLayout>
    ),
    public: true,
  },
  {
    name: 'Checkout',
    path: '/cart',
    element: (
      <SiteLayout>
        <CartPage />
      </SiteLayout>
    ),
    public: true,
  },
  {
    name: 'Ticket checkout',
    path: '/checkout',
    element: (
      <SiteLayout>
        <CheckoutPage />
      </SiteLayout>
    ),
    public: true,
  },
  {
    name: 'Order confirmation',
    path: '/order/:orderNumber',
    element: (
      <SiteLayout>
        <OrderConfirmationPage />
      </SiteLayout>
    ),
    public: true,
  },
  {
    name: 'Sign in',
    path: '/login',
    element: <SiteLayout><AccountAccessPage /></SiteLayout>,
    public: true,
  },
  {
    name: 'Create account',
    path: '/signup',
    element: <SiteLayout><AccountAccessPage /></SiteLayout>,
    public: true,
  },
  {
    name: 'Verify email',
    path: '/verify-email',
    element: <SiteLayout><VerifyEmailPage /></SiteLayout>,
    public: true,
  },
  {
    name: 'Reset password',
    path: '/reset-password',
    element: <SiteLayout><ResetPasswordPage /></SiteLayout>,
    public: true,
  },
  {
    name: 'My account',
    path: '/account',
    element: <SiteLayout><AccountPage /></SiteLayout>,
    public: true,
  },
  {
    name: 'Accept organizer invitation',
    path: '/admin/accept-invite',
    element: <SiteLayout><AdminInviteAcceptPage /></SiteLayout>,
    public: true,
  },
  {
    name: 'Organizer events',
    path: '/admin',
    element: (
      <AdminShell>
        <AdminEventsPage />
      </AdminShell>
    ),
    public: true,
  },
  {
    name: 'Organizer orders',
    path: '/admin/orders',
    element: (
      <AdminShell>
        <AdminOrdersPage />
      </AdminShell>
    ),
    public: true,
  },
  {
    name: 'Organizer products',
    path: '/admin/products',
    element: (
      <AdminShell>
        <AdminProductsPage />
      </AdminShell>
    ),
    public: true,
  },
  {
    name: 'Organizer users',
    path: '/admin/users',
    element: (
      <AdminShell>
        <AdminUsersPage />
      </AdminShell>
    ),
    public: true,
  },
  {
    name: 'New event',
    path: '/admin/events/new',
    element: (
      <AdminShell>
        <AdminEventEditorPage />
      </AdminShell>
    ),
    public: true,
  },
  {
    name: 'Edit event',
    path: '/admin/events/:id',
    element: (
      <AdminShell>
        <AdminEventEditorPage />
      </AdminShell>
    ),
    public: true,
  },
  {
    name: 'Sales overview',
    path: '/admin/sales',
    element: (
      <AdminShell>
        <AdminSalesPage />
      </AdminShell>
    ),
    public: true,
  },
  {
    name: 'Countdown settings',
    path: '/admin/countdown',
    element: (
      <AdminShell>
        <AdminCountdownPage />
      </AdminShell>
    ),
    public: true,
  },
];
