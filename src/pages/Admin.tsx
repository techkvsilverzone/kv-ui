import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Package,
  Users,
  ShoppingCart,
  Settings,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Eye,
  Edit,
  Trash2,
  Loader2,
  CreditCard,
  Tag,
  RotateCcw,
  BarChart3,
  Plus,
  KeyRound,
  X,
  Check,
  XCircle,
  Palette,
  Sun,
  Moon,
  SlidersHorizontal,
  ClipboardList,
  AlertCircle,
  Scale,
  History,
  ChevronsUpDown,
  Search as SearchIcon,
  Store,
  FileSpreadsheet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useAuth, getUserRole } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { adminService } from '@/services/admin';
import { authService } from '@/services/auth';
import { productService } from '@/services/product';
import { savingsService } from '@/services/savings';
import type { SavingsEnrollment, SavingsAdminUpdatePayload } from '@/services/savings';
import type { SchemePlan, SchemePlanInput, SchemeTier, SchemeType } from '@/services/schemePlan';
import type { UserIdProof } from '@/services/idProof';
import { normalizeImageSrc } from '@/lib/image';
import { couponService, type CreateCouponPayload } from '@/services/coupon';
import { returnsService } from '@/services/returns';
import { API_URL } from '@/lib/api';
import { silverRateService, type UpdateSilverRatePayload } from '@/services/silverRate';
import { goldRateService } from '@/services/goldRate';
import { RateUpdateGate } from '@/components/RateUpdateGate';
import { Checkbox } from '@/components/ui/checkbox';
import OfflineSalePanel from '@/components/admin/OfflineSalePanel';
import PrintInvoiceButton from '@/components/admin/PrintInvoiceButton';
import PassbookView from '@/components/PassbookView';
import { BillActions } from '@/components/BillParts';
import { computeRateBlock, resolveRateBlock, latestRateDate } from '@/lib/rateFreshness';
import { rateStatusService } from '@/services/rateStatus';
import { inventoryService } from '@/services/inventory';
import { deliveryConfigService, DEFAULT_DELIVERY_CONFIG, type DeliveryConfig } from '@/services/deliveryConfig';
import { stallConfigService, DEFAULT_STALL_CONFIG } from '@/services/stallConfig';
import { invoiceConfigService, DEFAULT_INVOICE_CONFIG } from '@/services/invoiceConfig';
import { Switch } from '@/components/ui/switch';
import type { ProductVariant, ChargeType } from '@/context/CartContext';
import { ApiError } from '@/lib/api';
import { compressImage } from '@/lib/image';
import { productFormErrors, validateCharge, type ProductFieldErrors, type ProductFormValues } from '@/lib/productForm';
import { Badge } from '@/components/ui/badge';

/** Human-readable labels for the savings scheme catalog's `SchemeType` values. */
const SCHEME_TYPE_LABELS: Record<string, string> = {
  GOLD_11_1: 'Gold Purchase Plan',
  SILVER_11_1: 'Silver Purchase Plan',
  DIWALI: 'Deepavali',
  GOLD_INCOME: 'Gold Income',
  SILVER_DEPOSIT: 'Silver Deposit',
  SILVER_SMART: 'KV Silver Smart Plan',
  GOLD_SMART: 'KV Gold Smart Plan',
};

/** Reconciled union of the material dropdown's previously-divergent create/edit fallback lists. */
const MATERIAL_FALLBACK_OPTIONS = [
  '999 Silver', 'Anklets', 'Bangles', 'Coins', 'Earrings', 'Necklaces',
  'Paper / Board', 'Puja Items', 'Rings', 'Silver', 'Silver coin + Box',
  'Silver plated', 'Wood + Silver',
];

/**
 * Chip-style optional tag editor: type a value, Enter/comma commits it as a removable badge.
 */
