import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Package,
  Palette,
  Receipt,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Tag,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface AdminMenuItem {
  tab: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

/** The admin menu, grouped the way the shop works day to day. */
export const ADMIN_MENU: { group: string; items: AdminMenuItem[] }[] = [
  {
    group: 'Overview',
    items: [
      { tab: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { tab: 'reports', label: 'Reports', icon: FileSpreadsheet, adminOnly: true },
    ],
  },
  {
    group: 'Sales',
    items: [
      { tab: 'in-store-sale', label: 'In-store Sale', icon: Store },
      { tab: 'orders', label: 'Orders', icon: ShoppingCart },
      { tab: 'customers', label: 'Customers', icon: Users },
      { tab: 'coupons', label: 'Coupons', icon: Tag },
    ],
  },
  {
    group: 'Catalogue',
    items: [
      { tab: 'products', label: 'Products', icon: Package },
      { tab: 'inventory', label: 'Inventory', icon: ClipboardList, adminOnly: true },
      { tab: 'purchases', label: 'Purchases', icon: Receipt, adminOnly: true },
      { tab: 'filters', label: 'Shop Filters', icon: SlidersHorizontal },
    ],
  },
  {
    group: 'Savings',
    items: [{ tab: 'savings', label: 'Savings Schemes', icon: CreditCard }],
  },
  {
    group: 'Settings',
    items: [
      { tab: 'silver-rates', label: 'Metal Rates', icon: BarChart3 },
      { tab: 'shipping', label: 'Store Settings', icon: TrendingUp, adminOnly: true },
      { tab: 'theme', label: 'Theme', icon: Palette, adminOnly: true },
    ],
  },
];

export const ADMIN_ONLY_TABS = ADMIN_MENU.flatMap((g) => g.items).filter((i) => i.adminOnly).map((i) => i.tab);

const COLLAPSE_KEY = 'kv-admin-sidebar-collapsed';

const MenuLinks = ({
  activeTab,
  isAdmin,
  collapsed,
  onNavigate,
}: {
  activeTab: string;
  isAdmin: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) => (
  <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-3" aria-label="Admin menu">
    {ADMIN_MENU.map(({ group, items }) => {
      const visible = items.filter((i) => isAdmin || !i.adminOnly);
      if (visible.length === 0) return null;
      return (
        <div key={group}>
          {!collapsed && (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group}</p>
          )}
          <ul className="space-y-0.5">
            {visible.map(({ tab, label, icon: Icon }) => {
              const active = tab === activeTab;
              const link = (
                <Link
                  to={`/admin/${tab}`}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                    active ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted',
                    collapsed && 'justify-center px-0',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {collapsed ? <span className="sr-only">{label}</span> : label}
                </Link>
              );
              return (
                <li key={tab}>
                  {collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{link}</TooltipTrigger>
                      <TooltipContent side="right">{label}</TooltipContent>
                    </Tooltip>
                  ) : (
                    link
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      );
    })}
  </nav>
);

/**
 * Left-hand admin menu: collapsible to icons on desktop (remembered per browser), a slide-out
 * sheet on phones. The page content sits to its right.
 */
export function AdminSidebar({
  activeTab,
  isAdmin,
  userName,
  role,
}: {
  activeTab: string;
  isAdmin: boolean;
  userName?: string;
  role: string;
}) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      return !c;
    });
  };

  const who = (
    <div className="min-w-0">
      <p className="truncate text-sm font-semibold">{userName ?? 'Admin'}</p>
      <p className="text-xs capitalize text-muted-foreground">{role}</p>
    </div>
  );

  return (
    <>
      {/* Phones: a menu button opens the same menu as a sheet. */}
      <div className="flex items-center gap-3 border-b bg-card px-4 py-2 md:hidden">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Open admin menu">
              <Menu className="h-4 w-4" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="flex w-64 flex-col p-0">
            <SheetTitle className="border-b px-4 py-3 text-base">{who}</SheetTitle>
            <MenuLinks activeTab={activeTab} isAdmin={isAdmin} collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
        <p className="font-serif text-lg font-semibold">Admin</p>
      </div>

      <aside
        className={cn(
          'sticky top-[72px] hidden h-[calc(100vh-72px)] shrink-0 flex-col border-r bg-card transition-[width] duration-200 md:flex',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className={cn('flex items-center border-b px-3 py-3', collapsed ? 'justify-center' : 'justify-between gap-2')}>
          {!collapsed && who}
          <Button variant="ghost" size="icon" onClick={toggle} aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}>
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </Button>
        </div>
        <MenuLinks activeTab={activeTab} isAdmin={isAdmin} collapsed={collapsed} />
      </aside>
    </>
  );
}
