import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { User, Package, Heart, CreditCard, LogOut, Loader2, Eye, CheckCircle2, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { orderService } from '@/services/order';
import { savingsService } from '@/services/savings';
import { validateForm, profileSchema, mobileInput, isPlaceholderEmail } from '@/lib/validation';
import type { PhoneVerificationDispatch } from '@/services/auth';
import Seo from '@/components/Seo';
import { walletService, WALLET_KIND_LABELS } from '@/services/wallet';

const Profile = () => {
  const { user, isAuthenticated, updateProfile, logout, requestPhoneVerification, verifyPhoneOtp } = useAuth();
  const { toast } = useToast();
  const [profileData, setProfileData] = useState({
    name: user?.name || '',
    email: isPlaceholderEmail(user?.email) ? '' : user?.email || '',
    phone: user?.phone || '',
    address: user?.address || '',
    dateOfBirth: user?.dateOfBirth ? user.dateOfBirth.slice(0, 10) : '',
    anniversaryDate: user?.anniversaryDate ? user.anniversaryDate.slice(0, 10) : '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Item 1: phone verification — reached from Signup's "Skip for now", or a code that expired.
  const [phoneVerifyDispatch, setPhoneVerifyDispatch] = useState<PhoneVerificationDispatch | null>(null);
  const [isSendingPhoneCode, setIsSendingPhoneCode] = useState(false);
  const [phoneVerifyCode, setPhoneVerifyCode] = useState('');
  const [isVerifyingPhone, setIsVerifyingPhone] = useState(false);

  const handleRequestPhoneVerification = async () => {
    setIsSendingPhoneCode(true);
    try {
      const dispatch = await requestPhoneVerification();
      if (dispatch) {
        setPhoneVerifyDispatch(dispatch);
      } else {
        toast({ title: 'Could not send code', description: 'Please try again shortly.', variant: 'destructive' });
      }
    } finally {
      setIsSendingPhoneCode(false);
    }
  };

  const handleVerifyPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneVerifyCode.trim().length !== 6) return;
    setIsVerifyingPhone(true);
    try {
      const ok = await verifyPhoneOtp(phoneVerifyCode.trim());
      if (ok) {
        toast({ title: 'Phone verified', description: 'Your mobile number is now verified.' });
        setPhoneVerifyDispatch(null);
        setPhoneVerifyCode('');
      } else {
        toast({ title: 'Incorrect code', description: 'Please check the code and try again.', variant: 'destructive' });
      }
    } finally {
      setIsVerifyingPhone(false);
    }
  };

  const { data: wallet } = useQuery({ queryKey: ['my-wallet'], queryFn: walletService.getMyWallet, enabled: isAuthenticated });
  const { data: rewards } = useQuery({ queryKey: ['rewards-config'], queryFn: walletService.getRewardConfig, staleTime: 5 * 60_000 });
  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ['my-orders'],
    queryFn: orderService.getMyOrders,
    enabled: !!isAuthenticated,
  });

  const { data: savings = [], isLoading: savingsLoading } = useQuery({
    queryKey: ['my-savings'],
    queryFn: savingsService.getMySchemes,
    enabled: !!isAuthenticated,
  });


  if (!isAuthenticated) {
    return <Navigate to="/login" />;
  }

  const handleUpdateProfile = async () => {
    // A shop-added customer without an email keeps the stand-in address until they type one.
    const email = profileData.email.trim() || (isPlaceholderEmail(user?.email) ? user!.email : '');
    const result = validateForm(profileSchema, {
      name: profileData.name,
      email,
      phone: profileData.phone,
    });
    if (!result.success) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    // Omit blank date fields — an empty string is not a valid Date for the backend to cast.
    const { dateOfBirth, anniversaryDate, ...rest } = profileData;
    const success = await updateProfile({
      ...rest,
      email,
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(anniversaryDate ? { anniversaryDate } : {}),
    });
    if (success) {
      toast({
        title: 'Profile Updated',
        description: 'Your profile has been updated successfully.',
      });
    } else {
      toast({
        title: 'Update Failed',
        description: 'Failed to update profile information.',
        variant: 'destructive',
      });
    }
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(price);
  };

  return (
    <div className="min-h-screen pt-24 pb-16">
      <Seo title="My Account" noindex />
      <div className="container mx-auto px-4">
        <h1 className="font-serif text-4xl font-bold text-foreground mb-8">
          My Account
        </h1>

        <Tabs defaultValue="profile" className="space-y-6">
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="profile" className="gap-2">
              <User className="h-4 w-4" />
              Profile
            </TabsTrigger>
            <TabsTrigger value="orders" className="gap-2">
              <Package className="h-4 w-4" />
              Orders
            </TabsTrigger>
            <TabsTrigger value="wishlist" className="gap-2">
              <Heart className="h-4 w-4" />
              Wishlist
            </TabsTrigger>
            <TabsTrigger value="savings" className="gap-2">
              <CreditCard className="h-4 w-4" />
              Savings Scheme
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile">
            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold mb-6">Profile Information</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    value={profileData.name}
                    onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                    className="mt-1"
                    aria-invalid={!!errors.name}
                  />
                  {errors.name && <p className="text-xs text-destructive mt-1">{errors.name}</p>}
                </div>
                <div>
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    value={profileData.email}
                    onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                    className="mt-1"
                    aria-invalid={!!errors.email}
                  />
                  {errors.email && <p className="text-xs text-destructive mt-1">{errors.email}</p>}
                </div>
                <div>
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    value={profileData.phone}
                    onChange={(e) => setProfileData({ ...profileData, phone: mobileInput(e.target.value) })}
                    className="mt-1"
                    inputMode="numeric"
                    placeholder="10-digit mobile number"
                    aria-invalid={!!errors.phone}
                  />
                  {errors.phone && <p className="text-xs text-destructive mt-1">{errors.phone}</p>}
                  {user?.phone && (
                    user.phoneVerified ? (
                      <p className="text-xs text-primary flex items-center gap-1 mt-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={handleRequestPhoneVerification}
                        disabled={isSendingPhoneCode}
                        className="text-xs text-primary hover:underline mt-1 disabled:opacity-50"
                      >
                        {isSendingPhoneCode ? 'Sending code...' : 'Not verified — send verification code'}
                      </button>
                    )
                  )}
                </div>
                <div>
                  <Label htmlFor="dateOfBirth">Date of Birth</Label>
                  <Input
                    id="dateOfBirth"
                    type="date"
                    value={profileData.dateOfBirth}
                    onChange={(e) => setProfileData({ ...profileData, dateOfBirth: e.target.value })}
                    className="mt-1"
                  />
                  <p className="text-xs text-muted-foreground mt-1">We'll send you a birthday wish 🎉</p>
                </div>
                <div>
                  <Label htmlFor="anniversaryDate">Wedding Anniversary</Label>
                  <Input
                    id="anniversaryDate"
                    type="date"
                    value={profileData.anniversaryDate}
                    onChange={(e) => setProfileData({ ...profileData, anniversaryDate: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div className="md:col-span-2">
                  <Label htmlFor="address">Address</Label>
                  <Input
                    id="address"
                    value={profileData.address}
                    onChange={(e) => setProfileData({ ...profileData, address: e.target.value })}
                    className="mt-1"
                    placeholder="Your delivery address"
                  />
                </div>
              </div>
              <div className="flex gap-4 mt-6">
                <Button onClick={handleUpdateProfile} className="btn-shine">
                  Save Changes
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/change-password">Change Password</Link>
                </Button>
                <Button variant="outline" onClick={logout}>
                  <LogOut className="h-4 w-4 mr-2" />
                  Logout
                </Button>
                <Button variant="ghost" className="text-muted-foreground" asChild>
                  <Link to="/delete-account">Delete account</Link>
                </Button>
              </div>
            </Card>

            {wallet && (wallet.balance > 0 || wallet.transactions.length > 0) && (
              <Card className="p-6 mt-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-serif text-xl font-semibold">KV wallet</h2>
                  <span className="text-2xl font-bold text-primary">₹{wallet.balance.toLocaleString('en-IN')}</span>
                </div>
                <p className="text-sm text-muted-foreground mt-1">Use it at checkout on online orders. It can't be withdrawn as cash.</p>
                <div className="mt-4 divide-y rounded-lg border text-sm">
                  {wallet.transactions.slice(0, 10).map((t) => (
                    <div key={t._id} className="flex items-start justify-between gap-3 px-3 py-2">
                      <div>
                        <p className="font-medium">{WALLET_KIND_LABELS[t.kind] ?? t.kind}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.note} · {new Date(t.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </p>
                      </div>
                      <span className={t.amount < 0 ? 'text-red-600' : 'text-green-700'}>
                        {t.amount < 0 ? '−' : '+'}₹{Math.abs(t.amount).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {user?.referralCode && (
              <Card className="p-6 mt-6">
                <h2 className="font-serif text-xl font-semibold">Refer a friend</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Share your code or link. When a friend signs up with it, they are linked to you.
                  {rewards?.referralEnabled && rewards.referralAmount > 0 && (
                    <> You get ₹{rewards.referralAmount.toLocaleString('en-IN')} in your KV wallet when their first order or scheme payment is paid.</>
                  )}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-md border border-dashed px-3 py-1.5 font-mono text-lg font-semibold tracking-wider">
                    {user.referralCode}
                  </span>
                  <Button
                    variant="outline"
                    onClick={async () => {
                      const link = `${window.location.origin}/signup?ref=${user.referralCode}`;
                      const text = `Join KV Silver Zone with my referral code ${user.referralCode}: ${link}`;
                      try {
                        if (navigator.share) await navigator.share({ title: 'KV Silver Zone', text, url: link });
                        else {
                          await navigator.clipboard.writeText(link);
                          toast({ title: 'Link copied', description: link });
                        }
                      } catch {
                        /* the customer closed the share sheet */
                      }
                    }}
                  >
                    <Share2 className="h-4 w-4 mr-2" />
                    Share link
                  </Button>
                </div>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="orders">
            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold mb-6">Order History</h2>
              {ordersLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : orders.length > 0 ? (
                <div className="space-y-4">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="flex items-center justify-between p-4 border border-border rounded-lg"
                    >
                      <div>
                        <p className="font-semibold">#{order.id.slice(-6)}</p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(order.createdAt).toLocaleDateString()} • {order.items.length} item(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="font-semibold text-primary">{formatPrice(order.totalAmount)}</p>
                          <span
                            className={`text-xs px-2 py-1 rounded-full ${
                              order.status === 'Delivered'
                                ? 'bg-green-100 text-green-700'
                                : order.status === 'Cancelled'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-yellow-100 text-yellow-700'
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                        <Button variant="ghost" size="icon" asChild>
                          <Link to={`/order/${order.id}`}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">
                  No orders yet. Start shopping!
                </p>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="wishlist">
            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold mb-6">My Wishlist</h2>
              <div className="text-center py-8 space-y-4">
                <p className="text-muted-foreground">
                  Manage your saved products in the dedicated wishlist page.
                </p>
                <Button asChild>
                  <Link to="/wishlist">Open Wishlist</Link>
                </Button>
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="savings">
            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold mb-6">Savings Scheme</h2>
              {savingsLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : savings.length > 0 ? (
                <div className="space-y-4">
                  {savings.map((scheme) => (
                    <div
                      key={scheme._id}
                      className="p-4 border border-border rounded-lg"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">{scheme.planName ?? scheme.schemeType}</span>
                          <span className={`text-xs px-2 py-1 rounded-full ${
                            scheme.status === 'Active' ? 'bg-green-100 text-green-700'
                              : scheme.status === 'Completed' ? 'bg-blue-100 text-blue-700'
                              : scheme.status === 'Dropped' ? 'bg-red-100 text-red-700'
                              : 'bg-muted text-muted-foreground'
                          }`}>
                            {scheme.status}
                          </span>
                        </div>
                        <span className="text-sm text-muted-foreground">
                          Started {new Date(scheme.startDate).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                          <p className="text-xs text-muted-foreground">Monthly</p>
                          <p className="font-semibold">{formatPrice(scheme.monthlyAmount)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Duration</p>
                          <p className="font-semibold">{scheme.duration} months</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Paid</p>
                          <p className="font-semibold">{formatPrice(scheme.totalPaid)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Bonus</p>
                          <p className="font-semibold text-green-600">{formatPrice(scheme.bonusAmount)}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-accent/10 rounded-lg p-6 text-center">
                  <h3 className="font-serif text-2xl font-bold text-primary mb-2">
                    Not Enrolled Yet
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    Join a Monthly Savings Scheme — Gold Purchase Plan, Silver Purchase Plan, or Diwali!
                  </p>
                  <Button asChild>
                    <Link to="/savings-scheme">Enroll Now</Link>
                  </Button>
                </div>
              )}
            </Card>
          </TabsContent>

        </Tabs>
      </div>

      {/* Item 1: phone verification, reachable if the customer skipped it at signup or the code expired. */}
      <Dialog open={phoneVerifyDispatch !== null} onOpenChange={(open) => { if (!open) { setPhoneVerifyDispatch(null); setPhoneVerifyCode(''); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">Verify Your Phone</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleVerifyPhoneCode} className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">
              {phoneVerifyDispatch?.channel === 'email'
                ? `WhatsApp verification isn't active yet, so we emailed a code to ${user?.email}.`
                : `We sent a 6-digit code to your WhatsApp at ${user?.phone}.`}
            </p>
            <div>
              <Label htmlFor="profilePhoneVerifyCode">Verification Code</Label>
              <Input
                id="profilePhoneVerifyCode"
                inputMode="numeric"
                maxLength={6}
                value={phoneVerifyCode}
                onChange={(e) => setPhoneVerifyCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="mt-1 text-center text-lg tracking-[0.3em]"
                autoFocus
              />
            </div>
            <Button type="submit" className="w-full" disabled={isVerifyingPhone || phoneVerifyCode.length !== 6}>
              {isVerifyingPhone ? 'Verifying...' : 'Verify'}
            </Button>
            <button
              type="button"
              onClick={handleRequestPhoneVerification}
              disabled={isSendingPhoneCode}
              className="text-xs text-primary hover:underline disabled:opacity-50"
            >
              {isSendingPhoneCode ? 'Resending...' : 'Resend code'}
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Profile;