const TagsEditor = ({
  tags,
  draft,
  onDraftChange,
  onChange,
  disabled,
}: {
  tags: string[];
  draft: string;
  onDraftChange: (value: string) => void;
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) => {
  const commit = () => {
    const value = draft.trim();
    onDraftChange('');
    if (!value) return;
    if (tags.some((t) => t.toLowerCase() === value.toLowerCase())) return;
    onChange([...tags, value]);
  };

  return (
    <div>
      <Label htmlFor="prod-tags">Tags (optional)</Label>
      <Input
        id="prod-tags"
        value={draft}
        disabled={disabled}
        placeholder="Type a tag and press Enter"
        className="mt-1"
        onChange={(e) => {
          if (e.target.value.endsWith(',')) {
            onDraftChange(e.target.value.slice(0, -1));
            commit();
          } else {
            onDraftChange(e.target.value);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            commit();
          }
        }}
        onBlur={commit}
      />
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {tags.map((tag) => (
            <Badge key={tag} variant="secondary" className="gap-1">
              {tag}
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => onChange(tags.filter((t) => t !== tag))}
                  className="ml-0.5 hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Editor for a product's size/weight variants (S–XXL style). Each row carries a free-text
 * label plus weight (used for the total calculation) and optional height/breadth (display only).
 */
const VariantsEditor = ({
  variants,
  onChange,
  disabled,
}: {
  variants: ProductVariant[];
  onChange: (next: ProductVariant[]) => void;
  disabled?: boolean;
}) => {
  const update = (index: number, patch: Partial<ProductVariant>) =>
    onChange(variants.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  const remove = (index: number) => onChange(variants.filter((_, i) => i !== index));
  const add = () => onChange([...variants, { label: '', weight: '', height: '', breadth: '' }]);

  return (
    <div>
      <Label>Sizes / Weights</Label>
      <p className="text-xs text-muted-foreground mt-0.5 mb-2">
        Add each available size. Weight is used for pricing; height & breadth are shown for customer reference.
      </p>
      <div className="space-y-2">
        {variants.map((variant, index) => (
          <div key={index} className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 items-center">
            <Input
              aria-label={`Size label ${index + 1}`}
              placeholder="Size (optional)"
              value={variant.label}
              disabled={disabled}
              onChange={(e) => update(index, { label: e.target.value })}
            />
            <Input
              aria-label={`Weight ${index + 1}`}
              placeholder="Weight (e.g. 20g)"
              value={variant.weight}
              disabled={disabled}
              onChange={(e) => update(index, { weight: e.target.value })}
            />
            <Input
              aria-label={`Height ${index + 1}`}
              placeholder="Height"
              value={variant.height ?? ''}
              disabled={disabled}
              onChange={(e) => update(index, { height: e.target.value })}
            />
            <Input
              aria-label={`Breadth ${index + 1}`}
              placeholder="Breadth"
              value={variant.breadth ?? ''}
              disabled={disabled}
              onChange={(e) => update(index, { breadth: e.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              onClick={() => remove(index)}
              aria-label={`Remove size ${index + 1}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
      {!disabled && (
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={add}>
          <Plus className="h-4 w-4 mr-1" /> Add Size
        </Button>
      )}
    </div>
  );
};

/** Red message under a form field; also the scroll target for the first problem. */
const FieldError = ({ msg }: { msg?: string }) =>
  msg ? <p data-field-error role="alert" className="text-xs text-destructive mt-1">{msg}</p> : null;

const scrollToFirstError = () =>
  requestAnimationFrame(() => document.querySelector('[data-field-error]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));

/**
 * Multi-image uploader for a product. Reads selected files to base64, shows thumbnails with
 * remove + "make primary" controls. The first image is the primary one shown on cards.
 */
const ImagesUploader = ({
  images,
  onChange,
  disabled,
}: {
  images: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) => {
  const readFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    Promise.all(files.map((file) => compressImage(file))).then((base64s) => onChange([...images, ...base64s]));
    e.target.value = ''; // allow re-selecting the same file(s)
  };

  const removeAt = (index: number) => onChange(images.filter((_, i) => i !== index));
  const makePrimary = (index: number) => {
    if (index === 0) return;
    const next = [...images];
    const [moved] = next.splice(index, 1);
    next.unshift(moved);
    onChange(next);
  };

  return (
    <div>
      <Label>Product Images</Label>
      {!disabled && (
        <input
          type="file"
          accept="image/*"
          multiple
          className="mt-1 block w-full text-sm text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-sm file:bg-muted file:text-foreground cursor-pointer"
          onChange={readFiles}
        />
      )}
      {images.length > 0 ? (
        <div className="mt-2 grid grid-cols-4 gap-2">
          {images.map((src, index) => (
            <div key={index} className="relative group/img aspect-square">
              <img src={src} alt={`Product image ${index + 1}`} className="h-full w-full object-cover rounded border" />
              {index === 0 && (
                <span className="absolute top-1 left-1 bg-primary text-primary-foreground text-[9px] px-1.5 py-0.5 rounded">
                  Primary
                </span>
              )}
              {!disabled && (
                <>
                  <button
                    type="button"
                    onClick={() => removeAt(index)}
                    aria-label={`Remove image ${index + 1}`}
                    className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 opacity-0 group-hover/img:opacity-100 transition-opacity"
                  >
                    <X className="h-3 w-3" />
                  </button>
                  {index !== 0 && (
                    <button
                      type="button"
                      onClick={() => makePrimary(index)}
                      className="absolute bottom-1 inset-x-1 bg-black/60 text-white text-[9px] py-0.5 rounded opacity-0 group-hover/img:opacity-100 transition-opacity"
                    >
                      Make primary
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground mt-2">No images added yet.</p>
      )}
    </div>
  );
};


/**
 * Input row for a per-product charge (making charge / wastage): a percentage/amount
 * type selector plus a numeric value, with an inline validation error.
 */
const ChargeInput = ({
  label,
  type,
  value,
  error,
  disabled,
  onTypeChange,
  onValueChange,
}: {
  label: string;
  type: ChargeType;
  value: string;
  error?: string;
  disabled?: boolean;
  onTypeChange: (type: ChargeType) => void;
  onValueChange: (value: string) => void;
}) => (
  <div>
    <Label>{label}</Label>
    <div className="grid grid-cols-[140px_1fr] gap-2 mt-1">
      <Select value={type} onValueChange={(v) => onTypeChange(v as ChargeType)} disabled={disabled}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent className="bg-card">
          <SelectItem value="percentage">Percentage (%)</SelectItem>
          <SelectItem value="amount">Amount (₹)</SelectItem>
        </SelectContent>
      </Select>
      <Input
        type="number"
        min="0"
        value={value}
        disabled={disabled}
        aria-invalid={!!error}
        placeholder={type === 'percentage' ? 'e.g. 12' : 'e.g. 500'}
        onChange={(e) => onValueChange(e.target.value)}
      />
    </div>
    {error && <p className="text-xs text-destructive mt-1">{error}</p>}
  </div>
);

/** Every admin tab's route segment — 'theme' is additionally gated to non-staff at render time. */
const ADMIN_TABS = [
  'dashboard', 'products', 'orders', 'in-store-sale', 'customers', 'savings', 'coupons',
  'returns', 'silver-rates', 'shipping', 'filters', 'inventory', 'theme',
] as const;
type AdminTab = (typeof ADMIN_TABS)[number];

const Admin = () => {
  const { user, isAuthenticated } = useAuth();
  const role = user ? getUserRole(user) : 'customer';
  const isStaffOnly = role === 'staff';
  const { toast } = useToast();

  // Product form problems: `*Tried` turns on the client checks after the first save attempt;
  // `*ServerErrs` holds the field the API rejected.
  const [createTried, setCreateTried] = useState(false);
  const [createServerErrs, setCreateServerErrs] = useState<ProductFieldErrors>({});
  const [editTried, setEditTried] = useState(false);
  const [editServerErrs, setEditServerErrs] = useState<ProductFieldErrors>({});

  /** Runs the form checks; when something is wrong, says what and scrolls to it. Returns true to stop the save. */
  const productFormBlocked = (form: ProductFormValues, setTried: (v: boolean) => void, setServer: (e: ProductFieldErrors) => void) => {
    setTried(true);
    setServer({});
    const errs = Object.values(productFormErrors(form));
    if (errs.length === 0) return false;
    toast({ variant: 'destructive', title: 'Please fix the highlighted fields', description: errs.join(' · ') });
    scrollToFirstError();
    return true;
  };

  const productSaveFailed = (err: Error, setServer: (e: ProductFieldErrors) => void, title: string) => {
    const field = err instanceof ApiError && err.field ? (err.field === 'image' ? 'images' : err.field) : undefined;
    if (field) {
      setServer({ [field]: err.message });
      scrollToFirstError();
    }
    toast({ variant: 'destructive', title, description: err.message || 'Please try again.' });
  };
  const navigate = useNavigate();
  // Route is /admin/* — the splat segment is the active tab; empty splat -> dashboard.
  const { '*': tabParam } = useParams();
  const requestedTab = tabParam || 'dashboard';
  const isKnownTab = (ADMIN_TABS as readonly string[]).includes(requestedTab);
  const ADMIN_ONLY_TABS = ['theme', 'inventory', 'shipping'];
  const isTabAccessible = isKnownTab && !(ADMIN_ONLY_TABS.includes(requestedTab) && isStaffOnly);
  const activeTab: AdminTab = isTabAccessible ? (requestedTab as AdminTab) : 'dashboard';
  const [searchQuery, setSearchQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderChannelFilter, setOrderChannelFilter] = useState<'all' | 'ONLINE' | 'OFFLINE'>('all');
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showAddCoupon, setShowAddCoupon] = useState(false);
  const [showUpdateRate, setShowUpdateRate] = useState(false);

  // Edit product modal state
  const [productModalMode, setProductModalMode] = useState<'view' | 'edit' | null>(null);
  const [editingProduct, setEditingProduct] = useState<{ id: string; name: string; price: number; originalPrice?: number; image?: string; category: string; weight?: string; purity?: string; description?: string; inStock: boolean } | null>(null);
  const [editProductForm, setEditProductForm] = useState({ name: '', price: '', originalPrice: '', images: [] as string[], material: '', category: '', subcategory: '', tags: [] as string[], weight: '', purity: '', description: '', inStock: true, variants: [] as ProductVariant[], isFixedPrice: false, makingChargeType: 'percentage' as ChargeType, makingChargeValue: '', wastageType: 'percentage' as ChargeType, wastageValue: '' });

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<{ id: string; name: string; email: string; phone?: string; city?: string; isAdmin?: boolean } | null>(null);
  const [editUserForm, setEditUserForm] = useState({ name: '', phone: '', city: '' });

  // Edit savings/passbook modal state (admin only — see savingsEditForm's usage below)
  const [editingSavings, setEditingSavings] = useState<SavingsEnrollment | null>(null);
  const [savingsEditForm, setSavingsEditForm] = useState({
    planName: '',
    monthlyAmount: '',
    duration: '11',
    totalPaid: '',
    bonusAmount: '',
    status: 'Active' as 'Active' | 'Completed' | 'Cancelled',
    goldCoinValue: '',
    silverGrams: '',
    gifts: [] as string[],
  });

  // Ledger dialog (view for admin+staff; edit/delete rows admin-only)
  const [viewingLedgerScheme, setViewingLedgerScheme] = useState<SavingsEnrollment | null>(null);
  const [editingPaymentRowIndex, setEditingPaymentRowIndex] = useState<number | null>(null);
  const [paymentRowEditForm, setPaymentRowEditForm] = useState({ amount: '', materialRate: '', devidentAmount: '', devidentMaterialRate: '' });

  // Record Collection dialog (admin + staff)
  const [recordingPaymentScheme, setRecordingPaymentScheme] = useState<SavingsEnrollment | null>(null);
  const [recordPaymentForm, setRecordPaymentForm] = useState({ amount: '', materialRate: '' });

  // Savings table type filter (client-side)
  const [schemeTypeFilter, setSchemeTypeFilter] = useState('all');

  // Cancel scheme dialog (admin only)
  const [cancellingSavings, setCancellingSavings] = useState<SavingsEnrollment | null>(null);
  const [cancelForm, setCancelForm] = useState({ giftsValueDeducted: '', note: '' });

  // Scheme Plans catalog — edit dialog state (admin only)
  const [editingSchemePlan, setEditingSchemePlan] = useState<SchemePlan | null>(null);
  const [schemePlanForm, setSchemePlanForm] = useState({
    name: '',
    description: '',
    isActive: true,
    durationMonths: '',
    bonusMonths: '',
    passbookPrefix: '',
    paymentDueDayOfMonth: '',
    earlyExitPenaltyPercent: '',
    monthlyAmounts: [] as string[],
    minPaymentAmount: '',
    // Deepavali tiers (2026-12): one row per amount with its gold value, silver grams and poster.
    tiers: [] as { amount: string; goldValue: string; silverGrams: string; imageUrl: string }[],
    // Smart Plans: bonus % of the amount paid, by scheme month, as "7, 7, 6, …".
    bonusPercents: '',
    maxConsecutiveMissedMonths: '',
    hamperGoldCoinPurity: '',
    hamperSilverCoinGrams: '',
    hamperGiftsValue: '',
    hamperGifts: [] as string[],
  });
  const [passwordTargetUser, setPasswordTargetUser] = useState<{ id: string; name: string; email: string } | null>(null);
  const [newUserPassword, setNewUserPassword] = useState('');

  // Add Category state
  const [newCategory, setNewCategory] = useState('');
  const [newCategoryParent, setNewCategoryParent] = useState('');
  const queryClient = useQueryClient();

  // Product form state
  const [productForm, setProductForm] = useState({
    name: '', price: '', originalPrice: '', images: [] as string[], material: '',
    category: '', subcategory: '', tags: [] as string[],
    weight: '', purity: '925', description: '', inStock: true, variants: [] as ProductVariant[],
    isFixedPrice: false,
    makingChargeType: 'percentage' as ChargeType, makingChargeValue: '',
    wastageType: 'percentage' as ChargeType, wastageValue: '',
  });
  const [tagDraft, setTagDraft] = useState('');
  const [editTagDraft, setEditTagDraft] = useState('');

  // Coupon form state
  const [couponForm, setCouponForm] = useState<CreateCouponPayload>({
    code: '', description: '', discountType: 'percentage', discountValue: 0,
    minOrderAmount: 0, maxDiscount: 0, validFrom: '', validTo: '', usageLimit: 100,
  });

  // Silver rate form state
  const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
  const [rateForm, setRateForm] = useState<UpdateSilverRatePayload>({
    ratePerGram: 0, purity: 'Silver', date: istToday(),
  });

  // Shipping config state
  interface PinCodeRate { pincode: string; label: string; rate: number }
  const [pincodeRates, setPincodeRates] = useState<PinCodeRate[]>([
    { pincode: '600001', label: 'Chennai Central', rate: 50 },
    { pincode: '600006', label: 'Mylapore', rate: 50 },
  ]);
  const [newPincode, setNewPincode] = useState({ pincode: '', label: '', rate: '' });

  // Zone-based delivery charges (Chennai / Other District / Other State).
  const [deliveryForm, setDeliveryForm] = useState({
    chennai: String(DEFAULT_DELIVERY_CONFIG.chennai),
    otherDistrict: String(DEFAULT_DELIVERY_CONFIG.otherDistrict),
    otherState: String(DEFAULT_DELIVERY_CONFIG.otherState),
  });

  // Inventory state
  const [showInwardModal, setShowInwardModal] = useState(false);
  const [showOutwardModal, setShowOutwardModal] = useState(false);
  const [showReconcileModal, setShowReconcileModal] = useState(false);
  const [inventoryForm, setInventoryForm] = useState({ productId: '', quantity: '', reason: '' });
  const [reconcileForm, setReconcileForm] = useState({ productId: '', physicalCount: '' });

  const handleStockInward = () => {
    if (!inventoryForm.productId || !inventoryForm.quantity) return;
    inwardMutation.mutate({
      productId: inventoryForm.productId,
      quantity: Number(inventoryForm.quantity),
      reason: inventoryForm.reason,
    });
  };

  const handleStockOutward = () => {
    if (!inventoryForm.productId || !inventoryForm.quantity) return;
    outwardMutation.mutate({
      productId: inventoryForm.productId,
      quantity: Number(inventoryForm.quantity),
      reason: inventoryForm.reason,
    });
  };

  const handleReconcile = () => {
    if (!reconcileForm.productId || !reconcileForm.physicalCount) return;
    reconcileMutation.mutate({
      productId: reconcileForm.productId,
      physicalCount: Number(reconcileForm.physicalCount),
    });
  };

  const addPincodeRate = () => {
    const rate = Number(newPincode.rate);
    if (!newPincode.pincode || !newPincode.label || !Number.isFinite(rate) || rate < 0) return;
    if (pincodeRates.some(r => r.pincode === newPincode.pincode)) {
      toast({ title: 'Duplicate pincode', description: 'This pincode already exists.', variant: 'destructive' });
      return;
    }
    setPincodeRates(prev => [...prev, { pincode: newPincode.pincode, label: newPincode.label, rate }]);
    setNewPincode({ pincode: '', label: '', rate: '' });
    toast({ title: 'Pincode Rate Added' });
  };

  const deletePincodeRate = (pincode: string) => {
    setPincodeRates(prev => prev.filter(r => r.pincode !== pincode));
    toast({ title: 'Pincode Rate Removed' });
  };

  // Festival-promotion WhatsApp broadcast.
  const [broadcastMessage, setBroadcastMessage] = useState('');

  // Invoice/GSTIN settings (printed on customer tax invoices).
  const [invoiceForm, setInvoiceForm] = useState({
    companyName: DEFAULT_INVOICE_CONFIG.companyName,
    gstin: DEFAULT_INVOICE_CONFIG.gstin,
    companyAddress: DEFAULT_INVOICE_CONFIG.companyAddress,
    companyPhone: DEFAULT_INVOICE_CONFIG.companyPhone,
    companyEmail: DEFAULT_INVOICE_CONFIG.companyEmail,
  });

  // Offline stall toggle — server-authoritative (public /stall-config is what Signup.tsx reads).

  // Shop filter config (persisted in localStorage so Shop page can read it)
  interface FilterPriceRange { label: string; value: string }
  interface FilterConfig {
    hiddenCategories: string[];
    metals: string[];
    priceRanges: FilterPriceRange[];
  }
  const DEFAULT_FILTER_CONFIG: FilterConfig = {
    hiddenCategories: [],
    metals: ['Silver', 'Gold 22K'],
    priceRanges: [
      { label: 'Under ₹500', value: '0-500' },
      { label: '₹500 - ₹1,000', value: '500-1000' },
      { label: '₹1,000 - ₹2,000', value: '1000-2000' },
      { label: 'Above ₹5,000', value: '5000+' },
    ],
  };
  const [filterConfig, setFilterConfig] = useState<FilterConfig>(() => {
    try {
      const stored = localStorage.getItem('kv-filter-config');
      return stored ? { ...DEFAULT_FILTER_CONFIG, ...JSON.parse(stored) } : DEFAULT_FILTER_CONFIG;
    } catch {
      return DEFAULT_FILTER_CONFIG;
    }
  });
  const saveFilterConfig = (updated: FilterConfig) => {
    setFilterConfig(updated);
    localStorage.setItem('kv-filter-config', JSON.stringify(updated));
    toast({ title: 'Filter settings saved' });
  };
  const [newMetal, setNewMetal] = useState('');
  const [newPriceRange, setNewPriceRange] = useState({ label: '', value: '' });

  // Theme customization state
  const [activeTheme, setActiveTheme] = useState('ocean-teal');
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [marqueeMessages, setMarqueeMessages] = useState<string[]>([]);
  const [newMarqueeMessage, setNewMarqueeMessage] = useState('');

  const colorThemes: Record<string, { label: string; swatch: string; primary: string; ring: string }> = {
    'ocean-teal': { label: 'Ocean Teal', swatch: 'hsl(195 50% 45%)', primary: '195 50% 45%', ring: '195 50% 45%' },
    'rose-gold': { label: 'Warm Rose Gold', swatch: 'hsl(350 40% 50%)', primary: '350 40% 50%', ring: '350 40% 50%' },
    'icy-silver': { label: 'Icy Silver', swatch: 'hsl(210 25% 45%)', primary: '210 25% 45%', ring: '210 25% 45%' },
    'deep-amethyst': { label: 'Deep Amethyst', swatch: 'hsl(270 40% 45%)', primary: '270 40% 45%', ring: '270 40% 45%' },
  };

  const applyColorTheme = (key: string) => {
    setActiveTheme(key);
    const t = colorThemes[key];
    document.documentElement.style.setProperty('--primary', t.primary);
    document.documentElement.style.setProperty('--ring', t.ring);
  };

  const toggleDarkMode = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
  };

  /* ── Queries ── */
  const { data: allCategories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: productService.getCategories,
    enabled: role === 'admin' || role === 'staff',
  });
  const categoryNames = useMemo(() => allCategories.map((c) => c.name), [allCategories]);
  const subcategoriesFor = (categoryName: string): string[] =>
    allCategories.find((c) => c.name === categoryName)?.subcategories ?? [];

  const { data: adminStoreConfig } = useQuery({
    queryKey: ['admin-store-config'],
    queryFn: adminService.getStoreConfig,
    enabled: role === 'admin',
    meta: { errorMessage: 'Failed to load store theme config' },
  });

  const { data: deliveryConfig } = useQuery({
    queryKey: ['admin-delivery-config'],
    queryFn: deliveryConfigService.getAdminDeliveryConfig,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load delivery charges' },
  });

  const { data: stallConfig = DEFAULT_STALL_CONFIG } = useQuery({
    queryKey: ['admin-stall-config'],
    queryFn: stallConfigService.getAdminStallConfig,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load offline-stall config' },
  });

  const { data: invoiceConfig } = useQuery({
    queryKey: ['admin-invoice-config'],
    queryFn: invoiceConfigService.getAdminInvoiceConfig,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load invoice settings' },
  });

  const { data: adminStats, isLoading: statsLoading } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: adminService.getStats,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load dashboard stats' },
  });

  const { data: allProducts = [], isLoading: productsLoading, isError: productsError } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () => productService.getProducts(),
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load products' },
  });

  // Total grams of metal currently in stock — Photo Frames aren't tracked by
  // metal weight the way jewelry is, so they don't count toward this total.
  const totalStockWeightGrams = useMemo(
    () =>
      allProducts
        .filter((p) => p.category !== 'Photo Frames')
        .reduce((sum, p) => sum + (p.weightInGrams || 0) * (p.stockAvailable ?? 0), 0),
    [allProducts],
  );

  const { data: allOrders = [], isLoading: ordersLoading, isError: ordersError } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: adminService.getAllOrders,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load orders' },
  });

  const { data: allUsers = [], isLoading: usersLoading, isError: usersError } = useQuery({
    queryKey: ['admin-users'],
    queryFn: adminService.getAllUsers,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load customers' },
  });

  const { data: allSavings = [], isLoading: savingsLoading, isError: savingsError } = useQuery({
    queryKey: ['admin-savings'],
    queryFn: adminService.getAllSavingsSchemes,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load savings schemes' },
  });

  const { data: allSchemePlans = [], isLoading: schemePlansLoading, isError: schemePlansError } = useQuery({
    queryKey: ['admin-scheme-plans'],
    queryFn: adminService.getAllSchemePlans,
    enabled: role === 'admin',
    meta: { errorMessage: 'Failed to load scheme plans' },
  });

  // Item 2: KYC review queue — admin + staff, mirrors the return-video reconciliation queue.
  const { data: allIdProofs = [], isLoading: idProofsLoading, isError: idProofsError } = useQuery({
    queryKey: ['admin-id-proofs'],
    queryFn: () => adminService.getIdProofs(),
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load ID proof submissions' },
  });

  const { data: allCoupons = [], isLoading: couponsLoading, isError: couponsError } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: couponService.getAllCoupons,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load coupons' },
  });

  const { data: allReturns = [], isLoading: returnsLoading, isError: returnsError } = useQuery({
    queryKey: ['admin-returns'],
    queryFn: returnsService.getAllReturns,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load return requests' },
  });

  const { data: unmatchedVideos = [], isLoading: unmatchedVideosLoading } = useQuery({
    queryKey: ['admin-unmatched-return-videos'],
    queryFn: returnsService.getUnmatchedVideos,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load unmatched return videos' },
  });
  const [linkVideoSelection, setLinkVideoSelection] = useState<Record<string, string>>({});

  const { data: silverRates = [], isLoading: ratesLoading, isError: ratesError, isSuccess: ratesSuccess } = useQuery({
    queryKey: ['admin-silver-rates'],
    queryFn: silverRateService.getAllRates,
    enabled: role === 'admin' || role === 'staff',
    meta: { errorMessage: 'Failed to load silver rates' },
  });

  // Gold rates mirror silver. The endpoint may not be deployed yet (see
  // docs/25-price-update-guard-and-notification.md); retry is disabled so a 404 settles
  // quickly and the freshness check simply skips gold until it exists.
  const { data: goldRates = [], isSuccess: goldRatesSuccess } = useQuery({
    queryKey: ['admin-gold-rates'],
    queryFn: goldRateService.getAllRates,
    enabled: role === 'admin' || role === 'staff',
    retry: false,
    meta: { errorMessage: 'Failed to load gold rates' },
  });
  // Most recent rate per metal, for the Record Collection dialog's live gram estimate.
  const latestSilverRate = [...silverRates].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]?.ratePerGram;
  const latestGoldRate = [...goldRates].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]?.ratePerGram;

  // Authoritative block flag persisted by the 10:00 IST cron (B4). Source of truth for the
  // lock — the backend allows staff to read this too (adminOrStaff), since staff can hit the
  // same mandatory-update lock. Without it, staff fall back to the client-side rule below,
  // which uses the BROWSER's local clock/timezone and can spuriously lock/unlock relative to
  // the server's IST-correct check. Polled so the lock engages at the cutoff without a reload.
  const { data: rateStatus, isSuccess: rateStatusSuccess } = useQuery({
    queryKey: ['admin-rate-status'],
    queryFn: rateStatusService.getRateStatus,
    enabled: role === 'admin' || role === 'staff',
    retry: false,
    refetchInterval: 60_000,
  });

  // Re-evaluate the daily-rate block as the clock advances (so the client-side fallback engages
  // at the 10am cutoff without a manual reload).
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const rateBlock = useMemo(() => {
    // Prefer the server's authoritative flag; reconcile with fresh client data so saving a
    // rate clears the lock instantly. Fall back to the pure client-side rule when the
    // endpoint is unavailable (staff, or server down).
    if (rateStatusSuccess && rateStatus) {
      return resolveRateBlock(
        rateStatus,
        { silver: latestRateDate(silverRates), gold: latestRateDate(goldRates) },
        now,
      );
    }
    return computeRateBlock(
      {
        silver: { available: ratesSuccess, latestDate: latestRateDate(silverRates) },
        gold: { available: goldRatesSuccess, latestDate: latestRateDate(goldRates) },
      },
      now,
    );
  }, [rateStatusSuccess, rateStatus, ratesSuccess, silverRates, goldRates, goldRatesSuccess, now]);

  // Combined silver + gold history for the rate-management table, one row per calendar day
  // (newest first) so a day's silver and gold rates sit side by side instead of as separate,
  // visually-identical rows distinguished only by a raw purity value (e.g. "999" vs "916").
  const metalRateHistory = useMemo(() => {
    interface MetalRateRow {
      dateKey: string;
      date: string;
      silver?: (typeof silverRates)[number];
      gold?: (typeof goldRates)[number];
    }
    const byDate = new Map<string, MetalRateRow>();
    const dayKey = (raw: string) => {
      const d = new Date(raw);
      return Number.isNaN(d.getTime()) ? raw : d.toISOString().slice(0, 10);
    };

    silverRates.forEach((rate) => {
      const key = dayKey(rate.date);
      const row = byDate.get(key) ?? { dateKey: key, date: rate.date };
      row.silver = rate;
      byDate.set(key, row);
    });
    goldRates.forEach((rate) => {
      const key = dayKey(rate.date);
      const row = byDate.get(key) ?? { dateKey: key, date: rate.date };
      row.gold = rate;
      byDate.set(key, row);
    });

    return Array.from(byDate.values()).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [silverRates, goldRates]);

  // Inventory is admin-only (product decision) — staff mirror admin everywhere else.
  const { data: inventoryTransactions = [], isLoading: inventoryLoading } = useQuery({
    queryKey: ['admin-inventory-transactions'],
    queryFn: () => inventoryService.getTransactions(),
    enabled: role === 'admin',
    meta: { errorMessage: 'Failed to load inventory transactions' },
  });

  const { data: lowStockItems = [], isLoading: lowStockLoading } = useQuery({
    queryKey: ['admin-inventory-low-stock'],
    queryFn: inventoryService.getLowStock,
    enabled: role === 'admin',
    meta: { errorMessage: 'Failed to load low stock alerts' },
  });

  const { data: inventorySummary } = useQuery({
    queryKey: ['admin-inventory-summary'],
    queryFn: inventoryService.getSummary,
    enabled: role === 'admin',
    meta: { errorMessage: 'Failed to load inventory summary' },
  });

  /* ── Mutations ── */
  const deleteProductMutation = useMutation({
    mutationFn: adminService.deleteProduct,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      toast({ title: 'Product Deleted' });
    },
  });

  const createProductMutation = useMutation({
    mutationFn: adminService.createProduct,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setShowAddProduct(false);
      setProductForm({ name: '', price: '', originalPrice: '', images: [], material: '', category: '', subcategory: '', tags: [], weight: '', purity: '925', description: '', inStock: true, variants: [], isFixedPrice: false, makingChargeType: 'percentage', makingChargeValue: '', wastageType: 'percentage', wastageValue: '' });
      setTagDraft('');
      setCreateTried(false);
      toast({ title: 'Product Created' });
    },
    onError: (err) => productSaveFailed(err, setCreateServerErrs, "Couldn't create the product"),
  });

  const updateOrderStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      adminService.updateOrderStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      toast({ title: 'Order Status Updated' });
    },
  });

  const updateSavingsMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: SavingsAdminUpdatePayload }) =>
      adminService.updateSavingsScheme(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      setEditingSavings(null);
      toast({ title: 'Passbook Updated' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update passbook',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  // Item 16 (2026-12): the activity workbook for any IST date range; it also goes out daily at 9 PM.
  const [reportRange, setReportRange] = useState(() => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return { from: today, to: today };
  });
  const sendReportMutation = useMutation({
    mutationFn: () => adminService.sendActivityReport(reportRange.from, reportRange.to),
    onSuccess: (r) => toast({
      title: 'Report sent',
      description: `${r.emailedTo.length ? `Emailed to ${r.emailedTo.join(', ')}` : 'No admin email on file'} · WhatsApp ${r.whatsappSent ? 'sent' : 'not sent'}`,
    }),
    onError: (err) => toast({ variant: 'destructive', title: "Couldn't send the report", description: err instanceof ApiError ? err.message : 'Please try again.' }),
  });

  const ledgerPrintRef = useRef<HTMLDivElement>(null);

  // Item 9 (2026-12): admins tick several passbooks and delete them together.
  const [selectedSavingsIds, setSelectedSavingsIds] = useState<string[]>([]);
  const bulkDeleteSavingsMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(ids.map((id) => adminService.deleteSavingsScheme(id)));
      return { failed: ids.filter((_, i) => results[i].status === 'rejected') };
    },
    onSuccess: ({ failed }, ids) => {
      queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      setSelectedSavingsIds(failed);
      toast(failed.length
        ? { variant: 'destructive', title: `Deleted ${ids.length - failed.length} of ${ids.length}`, description: 'The ones still ticked could not be deleted.' }
        : { title: `${ids.length} passbook${ids.length === 1 ? '' : 's'} deleted` });
    },
  });

  const deleteSavingsMutation = useMutation({
    mutationFn: adminService.deleteSavingsScheme,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      toast({ title: 'Passbook Deleted' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to delete passbook',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const recordSavingsPaymentMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { amount: number; materialRate?: number } }) =>
      adminService.recordSavingsPayment(id, data),
    onSuccess: (updatedScheme) => {
      queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      setRecordingPaymentScheme(null);
      setRecordPaymentForm({ amount: '', materialRate: '' });
      // The row this call just created is the most recently paid real row on the returned scheme.
      const realPayments = (updatedScheme.payments ?? []).filter((p) => p.amount > 0);
      const credited = realPayments.reduce<typeof realPayments[number] | undefined>(
        (latest, row) => (!latest || new Date(row.paidAt) > new Date(latest.paidAt) ? row : latest),
        undefined,
      );
      const gramNote = credited && credited.materialWeight > 0
        ? ` — ${credited.materialWeight.toFixed(3)}g ${updatedScheme.metal === 'GOLD' ? 'Gold' : 'Silver'} at ${formatPrice(credited.materialRate)}/g.`
        : '';
      toast({ title: 'Collection Recorded', description: gramNote ? gramNote.replace(/^ — /, '') : undefined });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to record collection',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const updateSavingsPaymentRowMutation = useMutation({
    mutationFn: ({ id, index, data }: { id: string; index: number; data: Record<string, number> }) =>
      adminService.updateSavingsPaymentRow(id, index, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      setViewingLedgerScheme(updated);
      setEditingPaymentRowIndex(null);
      toast({ title: 'Ledger Row Updated' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update ledger row',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const deleteSavingsPaymentRowMutation = useMutation({
    mutationFn: ({ id, index }: { id: string; index: number }) => adminService.deleteSavingsPaymentRow(id, index),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      setViewingLedgerScheme(updated);
      toast({ title: 'Ledger Row Deleted' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to delete ledger row',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const cancelSavingsMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { giftsValueDeducted?: number; note?: string } }) =>
      adminService.cancelSavingsScheme(id, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      setCancellingSavings(null);
      setCancelForm({ giftsValueDeducted: '', note: '' });
      const c = updated.cancellation;
      toast({
        title: 'Scheme Cancelled',
        description: c
          ? `₹${c.penaltyAmount.toLocaleString('en-IN')} forfeited, ₹${c.netRedeemable.toLocaleString('en-IN')} redeemable in goods.`
          : undefined,
      });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to cancel scheme',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const computeRedemptionMutation = useMutation({
    mutationFn: (id: string) => adminService.computeSavingsRedemption(id),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-savings'] });
      const mb = updated.maturityBenefits;
      const description = mb
        ? `${mb.goldGrams ?? 0}g gold (₹${(mb.goldCoinValue ?? 0).toLocaleString('en-IN')}), ${mb.silverGrams ?? 0}g silver, ₹${(mb.giftsValue ?? 0).toLocaleString('en-IN')} gifts`
        : undefined;
      toast({ title: 'Redemption Payout Computed', description });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to compute redemption payout',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const verifyIdProofMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { status: 'Verified' | 'Rejected'; rejectionReason?: string } }) =>
      adminService.verifyIdProof(id, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-id-proofs'] });
      toast({ title: updated.verificationStatus === 'Verified' ? 'ID Proof Verified' : 'ID Proof Rejected' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update ID proof',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const updateSchemePlanMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<SchemePlanInput> }) =>
      adminService.updateSchemePlan(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-scheme-plans'] });
      setEditingSchemePlan(null);
      toast({ title: 'Scheme Plan Updated' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update scheme plan',
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const createCouponMutation = useMutation({
    mutationFn: couponService.createCoupon,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      setShowAddCoupon(false);
      toast({ title: 'Coupon Created' });
    },
  });

  const deleteCouponMutation = useMutation({
    mutationFn: couponService.deleteCoupon,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      toast({ title: 'Coupon Deleted' });
    },
  });

  const toggleCouponMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      couponService.toggleCoupon(id, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
  });

  const updateReturnMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      returnsService.updateReturnStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-returns'] });
      toast({ title: 'Return Status Updated' });
    },
  });

  const linkVideoMutation = useMutation({
    mutationFn: ({ videoId, returnId }: { videoId: string; returnId: string }) =>
      returnsService.linkUnmatchedVideo(videoId, returnId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-returns'] });
      queryClient.invalidateQueries({ queryKey: ['admin-unmatched-return-videos'] });
      toast({ title: 'Video Linked', description: 'The video is now attached to the return request.' });
    },
    onError: () => {
      toast({ title: 'Link failed', description: 'Unable to link this video.', variant: 'destructive' });
    },
  });

  // Route to the right metal: the dialog's purity dropdown offers Silver / 22K Gold,
  // so a "gold" selection must hit the gold endpoint instead of the silver one.
  const updateRateMutation = useMutation({
    mutationFn: (payload: UpdateSilverRatePayload) =>
      /gold/i.test(payload.purity)
        ? goldRateService.updateRate(payload)
        : silverRateService.updateRate(payload),
    onSuccess: (_data, payload) => {
      const isGold = /gold/i.test(payload.purity);
      queryClient.invalidateQueries({ queryKey: [isGold ? 'admin-gold-rates' : 'admin-silver-rates'] });
      setShowUpdateRate(false);
      toast({ title: isGold ? 'Gold Rate Updated' : 'Silver Rate Updated' });
    },
    onError: (err, payload) => {
      const isGold = /gold/i.test(payload.purity);
      toast({
        variant: 'destructive',
        title: `Failed to update ${isGold ? 'gold' : 'silver'} rate`,
        description: err instanceof ApiError ? err.message : 'Please try again.',
      });
    },
  });

  const inwardMutation = useMutation({
    mutationFn: inventoryService.recordInward,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-summary'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-low-stock'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setShowInwardModal(false);
      setInventoryForm({ productId: '', quantity: '', reason: '' });
      toast({ title: 'Stock Inward Recorded' });
    },
    onError: () => toast({ title: 'Failed to record inward', variant: 'destructive' }),
  });

  const outwardMutation = useMutation({
    mutationFn: inventoryService.recordOutward,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-summary'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-low-stock'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setShowOutwardModal(false);
      setInventoryForm({ productId: '', quantity: '', reason: '' });
      toast({ title: 'Stock Outward Recorded' });
    },
    onError: () => toast({ title: 'Failed to record outward', variant: 'destructive' }),
  });

  const reconcileMutation = useMutation({
    mutationFn: inventoryService.reconcile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-summary'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-low-stock'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setShowReconcileModal(false);
      setReconcileForm({ productId: '', physicalCount: '' });
      toast({ title: 'Inventory Reconciled' });
    },
    onError: () => toast({ title: 'Failed to reconcile', variant: 'destructive' }),
  });

  const updateProductMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof adminService.updateProduct>[1] }) =>
      adminService.updateProduct(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setProductModalMode(null);
      setEditingProduct(null);
      toast({ title: 'Product Updated' });
    },
    onError: (err) => productSaveFailed(err, setEditServerErrs, "Couldn't save the product"),
  });

  const deleteUserMutation = useMutation({
    mutationFn: adminService.deleteUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast({ title: 'Customer Deleted' });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { name: string; phone: string; city: string } }) =>
      adminService.updateUser(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setEditingUser(null);
      toast({ title: 'Customer Updated' });
    },
  });

  const updateStoreConfigMutation = useMutation({
    mutationFn: adminService.updateStoreConfig,
    onSuccess: () => {
      toast({ title: 'Theme Saved', description: 'Global theme preferences have been saved.' });
    },
    onError: () => {
      toast({ title: 'Save failed', description: 'Unable to save theme settings.', variant: 'destructive' });
    },
  });

  const updateDeliveryConfigMutation = useMutation({
    mutationFn: deliveryConfigService.updateDeliveryConfig,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-delivery-config'] });
      void queryClient.invalidateQueries({ queryKey: ['delivery-config'] });
      toast({ title: 'Delivery Charges Saved', description: 'Zone delivery charges have been updated.' });
    },
    onError: () => {
      toast({ title: 'Save failed', description: 'Unable to save delivery charges.', variant: 'destructive' });
    },
  });

  const updateStallConfigMutation = useMutation({
    mutationFn: stallConfigService.updateStallConfig,
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-stall-config'] });
      void queryClient.invalidateQueries({ queryKey: ['stall-config'] });
      toast({ title: `Offline Stall ${data.active ? 'Activated' : 'Deactivated'}` });
    },
    onError: () => {
      toast({ title: 'Save failed', description: 'Unable to update offline-stall mode.', variant: 'destructive' });
    },
  });

  const updateInvoiceConfigMutation = useMutation({
    mutationFn: invoiceConfigService.updateInvoiceConfig,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-invoice-config'] });
      void queryClient.invalidateQueries({ queryKey: ['invoice-config'] });
      toast({ title: 'Invoice Settings Saved', description: 'Company details for customer invoices have been updated.' });
    },
    onError: () => {
      toast({ title: 'Save failed', description: 'Unable to save invoice settings.', variant: 'destructive' });
    },
  });

  const sendBroadcastMutation = useMutation({
    mutationFn: adminService.sendWhatsAppBroadcast,
    onSuccess: (data) => {
      setBroadcastMessage('');
      toast({
        title: 'Broadcast Sent',
        description: `Delivered to ${data.sent}/${data.recipients} customers${data.failed ? ` (${data.failed} failed)` : ''}.`,
      });
    },
    onError: () => {
      toast({ title: 'Broadcast failed', description: 'Unable to send WhatsApp broadcast.', variant: 'destructive' });
    },
  });

  const changeUserPasswordMutation = useMutation({
    mutationFn: ({ userId, newPassword }: { userId: string; newPassword: string }) =>
      authService.changePassword(userId, newPassword),
    onSuccess: () => {
      setPasswordTargetUser(null);
      setNewUserPassword('');
      toast({
        title: 'Password Updated',
        description: 'Customer password changed successfully.',
      });
    },
    onError: (error: unknown) => {
      let description = 'Failed to change password.';

      if (error instanceof ApiError) {
        if (error.statusCode === 400) {
          description = 'Password is weak or invalid.';
        } else if (error.statusCode === 403) {
          description = 'You are not allowed to change this user password.';
        } else if (error.statusCode === 404) {
          description = 'Target user was not found.';
        } else if (error.message) {
          description = error.message;
        }
      }

      toast({
        title: 'Change password failed',
        description,
        variant: 'destructive',
      });
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: ({ name, parent }: { name: string; parent?: string }) => productService.createCategory(name, parent),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setNewCategory('');
      setNewCategoryParent('');
      toast({ title: 'Category Added' });
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: ({ name, parent }: { name: string; parent?: string }) => productService.deleteCategory(name, parent),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast({ title: 'Category Removed' });
    },
  });

  useEffect(() => {
    if (!adminStoreConfig) return;
    if (!colorThemes[adminStoreConfig.theme]) return;

    setActiveTheme(adminStoreConfig.theme);
    const selected = colorThemes[adminStoreConfig.theme];
    document.documentElement.style.setProperty('--primary', selected.primary);
    document.documentElement.style.setProperty('--ring', selected.ring);
    setIsDark(!!adminStoreConfig.isDark);
    document.documentElement.classList.toggle('dark', !!adminStoreConfig.isDark);
    setMarqueeMessages(adminStoreConfig.marqueeMessages ?? []);
    localStorage.setItem('kv-theme-config', JSON.stringify(adminStoreConfig));
  }, [adminStoreConfig]);

  // Seed the delivery-charges form once the saved config arrives.
  useEffect(() => {
    if (!deliveryConfig) return;
    setDeliveryForm({
      chennai: String(deliveryConfig.chennai),
      otherDistrict: String(deliveryConfig.otherDistrict),
      otherState: String(deliveryConfig.otherState),
    });
  }, [deliveryConfig]);

  // Seed the invoice/GSTIN settings form once the saved config arrives.
  useEffect(() => {
    if (!invoiceConfig) return;
    setInvoiceForm({
      companyName: invoiceConfig.companyName,
      gstin: invoiceConfig.gstin,
      companyAddress: invoiceConfig.companyAddress,
      companyPhone: invoiceConfig.companyPhone,
      companyEmail: invoiceConfig.companyEmail,
    });
  }, [invoiceConfig]);

  // Searchable Product Dropdown Component
  const ProductSearchSelect = ({ 
    value, 
    onValueChange, 
    products 
  }: { 
    value: string; 
    onValueChange: (val: string) => void; 
    products: any[] 
  }) => {
    const [open, setOpen] = useState(false);
    const selectedProduct = products.find((p) => p.id === value);

    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between mt-1 font-normal"
          >
            {selectedProduct ? (
              <span className="truncate">{selectedProduct.name}</span>
            ) : (
              <span className="text-muted-foreground">Select product...</span>
            )}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search product name..." />
            <CommandList>
              <CommandEmpty>No product found.</CommandEmpty>
              <CommandGroup>
                {products.map((product) => (
                  <CommandItem
                    key={product.id}
                    value={product.name}
                    onSelect={() => {
                      onValueChange(product.id === value ? "" : product.id);
                      setOpen(false);
                    }}
                    className="flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex flex-col">
                      <span className="font-medium">{product.name}</span>
                      <span className="text-[10px] text-muted-foreground uppercase">{product.category}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                        product.inStock ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                      }`}>
                        {product.inStock ? 'In Stock' : 'Out of Stock'}
                      </span>
                      {value === product.id && <Check className="h-4 w-4 text-primary" />}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    );
  };

  if (!isAuthenticated || (role !== 'admin' && role !== 'staff')) {
    return <Navigate to="/login" />;
  }

  const ApiErrorState = ({ message }: { message: string }) => (
    <div className="flex flex-col items-center justify-center py-12 text-destructive gap-2">
      <XCircle className="h-8 w-8" />
      <p className="text-sm font-medium">{message}</p>
      <p className="text-xs text-muted-foreground">Check that the backend API is running and your VITE_API_URL is correct.</p>
    </div>
  );

  const stats = isStaffOnly
    ? [
        { title: 'Total Orders', value: adminStats?.totalOrders?.toString() ?? '0', icon: ShoppingCart, change: adminStats?.changes?.orders ?? null },
        { title: 'Total Products', value: adminStats?.totalProducts?.toString() ?? '0', icon: Package, change: adminStats?.changes?.products ?? null },
        { title: 'Total Customers', value: adminStats?.totalCustomers?.toString() ?? '0', icon: Users, change: adminStats?.changes?.customers ?? null },
      ]
    : [
        { title: 'Total Revenue', value: adminStats?.totalRevenue != null ? `₹${adminStats.totalRevenue.toLocaleString('en-IN')}` : '₹0', icon: DollarSign, change: adminStats?.changes?.revenue ?? null },
        { title: 'Total Orders', value: adminStats?.totalOrders?.toString() ?? '0', icon: ShoppingCart, change: adminStats?.changes?.orders ?? null },
        { title: 'Total Products', value: adminStats?.totalProducts?.toString() ?? '0', icon: Package, change: adminStats?.changes?.products ?? null },
        { title: 'Total Customers', value: adminStats?.totalCustomers?.toString() ?? '0', icon: Users, change: adminStats?.changes?.customers ?? null },
      ];

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(price);
  };

  const filteredProducts = allProducts.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredOrders = allOrders.filter(
    (o) =>
      (orderStatusFilter === 'all' || o.status === orderStatusFilter) &&
      (orderChannelFilter === 'all' || o.channel === orderChannelFilter),
  );

  const availableSchemeTypes = Array.from(new Set(allSavings.map((s) => s.schemeType).filter(Boolean)));
  const filteredSavings = schemeTypeFilter === 'all'
    ? allSavings
    : allSavings.filter((s) => s.schemeType === schemeTypeFilter);

  /** Diwali-only inline badge showing the computed redemption payout, if any. */
  const redemptionBadge = (s: SavingsEnrollment) => {
    if (s.schemeType !== 'DIWALI' || !s.maturityBenefits?.computedAt) return null;
    const mb = s.maturityBenefits;
    return (
      <span className="block w-fit mt-1 text-[10px] px-1.5 py-0.5 rounded-full bg-green-100 text-green-700">
        {mb.goldGrams ?? 0}g gold computed
      </span>
    );
  };

  /** Opens the Scheme Plans edit dialog, hydrating the form (including type-conditional Diwali fields) from the plan. */
  const openEditSchemePlan = (plan: SchemePlan) => {
    setEditingSchemePlan(plan);
    setSchemePlanForm({
      name: plan.name,
      description: plan.description ?? '',
      isActive: plan.isActive,
      durationMonths: String(plan.durationMonths ?? ''),
      bonusMonths: String(plan.bonusMonths ?? ''),
      passbookPrefix: plan.passbookPrefix ?? '',
      paymentDueDayOfMonth: String(plan.paymentDueDayOfMonth ?? ''),
      earlyExitPenaltyPercent: String(plan.earlyExitPenaltyPercent ?? ''),
      monthlyAmounts: (plan.monthlyAmounts ?? []).map(String),
      minPaymentAmount: plan.minPaymentAmount != null ? String(plan.minPaymentAmount) : '',
      tiers: (plan.tiers ?? plan.monthlyAmounts.map((amount): SchemeTier => ({ amount }))).map((t) => ({
        amount: String(t.amount),
        goldValue: t.goldValue != null ? String(t.goldValue) : '',
        silverGrams: t.silverGrams != null ? String(t.silverGrams) : '',
        imageUrl: t.imageUrl ?? '',
      })),
      bonusPercents: (plan.monthlyInterestPercent ?? []).join(', '),
      maxConsecutiveMissedMonths: plan.maxConsecutiveMissedMonths != null ? String(plan.maxConsecutiveMissedMonths) : '',
      hamperGoldCoinPurity: plan.hamper?.goldCoinPurity ?? '',
      hamperSilverCoinGrams: plan.hamper?.silverCoinGrams != null ? String(plan.hamper.silverCoinGrams) : '',
      hamperGiftsValue: plan.hamper?.giftsValue != null ? String(plan.hamper.giftsValue) : '',
      hamperGifts: plan.hamper?.gifts ?? [],
    });
  };

  const selectedOrderDetails = allOrders.find((o) => o.id === selectedOrder);

  /** Drops empty variant rows and trims fields before sending to the API. */
  const cleanVariants = (variants: ProductVariant[]): ProductVariant[] =>
    variants
      .map((v) => ({
        label: v.label.trim(),
        weight: v.weight.trim(),
        height: v.height?.trim() || undefined,
        breadth: v.breadth?.trim() || undefined,
      }))
      .filter((v) => v.label || v.weight);

  /** Builds a ProductCharge from form fields, or undefined when no value was entered. */
  const toCharge = (type: ChargeType, value: string) =>
    value.trim() === '' ? undefined : { type, value: Number(value) };

  // Validation for the create / edit charge inputs (skipped when the product is fixed-price).
  const createMakingErr = productForm.isFixedPrice ? '' : validateCharge(productForm.makingChargeType, productForm.makingChargeValue);
  const createWastageErr = productForm.isFixedPrice ? '' : validateCharge(productForm.wastageType, productForm.wastageValue);
  const createErrors: ProductFieldErrors = { ...(createTried ? productFormErrors(productForm) : {}), ...createServerErrs };
  const editMakingErr = editProductForm.isFixedPrice ? '' : validateCharge(editProductForm.makingChargeType, editProductForm.makingChargeValue);
  const editWastageErr = editProductForm.isFixedPrice ? '' : validateCharge(editProductForm.wastageType, editProductForm.wastageValue);
  const editErrors: ProductFieldErrors = { ...(editTried ? productFormErrors(editProductForm) : {}), ...editServerErrs };

  // A delivery charge must be a non-negative number.
  const isValidCharge = (value: string) => {
    const n = Number(value);
    return value.trim() !== '' && Number.isFinite(n) && n >= 0;
  };
  const deliveryFormValid =
    isValidCharge(deliveryForm.chennai) &&
    isValidCharge(deliveryForm.otherDistrict) &&
    isValidCharge(deliveryForm.otherState);

  const handleSaveDeliveryConfig = () => {
    if (!deliveryFormValid) return;
    updateDeliveryConfigMutation.mutate({
      chennai: Number(deliveryForm.chennai),
      otherDistrict: Number(deliveryForm.otherDistrict),
      otherState: Number(deliveryForm.otherState),
    } satisfies DeliveryConfig);
  };

  const handleCreateProduct = () => {
    if (productFormBlocked(productForm, setCreateTried, setCreateServerErrs)) return;
    createProductMutation.mutate({
      name: productForm.name,
      price: Number(productForm.price),
      originalPrice: productForm.originalPrice ? Number(productForm.originalPrice) : undefined,
      image: productForm.images[0] || '',
      images: productForm.images,
      material: productForm.material,
      category: productForm.category,
      subcategory: productForm.subcategory || undefined,
      tags: productForm.tags,
      // A fixed-price product has no meaningful gram weight.
      weight: productForm.isFixedPrice ? '' : productForm.weight,
      purity: productForm.purity,
      description: productForm.description,
      inStock: productForm.inStock,
      variants: cleanVariants(productForm.variants),
      isFixedPrice: productForm.isFixedPrice,
      // Making charge & wastage feed the dynamic price calc, which a fixed-price product skips.
      makingCharge: productForm.isFixedPrice ? undefined : toCharge(productForm.makingChargeType, productForm.makingChargeValue),
      wastage: productForm.isFixedPrice ? undefined : toCharge(productForm.wastageType, productForm.wastageValue),
    });
  };

  const handleUpdateProduct = () => {
    if (!editingProduct) return;
    if (productFormBlocked(editProductForm, setEditTried, setEditServerErrs)) return;
    updateProductMutation.mutate({
      id: editingProduct.id,
      data: {
        name: editProductForm.name,
        price: Number(editProductForm.price),
        originalPrice: editProductForm.originalPrice ? Number(editProductForm.originalPrice) : undefined,
        image: editProductForm.images[0] || '',
        images: editProductForm.images,
        material: editProductForm.material,
        category: editProductForm.category,
        // Always send subcategory (even '') so switching a product away from a
        // category with children actually clears its old subcategory — JSON
        // serialization drops `undefined` keys, which would otherwise leave
        // the stale value in place on a partial update.
        subcategory: editProductForm.subcategory || '',
        tags: editProductForm.tags,
        // A fixed-price product has no meaningful gram weight.
        weight: editProductForm.isFixedPrice ? '' : editProductForm.weight,
        purity: editProductForm.purity,
        description: editProductForm.description,
        inStock: editProductForm.inStock,
        variants: cleanVariants(editProductForm.variants),
        isFixedPrice: editProductForm.isFixedPrice,
        makingCharge: editProductForm.isFixedPrice ? undefined : toCharge(editProductForm.makingChargeType, editProductForm.makingChargeValue),
        wastage: editProductForm.isFixedPrice ? undefined : toCharge(editProductForm.wastageType, editProductForm.wastageValue),
      },
    });
  };

  const openProductModal = (product: typeof allProducts[0], mode: 'view' | 'edit') => {
    setEditTried(false);
    setEditServerErrs({});
    setEditingProduct(product);
    setProductModalMode(mode);
    setEditProductForm({
      name: product.name,
      price: String(product.price),
      originalPrice: product.originalPrice ? String(product.originalPrice) : '',
      images: product.images?.length ? [...product.images] : (product.image ? [product.image] : []),
      material: product.material || '',
      category: product.category || '',
      subcategory: product.subcategory || '',
      tags: product.tags ? [...product.tags] : [],
      weight: product.weight || '',
      purity: product.purity || '',
      description: product.description || '',
      inStock: product.inStock,
      variants: product.variants ? product.variants.map((v) => ({ ...v })) : [],
      isFixedPrice: product.isFixedPrice ?? false,
      makingChargeType: product.makingCharge?.type ?? 'percentage',
      makingChargeValue: product.makingCharge ? String(product.makingCharge.value) : '',
      wastageType: product.wastage?.type ?? 'percentage',
      wastageValue: product.wastage ? String(product.wastage.value) : '',
    });
    setEditTagDraft('');
  };

  // Mandatory daily rate update: lock the panel for admin/staff until today's stale
  // metal rate(s) are recorded. Customers never reach this page (guarded above).
  if (rateBlock.blocked) {
    return (
      <RateUpdateGate
        staleMetals={rateBlock.staleMetals}
        userName={user?.name}
        notifyNumber="+918825649680"
        canUpdate={role === 'admin'}
      />
    );
  }

  // Unknown tab in the URL, or a staff user hitting the admin-only "theme" route directly —
  // send them to a valid default rather than rendering a blank tab panel.
  if (!isTabAccessible) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return (
    <div className="min-h-screen pt-24 pb-16 bg-muted/30">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="font-serif text-4xl font-bold text-foreground">Admin Panel</h1>
            <p className="text-muted-foreground">
              Welcome back, {user?.name}
              <span className={`ml-2 inline-block text-xs px-2 py-0.5 rounded-full font-medium ${isStaffOnly ? 'bg-blue-100 text-blue-700' : 'bg-accent/20 text-primary'}`}>
                {role}
              </span>
            </p>
          </div>
          <Button>
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Button>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(value) => navigate(`/admin/${value}`)}
          className="space-y-6"
        >
          <TabsList className="flex-wrap h-auto gap-1">
            <TabsTrigger value="dashboard" className="gap-2">
              <LayoutDashboard className="h-4 w-4" />
              Dashboard
            </TabsTrigger>
            <TabsTrigger value="products" className="gap-2">
              <Package className="h-4 w-4" />
              Products
            </TabsTrigger>
            <TabsTrigger value="orders" className="gap-2">
              <ShoppingCart className="h-4 w-4" />
              Orders
            </TabsTrigger>
            <TabsTrigger value="in-store-sale" className="gap-2">
              <Store className="h-4 w-4" />
              In-store Sale
            </TabsTrigger>
            <TabsTrigger value="customers" className="gap-2">
              <Users className="h-4 w-4" />
              Customers
            </TabsTrigger>
            <TabsTrigger value="savings" className="gap-2">
              <CreditCard className="h-4 w-4" />
              Savings
            </TabsTrigger>
            <TabsTrigger value="coupons" className="gap-2">
              <Tag className="h-4 w-4" />
              Coupons
            </TabsTrigger>
            <TabsTrigger value="returns" className="gap-2">
              <RotateCcw className="h-4 w-4" />
              Returns
            </TabsTrigger>
            <TabsTrigger value="silver-rates" className="gap-2">
              <BarChart3 className="h-4 w-4" />
              Silver Rates
            </TabsTrigger>
            {/* Shipping, stall and invoice settings — admin only (2026-12: the API refuses staff) */}
            {!isStaffOnly && (
              <TabsTrigger value="shipping" className="gap-2">
                <TrendingUp className="h-4 w-4" />
                Shipping
              </TabsTrigger>
            )}
            {/* Filter config — admin and staff can customize shop filters */}
            <TabsTrigger value="filters" className="gap-2">
              <SlidersHorizontal className="h-4 w-4" />
              Filters
            </TabsTrigger>
            {/* Inventory — admin only (product decision) */}
            {!isStaffOnly && (
              <TabsTrigger value="inventory" className="gap-2">
                <ClipboardList className="h-4 w-4" />
                Inventory
              </TabsTrigger>
            )}
            {/* Theme editor — admin only (financial/branding control) */}
            {!isStaffOnly && (
              <TabsTrigger value="theme" className="gap-2">
                <Palette className="h-4 w-4" />
                Theme
              </TabsTrigger>
            )}
          </TabsList>

          {/* ═══════ DASHBOARD ═══════ */}
          <TabsContent value="dashboard">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              {statsLoading ? (
                Array(4).fill(0).map((_, i) => (
                  <Card key={i} className="p-6 animate-pulse">
                    <div className="h-20 bg-muted rounded"></div>
                  </Card>
                ))
              ) : (
                stats.map((stat, index) => (
                  <Card key={index} className="p-6 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">{stat.title}</p>
                        <p className="text-2xl font-bold mt-1">{stat.value}</p>
                        {stat.change && <p className="text-sm text-green-600 mt-1">{stat.change}</p>}
                      </div>
                      <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center">
                        <stat.icon className="h-6 w-6 text-primary" />
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>

            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold mb-4">Recent Orders</h2>
              {ordersLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order ID</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(adminStats?.recentOrders?.length ? adminStats.recentOrders : allOrders.slice(0, 5)).map((order) => (
                      <TableRow key={order.id}>
                        <TableCell className="font-medium">#{order.id.slice(-6)}</TableCell>
                        <TableCell>{new Date(order.createdAt).toLocaleDateString()}</TableCell>
                        <TableCell>
                          <span
                            className={`text-xs px-2 py-1 rounded-full ${
                              order.status === 'Delivered'
                                ? 'bg-green-100 text-green-700'
                                : order.status === 'Shipped'
                                ? 'bg-blue-100 text-blue-700'
                                : order.status === 'Cancelled'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-yellow-100 text-yellow-700'
                            }`}
                          >
                            {order.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatPrice(order.totalAmount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>

            {role === 'admin' && (
              <Card className="p-6 mt-6">
                <div className="flex items-center gap-2 mb-1">
                  <FileSpreadsheet className="h-5 w-5 text-primary" />
                  <h2 className="font-serif text-xl font-semibold">Activity Report</h2>
                </div>
                <p className="text-sm text-muted-foreground mb-4">
                  Every order (website, app, in-store), scheme entry, payment, rate and product change, one tab each. Sent to
                  admins by email and WhatsApp every day at 9 PM.
                </p>
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <Label htmlFor="report-from">From</Label>
                    <Input id="report-from" type="date" className="mt-1" value={reportRange.from} max={reportRange.to}
                      onChange={(e) => setReportRange((r) => ({ ...r, from: e.target.value }))} />
                  </div>
                  <div>
                    <Label htmlFor="report-to">To</Label>
                    <Input id="report-to" type="date" className="mt-1" value={reportRange.to} min={reportRange.from}
                      onChange={(e) => setReportRange((r) => ({ ...r, to: e.target.value }))} />
                  </div>
                  <Button asChild disabled={!reportRange.from || !reportRange.to}>
                    <a href={adminService.activityReportUrl(reportRange.from, reportRange.to)} download>
                      Download Excel
                    </a>
                  </Button>
                  <Button variant="outline" onClick={() => sendReportMutation.mutate()} disabled={sendReportMutation.isPending || !reportRange.from || !reportRange.to}>
                    {sendReportMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Send to admins now
                  </Button>
                </div>
              </Card>
            )}
          </TabsContent>

          {/* ═══════ PRODUCTS ═══════ */}
          <TabsContent value="products">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-serif text-xl font-semibold">Products</h2>
                <div className="flex gap-4">
                  <Input
                    placeholder="Search products..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-64"
                  />
                  <Dialog open={showAddProduct} onOpenChange={setShowAddProduct}>
                    <DialogTrigger asChild>
                      <Button><Plus className="h-4 w-4 mr-2" />Add Product</Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle className="font-serif">Add New Product</DialogTitle>
                      </DialogHeader>
                      <div className="grid gap-4 py-4">
                        <div>
                          <Label htmlFor="prod-name">Product Name</Label>
                          <Input id="prod-name" aria-invalid={!!createErrors.name} value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} className={`mt-1 ${createErrors.name ? 'border-destructive' : ''}`} />
                          <FieldError msg={createErrors.name} />
                        </div>
                        <div className="rounded-md border border-border/60 p-3 space-y-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <Label htmlFor="prod-fixed">Fixed Price</Label>
                              <p className="text-xs text-muted-foreground">Sold at a flat price — no dynamic rate calculation.</p>
                            </div>
                            <Switch
                              id="prod-fixed"
                              checked={productForm.isFixedPrice}
                              onCheckedChange={(checked) => setProductForm({ ...productForm, isFixedPrice: checked })}
                            />
                          </div>
                          {productForm.isFixedPrice ? (
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <Label htmlFor="prod-price">Price (₹)</Label>
                                <Input id="prod-price" type="number" aria-invalid={!!createErrors.price} value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} className={`mt-1 ${createErrors.price ? 'border-destructive' : ''}`} />
                                <FieldError msg={createErrors.price} />
                              </div>
                              <div>
                                <Label htmlFor="prod-original">Original Price (₹)</Label>
                                <Input id="prod-original" type="number" value={productForm.originalPrice} onChange={(e) => setProductForm({ ...productForm, originalPrice: e.target.value })} className="mt-1" placeholder="Optional" />
                              </div>
                            </div>
                          ) : (
                            <>
                              <ChargeInput
                                label="Making Charge"
                                type={productForm.makingChargeType}
                                value={productForm.makingChargeValue}
                                error={createMakingErr || (createErrors.makingCharge && 'Enter a valid making charge')}
                                onTypeChange={(makingChargeType) => setProductForm({ ...productForm, makingChargeType })}
                                onValueChange={(makingChargeValue) => setProductForm({ ...productForm, makingChargeValue })}
                              />
                              <ChargeInput
                                label="Wastage"
                                type={productForm.wastageType}
                                value={productForm.wastageValue}
                                error={createWastageErr || (createErrors.wastage && 'Enter a valid wastage')}
                                onTypeChange={(wastageType) => setProductForm({ ...productForm, wastageType })}
                                onValueChange={(wastageValue) => setProductForm({ ...productForm, wastageValue })}
                              />
                            </>
                          )}
                        </div>
                        <div>
                          <ImagesUploader
                            images={productForm.images}
                            onChange={(images) => setProductForm({ ...productForm, images })}
                          />
                          <FieldError msg={createErrors.images} />
                        </div>
                        <div className={`grid ${subcategoriesFor(productForm.category).length > 0 ? 'grid-cols-2' : 'grid-cols-1'} gap-4`}>
                          <div>
                            <Label>Category</Label>
                            <Select
                              value={productForm.category}
                              onValueChange={(v) => setProductForm({ ...productForm, category: v, subcategory: '' })}
                            >
                              <SelectTrigger className="mt-1"><SelectValue placeholder="Select a category" /></SelectTrigger>
                              <SelectContent>
                                {categoryNames.map((c) => (
                                  <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FieldError msg={createErrors.category || createErrors.subcategory} />
                          </div>
                          {subcategoriesFor(productForm.category).length > 0 && (
                            <div>
                              <Label>Subcategory</Label>
                              <Select value={productForm.subcategory} onValueChange={(v) => setProductForm({ ...productForm, subcategory: v })}>
                                <SelectTrigger className="mt-1"><SelectValue placeholder="Select a subcategory" /></SelectTrigger>
                                <SelectContent>
                                  {subcategoriesFor(productForm.category).map((s) => (
                                    <SelectItem key={s} value={s}>{s}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label>Material</Label>
                            <Select value={productForm.material} onValueChange={(v) => setProductForm({ ...productForm, material: v })}>
                              <SelectTrigger className="mt-1"><SelectValue placeholder="Select a material" /></SelectTrigger>
                              <SelectContent>
                                {MATERIAL_FALLBACK_OPTIONS.map((c) => (
                                  <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Type</Label>
                            <Select value={productForm.purity} onValueChange={(v) => setProductForm({ ...productForm, purity: v })}>
                              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                              <SelectContent className="bg-card">
                                <SelectItem value="80">80 Silver</SelectItem>
                                <SelectItem value="925">925 Silver</SelectItem>
                                <SelectItem value="999">999 Fine Silver</SelectItem>
                                <SelectItem value="22K Gold">22K Gold</SelectItem>
                                <SelectItem value="18K Gold">18K Gold</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        {!productForm.isFixedPrice && (
                          <div>
                            <Label htmlFor="prod-weight">Weight (e.g. 45g)</Label>
                            <Input id="prod-weight" aria-invalid={!!createErrors.weight} value={productForm.weight} onChange={(e) => setProductForm({ ...productForm, weight: e.target.value })} className={`mt-1 ${createErrors.weight ? 'border-destructive' : ''}`} />
                            <FieldError msg={createErrors.weight} />
                          </div>
                        )}
                        <div>
                          <VariantsEditor
                            variants={productForm.variants}
                            onChange={(variants) => setProductForm({ ...productForm, variants })}
                          />
                          <FieldError msg={createErrors.variants} />
                        </div>
                        <TagsEditor
                          tags={productForm.tags}
                          draft={tagDraft}
                          onDraftChange={setTagDraft}
                          onChange={(tags) => setProductForm({ ...productForm, tags })}
                        />
                        <div>
                          <Label htmlFor="prod-desc">Description</Label>
                          <Textarea id="prod-desc" value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} className="mt-1" rows={3} />
                        </div>
                        <Button onClick={handleCreateProduct} disabled={createProductMutation.isPending}>
                          {createProductMutation.isPending ? 'Creating...' : 'Create Product'}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
              {productsLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : productsError ? (
                <ApiErrorState message="Failed to load products from API" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Image</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Stock</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProducts.map((product) => (
                      <TableRow key={product.id}>
                        <TableCell>
                          <img
                            src={product.image}
                            alt={product.name}
                            className="w-12 h-12 object-cover rounded"
                          />
                        </TableCell>
                        <TableCell className="font-medium">{product.name}</TableCell>
                        <TableCell>{product.category}</TableCell>
                        <TableCell>{formatPrice(product.price)}</TableCell>
                        <TableCell>
                          <span
                            className={`text-xs px-2 py-1 rounded-full ${
                              product.inStock
                                ? 'bg-green-100 text-green-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {product.inStock ? 'In Stock' : 'Out of Stock'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="icon" onClick={() => openProductModal(product, 'view')}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => openProductModal(product, 'edit')}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            {role === 'admin' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive h-8 w-8"
                                onClick={() => {
                                  if (window.confirm('Are you sure you want to delete this product?')) {
                                    deleteProductMutation.mutate(product.id);
                                  }
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </TabsContent>

          {/* Edit / View Product modal */}
          <Dialog open={productModalMode !== null} onOpenChange={(open) => { if (!open) { setProductModalMode(null); setEditingProduct(null); } }}>
            <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-serif">{productModalMode === 'edit' ? 'Edit Product' : 'View Product'}</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div>
                  <Label>Product Name</Label>
                  <Input value={editProductForm.name} aria-invalid={!!editErrors.name} disabled={productModalMode === 'view'} onChange={(e) => setEditProductForm({ ...editProductForm, name: e.target.value })} className={`mt-1 ${editErrors.name ? 'border-destructive' : ''}`} />
                  <FieldError msg={editErrors.name} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Price (₹)</Label>
                    <Input type="number" value={editProductForm.price} aria-invalid={!!editErrors.price} disabled={productModalMode === 'view'} onChange={(e) => setEditProductForm({ ...editProductForm, price: e.target.value })} className={`mt-1 ${editErrors.price ? 'border-destructive' : ''}`} />
                    <FieldError msg={editErrors.price} />
                  </div>
                  <div>
                    <Label>Original Price (₹)</Label>
                    <Input type="number" value={editProductForm.originalPrice} disabled={productModalMode === 'view'} onChange={(e) => setEditProductForm({ ...editProductForm, originalPrice: e.target.value })} className="mt-1" placeholder="Optional" />
                  </div>
                </div>
                <div>
                  <ImagesUploader
                    images={editProductForm.images}
                    disabled={productModalMode === 'view'}
                    onChange={(images) => setEditProductForm({ ...editProductForm, images })}
                  />
                  <FieldError msg={editErrors.images} />
                </div>
                <div className={`grid ${subcategoriesFor(editProductForm.category).length > 0 ? 'grid-cols-2' : 'grid-cols-1'} gap-4`}>
                  <div>
                    <Label>Category</Label>
                    {productModalMode === 'edit' ? (
                      <Select
                        value={editProductForm.category}
                        onValueChange={(v) => setEditProductForm({ ...editProductForm, category: v, subcategory: '' })}
                      >
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Select a category" /></SelectTrigger>
                        <SelectContent className="bg-card">
                          {categoryNames.map((c) => (
                            <SelectItem key={c} value={c}>{c}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input value={editProductForm.category} disabled className="mt-1" />
                    )}
                    <FieldError msg={editErrors.category || editErrors.subcategory} />
                  </div>
                  {subcategoriesFor(editProductForm.category).length > 0 && (
                    <div>
                      <Label>Subcategory</Label>
                      {productModalMode === 'edit' ? (
                        <Select value={editProductForm.subcategory} onValueChange={(v) => setEditProductForm({ ...editProductForm, subcategory: v })}>
                          <SelectTrigger className="mt-1"><SelectValue placeholder="Select a subcategory" /></SelectTrigger>
                          <SelectContent className="bg-card">
                            {subcategoriesFor(editProductForm.category).map((s) => (
                              <SelectItem key={s} value={s}>{s}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input value={editProductForm.subcategory} disabled className="mt-1" />
                      )}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Material</Label>
                    {productModalMode === 'edit' ? (
                      <Select value={editProductForm.material} onValueChange={(v) => setEditProductForm({ ...editProductForm, material: v })}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Select a material" /></SelectTrigger>
                        <SelectContent className="bg-card">
                          {MATERIAL_FALLBACK_OPTIONS.map((c) => (
                            <SelectItem key={c} value={c}>{c}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input value={editProductForm.material} disabled className="mt-1" />
                    )}
                  </div>
                  <div>
                    <Label>Type</Label>
                    {productModalMode === 'edit' ? (
                      <Select value={editProductForm.purity} onValueChange={(v) => setEditProductForm({ ...editProductForm, purity: v })}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent className="bg-card">
                          <SelectItem value="80">80 Silver</SelectItem>
                          <SelectItem value="925">925 Silver</SelectItem>
                          <SelectItem value="999">999 Fine Silver</SelectItem>
                          <SelectItem value="22K Gold">22K Gold</SelectItem>
                          <SelectItem value="18K Gold">18K Gold</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input value={editProductForm.purity} disabled className="mt-1" />
                    )}
                  </div>
                </div>
                {!editProductForm.isFixedPrice && (
                  <div>
                    <Label>Weight</Label>
                    <Input value={editProductForm.weight} aria-invalid={!!editErrors.weight} disabled={productModalMode === 'view'} onChange={(e) => setEditProductForm({ ...editProductForm, weight: e.target.value })} className={`mt-1 ${editErrors.weight ? 'border-destructive' : ''}`} placeholder="e.g. 45g" />
                    <FieldError msg={editErrors.weight} />
                  </div>
                )}
                <div>
                  <VariantsEditor
                    variants={editProductForm.variants}
                    disabled={productModalMode === 'view'}
                    onChange={(variants) => setEditProductForm({ ...editProductForm, variants })}
                  />
                  <FieldError msg={editErrors.variants} />
                </div>
                <TagsEditor
                  tags={editProductForm.tags}
                  draft={editTagDraft}
                  onDraftChange={setEditTagDraft}
                  disabled={productModalMode === 'view'}
                  onChange={(tags) => setEditProductForm({ ...editProductForm, tags })}
                />
                <div className="rounded-md border border-border/60 p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label htmlFor="edit-prod-fixed">Fixed Price</Label>
                      <p className="text-xs text-muted-foreground">Sold at a flat price — no dynamic rate calculation.</p>
                    </div>
                    <Switch
                      id="edit-prod-fixed"
                      checked={editProductForm.isFixedPrice}
                      disabled={productModalMode === 'view'}
                      onCheckedChange={(checked) => setEditProductForm({ ...editProductForm, isFixedPrice: checked })}
                    />
                  </div>
                  {!editProductForm.isFixedPrice && (
                    <>
                      <ChargeInput
                        label="Making Charge"
                        type={editProductForm.makingChargeType}
                        value={editProductForm.makingChargeValue}
                        error={editMakingErr || (editErrors.makingCharge && 'Enter a valid making charge')}
                        disabled={productModalMode === 'view'}
                        onTypeChange={(makingChargeType) => setEditProductForm({ ...editProductForm, makingChargeType })}
                        onValueChange={(makingChargeValue) => setEditProductForm({ ...editProductForm, makingChargeValue })}
                      />
                      <ChargeInput
                        label="Wastage"
                        type={editProductForm.wastageType}
                        value={editProductForm.wastageValue}
                        error={editWastageErr || (editErrors.wastage && 'Enter a valid wastage')}
                        disabled={productModalMode === 'view'}
                        onTypeChange={(wastageType) => setEditProductForm({ ...editProductForm, wastageType })}
                        onValueChange={(wastageValue) => setEditProductForm({ ...editProductForm, wastageValue })}
                      />
                    </>
                  )}
                </div>
                <div>
                  <Label>Description</Label>
                  <Textarea value={editProductForm.description} disabled={productModalMode === 'view'} onChange={(e) => setEditProductForm({ ...editProductForm, description: e.target.value })} className="mt-1" rows={3} />
                </div>
                {productModalMode === 'edit' && (
                  <Button
                    onClick={handleUpdateProduct}
                    disabled={updateProductMutation.isPending}
                  >
                    {updateProductMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </Button>
                )}
              </div>
            </DialogContent>
          </Dialog>

          {/* ═══════ ORDERS ═══════ */}
          <TabsContent value="orders">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-serif text-xl font-semibold">All Orders</h2>
                <div className="flex gap-2">
                  <Select value={orderChannelFilter} onValueChange={(v) => setOrderChannelFilter(v as typeof orderChannelFilter)}>
                    <SelectTrigger className="w-36" aria-label="Filter by channel"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All channels</SelectItem>
                      <SelectItem value="ONLINE">Online</SelectItem>
                      <SelectItem value="OFFLINE">In-store</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={orderStatusFilter} onValueChange={setOrderStatusFilter}>
                    <SelectTrigger className="w-40"><SelectValue placeholder="Filter status" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="Shipped">Shipped</SelectItem>
                      <SelectItem value="Delivered">Delivered</SelectItem>
                      <SelectItem value="Cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {ordersLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : ordersError ? (
                <ApiErrorState message="Failed to load orders from API" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order ID</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell className="font-medium">
                          {order.invoiceNumber || `#${order.id.slice(-6)}`}
                          {order.channel === 'OFFLINE' && (
                            <span className="ml-2 rounded-full bg-accent/20 px-2 py-0.5 text-xs font-medium text-primary">In-store</span>
                          )}
                        </TableCell>
                        <TableCell>{new Date(order.createdAt).toLocaleDateString()}</TableCell>
                        <TableCell>{order.items.length} item(s)</TableCell>
                        <TableCell>
                          <span
                            className={`text-xs px-2 py-1 rounded-full ${
                              order.status === 'Delivered'
                                ? 'bg-green-100 text-green-700'
                                : order.status === 'Shipped'
                                ? 'bg-blue-100 text-blue-700'
                                : order.status === 'Cancelled'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-yellow-100 text-yellow-700'
                            }`}
                          >
                            {order.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatPrice(order.totalAmount)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button variant="ghost" size="sm" onClick={() => setSelectedOrder(order.id)}>
                                  View Details
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-w-lg">
                                <DialogHeader>
                                  <DialogTitle className="font-serif flex items-center justify-between gap-3 pr-6">
                                    <span>{order.invoiceNumber || `Order #${order.id.slice(-6)}`}</span>
                                    <PrintInvoiceButton order={order} />
                                  </DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4">
                                  {order.channel === 'OFFLINE' ? (
                                    <div>
                                      <p className="text-sm text-muted-foreground">In-store sale</p>
                                      <p className="text-sm">
                                        {order.saleLocation || 'In-store'}
                                        {order.soldBy?.name && <> · billed by {order.soldBy.name}</>}
                                        <br />
                                        Paid by {order.paymentMethod.toUpperCase()}
                                        <br />
                                        Customer: {order.shippingAddress.firstName || 'Walk-in customer'}
                                        {order.shippingAddress.phone && <> · {order.shippingAddress.phone}</>}
                                      </p>
                                    </div>
                                  ) : (
                                    <div>
                                      <p className="text-sm text-muted-foreground">Shipping Address</p>
                                      <p className="text-sm">
                                        {order.shippingAddress.firstName} {order.shippingAddress.lastName}<br />
                                        {order.shippingAddress.address}<br />
                                        {order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.pincode}<br />
                                        Phone: {order.shippingAddress.phone}
                                      </p>
                                    </div>
                                  )}
                                  <div>
                                    <p className="text-sm text-muted-foreground mb-2">Items</p>
                                    {order.items.map((item, idx) => (
                                      <div key={idx} className="flex justify-between text-sm py-1">
                                        <span>{item.name} × {item.quantity}</span>
                                        <span>{formatPrice(item.price * item.quantity)}</span>
                                      </div>
                                    ))}
                                    <div className="flex justify-between font-semibold mt-2 pt-2 border-t">
                                      <span>Total</span>
                                      <span>{formatPrice(order.totalAmount)}</span>
                                    </div>
                                  </div>
                                  <div>
                                    <Label>Update Status</Label>
                                    <Select
                                      value={order.status}
                                      onValueChange={(status) => updateOrderStatusMutation.mutate({ id: order.id, status })}
                                    >
                                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="Pending">Pending</SelectItem>
                                        <SelectItem value="Shipped">Shipped</SelectItem>
                                        <SelectItem value="Delivered">Delivered</SelectItem>
                                        <SelectItem value="Cancelled">Cancelled</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>
                              </DialogContent>
                            </Dialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="in-store-sale">
            <OfflineSalePanel products={allProducts} />
          </TabsContent>

          {/* ═══════ CUSTOMERS ═══════ */}
          <TabsContent value="customers">
            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold mb-6">Customers</h2>
              {usersLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : usersError ? (
                <ApiErrorState message="Failed to load customers from API" />
              ) : allUsers.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>City</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allUsers.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">{u.name}</TableCell>
                        <TableCell>{u.email}</TableCell>
                        <TableCell>{u.phone || '—'}</TableCell>
                        <TableCell>{u.city || '—'}</TableCell>
                        <TableCell>{new Date(u.createdAt).toLocaleDateString()}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-1 rounded-full ${u.isAdmin ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                            {u.isAdmin ? 'Admin' : 'Customer'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            {role === 'admin' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setPasswordTargetUser({ id: u.id, name: u.name, email: u.email });
                                  setNewUserPassword('');
                                }}
                                title="Change Password"
                              >
                                <KeyRound className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setEditingUser({ id: u.id, name: u.name, email: u.email, phone: u.phone, city: u.city, isAdmin: u.isAdmin });
                                setEditUserForm({ name: u.name, phone: u.phone || '', city: u.city || '' });
                              }}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            {role === 'admin' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                                onClick={() => {
                                  if (window.confirm(`Delete customer "${u.name}"? This cannot be undone.`)) {
                                    deleteUserMutation.mutate(u.id);
                                  }
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-muted-foreground text-center py-8">No customers found.</p>
              )}
            </Card>
          </TabsContent>

          {/* Edit Customer modal */}
          <Dialog open={editingUser !== null} onOpenChange={(open) => { if (!open) setEditingUser(null); }}>
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle className="font-serif">Edit Customer</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div>
                  <Label>Email</Label>
                  <Input value={editingUser?.email ?? ''} disabled className="mt-1 text-muted-foreground" />
                </div>
                <div>
                  <Label>Name</Label>
                  <Input value={editUserForm.name} onChange={(e) => setEditUserForm({ ...editUserForm, name: e.target.value })} className="mt-1" />
                </div>
                <div>
                  <Label>Phone</Label>
                  <Input value={editUserForm.phone} onChange={(e) => setEditUserForm({ ...editUserForm, phone: e.target.value })} className="mt-1" />
                </div>
                <div>
                  <Label>City</Label>
                  <Input value={editUserForm.city} onChange={(e) => setEditUserForm({ ...editUserForm, city: e.target.value })} className="mt-1" />
                </div>
                <Button
                  onClick={() => {
                    if (!editingUser) return;
                    updateUserMutation.mutate({ id: editingUser.id, data: editUserForm });
                  }}
                  disabled={updateUserMutation.isPending || !editUserForm.name}
                >
                  {updateUserMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {role === 'admin' && (
            <Dialog
              open={passwordTargetUser !== null}
              onOpenChange={(open) => {
                if (!open) {
                  setPasswordTargetUser(null);
                  setNewUserPassword('');
                }
              }}
            >
              <DialogContent className="max-w-sm">
                <DialogHeader>
                  <DialogTitle className="font-serif">Change Customer Password</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-2">
                  <div>
                    <Label>User</Label>
                    <Input
                      value={passwordTargetUser ? `${passwordTargetUser.name} (${passwordTargetUser.email})` : ''}
                      disabled
                      className="mt-1 text-muted-foreground"
                    />
                  </div>
                  <div>
                    <Label htmlFor="admin-new-password">New Password</Label>
                    <Input
                      id="admin-new-password"
                      type="password"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="mt-1"
                      placeholder="Enter new password"
                    />
                  </div>
                  <Button
                    onClick={() => {
                      if (!passwordTargetUser || !newUserPassword.trim()) return;
                      changeUserPasswordMutation.mutate({
                        userId: passwordTargetUser.id,
                        newPassword: newUserPassword,
                      });
                    }}
                    disabled={changeUserPasswordMutation.isPending || !newUserPassword.trim()}
                  >
                    {changeUserPasswordMutation.isPending ? 'Updating...' : 'Update Password'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}

          {/* ═══════ SAVINGS SCHEMES ═══════ */}
          <TabsContent value="savings">
            {/* Item 2: KYC review queue — admin + staff. */}
            <Card className="p-6 mb-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-serif text-xl font-semibold">ID Proof Verification (KYC)</h2>
                <span className="text-xs text-muted-foreground">
                  {allIdProofs.filter((p) => p.verificationStatus === 'Pending').length} pending
                </span>
              </div>
              {idProofsLoading ? (
                <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
              ) : idProofsError ? (
                <ApiErrorState message="Failed to load ID proof submissions" />
              ) : allIdProofs.filter((p) => p.verificationStatus === 'Pending').length === 0 ? (
                <p className="text-sm text-muted-foreground">No submissions awaiting review.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Customer</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Number</TableHead>
                        <TableHead>Document</TableHead>
                        <TableHead>Submitted</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allIdProofs
                        .filter((p) => p.verificationStatus === 'Pending')
                        .map((p: UserIdProof) => (
                          <TableRow key={p._id}>
                            <TableCell className="font-medium text-sm">
                              {typeof p.userId === 'string' ? p.userId : `${p.userId.name} (${p.userId.email})`}
                            </TableCell>
                            <TableCell className="text-xs">{p.idProofType.replace('_', ' ')}</TableCell>
                            <TableCell className="text-xs font-mono">{p.idProofNumber}</TableCell>
                            <TableCell>
                              <a href={normalizeImageSrc(p.imageUrl)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-xs">
                                View Photo
                              </a>
                            </TableCell>
                            <TableCell className="text-xs">{new Date(p.createdAt).toLocaleDateString()}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={verifyIdProofMutation.isPending}
                                  onClick={() => verifyIdProofMutation.mutate({ id: p._id, data: { status: 'Verified' } })}
                                >
                                  Verify
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={verifyIdProofMutation.isPending}
                                  onClick={() => {
                                    const reason = window.prompt('Reason for rejecting this ID proof?');
                                    if (reason === null) return;
                                    if (!reason.trim()) { toast({ variant: 'destructive', title: 'A rejection reason is required' }); return; }
                                    verifyIdProofMutation.mutate({ id: p._id, data: { status: 'Rejected', rejectionReason: reason.trim() } });
                                  }}
                                >
                                  Reject
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Card>

            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-serif text-xl font-semibold">Savings Scheme Enrollments</h2>
                <div className="flex items-center gap-2">
                {role === 'admin' && selectedSavingsIds.length > 0 && (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={bulkDeleteSavingsMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete ${selectedSavingsIds.length} selected passbook${selectedSavingsIds.length === 1 ? '' : 's'}? This cannot be undone.`)) {
                        bulkDeleteSavingsMutation.mutate(selectedSavingsIds);
                      }
                    }}
                  >
                    {bulkDeleteSavingsMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
                    Delete selected ({selectedSavingsIds.length})
                  </Button>
                )}
                <Select value={schemeTypeFilter} onValueChange={(v) => { setSchemeTypeFilter(v); setSelectedSavingsIds([]); }}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="Filter type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    {availableSchemeTypes.map((t) => (
                      <SelectItem key={t} value={t}>{SCHEME_TYPE_LABELS[t] ?? t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                </div>
              </div>
              {savingsLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : savingsError ? (
                <ApiErrorState message="Failed to load savings schemes from API" />
              ) : allSavings.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      {role === 'admin' && (
                        <TableHead className="w-10">
                          <Checkbox
                            aria-label="Select all passbooks"
                            checked={filteredSavings.length > 0 && selectedSavingsIds.length === filteredSavings.length}
                            onCheckedChange={(on) => setSelectedSavingsIds(on ? filteredSavings.map((x) => x._id) : [])}
                          />
                        </TableHead>
                      )}
                      <TableHead>Passbook No.</TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Metal</TableHead>
                      <TableHead>Monthly Amount</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Total Paid</TableHead>
                      <TableHead>Bonus</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Start Date</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSavings.map((s) => (
                      <TableRow key={s._id} data-state={selectedSavingsIds.includes(s._id) ? 'selected' : undefined}>
                        {role === 'admin' && (
                          <TableCell>
                            <Checkbox
                              aria-label={`Select passbook ${s.passbookNumber || s._id}`}
                              checked={selectedSavingsIds.includes(s._id)}
                              onCheckedChange={(on) => setSelectedSavingsIds((ids) => on ? [...ids, s._id] : ids.filter((id) => id !== s._id))}
                            />
                          </TableCell>
                        )}
                        <TableCell className="font-mono text-xs">{s.passbookNumber || '—'}</TableCell>
                        <TableCell className="font-medium">
                          {typeof s.userId === 'string' ? s.userId : s.userId?.name || s.userId?.email || '—'}
                        </TableCell>
                        <TableCell className="text-xs">{s.planName || SCHEME_TYPE_LABELS[s.schemeType] || s.schemeType}</TableCell>
                        <TableCell className="text-xs">{s.metal ?? '—'}</TableCell>
                        <TableCell>{formatPrice(s.monthlyAmount)}</TableCell>
                        <TableCell>{s.duration} months</TableCell>
                        <TableCell>{formatPrice(s.totalPaid)}</TableCell>
                        <TableCell>{formatPrice(s.bonusAmount)}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-1 rounded-full ${
                            s.status === 'Active' ? 'bg-green-100 text-green-700'
                              : s.status === 'Completed' ? 'bg-blue-100 text-blue-700'
                              : s.status === 'Dropped' ? 'bg-orange-100 text-orange-700'
                              : 'bg-red-100 text-red-700'
                          }`}>
                            {s.status === 'Dropped' ? 'Dropped (Missed Payments)' : s.status}
                          </span>
                          {redemptionBadge(s)}
                        </TableCell>
                        <TableCell>{new Date(s.startDate).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            {/* Ledger view stays available to staff (read-only there); edit/delete below are admin-only. */}
                            <Button
                              variant="ghost"
                              size="icon"
                              title="View Ledger"
                              onClick={() => setViewingLedgerScheme(s)}
                            >
                              <History className="h-4 w-4" />
                            </Button>
                            {(role === 'admin' || role === 'staff') && (
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Record Collection"
                                onClick={() => {
                                  setRecordingPaymentScheme(s);
                                  setRecordPaymentForm({ amount: String(s.monthlyAmount), materialRate: '' });
                                }}
                              >
                                <DollarSign className="h-4 w-4" />
                              </Button>
                            )}
                            {role === 'admin' && (
                              <>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Edit Passbook"
                                onClick={() => {
                                  setEditingSavings(s);
                                  setSavingsEditForm({
                                    planName: s.planName || '',
                                    monthlyAmount: String(s.monthlyAmount),
                                    duration: String(s.duration),
                                    totalPaid: String(s.totalPaid),
                                    bonusAmount: String(s.bonusAmount),
                                    status: (s.status as 'Active' | 'Completed' | 'Cancelled') || 'Active',
                                    goldCoinValue: s.maturityBenefits?.goldCoinValue != null ? String(s.maturityBenefits.goldCoinValue) : '',
                                    silverGrams: s.maturityBenefits?.silverGrams != null ? String(s.maturityBenefits.silverGrams) : '',
                                    gifts: s.maturityBenefits?.gifts ?? [],
                                  });
                                }}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              {s.status === 'Active' && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Cancel Scheme"
                                  onClick={() => {
                                    setCancellingSavings(s);
                                    setCancelForm({ giftsValueDeducted: '', note: '' });
                                  }}
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              )}
                              {s.schemeType === 'DIWALI' && s.status === 'Completed' && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Compute Redemption Payout"
                                  disabled={computeRedemptionMutation.isPending}
                                  onClick={() => computeRedemptionMutation.mutate(s._id)}
                                >
                                  <Scale className="h-4 w-4" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                                onClick={() => {
                                  const label = s.passbookNumber ? `passbook "${s.passbookNumber}"` : 'this enrollment (no passbook issued yet)';
                                  if (window.confirm(`Delete ${label}? This cannot be undone.`)) {
                                    deleteSavingsMutation.mutate(s._id);
                                  }
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-muted-foreground text-center py-8">No savings enrollments yet.</p>
              )}
            </Card>

            {role === 'admin' && (
              <Card className="p-6 mt-6">
                <div className="mb-6">
                  <h2 className="font-serif text-xl font-semibold">Scheme Plans</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    The savings scheme catalog — durations, monthly amounts, Smart Plan bonus %, penalties, and the Deepavali tiers.
                  </p>
                </div>
                {schemePlansLoading ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : schemePlansError ? (
                  <ApiErrorState message="Failed to load scheme plans from API" />
                ) : allSchemePlans.length > 0 ? (
                  <div className="space-y-3">
                    {[...allSchemePlans]
                      .sort((a, b) => a.sortOrder - b.sortOrder)
                      .map((plan) => (
                        <div key={plan._id} className="flex items-center justify-between border rounded-lg p-4">
                          <div>
                            <p className="font-medium">{plan.name}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {SCHEME_TYPE_LABELS[plan.type] ?? plan.type}
                              {plan.metal ? ` · ${plan.metal}` : ''}
                              {' · '}
                              {plan.paymentMode === 'FLEXIBLE'
                                ? `min ₹${(plan.minPaymentAmount ?? 0).toLocaleString('en-IN')}, any time × ${plan.durationMonths}mo`
                                : plan.monthlyAmounts.length === 0
                                  ? `any whole amount from ₹${(plan.minPaymentAmount ?? 1000).toLocaleString('en-IN')}/mo × ${plan.durationMonths}mo`
                                  : `₹${plan.monthlyAmounts.map((a) => a.toLocaleString('en-IN')).join(' / ')}/mo × ${plan.durationMonths}mo`}
                            </p>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={plan.isActive}
                                onCheckedChange={(checked) =>
                                  updateSchemePlanMutation.mutate({ id: plan._id, data: { isActive: checked } })
                                }
                              />
                              <span className="text-xs text-muted-foreground w-14">{plan.isActive ? 'Active' : 'Inactive'}</span>
                            </div>
                            <Button variant="ghost" size="icon" title="Edit Plan" onClick={() => openEditSchemePlan(plan)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-center py-8">No scheme plans found.</p>
                )}
              </Card>
            )}
          </TabsContent>

          {/* Edit Passbook modal (admin only) */}
          <Dialog open={editingSavings !== null} onOpenChange={(open) => { if (!open) setEditingSavings(null); }}>
            <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-serif">Edit Passbook</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div>
                  <Label>Passbook Number</Label>
                  <Input value={editingSavings?.passbookNumber ?? ''} disabled className="mt-1 text-muted-foreground" />
                </div>
                <div>
                  <Label htmlFor="savings-plan-name">Plan Name</Label>
                  <Input
                    id="savings-plan-name"
                    value={savingsEditForm.planName}
                    onChange={(e) => setSavingsEditForm({ ...savingsEditForm, planName: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="savings-monthly-amount">Monthly Amount (₹)</Label>
                    <Input
                      id="savings-monthly-amount"
                      type="number"
                      value={savingsEditForm.monthlyAmount}
                      onChange={(e) => setSavingsEditForm({ ...savingsEditForm, monthlyAmount: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Duration</Label>
                    <Select
                      value={savingsEditForm.duration}
                      onValueChange={(v) => setSavingsEditForm({ ...savingsEditForm, duration: v })}
                    >
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="6">6 months</SelectItem>
                        <SelectItem value="11">11 months</SelectItem>
                        <SelectItem value="12">12 months</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="savings-total-paid">Total Paid (₹)</Label>
                    <Input
                      id="savings-total-paid"
                      type="number"
                      value={savingsEditForm.totalPaid}
                      onChange={(e) => setSavingsEditForm({ ...savingsEditForm, totalPaid: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="savings-bonus-amount">Bonus (₹)</Label>
                    <Input
                      id="savings-bonus-amount"
                      type="number"
                      value={savingsEditForm.bonusAmount}
                      onChange={(e) => setSavingsEditForm({ ...savingsEditForm, bonusAmount: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                </div>
                <div>
                  <Label>Status</Label>
                  <Select
                    value={savingsEditForm.status}
                    onValueChange={(v: 'Active' | 'Completed' | 'Cancelled') => setSavingsEditForm({ ...savingsEditForm, status: v })}
                  >
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Active">Active</SelectItem>
                      <SelectItem value="Completed">Completed</SelectItem>
                      <SelectItem value="Cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="border-t pt-4">
                  <Label className="font-medium">Maturity Benefits</Label>
                  <p className="text-xs text-muted-foreground mt-0.5 mb-2">Shown on the customer's passbook once the scheme matures.</p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="savings-gold-coin" className="text-xs text-muted-foreground">Gold Coin Value (₹)</Label>
                      <Input
                        id="savings-gold-coin"
                        type="number"
                        value={savingsEditForm.goldCoinValue}
                        onChange={(e) => setSavingsEditForm({ ...savingsEditForm, goldCoinValue: e.target.value })}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="savings-silver-grams" className="text-xs text-muted-foreground">Silver (Grams)</Label>
                      <Input
                        id="savings-silver-grams"
                        type="number"
                        value={savingsEditForm.silverGrams}
                        onChange={(e) => setSavingsEditForm({ ...savingsEditForm, silverGrams: e.target.value })}
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    <Label className="text-xs text-muted-foreground">Gifts</Label>
                    {savingsEditForm.gifts.map((gift, i) => (
                      <div key={i} className="flex gap-2">
                        <Input
                          aria-label={`Gift ${i + 1}`}
                          value={gift}
                          placeholder="e.g. Crackers Box"
                          onChange={(e) =>
                            setSavingsEditForm({
                              ...savingsEditForm,
                              gifts: savingsEditForm.gifts.map((g, gi) => (gi === i ? e.target.value : g)),
                            })
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setSavingsEditForm({ ...savingsEditForm, gifts: savingsEditForm.gifts.filter((_, gi) => gi !== i) })
                          }
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSavingsEditForm({ ...savingsEditForm, gifts: [...savingsEditForm.gifts, ''] })}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add Gift
                    </Button>
                  </div>
                </div>

                <Button
                  onClick={() => {
                    if (!editingSavings) return;
                    updateSavingsMutation.mutate({
                      id: editingSavings._id,
                      data: {
                        planName: savingsEditForm.planName,
                        monthlyAmount: Number(savingsEditForm.monthlyAmount),
                        duration: Number(savingsEditForm.duration),
                        totalPaid: Number(savingsEditForm.totalPaid),
                        bonusAmount: Number(savingsEditForm.bonusAmount),
                        status: savingsEditForm.status,
                        maturityBenefits: {
                          goldCoinValue: savingsEditForm.goldCoinValue ? Number(savingsEditForm.goldCoinValue) : undefined,
                          silverGrams: savingsEditForm.silverGrams ? Number(savingsEditForm.silverGrams) : undefined,
                          gifts: savingsEditForm.gifts,
                        },
                      },
                    });
                  }}
                  disabled={updateSavingsMutation.isPending || !savingsEditForm.planName}
                >
                  {updateSavingsMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Ledger dialog — view for admin+staff; row edit/delete admin-only */}
          <Dialog open={viewingLedgerScheme !== null} onOpenChange={(open) => { if (!open) { setViewingLedgerScheme(null); setEditingPaymentRowIndex(null); } }}>
            <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-serif">
                  Ledger — {viewingLedgerScheme?.passbookNumber || 'Passbook pending first payment'}
                </DialogTitle>
              </DialogHeader>
              {viewingLedgerScheme && (
                <>
                  <BillActions
                    contentRef={ledgerPrintRef}
                    filename={`KV-Silver-Zone-Passbook-${viewingLedgerScheme.passbookNumber ?? viewingLedgerScheme._id}`}
                    printLabel="Print passbook"
                  />
                  <div className="hidden">
                    <PassbookView
                      ref={ledgerPrintRef}
                      scheme={viewingLedgerScheme}
                      userName={typeof viewingLedgerScheme.userId === 'object' ? viewingLedgerScheme.userId?.name : undefined}
                      userPhone={typeof viewingLedgerScheme.userId === 'object' ? viewingLedgerScheme.userId?.phone ?? undefined : undefined}
                    />
                  </div>
                </>
              )}
              {viewingLedgerScheme && viewingLedgerScheme.schemeType === 'DIWALI' ? (() => {
                const rows = (viewingLedgerScheme.payments ?? []);
                const mb = viewingLedgerScheme.maturityBenefits;
                return (
                  <div className="space-y-4">
                    {rows.length === 0 ? (
                      <p className="text-muted-foreground text-center py-8">No collections recorded yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>No</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>Amount</TableHead>
                              <TableHead>Method</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {rows.map((r, i) => (
                              <TableRow key={i}>
                                <TableCell>{i + 1}</TableCell>
                                <TableCell className="text-xs">{new Date(r.paidAt).toLocaleDateString()}</TableCell>
                                <TableCell>{formatPrice(r.amount)}</TableCell>
                                <TableCell className="text-xs">{r.method === 'CASH' ? 'Cash' : 'Online'}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    <div className="border rounded-lg p-4">
                      <p className="font-medium text-sm mb-2">Redemption Payout</p>
                      {mb?.computedAt ? (
                        <div className="text-sm space-y-1 text-muted-foreground">
                          <p>{mb.goldGrams ?? 0}g gold — {formatPrice(mb.goldCoinValue ?? 0)} (₹{mb.goldRatePerGram ?? 0}/g)</p>
                          <p>{mb.silverGrams ?? 0}g silver — {formatPrice(mb.silverValue ?? 0)}</p>
                          <p>Gift hamper — {formatPrice(mb.giftsValue ?? 0)}</p>
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Not yet computed — {viewingLedgerScheme.status === 'Completed'
                            ? 'use "Compute Redemption Payout" once ready.'
                            : 'available once all installments are collected.'}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })() : viewingLedgerScheme && (() => {
                const rows = (viewingLedgerScheme.payments ?? []);
                let cumulative = 0;
                const ledgerRows = rows.map((p, i) => {
                  const total = p.materialWeight + p.devidentMaterialWeight;
                  cumulative += total;
                  return { ...p, no: i + 1, total, cumulative };
                });
                const formatGrams = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
                return ledgerRows.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No collections recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>No</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>Collection</TableHead>
                          <TableHead>Rate</TableHead>
                          <TableHead>Weight (g)</TableHead>
                          <TableHead>Devident</TableHead>
                          <TableHead>Devident Rate</TableHead>
                          <TableHead>Devident Wt (g)</TableHead>
                          <TableHead>Total (g)</TableHead>
                          <TableHead>Cumulative (g)</TableHead>
                          {role === 'admin' && <TableHead className="text-right">Actions</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {ledgerRows.map((r, i) =>
                          editingPaymentRowIndex === i ? (
                            <TableRow key={i}>
                              <TableCell>{r.no}</TableCell>
                              <TableCell className="text-xs text-muted-foreground">{new Date(r.paidAt).toLocaleDateString()}</TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  className="w-24 h-8"
                                  value={paymentRowEditForm.amount}
                                  onChange={(e) => setPaymentRowEditForm({ ...paymentRowEditForm, amount: e.target.value })}
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  className="w-20 h-8"
                                  value={paymentRowEditForm.materialRate}
                                  onChange={(e) => setPaymentRowEditForm({ ...paymentRowEditForm, materialRate: e.target.value })}
                                />
                              </TableCell>
                              <TableCell className="text-muted-foreground text-xs">auto</TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  className="w-20 h-8"
                                  value={paymentRowEditForm.devidentAmount}
                                  onChange={(e) => setPaymentRowEditForm({ ...paymentRowEditForm, devidentAmount: e.target.value })}
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  className="w-20 h-8"
                                  value={paymentRowEditForm.devidentMaterialRate}
                                  onChange={(e) => setPaymentRowEditForm({ ...paymentRowEditForm, devidentMaterialRate: e.target.value })}
                                />
                              </TableCell>
                              <TableCell className="text-muted-foreground text-xs">auto</TableCell>
                              <TableCell>—</TableCell>
                              <TableCell>—</TableCell>
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={updateSavingsPaymentRowMutation.isPending}
                                    onClick={() =>
                                      updateSavingsPaymentRowMutation.mutate({
                                        id: viewingLedgerScheme._id,
                                        index: i,
                                        data: {
                                          amount: Number(paymentRowEditForm.amount),
                                          materialRate: Number(paymentRowEditForm.materialRate),
                                          devidentAmount: Number(paymentRowEditForm.devidentAmount),
                                          devidentMaterialRate: Number(paymentRowEditForm.devidentMaterialRate),
                                        },
                                      })
                                    }
                                  >
                                    <Check className="h-4 w-4" />
                                  </Button>
                                  <Button variant="ghost" size="icon" onClick={() => setEditingPaymentRowIndex(null)}>
                                    <X className="h-4 w-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ) : (
                            <TableRow key={i}>
                              <TableCell>{r.no}</TableCell>
                              <TableCell className="text-xs">{new Date(r.paidAt).toLocaleDateString()}</TableCell>
                              <TableCell>{formatPrice(r.amount)}</TableCell>
                              <TableCell>{formatPrice(r.materialRate)}</TableCell>
                              <TableCell>{formatGrams(r.materialWeight)}</TableCell>
                              <TableCell>{formatPrice(r.devidentAmount)}</TableCell>
                              <TableCell>{formatPrice(r.devidentMaterialRate)}</TableCell>
                              <TableCell>{formatGrams(r.devidentMaterialWeight)}</TableCell>
                              <TableCell className="font-medium">{formatGrams(r.total)}</TableCell>
                              <TableCell className="font-medium">{formatGrams(r.cumulative)}</TableCell>
                              {role === 'admin' && (
                                <TableCell className="text-right">
                                  <div className="flex justify-end gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => {
                                        setEditingPaymentRowIndex(i);
                                        setPaymentRowEditForm({
                                          amount: String(r.amount),
                                          materialRate: String(r.materialRate),
                                          devidentAmount: String(r.devidentAmount),
                                          devidentMaterialRate: String(r.devidentMaterialRate),
                                        });
                                      }}
                                    >
                                      <Edit className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="text-destructive"
                                      onClick={() => {
                                        if (window.confirm(`Delete row ${r.no}? This cannot be undone.`)) {
                                          deleteSavingsPaymentRowMutation.mutate({ id: viewingLedgerScheme._id, index: i });
                                        }
                                      }}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              )}
                            </TableRow>
                          ),
                        )}
                      </TableBody>
                    </Table>
                  </div>
                );
              })()}
            </DialogContent>
          </Dialog>

          {/* Record Collection dialog (admin + staff) */}
          <Dialog open={recordingPaymentScheme !== null} onOpenChange={(open) => { if (!open) setRecordingPaymentScheme(null); }}>
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle className="font-serif">Record Collection</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <p className="text-sm text-muted-foreground">
                  Passbook: {recordingPaymentScheme?.passbookNumber || 'Pending — this will be the first payment'}
                </p>
                <div>
                  <Label htmlFor="record-payment-amount">Amount (₹)</Label>
                  <Input
                    id="record-payment-amount"
                    type="number"
                    value={recordPaymentForm.amount}
                    onChange={(e) => setRecordPaymentForm({ ...recordPaymentForm, amount: e.target.value })}
                    className="mt-1"
                  />
                </div>
                {recordingPaymentScheme?.schemeType !== 'DIWALI' && (
                  <div>
                    <Label htmlFor="record-payment-rate">
                      {recordingPaymentScheme?.metal === 'GOLD' ? 'Gold' : 'Silver'} Rate Override (₹/g)
                    </Label>
                    <Input
                      id="record-payment-rate"
                      type="number"
                      value={recordPaymentForm.materialRate}
                      onChange={(e) => setRecordPaymentForm({ ...recordPaymentForm, materialRate: e.target.value })}
                      className="mt-1"
                      placeholder={`Leave blank to use the live ${recordingPaymentScheme?.metal === 'GOLD' ? 'gold' : 'silver'} rate`}
                    />
                    {(() => {
                      const rate = Number(recordPaymentForm.materialRate) || (recordingPaymentScheme?.metal === 'GOLD' ? latestGoldRate : latestSilverRate);
                      const amount = Number(recordPaymentForm.amount);
                      if (!rate || !amount) return null;
                      return (
                        <p className="text-xs text-muted-foreground mt-1">
                          ≈ {(amount / rate).toFixed(3)}g {recordingPaymentScheme?.metal === 'GOLD' ? 'Gold' : 'Silver'} at ₹{rate}/g
                        </p>
                      );
                    })()}
                  </div>
                )}
                <Button
                  onClick={() => {
                    if (!recordingPaymentScheme) return;
                    recordSavingsPaymentMutation.mutate({
                      id: recordingPaymentScheme._id,
                      data: {
                        amount: Number(recordPaymentForm.amount),
                        materialRate: recordPaymentForm.materialRate ? Number(recordPaymentForm.materialRate) : undefined,
                      },
                    });
                  }}
                  disabled={recordSavingsPaymentMutation.isPending || !recordPaymentForm.amount}
                >
                  {recordSavingsPaymentMutation.isPending ? 'Recording...' : 'Record Collection'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Cancel Scheme dialog (admin only) — computes the card-rule-6 early-exit forfeit/redeemable split server-side. */}
          <Dialog open={cancellingSavings !== null} onOpenChange={(open) => { if (!open) setCancellingSavings(null); }}>
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle className="font-serif">Cancel Scheme</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <p className="text-sm text-muted-foreground">
                  Passbook: {cancellingSavings?.passbookNumber || 'Pending — no payment recorded yet'}
                  <br />
                  Total Paid: {cancellingSavings ? formatPrice(cancellingSavings.totalPaid) : '—'}
                </p>
                <p className="text-xs text-muted-foreground">
                  A percentage of the amount paid will be forfeited per scheme rules.
                </p>
                <div>
                  <Label htmlFor="cancel-gifts-value">Gifts Already Received (₹ value)</Label>
                  <Input
                    id="cancel-gifts-value"
                    type="number"
                    value={cancelForm.giftsValueDeducted}
                    onChange={(e) => setCancelForm({ ...cancelForm, giftsValueDeducted: e.target.value })}
                    className="mt-1"
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <Label htmlFor="cancel-note">Note</Label>
                  <Textarea
                    id="cancel-note"
                    value={cancelForm.note}
                    onChange={(e) => setCancelForm({ ...cancelForm, note: e.target.value })}
                    className="mt-1"
                    placeholder="Optional"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setCancellingSavings(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={cancelSavingsMutation.isPending}
                    onClick={() => {
                      if (!cancellingSavings) return;
                      cancelSavingsMutation.mutate({
                        id: cancellingSavings._id,
                        data: {
                          giftsValueDeducted: cancelForm.giftsValueDeducted ? Number(cancelForm.giftsValueDeducted) : undefined,
                          note: cancelForm.note || undefined,
                        },
                      });
                    }}
                  >
                    {cancelSavingsMutation.isPending ? 'Cancelling...' : 'Confirm Cancellation'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* Scheme Plan edit dialog (admin only) */}
          <Dialog open={editingSchemePlan !== null} onOpenChange={(open) => { if (!open) setEditingSchemePlan(null); }}>
            <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-serif">Edit Scheme Plan</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div>
                  <Label htmlFor="plan-name">Name</Label>
                  <Input
                    id="plan-name"
                    value={schemePlanForm.name}
                    onChange={(e) => setSchemePlanForm({ ...schemePlanForm, name: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="plan-description">Description</Label>
                  <Textarea
                    id="plan-description"
                    value={schemePlanForm.description}
                    onChange={(e) => setSchemePlanForm({ ...schemePlanForm, description: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div className="flex items-center justify-between border rounded-lg p-3">
                  <div>
                    <Label htmlFor="plan-active">Active</Label>
                    <p className="text-xs text-muted-foreground">Inactive plans are hidden from new enrollments.</p>
                  </div>
                  <Switch
                    id="plan-active"
                    checked={schemePlanForm.isActive}
                    onCheckedChange={(checked) => setSchemePlanForm({ ...schemePlanForm, isActive: checked })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="plan-duration">Duration (months)</Label>
                    <Input
                      id="plan-duration"
                      type="number"
                      value={schemePlanForm.durationMonths}
                      onChange={(e) => setSchemePlanForm({ ...schemePlanForm, durationMonths: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="plan-bonus-months">Bonus Months</Label>
                    <Input
                      id="plan-bonus-months"
                      type="number"
                      value={schemePlanForm.bonusMonths}
                      onChange={(e) => setSchemePlanForm({ ...schemePlanForm, bonusMonths: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="plan-prefix">Passbook Prefix</Label>
                    <Input
                      id="plan-prefix"
                      value={schemePlanForm.passbookPrefix}
                      onChange={(e) => setSchemePlanForm({ ...schemePlanForm, passbookPrefix: e.target.value.toUpperCase() })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="plan-due-day">Payment Due Day</Label>
                    <Input
                      id="plan-due-day"
                      type="number"
                      min={1}
                      max={28}
                      value={schemePlanForm.paymentDueDayOfMonth}
                      onChange={(e) => setSchemePlanForm({ ...schemePlanForm, paymentDueDayOfMonth: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="plan-penalty">Early Exit Penalty (%)</Label>
                  <Input
                    id="plan-penalty"
                    type="number"
                    min={0}
                    max={100}
                    value={schemePlanForm.earlyExitPenaltyPercent}
                    onChange={(e) => setSchemePlanForm({ ...schemePlanForm, earlyExitPenaltyPercent: e.target.value })}
                    className="mt-1"
                  />
                </div>

                {editingSchemePlan?.paymentMode === 'FLEXIBLE' ? (
                  // Smart Plans: no fixed denominations — a floor for the customer's own amount,
                  // plus the rupee bonus table (business item 10: admin-only, % of the amount paid).
                  <div className="space-y-4">
                  <div>
                    <Label htmlFor="schemePlanMinPayment" className="text-xs text-muted-foreground">
                      Minimum Payment (₹)
                    </Label>
                    <Input
                      id="schemePlanMinPayment"
                      type="number"
                      value={schemePlanForm.minPaymentAmount}
                      onChange={(e) => setSchemePlanForm({ ...schemePlanForm, minPaymentAmount: e.target.value })}
                      className="mt-1"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      The floor a customer's self-chosen payment must meet — they can pay any amount at or above this, any number
                      of times, within the plan's duration.
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="schemePlanBonusPercents" className="text-xs text-muted-foreground">
                      Bonus % by month (comma-separated, month 1 first)
                    </Label>
                    <Input
                      id="schemePlanBonusPercents"
                      value={schemePlanForm.bonusPercents}
                      placeholder="7, 7, 6, 6, 5, 4, 4, 3, 3, 2, 1"
                      onChange={(e) => setSchemePlanForm({ ...schemePlanForm, bonusPercents: e.target.value })}
                      className="mt-1"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      A payment made in scheme month N earns the Nth % of the amount paid, in rupees, credited when the plan completes.
                    </p>
                  </div>
                  </div>
                ) : editingSchemePlan?.type === 'DIWALI' ? (
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Tiers — monthly amount, gold value, silver grams, poster</Label>
                    {schemePlanForm.tiers.map((tier, i) => {
                      const setTier = (field: keyof typeof tier, value: string) =>
                        setSchemePlanForm({
                          ...schemePlanForm,
                          tiers: schemePlanForm.tiers.map((t, ti) => (ti === i ? { ...t, [field]: value } : t)),
                        });
                      return (
                        <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 rounded-md border p-2">
                          <Input type="number" aria-label={`Tier ${i + 1} monthly amount`} placeholder="Monthly ₹" value={tier.amount} onChange={(e) => setTier('amount', e.target.value)} />
                          <Input type="number" aria-label={`Tier ${i + 1} gold value`} placeholder="Gold worth ₹" value={tier.goldValue} onChange={(e) => setTier('goldValue', e.target.value)} />
                          <Input type="number" aria-label={`Tier ${i + 1} silver grams`} placeholder="Silver g" value={tier.silverGrams} onChange={(e) => setTier('silverGrams', e.target.value)} />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove tier ${i + 1}`}
                            onClick={() => setSchemePlanForm({ ...schemePlanForm, tiers: schemePlanForm.tiers.filter((_, ti) => ti !== i) })}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                          <Input
                            className="col-span-3"
                            aria-label={`Tier ${i + 1} poster path`}
                            placeholder="Poster path, e.g. /images/products/schemes/deepavali-3000.jpg"
                            value={tier.imageUrl}
                            onChange={(e) => setTier('imageUrl', e.target.value)}
                          />
                        </div>
                      );
                    })}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSchemePlanForm({ ...schemePlanForm, tiers: [...schemePlanForm.tiers, { amount: '', goldValue: '', silverGrams: '', imageUrl: '' }] })}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add Tier
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Monthly Amounts (₹)</Label>
                    <p className="text-xs text-muted-foreground">
                      Leave the list empty to let customers choose any whole amount from the minimum below.
                    </p>
                    {schemePlanForm.monthlyAmounts.map((amt, i) => (
                      <div key={i} className="flex gap-2">
                        <Input
                          type="number"
                          aria-label={`Amount option ${i + 1}`}
                          value={amt}
                          onChange={(e) =>
                            setSchemePlanForm({
                              ...schemePlanForm,
                              monthlyAmounts: schemePlanForm.monthlyAmounts.map((a, ai) => (ai === i ? e.target.value : a)),
                            })
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setSchemePlanForm({
                              ...schemePlanForm,
                              monthlyAmounts: schemePlanForm.monthlyAmounts.filter((_, ai) => ai !== i),
                            })
                          }
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSchemePlanForm({ ...schemePlanForm, monthlyAmounts: [...schemePlanForm.monthlyAmounts, ''] })}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add Amount
                    </Button>
                    {schemePlanForm.monthlyAmounts.length === 0 && (
                      <div>
                        <Label htmlFor="schemePlanOpenMin" className="text-xs text-muted-foreground">Minimum Monthly Amount (₹)</Label>
                        <Input
                          id="schemePlanOpenMin"
                          type="number"
                          placeholder="1000"
                          value={schemePlanForm.minPaymentAmount}
                          onChange={(e) => setSchemePlanForm({ ...schemePlanForm, minPaymentAmount: e.target.value })}
                          className="mt-1"
                        />
                      </div>
                    )}
                  </div>
                )}

                {editingSchemePlan?.type === 'DIWALI' && (
                  <div className="border-t pt-4 space-y-4">
                    <div>
                      <Label htmlFor="plan-max-missed" className="text-xs text-muted-foreground">Max Consecutive Missed Months (drops the member)</Label>
                      <Input
                        id="plan-max-missed"
                        type="number"
                        value={schemePlanForm.maxConsecutiveMissedMonths}
                        onChange={(e) => setSchemePlanForm({ ...schemePlanForm, maxConsecutiveMissedMonths: e.target.value })}
                        className="mt-1"
                      />
                    </div>

                    <div className="border-t pt-4">
                      <Label className="font-medium">Redemption Hamper</Label>
                      <p className="text-xs text-muted-foreground mt-1">
                        At redemption, gold is a fixed ₹ VALUE — (total paid + 1 bonus month) minus Gifts Value minus the
                        silver coin's value at that day's rate — converted to grams at the day's gold rate. Gifts Value and
                        the silver coin weight are fixed per plan.
                      </p>
                      <div className="grid grid-cols-2 gap-4 mt-2">
                        <div>
                          <Label htmlFor="plan-hamper-gifts-value" className="text-xs text-muted-foreground">Gifts Value (₹)</Label>
                          <Input
                            id="plan-hamper-gifts-value"
                            type="number"
                            value={schemePlanForm.hamperGiftsValue}
                            onChange={(e) => setSchemePlanForm({ ...schemePlanForm, hamperGiftsValue: e.target.value })}
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label htmlFor="plan-hamper-gold-purity" className="text-xs text-muted-foreground">Gold Purity</Label>
                          <Input
                            id="plan-hamper-gold-purity"
                            placeholder="e.g. 916"
                            value={schemePlanForm.hamperGoldCoinPurity}
                            onChange={(e) => setSchemePlanForm({ ...schemePlanForm, hamperGoldCoinPurity: e.target.value })}
                            className="mt-1"
                          />
                        </div>
                      </div>
                      <div className="mt-3">
                        <Label htmlFor="plan-hamper-silver-grams" className="text-xs text-muted-foreground">Silver Coin (grams)</Label>
                        <Input
                          id="plan-hamper-silver-grams"
                          type="number"
                          value={schemePlanForm.hamperSilverCoinGrams}
                          onChange={(e) => setSchemePlanForm({ ...schemePlanForm, hamperSilverCoinGrams: e.target.value })}
                          className="mt-1"
                        />
                      </div>
                      <div className="mt-3 space-y-2">
                        <Label className="text-xs text-muted-foreground">Gifts</Label>
                        {schemePlanForm.hamperGifts.map((gift, i) => (
                          <div key={i} className="flex gap-2">
                            <Input
                              aria-label={`Hamper gift ${i + 1}`}
                              value={gift}
                              placeholder="e.g. Sweets Box"
                              onChange={(e) =>
                                setSchemePlanForm({
                                  ...schemePlanForm,
                                  hamperGifts: schemePlanForm.hamperGifts.map((g, gi) => (gi === i ? e.target.value : g)),
                                })
                              }
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setSchemePlanForm({
                                  ...schemePlanForm,
                                  hamperGifts: schemePlanForm.hamperGifts.filter((_, gi) => gi !== i),
                                })
                              }
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSchemePlanForm({ ...schemePlanForm, hamperGifts: [...schemePlanForm.hamperGifts, ''] })}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Add Gift
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <Button
                  onClick={() => {
                    if (!editingSchemePlan) return;
                    const payload: Partial<SchemePlanInput> = {
                      name: schemePlanForm.name,
                      description: schemePlanForm.description || undefined,
                      isActive: schemePlanForm.isActive,
                      durationMonths: Number(schemePlanForm.durationMonths),
                      bonusMonths: Number(schemePlanForm.bonusMonths),
                      passbookPrefix: schemePlanForm.passbookPrefix,
                      paymentDueDayOfMonth: Number(schemePlanForm.paymentDueDayOfMonth),
                      earlyExitPenaltyPercent: Number(schemePlanForm.earlyExitPenaltyPercent),
                      // Item 4: sent unconditionally (not just when changed) so the backend's
                      // "monthlyAmounts may be empty for FLEXIBLE plans" check sees paymentMode
                      // in the SAME payload — this form never lets an admin change the mode itself.
                      paymentMode: editingSchemePlan.paymentMode,
                      monthlyAmounts: schemePlanForm.monthlyAmounts.filter((a) => a !== '').map(Number),
                    };
                    if (editingSchemePlan.paymentMode === 'FLEXIBLE' || schemePlanForm.monthlyAmounts.length === 0) {
                      payload.minPaymentAmount = schemePlanForm.minPaymentAmount ? Number(schemePlanForm.minPaymentAmount) : undefined;
                    }
                    if (editingSchemePlan.paymentMode === 'FLEXIBLE') {
                      const percents = schemePlanForm.bonusPercents.split(',').map((p) => p.trim()).filter(Boolean).map(Number);
                      if (percents.some((p) => !Number.isFinite(p) || p < 0 || p > 100)) {
                        toast({ variant: 'destructive', title: 'Bonus % must be numbers from 0 to 100, separated by commas' });
                        return;
                      }
                      payload.monthlyInterestPercent = percents.length ? percents : undefined;
                    }
                    if (editingSchemePlan.type === 'DIWALI') {
                      delete payload.monthlyAmounts;
                      const num = (v: string) => (v.trim() === '' ? null : Number(v));
                      payload.tiers = schemePlanForm.tiers
                        .filter((t) => t.amount.trim() !== '')
                        .map((t) => ({ amount: Number(t.amount), goldValue: num(t.goldValue), silverGrams: num(t.silverGrams), imageUrl: t.imageUrl.trim() || null }));
                      payload.maxConsecutiveMissedMonths = schemePlanForm.maxConsecutiveMissedMonths
                        ? Number(schemePlanForm.maxConsecutiveMissedMonths)
                        : undefined;
                      payload.hamper = {
                        goldCoinPurity: schemePlanForm.hamperGoldCoinPurity || undefined,
                        silverCoinGrams: schemePlanForm.hamperSilverCoinGrams ? Number(schemePlanForm.hamperSilverCoinGrams) : undefined,
                        giftsValue: schemePlanForm.hamperGiftsValue ? Number(schemePlanForm.hamperGiftsValue) : undefined,
                        gifts: schemePlanForm.hamperGifts,
                      };
                    }
                    updateSchemePlanMutation.mutate({ id: editingSchemePlan._id, data: payload });
                  }}
                  disabled={updateSchemePlanMutation.isPending || !schemePlanForm.name}
                >
                  {updateSchemePlanMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* ═══════ COUPONS ═══════ */}
          <TabsContent value="coupons">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-serif text-xl font-semibold">Coupons & Offers</h2>
                <Dialog open={showAddCoupon} onOpenChange={setShowAddCoupon}>
                  <DialogTrigger asChild>
                    <Button className={role === 'admin' ? '' : 'hidden'}><Plus className="h-4 w-4 mr-2" />Create Coupon</Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle className="font-serif">Create Coupon</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="coupon-code">Code</Label>
                          <Input id="coupon-code" value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} className="mt-1" placeholder="SILVER20" />
                        </div>
                        <div>
                          <Label>Discount Type</Label>
                          <Select value={couponForm.discountType} onValueChange={(v: 'percentage' | 'fixed') => setCouponForm({ ...couponForm, discountType: v })}>
                            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="percentage">Percentage</SelectItem>
                              <SelectItem value="fixed">Fixed Amount</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="coupon-desc">Description</Label>
                        <Input id="coupon-desc" value={couponForm.description} onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })} className="mt-1" />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="coupon-value">Discount Value</Label>
                          <Input id="coupon-value" type="number" value={couponForm.discountValue || ''} onChange={(e) => setCouponForm({ ...couponForm, discountValue: Number(e.target.value) })} className="mt-1" />
                        </div>
                        <div>
                          <Label htmlFor="coupon-min">Min Order (₹)</Label>
                          <Input id="coupon-min" type="number" value={couponForm.minOrderAmount || ''} onChange={(e) => setCouponForm({ ...couponForm, minOrderAmount: Number(e.target.value) })} className="mt-1" />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="coupon-from">Valid From</Label>
                          <Input id="coupon-from" type="date" value={couponForm.validFrom} onChange={(e) => setCouponForm({ ...couponForm, validFrom: e.target.value })} className="mt-1" />
                        </div>
                        <div>
                          <Label htmlFor="coupon-to">Valid To</Label>
                          <Input id="coupon-to" type="date" value={couponForm.validTo} onChange={(e) => setCouponForm({ ...couponForm, validTo: e.target.value })} className="mt-1" />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="coupon-limit">Usage Limit</Label>
                        <Input id="coupon-limit" type="number" value={couponForm.usageLimit} onChange={(e) => setCouponForm({ ...couponForm, usageLimit: Number(e.target.value) })} className="mt-1" />
                      </div>
                      <Button onClick={() => createCouponMutation.mutate(couponForm)} disabled={createCouponMutation.isPending || !couponForm.code}>
                        {createCouponMutation.isPending ? 'Creating...' : 'Create Coupon'}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
              {couponsLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : couponsError ? (
                <ApiErrorState message="Failed to load coupons from API" />
              ) : allCoupons.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Discount</TableHead>
                      <TableHead>Min Order</TableHead>
                      <TableHead>Valid Until</TableHead>
                      <TableHead>Used</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allCoupons.map((coupon) => (
                      <TableRow key={coupon.id}>
                        <TableCell className="font-mono font-medium">{coupon.code}</TableCell>
                        <TableCell>
                          {coupon.discountType === 'percentage' ? `${coupon.discountValue}%` : formatPrice(coupon.discountValue)}
                        </TableCell>
                        <TableCell>{formatPrice(coupon.minOrderAmount)}</TableCell>
                        <TableCell>{new Date(coupon.validTo).toLocaleDateString()}</TableCell>
                        <TableCell>{coupon.usedCount} / {coupon.usageLimit}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-1 rounded-full ${coupon.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                            {coupon.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {role === 'admin' && <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => toggleCouponMutation.mutate({ id: coupon.id, isActive: !coupon.isActive })}
                            >
                              {coupon.isActive ? <XCircle className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              onClick={() => {
                                if (window.confirm('Delete this coupon?')) deleteCouponMutation.mutate(coupon.id);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-muted-foreground text-center py-8">No coupons created yet.</p>
              )}
            </Card>
          </TabsContent>

          {/* ═══════ RETURNS ═══════ */}
          <TabsContent value="returns">
            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold mb-6">Return Requests</h2>
              {returnsLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : returnsError ? (
                <ApiErrorState message="Failed to load return requests from API" />
              ) : allReturns.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Return ID</TableHead>
                      <TableHead>Order</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Fault Type</TableHead>
                      <TableHead>Video</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allReturns.map((ret) => (
                      <TableRow key={ret.id || ret._id}>
                        <TableCell className="font-medium">#{String(ret.id || ret._id || '').slice(-6)}</TableCell>
                        <TableCell>#{String(ret.orderId || '').slice(-6)}</TableCell>
                        <TableCell>{ret.userName || ret.userId}</TableCell>
                        <TableCell className="max-w-[200px] truncate">{ret.reason}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${ret.faultType === 'kv_fault' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                            {ret.faultType === 'kv_fault' ? 'KV Fault' : 'Exchange Only'}
                          </span>
                        </TableCell>
                        <TableCell>
                          {ret.videoStatus === 'received' ? (
                            <a
                              href={`${API_URL}/admin/returns/${ret.id || ret._id}/video`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-primary hover:underline"
                            >
                              View video
                            </a>
                          ) : ret.videoStatus === 'awaiting' ? (
                            <span className="text-xs text-yellow-700">Awaiting ({ret.videoReferenceCode})</span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>{formatPrice(ret.refundAmount)}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-1 rounded-full ${
                            ret.status === 'Approved' ? 'bg-green-100 text-green-700'
                              : ret.status === 'Rejected' ? 'bg-red-100 text-red-700'
                              : ret.status === 'Completed' ? 'bg-blue-100 text-blue-700'
                              : 'bg-yellow-100 text-yellow-700'
                          }`}>
                            {ret.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {ret.status === 'Pending' && (
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-green-600"
                                onClick={() => updateReturnMutation.mutate({ id: ret.id, status: 'Approved' })}
                              >
                                Approve
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive"
                                onClick={() => updateReturnMutation.mutate({ id: ret.id, status: 'Rejected' })}
                              >
                                Reject
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-muted-foreground text-center py-8">No return requests.</p>
              )}
            </Card>

            {/* Unmatched WhatsApp unboxing videos — no/garbled reference code, or the sender phone
                didn't uniquely match a single return awaiting video. Needs manual linking. */}
            <Card className="p-6 mt-6">
              <h2 className="font-serif text-xl font-semibold mb-1">Unmatched WhatsApp Videos</h2>
              <p className="text-sm text-muted-foreground mb-6">
                Unboxing videos received on the returns WhatsApp number that couldn't be auto-matched to a claim.
              </p>
              {unmatchedVideosLoading ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : unmatchedVideos.length > 0 ? (
                <div className="space-y-3">
                  {unmatchedVideos.map((video) => {
                    const videoId = video.id || video._id || '';
                    const pendingReturns = allReturns.filter((r) => r.videoStatus === 'awaiting');
                    return (
                      <div key={videoId} className="flex flex-wrap items-center gap-3 p-3 border border-border rounded-lg">
                        <a
                          href={`${API_URL}/admin/return-videos/unmatched/${videoId}/file`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm text-primary hover:underline"
                        >
                          View video
                        </a>
                        <span className="text-xs text-muted-foreground">From {video.senderPhone}</span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(video.receivedAt).toLocaleString()}
                        </span>
                        {video.caption && (
                          <span className="text-xs text-muted-foreground italic">"{video.caption}"</span>
                        )}
                        <div className="flex items-center gap-2 ml-auto">
                          <Select
                            value={linkVideoSelection[videoId] || ''}
                            onValueChange={(v) => setLinkVideoSelection((prev) => ({ ...prev, [videoId]: v }))}
                          >
                            <SelectTrigger className="w-56"><SelectValue placeholder="Link to a return..." /></SelectTrigger>
                            <SelectContent>
                              {pendingReturns.map((r) => (
                                <SelectItem key={r.id} value={r.id}>
                                  #{r.id.slice(-6)} — {r.userName || 'Customer'}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            size="sm"
                            disabled={!linkVideoSelection[videoId] || linkVideoMutation.isPending}
                            onClick={() =>
                              linkVideoMutation.mutate({ videoId, returnId: linkVideoSelection[videoId] })
                            }
                          >
                            Link
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-6 text-sm">No unmatched videos.</p>
              )}
            </Card>
          </TabsContent>

          {/* ═══════ SILVER RATES ═══════ */}
          <TabsContent value="silver-rates">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-serif text-xl font-semibold">Metal Rate Management</h2>
                <Dialog open={showUpdateRate} onOpenChange={setShowUpdateRate}>
                  {role === 'admin' && (
                    <DialogTrigger asChild>
                      <Button onClick={() => setRateForm((f) => ({ ...f, date: istToday() }))}><Plus className="h-4 w-4 mr-2" />Update Rate</Button>
                    </DialogTrigger>
                  )}
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle className="font-serif">Update Metal Rate</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                      <div>
                        <Label>Purity</Label>
                        <Select value={rateForm.purity} onValueChange={(v) => setRateForm({ ...rateForm, purity: v })}>
                          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Silver">Silver</SelectItem>
                            <SelectItem value="22K Gold">22K Gold</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="rate-date">Date</Label>
                        <Input
                          id="rate-date"
                          type="date"
                          max={istToday()}
                          value={rateForm.date ?? istToday()}
                          onChange={(e) => setRateForm({ ...rateForm, date: e.target.value })}
                          className="mt-1"
                        />
                        <p className="text-xs text-muted-foreground mt-1">Pick an earlier date to add or correct a past day's rate.</p>
                      </div>
                      <div>
                        <Label htmlFor="rate-gram">Rate per Gram (₹)</Label>
                        <Input id="rate-gram" type="number" value={rateForm.ratePerGram || ''} onChange={(e) => setRateForm({ ...rateForm, ratePerGram: Number(e.target.value) })} className="mt-1" />
                      </div>
                      <Button onClick={() => updateRateMutation.mutate(rateForm)} disabled={updateRateMutation.isPending || !rateForm.ratePerGram || !rateForm.date}>
                        {updateRateMutation.isPending ? 'Updating...' : 'Update Rate'}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
              {ratesLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : ratesError ? (
                <ApiErrorState message="Failed to load silver rates from API" />
              ) : metalRateHistory.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Silver Rate</TableHead>
                      <TableHead>Gold (22K) Rate</TableHead>
                      <TableHead>Updated By</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {metalRateHistory.map((row) => {
                      const updatedBySilver = row.silver?.updatedBy;
                      const updatedByGold = row.gold?.updatedBy;
                      const updatedBy =
                        updatedBySilver && updatedByGold
                          ? updatedBySilver === updatedByGold
                            ? updatedBySilver
                            : `Silver: ${updatedBySilver} · Gold: ${updatedByGold}`
                          : updatedBySilver || updatedByGold || '—';

                      return (
                        <TableRow key={row.dateKey}>
                          <TableCell>{new Date(row.date).toLocaleDateString()}</TableCell>
                          <TableCell>
                            {row.silver ? (
                              <>
                                <span className="font-medium">{formatPrice(row.silver.ratePerGram)}/g</span>
                                <span className="block text-xs text-muted-foreground">{formatPrice(row.silver.ratePerKg)}/kg</span>
                              </>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {row.gold ? (
                              <>
                                <span className="font-medium">{formatPrice(row.gold.ratePerGram)}/g</span>
                                <span className="block text-xs text-muted-foreground">{formatPrice(row.gold.ratePerKg)}/kg</span>
                              </>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>{updatedBy}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-muted-foreground text-center py-8">No metal rates recorded yet.</p>
              )}
            </Card>
          </TabsContent>

          {/* ═══════ SHIPPING CONFIG ═══════ */}
          <TabsContent value="shipping">
            <div className="space-y-6">
              {/* Zone-based Delivery Charges */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Delivery Charges</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  Set the delivery charge for each zone. Chennai is the home city; Other District covers
                  the rest of Tamil Nadu; Other State covers everywhere else.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                  <div>
                    <Label htmlFor="delivery-chennai">Chennai (₹)</Label>
                    <Input
                      id="delivery-chennai"
                      type="number"
                      min={0}
                      className="mt-1"
                      value={deliveryForm.chennai}
                      aria-invalid={!isValidCharge(deliveryForm.chennai)}
                      onChange={(e) => setDeliveryForm((f) => ({ ...f, chennai: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="delivery-district">Other District (₹)</Label>
                    <Input
                      id="delivery-district"
                      type="number"
                      min={0}
                      className="mt-1"
                      value={deliveryForm.otherDistrict}
                      aria-invalid={!isValidCharge(deliveryForm.otherDistrict)}
                      onChange={(e) => setDeliveryForm((f) => ({ ...f, otherDistrict: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="delivery-state">Other State (₹)</Label>
                    <Input
                      id="delivery-state"
                      type="number"
                      min={0}
                      className="mt-1"
                      value={deliveryForm.otherState}
                      aria-invalid={!isValidCharge(deliveryForm.otherState)}
                      onChange={(e) => setDeliveryForm((f) => ({ ...f, otherState: e.target.value }))}
                    />
                  </div>
                </div>
                {!deliveryFormValid && (
                  <p className="text-xs text-destructive mb-3">Enter a valid amount (₹0 or more) for every zone.</p>
                )}
                <Button
                  onClick={handleSaveDeliveryConfig}
                  disabled={!deliveryFormValid || updateDeliveryConfigMutation.isPending}
                >
                  {updateDeliveryConfigMutation.isPending ? 'Saving...' : 'Save Delivery Charges'}
                </Button>
              </Card>

              {/* Offline Stall Toggle */}
              <Card className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-serif text-xl font-semibold">Offline Stall Event</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                      When active, new registrations at physical stalls will be flagged and auto-credited a promotional coupon.
                    </p>
                  </div>
                  <button
                    onClick={() => updateStallConfigMutation.mutate({ active: !stallConfig.active })}
                    disabled={updateStallConfigMutation.isPending}
                    className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${stallConfig.active ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                  >
                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${stallConfig.active ? 'translate-x-8' : 'translate-x-1'}`} />
                  </button>
                </div>
                <p className={`mt-3 text-xs font-medium ${stallConfig.active ? 'text-green-600' : 'text-muted-foreground'}`}>
                  {stallConfig.active ? '● Offline stall mode is ACTIVE' : '○ Offline stall mode is inactive'}
                </p>
              </Card>

              {/* Invoice / GSTIN Settings */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Invoice Settings</h2>
                <p className="text-sm text-muted-foreground mb-4">
                  Company details printed on every customer tax invoice, including GSTIN.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="invoiceCompanyName">Company Name</Label>
                    <Input
                      id="invoiceCompanyName"
                      className="mt-1"
                      value={invoiceForm.companyName}
                      onChange={(e) => setInvoiceForm((f) => ({ ...f, companyName: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="invoiceGstin">GSTIN</Label>
                    <Input
                      id="invoiceGstin"
                      className="mt-1"
                      placeholder="e.g. 33ABCDE1234F1Z5"
                      value={invoiceForm.gstin}
                      onChange={(e) => setInvoiceForm((f) => ({ ...f, gstin: e.target.value }))}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Label htmlFor="invoiceCompanyAddress">Company Address</Label>
                    <Input
                      id="invoiceCompanyAddress"
                      className="mt-1"
                      value={invoiceForm.companyAddress}
                      onChange={(e) => setInvoiceForm((f) => ({ ...f, companyAddress: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="invoiceCompanyPhone">Phone</Label>
                    <Input
                      id="invoiceCompanyPhone"
                      className="mt-1"
                      value={invoiceForm.companyPhone}
                      onChange={(e) => setInvoiceForm((f) => ({ ...f, companyPhone: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="invoiceCompanyEmail">Email</Label>
                    <Input
                      id="invoiceCompanyEmail"
                      className="mt-1"
                      value={invoiceForm.companyEmail}
                      onChange={(e) => setInvoiceForm((f) => ({ ...f, companyEmail: e.target.value }))}
                    />
                  </div>
                </div>
                <Button
                  className="mt-4"
                  onClick={() => updateInvoiceConfigMutation.mutate(invoiceForm)}
                  disabled={updateInvoiceConfigMutation.isPending}
                >
                  {updateInvoiceConfigMutation.isPending ? 'Saving...' : 'Save Invoice Settings'}
                </Button>
              </Card>

              {/* Festival Promotions — WhatsApp Broadcast */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Festival Promotions</h2>
                <p className="text-sm text-muted-foreground mb-4">
                  Send a one-off WhatsApp message to every registered customer — festival offers, sale announcements, etc.
                </p>
                <Label htmlFor="broadcastMessage">Message</Label>
                <Textarea
                  id="broadcastMessage"
                  className="mt-1"
                  rows={3}
                  placeholder="🪔 Diwali Special: Flat 10% off on all silver collections this week!"
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                />
                <Button
                  className="mt-3"
                  onClick={() => sendBroadcastMutation.mutate(broadcastMessage.trim())}
                  disabled={!broadcastMessage.trim() || sendBroadcastMutation.isPending}
                >
                  {sendBroadcastMutation.isPending ? 'Sending...' : 'Send Broadcast'}
                </Button>
              </Card>

              {/* Pincode Rate Matrix */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Delivery Fee Matrix</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  Map pincodes to delivery charges. Checkout will cross-reference the customer's destination pin.
                </p>

                {/* Add New */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-6">
                  <Input
                    placeholder="Pincode (e.g. 600001)"
                    value={newPincode.pincode}
                    onChange={e => setNewPincode(p => ({ ...p, pincode: e.target.value }))}
                    maxLength={6}
                  />
                  <Input
                    placeholder="Area label"
                    value={newPincode.label}
                    onChange={e => setNewPincode(p => ({ ...p, label: e.target.value }))}
                  />
                  <Input
                    placeholder="Rate (₹)"
                    type="number"
                    min={0}
                    value={newPincode.rate}
                    onChange={e => setNewPincode(p => ({ ...p, rate: e.target.value }))}
                  />
                  <Button onClick={addPincodeRate}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add
                  </Button>
                </div>

                {pincodeRates.length === 0 ? (
                  <p className="text-muted-foreground text-center py-6 text-sm">No pincode rates configured.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Pincode</TableHead>
                        <TableHead>Area</TableHead>
                        <TableHead>Delivery Fee</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pincodeRates.map(r => (
                        <TableRow key={r.pincode}>
                          <TableCell className="font-mono font-medium">{r.pincode}</TableCell>
                          <TableCell>{r.label}</TableCell>
                          <TableCell>{formatPrice(r.rate)}</TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="icon" onClick={() => deletePincodeRate(r.pincode)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          </TabsContent>

          {/* ═══════ SHOP FILTER CONFIGURATION ═══════ */}
          <TabsContent value="filters">
            <div className="space-y-6">

              {/* Manage Categories */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Manage Categories</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  Add or remove categories and subcategories. Changes update the taxonomy used by the shop and product forms.
                  Only Jewellery has subcategories today — pick it as the parent to add another.
                </p>
                <div className="flex gap-3 mb-4">
                  <Input
                    placeholder="New category or subcategory name"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const trimmed = newCategory.trim();
                        if (trimmed) createCategoryMutation.mutate({ name: trimmed, parent: newCategoryParent || undefined });
                      }
                    }}
                    className="flex-1"
                  />
                  <Select value={newCategoryParent || '__top__'} onValueChange={(v) => setNewCategoryParent(v === '__top__' ? '' : v)}>
                    <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__top__">Top-level</SelectItem>
                      {categoryNames.map((c) => (
                        <SelectItem key={c} value={c}>Under {c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    onClick={() => {
                      const trimmed = newCategory.trim();
                      if (trimmed) createCategoryMutation.mutate({ name: trimmed, parent: newCategoryParent || undefined });
                    }}
                    disabled={createCategoryMutation.isPending || !newCategory.trim()}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add
                  </Button>
                </div>
                {allCategories.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No categories yet. Add one above.</p>
                ) : (
                  <div className="space-y-3">
                    {allCategories.map((cat) => (
                      <div key={cat.name} className="rounded-lg bg-muted/40">
                        <div className="flex items-center justify-between px-3 py-2">
                          <span className="text-sm font-medium">{cat.name}</span>
                          {role === 'admin' && <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              if (window.confirm(`Remove category "${cat.name}"? Products in this category will be unaffected, and any subcategories will be removed too.`)) {
                                deleteCategoryMutation.mutate({ name: cat.name });
                              }
                            }}
                            disabled={deleteCategoryMutation.isPending}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>}
                        </div>
                        {cat.subcategories.length > 0 && (
                          <div className="pl-6 pb-2 space-y-1">
                            {cat.subcategories.map((sub) => (
                              <div key={sub} className="flex items-center justify-between px-3 py-1.5 rounded-md bg-background/60">
                                <span className="text-sm text-muted-foreground">{sub}</span>
                                {role === 'admin' && <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => {
                                    if (window.confirm(`Remove subcategory "${sub}"? Products using it will be unaffected.`)) {
                                      deleteCategoryMutation.mutate({ name: sub, parent: cat.name });
                                    }
                                  }}
                                  disabled={deleteCategoryMutation.isPending}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                </Button>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Category Visibility */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Category Visibility</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  Toggle which top-level categories appear in the Shop filter sidebar. Hidden categories are still browseable via search.
                </p>
                {categoryNames.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No categories found. Add products first.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {categoryNames.map((cat) => {
                      const isHidden = filterConfig.hiddenCategories.includes(cat);
                      return (
                        <div key={cat} className="flex items-center justify-between py-3">
                          <span className={`text-sm font-medium ${isHidden ? 'text-muted-foreground line-through' : ''}`}>{cat}</span>
                          <button
                            onClick={() => {
                              const updated = isHidden
                                ? { ...filterConfig, hiddenCategories: filterConfig.hiddenCategories.filter(c => c !== cat) }
                                : { ...filterConfig, hiddenCategories: [...filterConfig.hiddenCategories, cat] };
                              saveFilterConfig(updated);
                            }}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${!isHidden ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                          >
                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${!isHidden ? 'translate-x-6' : 'translate-x-1'}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Metal Filters */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Metal Filter Options</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  Define which metal types appear as filter options in the Shop sidebar.
                </p>
                <div className="flex gap-3 mb-4">
                  <Input
                    placeholder="e.g. Platinum"
                    value={newMetal}
                    onChange={e => setNewMetal(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="flex-1"
                  />
                  <Button
                    onClick={() => {
                      const trimmed = newMetal.trim();
                      if (!trimmed || filterConfig.metals.includes(trimmed)) return;
                      saveFilterConfig({ ...filterConfig, metals: [...filterConfig.metals, trimmed] });
                      setNewMetal('');
                    }}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add
                  </Button>
                </div>
                <div className="space-y-2">
                  {filterConfig.metals.map((metal) => (
                    <div key={metal} className="flex items-center justify-between px-3 py-2 rounded-lg bg-muted/40">
                      <span className="text-sm font-medium">{metal}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => saveFilterConfig({ ...filterConfig, metals: filterConfig.metals.filter(m => m !== metal) })}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Price Range Filters */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Price Range Options</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  Define price range bands shown in the Shop filter. Use format <span className="font-mono text-xs bg-muted px-1 rounded">min-max</span> (e.g. <span className="font-mono text-xs bg-muted px-1 rounded">500-1000</span>) or <span className="font-mono text-xs bg-muted px-1 rounded">min+</span> for open-ended (e.g. <span className="font-mono text-xs bg-muted px-1 rounded">5000+</span>).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                  <Input
                    placeholder="Label (e.g. Under ₹500)"
                    value={newPriceRange.label}
                    onChange={e => setNewPriceRange(p => ({ ...p, label: e.target.value }))}
                  />
                  <Input
                    placeholder="Value (e.g. 0-500)"
                    value={newPriceRange.value}
                    onChange={e => setNewPriceRange(p => ({ ...p, value: e.target.value }))}
                  />
                  <Button
                    onClick={() => {
                      const label = newPriceRange.label.trim();
                      const value = newPriceRange.value.trim();
                      if (!label || !value) return;
                      if (filterConfig.priceRanges.some(r => r.value === value)) {
                        toast({ title: 'Duplicate value', description: 'A range with this value already exists.', variant: 'destructive' });
                        return;
                      }
                      saveFilterConfig({ ...filterConfig, priceRanges: [...filterConfig.priceRanges, { label, value }] });
                      setNewPriceRange({ label: '', value: '' });
                    }}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add
                  </Button>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Label</TableHead>
                      <TableHead>Value</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filterConfig.priceRanges.map((range) => (
                      <TableRow key={range.value}>
                        <TableCell className="font-medium">{range.label}</TableCell>
                        <TableCell className="font-mono text-sm">{range.value}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => saveFilterConfig({ ...filterConfig, priceRanges: filterConfig.priceRanges.filter(r => r.value !== range.value) })}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

            </div>
          </TabsContent>

          {/* ═══════ INVENTORY MANAGER ═══════ */}
          <TabsContent value="inventory">
            <div className="space-y-6">
              {/* Inventory Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
                <Card className="p-6 bg-gradient-to-br from-primary/5 to-transparent">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <Package className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground font-medium">Total Products</p>
                      <p className="text-2xl font-bold">{productsLoading ? '…' : allProducts.length}</p>
                    </div>
                  </div>
                </Card>
                <Card className="p-6 bg-gradient-to-br from-green-500/5 to-transparent border-green-500/20">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                      <TrendingUp className="h-6 w-6 text-green-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground font-medium">Items In Stock</p>
                      <p className="text-2xl font-bold text-green-600">
                        {productsLoading ? '…' : allProducts.filter(p => p.inStock).length}
                      </p>
                    </div>
                  </div>
                </Card>
                <Card className="p-6 bg-gradient-to-br from-amber-500/5 to-transparent border-amber-500/20">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center">
                      <AlertCircle className="h-6 w-6 text-amber-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground font-medium">Out of Stock</p>
                      <p className="text-2xl font-bold text-amber-600">
                        {productsLoading ? '…' : allProducts.filter(p => !p.inStock).length}
                      </p>
                    </div>
                  </div>
                </Card>
                <Card className="p-6 bg-gradient-to-br from-blue-500/5 to-transparent border-blue-500/20">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                      <History className="h-6 w-6 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground font-medium">Recent Movements</p>
                      <p className="text-2xl font-bold text-blue-600">
                        {inventoryLoading ? '…' : inventoryTransactions.length}
                      </p>
                    </div>
                  </div>
                </Card>
                <Card className="p-6 bg-gradient-to-br from-purple-500/5 to-transparent border-purple-500/20">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
                      <Scale className="h-6 w-6 text-purple-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground font-medium">Total Weight</p>
                      <p className="text-2xl font-bold text-purple-600">
                        {productsLoading
                          ? '…'
                          : totalStockWeightGrams >= 1000
                            ? `${(totalStockWeightGrams / 1000).toFixed(2)} kg`
                            : `${totalStockWeightGrams.toFixed(0)} g`}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">Excludes Photo Frames</p>
                    </div>
                  </div>
                </Card>
              </div>

              <Card className="p-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
                  <div>
                    <h2 className="font-serif text-xl font-semibold">Stock Ledger</h2>
                    <p className="text-sm text-muted-foreground">Track movement and verify physical counts.</p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Dialog open={showInwardModal} onOpenChange={setShowInwardModal}>
                      <DialogTrigger asChild>
                        <Button className="bg-green-600 hover:bg-green-700 text-white">
                          <TrendingUp className="h-4 w-4 mr-2" />
                          Inward
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Stock Inward</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div>
                            <Label>Select Product</Label>
                            <ProductSearchSelect 
                              value={inventoryForm.productId}
                              onValueChange={(v) => setInventoryForm({ ...inventoryForm, productId: v })}
                              products={allProducts}
                            />
                          </div>
                          <div>
                            <Label>Quantity to Add</Label>
                            <Input 
                              type="number"
                              min="1"
                              value={inventoryForm.quantity}
                              onChange={(e) => setInventoryForm({ ...inventoryForm, quantity: e.target.value })}
                              className="mt-1"
                            />
                          </div>
                          <div>
                            <Label>Reason</Label>
                            <Input 
                              placeholder="e.g. Supplier delivery"
                              value={inventoryForm.reason}
                              onChange={(e) => setInventoryForm({ ...inventoryForm, reason: e.target.value })}
                              className="mt-1"
                            />
                          </div>
                          <Button className="w-full" onClick={handleStockInward} disabled={inwardMutation.isPending || !inventoryForm.productId || !inventoryForm.quantity}>{inwardMutation.isPending ? 'Recording…' : 'Record Inward'}</Button>
                        </div>
                      </DialogContent>
                    </Dialog>

                    <Dialog open={showOutwardModal} onOpenChange={setShowOutwardModal}>
                      <DialogTrigger asChild>
                        <Button variant="outline" className="text-red-600 border-red-600 hover:bg-red-50">
                          <TrendingDown className="h-4 w-4 mr-2" />
                          Outward
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Stock Outward</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div>
                            <Label>Select Product</Label>
                            <ProductSearchSelect 
                              value={inventoryForm.productId}
                              onValueChange={(v) => setInventoryForm({ ...inventoryForm, productId: v })}
                              products={allProducts}
                            />
                          </div>
                          <div>
                            <Label>Quantity to Remove</Label>
                            <Input 
                              type="number"
                              min="1"
                              value={inventoryForm.quantity}
                              onChange={(e) => setInventoryForm({ ...inventoryForm, quantity: e.target.value })}
                              className="mt-1"
                            />
                          </div>
                          <div>
                            <Label>Reason</Label>
                            <Input 
                              placeholder="e.g. Damaged"
                              value={inventoryForm.reason}
                              onChange={(e) => setInventoryForm({ ...inventoryForm, reason: e.target.value })}
                              className="mt-1"
                            />
                          </div>
                          <Button variant="destructive" className="w-full" onClick={handleStockOutward} disabled={outwardMutation.isPending || !inventoryForm.productId || !inventoryForm.quantity}>{outwardMutation.isPending ? 'Recording…' : 'Record Outward'}</Button>
                        </div>
                      </DialogContent>
                    </Dialog>

                    <Dialog open={showReconcileModal} onOpenChange={setShowReconcileModal}>
                      <DialogTrigger asChild>
                        <Button variant="outline" className="border-primary text-primary hover:bg-primary/5">
                          <Scale className="h-4 w-4 mr-2" />
                          Reconcile
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Stock Reconciliation</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="bg-primary/5 p-4 rounded-lg text-sm text-primary mb-2">
                            <p>Enter the <strong>actual physical count</strong> from your audit. The system will calculate the adjustment automatically.</p>
                          </div>
                          <div>
                            <Label>Select Product</Label>
                            <ProductSearchSelect 
                              value={reconcileForm.productId}
                              onValueChange={(v) => setReconcileForm({ ...reconcileForm, productId: v })}
                              products={allProducts}
                            />
                          </div>
                          <div>
                            <Label>Physical Count Found</Label>
                            <Input 
                              type="number"
                              placeholder="Current total on shelf"
                              value={reconcileForm.physicalCount}
                              onChange={(e) => setReconcileForm({ ...reconcileForm, physicalCount: e.target.value })}
                              className="mt-1"
                            />
                          </div>
                          <Button className="w-full" onClick={handleReconcile} disabled={reconcileMutation.isPending || !reconcileForm.productId || !reconcileForm.physicalCount}>{reconcileMutation.isPending ? 'Submitting…' : 'Submit Audit'}</Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </div>

                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>Date</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Change</TableHead>
                        <TableHead>Status Impact</TableHead>
                        <TableHead>Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inventoryLoading ? (
                        <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin mx-auto" /></TableCell></TableRow>
                      ) : inventoryTransactions.length === 0 ? (
                        <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No transactions yet.</TableCell></TableRow>
                      ) : inventoryTransactions.map((tx) => (
                        <TableRow key={tx.id}>
                          <TableCell className="text-sm">{new Date(tx.date).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              tx.type === 'IN' ? 'bg-green-100 text-green-700' : 
                              tx.type === 'OUT' ? 'bg-red-100 text-red-700' : 
                              'bg-primary/10 text-primary'
                            }`}>
                              {tx.type}
                            </span>
                          </TableCell>
                          <TableCell className="font-medium text-sm">{tx.productName}</TableCell>
                          <TableCell className={`text-sm font-semibold ${tx.quantity > 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {tx.quantity > 0 ? `+${tx.quantity}` : tx.quantity}
                          </TableCell>
                          <TableCell>
                            {tx.quantity < -5 ? (
                              <span className="flex items-center gap-1 text-xs text-amber-600 font-medium">
                                <AlertCircle className="h-3 w-3" />
                                Low Stock
                              </span>
                            ) : (
                              <span className="text-xs text-green-600 font-medium">Normal</span>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">{tx.reason}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            </div>
          </TabsContent>

          {/* ═══════ THEME CUSTOMIZATION ═══════ */}
          <TabsContent value="theme">
            <div className="space-y-6">
              {/* Color Palette */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Color Palette</h2>
                <p className="text-sm text-muted-foreground mb-6">Choose the primary accent color for the storefront.</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {Object.entries(colorThemes).map(([key, theme]) => (
                    <button
                      key={key}
                      onClick={() => applyColorTheme(key)}
                      className={`flex flex-col items-center gap-3 p-4 rounded-xl border-2 transition-all ${activeTheme === key ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'}`}
                    >
                      <span
                        className="h-10 w-10 rounded-full shadow-md ring-2 ring-white"
                        style={{ background: theme.swatch }}
                      />
                      <span className="text-xs text-center font-medium text-primary leading-tight">{theme.label}</span>
                      {activeTheme === key && <Check className="h-3.5 w-3.5 text-primary" />}
                    </button>
                  ))}
                </div>
              </Card>

              {/* Dark / Light Mode */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Display Mode</h2>
                <p className="text-sm text-muted-foreground mb-6">Switch between light and dark interface themes.</p>
                <div className="flex gap-4">
                  <button
                    onClick={() => { if (isDark) toggleDarkMode(); }}
                    className={`flex-1 flex flex-col items-center gap-3 p-5 rounded-xl border-2 transition-all ${!isDark ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'}`}
                  >
                    <Sun className="h-7 w-7 text-amber-500" strokeWidth={1.5} />
                    <span className="text-sm font-medium text-primary">Light</span>
                    {!isDark && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                  <button
                    onClick={() => { if (!isDark) toggleDarkMode(); }}
                    className={`flex-1 flex flex-col items-center gap-3 p-5 rounded-xl border-2 transition-all ${isDark ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'}`}
                  >
                    <Moon className="h-7 w-7 text-blue-400" strokeWidth={1.5} />
                    <span className="text-sm font-medium text-primary">Dark</span>
                    {isDark && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                </div>
              </Card>

              {/* Marquee Ticker Messages */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Marquee Ticker Messages</h2>
                <p className="text-sm text-muted-foreground mb-4">
                  Custom messages scrolling in the top ticker, alongside the live Silver and Gold rates (which always show and can't be edited here).
                </p>
                <div className="space-y-2 mb-4">
                  {marqueeMessages.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic">No custom messages yet — a default set of promo messages will show instead.</p>
                  ) : (
                    marqueeMessages.map((msg, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <Input
                          value={msg}
                          onChange={(e) => {
                            const updated = [...marqueeMessages];
                            updated[index] = e.target.value;
                            setMarqueeMessages(updated);
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setMarqueeMessages(marqueeMessages.filter((_, i) => i !== index))}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="e.g. 🎉 Festive Sale: Up to 25% OFF on all jewelry!"
                    value={newMarqueeMessage}
                    onChange={(e) => setNewMarqueeMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || !newMarqueeMessage.trim()) return;
                      e.preventDefault();
                      setMarqueeMessages([...marqueeMessages, newMarqueeMessage.trim()]);
                      setNewMarqueeMessage('');
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!newMarqueeMessage.trim()) return;
                      setMarqueeMessages([...marqueeMessages, newMarqueeMessage.trim()]);
                      setNewMarqueeMessage('');
                    }}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add
                  </Button>
                </div>
              </Card>

              {/* Save Global Theme */}
              <Card className="p-6">
                <h2 className="font-serif text-xl font-semibold mb-1">Save Global Theme</h2>
                <p className="text-sm text-muted-foreground mb-4">
                  Persist the selected theme, display mode, and marquee messages for all users by saving to the server. Theme is also saved to localStorage for instant fallback.
                </p>
                <Button
                  onClick={async () => {
                    const config = { theme: activeTheme, isDark, marqueeMessages };
                    localStorage.setItem('kv-theme-config', JSON.stringify(config));
                    await updateStoreConfigMutation.mutateAsync(config);
                  }}
                  disabled={updateStoreConfigMutation.isPending}
                >
                  <Check className="h-4 w-4 mr-2" />
                  {updateStoreConfigMutation.isPending ? 'Saving...' : 'Save Global Theme'}
                </Button>
              </Card>

              {/* Tip */}
              <div className="bg-secondary/40 rounded-lg p-4 text-sm text-muted-foreground border border-border/60">
                <strong className="text-foreground font-medium">Note:</strong> Theme changes apply immediately across the entire storefront. Click "Save Global Theme" above to persist them for all users. To make changes permanent in code, update the CSS variables in <code className="text-xs bg-secondary px-1 py-0.5 rounded">src/index.css</code>.
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Admin;
