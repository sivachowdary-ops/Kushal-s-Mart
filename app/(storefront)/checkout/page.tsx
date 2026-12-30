"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Lock, Truck, Bus, ArrowLeft, ShoppingBag, CreditCard, AlertCircle, Zap, CheckCircle2, TicketPercent } from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { formatPrice } from "@/lib/utils";
import { saveOrderSummary } from "@/lib/order-summary";
import { CartNotice } from "@/components/storefront/cart-notice";
import { DELIVERY_CHOICES, PICKUP_AREAS, findPickupPoint, type DeliveryChoice } from "@/lib/delivery-options";
import { COD_ADVANCE_PERCENT, COD_FEE, COD_MIN_ORDER, codBreakdown, isCodEligible, type PaymentOption } from "@/lib/cod";
import { cloudinarySized } from "@/lib/image-url";
import { NEW_YEAR_OFFER, couponDiscount, normalizeCoupon } from "@/lib/offers";
import { useNewYearOffer } from "@/lib/use-new-year-offer";

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { cartItems, subtotal, clearCart, isLoaded, syncCartWithCatalog } = useCart();

  const isBuyNow = searchParams.get("buyNow") === "1";

  // Re-price the saved cart before the customer sees the total — it may be days old
  useEffect(() => {
    if (isLoaded && !isBuyNow) syncCartWithCatalog();
  }, [isLoaded, isBuyNow, syncCartWithCatalog]);

  // Express checkout item (if arriving from "Buy It Now")
  const expressItem = useMemo(() => {
    if (!isBuyNow) return null;
    const productId = searchParams.get("productId") || "";
    const variantId = searchParams.get("variantId") || "default";
    const variantName = searchParams.get("variantName") || "Standard";
    const productName = searchParams.get("productName") || "Product";
    const price = parseInt(searchParams.get("price") || "0", 10);
    const image = searchParams.get("image") || "";
    const quantity = parseInt(searchParams.get("qty") || "1", 10);
    if (!productId) return null;
    return {
      id: `express-${productId}-${variantId}`,
      productId,
      variantId,
      variantName,
      name: productName,
      price,
      image,
      quantity,
    };
  }, [isBuyNow, searchParams]);

  const activeItems = isBuyNow && expressItem ? [expressItem] : cartItems;
  const activeSubtotal = isBuyNow && expressItem ? expressItem.price * expressItem.quantity : subtotal;

  const [formData, setFormData] = useState({
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    address: "",
    city: "",
    state: "Andhra Pradesh",
    pincode: "",
  });
  // Nothing is pre-selected: customers must say whether they'll collect from APSRTC or want home delivery
  const [deliveryChoice, setDeliveryChoice] = useState<DeliveryChoice | null>(null);
  const [pickupPoint, setPickupPoint] = useState("");
  const isPickup = deliveryChoice === "apsrtc_pickup";
  const pickup = isPickup ? findPickupPoint(pickupPoint) : null;
  // Pay in full, or COD (home delivery, ₹1,000+): 25% now, the rest + ₹100 at the door (lib/cod.ts)
  const [paymentChoice, setPaymentChoice] = useState<PaymentOption>("full");
  const codAllowed = isCodEligible(activeSubtotal, deliveryChoice);
  const paymentOption: PaymentOption = codAllowed ? paymentChoice : "full";
  const cod = paymentOption === "cod" ? codBreakdown(activeSubtotal) : null;

  // Coupon: only for paying in full online, only while the offer runs. The server checks it again (lib/offers.ts)
  const offerActive = useNewYearOffer();
  const [couponInput, setCouponInput] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);
  const [couponError, setCouponError] = useState("");
  const couponOn = offerActive && couponApplied;
  const fullPrice = activeSubtotal - (couponOn ? couponDiscount(activeSubtotal) : 0);
  const discount = cod ? 0 : activeSubtotal - fullPrice;
  const payNow = cod ? cod.advance : fullPrice;

  const applyCoupon = (): boolean => {
    const valid = normalizeCoupon(couponInput) === NEW_YEAR_OFFER.code;
    setCouponApplied(valid);
    setCouponError(valid ? "" : couponInput.trim() ? "This coupon code isn't valid. Check the spelling." : "Enter your coupon code.");
    return valid;
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [paymentFailedInfo, setPaymentFailedInfo] = useState<{
    failed: boolean;
    reason?: string;
  } | null>(null);

  // Preload Razorpay Checkout script on mount
  const [razorpayReady, setRazorpayReady] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined") {
      // Check if already loaded
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        setRazorpayReady(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => setRazorpayReady(true);
      script.onerror = () => console.error("[Razorpay] Failed to load checkout script");
      document.head.appendChild(script);
    }
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setPaymentFailedInfo(null);

    // Validation
    if (!formData.customerName || !formData.customerPhone) {
      setErrorMessage("Please enter your name and mobile number.");
      return;
    }
    if (formData.customerPhone.replace(/\D/g, "").length !== 10) {
      setErrorMessage("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!deliveryChoice) {
      setErrorMessage("Please choose home delivery or APSRTC pickup.");
      return;
    }
    if (isPickup && !pickup) {
      setErrorMessage("Please choose the APSRTC point where you'll collect your parcel.");
      return;
    }
    if (!isPickup && (!formData.address || !formData.city || !formData.pincode)) {
      setErrorMessage("Please fill in your delivery address.");
      return;
    }
    if (!isPickup && formData.pincode.replace(/\D/g, "").length !== 6) {
      setErrorMessage("Please enter a valid 6-digit PIN code.");
      return;
    }
    if (activeItems.length === 0) {
      setErrorMessage("Your cart is empty.");
      return;
    }

    // A code typed but not applied: show the new total first, so the customer pays the price they see
    if (offerActive && !couponApplied && couponInput.trim()) {
      setErrorMessage(
        applyCoupon()
          ? "Your coupon is now applied. Check the new total, then pay."
          : "The coupon code isn't valid. Correct it or clear the box, then pay."
      );
      return;
    }

    setIsSubmitting(true);

    try {
      // ── Step 1: Create Order in DB & Razorpay ──────────────────────────────
      const orderRes = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: formData.customerName.trim(),
          customer_phone: formData.customerPhone.trim(),
          customer_email: formData.customerEmail.trim() || undefined,
          delivery_choice: deliveryChoice,
          pickup_point: pickup?.point,
          payment_option: paymentOption,
          coupon_code: discount > 0 ? NEW_YEAR_OFFER.code : undefined,
          shipping_address: isPickup
            ? undefined
            : {
                address: formData.address.trim(),
                city: formData.city.trim(),
                state: formData.state.trim(),
                pincode: formData.pincode.trim(),
              },
          items: activeItems.map((item) => ({
            product_id: item.productId,
            variant_id: item.variantId,
            product_name: item.name,
            variant_name: item.variantName,
            quantity: item.quantity,
            unit_price: item.price,
            image: item.image,
          })),
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        // e.g. the offer ended while this page was open: go back to the full price before they retry
        if (orderData.coupon_error) {
          setCouponApplied(false);
          setCouponInput("");
        }
        throw new Error(orderData.error || "Failed to create order");
      }

      const { order_id: orderId, order_number: orderNumber } = orderData;
      router.prefetch(`/order/${orderNumber}`);

      // The confirmation page shows this summary — order details are not served publicly by order number
      saveOrderSummary({
        orderNumber,
        total: orderData.amount,
        orderTotal: orderData.order_total,
        discount: orderData.discount || undefined,
        codBalance: orderData.cod_balance || undefined,
        customerName: formData.customerName.trim(),
        customerPhone: formData.customerPhone.trim(),
        shippingAddress: pickup
          ? { address: "", city: pickup.area, state: pickup.state, pincode: "", delivery: "apsrtc_pickup", pickupArea: pickup.area, pickupPoint: pickup.point }
          : {
              address: formData.address.trim(),
              city: formData.city.trim(),
              state: formData.state.trim(),
              pincode: formData.pincode.trim(),
              delivery: "home",
            },
        items: activeItems.map((item) => ({
          name: item.name,
          variantName: item.variantName,
          quantity: item.quantity,
          price: item.price,
          image: item.image,
        })),
      });
      let razorpayOrderId = orderData.razorpay_order_id;
      let amount = orderData.amount;
      let currency = orderData.currency || "INR";
      let key_id = orderData.key_id;

      // Fallback: If not returned directly, create via payments endpoint
      if (!razorpayOrderId) {
        const payRes = await fetch("/api/payments/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId }),
        });
        const payData = await payRes.json();
        if (!payRes.ok) throw new Error(payData.error || "Failed to initiate payment");
        razorpayOrderId = payData.razorpay_order_id;
        amount = payData.amount;
        currency = payData.currency || "INR";
        key_id = payData.key_id;
      }

      const keyToUse =
        key_id ||
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        "";

      // ── Step 2: Open Razorpay Checkout popup ──────────────────────────────
      const RazorpayConstructor = (window as unknown as {
        Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (event: string, cb: (...args: unknown[]) => void) => void };
      }).Razorpay;

      if (!RazorpayConstructor) {
        throw new Error("Payment gateway is loading. Please try again in a moment.");
      }

      // Wrap Razorpay in a promise so we can await the result
      await new Promise<void>((resolve, reject) => {
        // Razorpay keeps its window open after a failed attempt so the customer can
        // retry, so a failure is only final once the window is closed.
        let lastFailureReason: string | null = null;

        const options = {
          key: keyToUse,
          amount,
          currency: currency || "INR",
          order_id: razorpayOrderId,
          name: "Kushal's Mart",
          description: orderData.cod_balance ? `${COD_ADVANCE_PERCENT}% advance for order ${orderNumber} (COD)` : `Order ${orderNumber}`,
          prefill: {
            name: formData.customerName,
            email: formData.customerEmail || undefined,
            contact: formData.customerPhone,
          },
          theme: {
            color: "#E60000",
          },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              // Verify payment signature on server
              const verifyRes = await fetch("/api/payments/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(response),
              });

              if (!verifyRes.ok) {
                reject(new Error("Payment verification failed. Please contact support."));
                return;
              }

              // Set success state BEFORE clearing cart so empty cart screen NEVER renders!
              setIsSuccess(true);

              // Clear cart before redirect (if not buy-now)
              if (!isBuyNow) {
                clearCart();
              }

              resolve();
            } catch {
              reject(new Error("Payment verification failed. Please contact support."));
            }
          },
          modal: {
            ondismiss: async () => {
              // A UPI payment can complete in the UPI app before the window is closed —
              // if the webhook already confirmed it, treat this as a success.
              try {
                const statusRes = await fetch(`/api/orders/${orderNumber}/status`);
                if (statusRes.ok) {
                  const statusData = await statusRes.json();
                  if (statusData.paymentStatus === "PAID") {
                    setIsSuccess(true);
                    if (!isBuyNow) clearCart();
                    resolve();
                    return;
                  }
                }
              } catch {
                // fall through to the failure path
              }

              const reason = lastFailureReason || "Payment was cancelled or closed before completing.";
              setPaymentFailedInfo({
                failed: true,
                reason: lastFailureReason
                  ? `${lastFailureReason} You can retry with UPI, Card, or Net Banking.`
                  : "Payment window was closed before the payment completed. You can retry anytime with UPI, Card, or Net Banking.",
              });

              try {
                await fetch("/api/payments/fail", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ orderId, reason }),
                });
              } catch {
                // non-blocking
              }

              reject(new Error("Payment was cancelled. Your order is saved — click below to retry."));
            },
          },
        };

        const rzp = new RazorpayConstructor(options);
        rzp.on("payment.failed", (response: unknown) => {
          // Don't end checkout here — Razorpay lets the customer retry in the same
          // window. The failure is recorded when the window is closed (ondismiss).
          const rzpErr = (response as { error?: { description?: string; reason?: string } })?.error;
          lastFailureReason = rzpErr?.description || rzpErr?.reason || "Payment failed or was declined by the bank.";
        });
        rzp.open();
      });

      // Payment verified — redirect to confirmation page
      router.push(`/order/${orderNumber}`);

    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Payment failed. Please try again.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Dedicated Success screen while transitioning to /order/[orderNumber]
  // Completely eliminates any flash of "Your Cart is Empty" or empty catalog screen!
  if (isSuccess) {
    return (
      <div className="bg-[#F4F5F7] min-h-screen flex items-center justify-center py-16 px-4">
        <div className="mx-auto max-w-md w-full bg-white rounded-3xl p-10 border border-gray-200/80 shadow-sm text-center space-y-5 animate-fade-in">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 mx-auto">
            <CheckCircle2 className="h-9 w-9 text-emerald-600 animate-bounce" />
          </div>
          <div>
            <h2 className="font-extrabold text-2xl text-gray-900">Payment Successful!</h2>
            <p className="text-xs text-gray-500 mt-1.5 font-medium">
              Taking you to your order confirmation and tracking...
            </p>
          </div>
          <div className="h-1.5 w-36 bg-gray-100 rounded-full overflow-hidden mx-auto">
            <div className="h-full bg-emerald-500 rounded-full animate-pulse w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!isLoaded && !isBuyNow) {
    return (
      <div className="bg-[#F4F5F7] min-h-screen flex items-center justify-center py-16">
        <div className="text-center space-y-3">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-red-600 border-t-transparent mx-auto" />
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Loading secure checkout...</p>
        </div>
      </div>
    );
  }

  if (activeItems.length === 0) {
    return (
      <div className="bg-[#F4F5F7] min-h-screen py-16">
        <div className="mx-auto max-w-xl px-4 text-center bg-white rounded-3xl p-12 border border-gray-200/80 shadow-sm space-y-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 text-gray-400 mx-auto">
            <ShoppingBag className="h-8 w-8" />
          </div>
          <h2 className="font-extrabold text-xl text-gray-900">Your Cart is Empty</h2>
          <p className="text-xs text-gray-500">Add items to your cart before proceeding to checkout.</p>
          <Link href="/shop" className="inline-block rounded-full bg-black px-8 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-red-600 transition-colors">
            Explore Products
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F4F5F7] min-h-screen pb-16">
      {/* Header */}
      <div className="bg-white border-b border-gray-200/80 py-6 shadow-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <Link href="/cart" className="flex items-center gap-1 text-xs font-bold text-gray-700 hover:text-red-600">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Cart</span>
          </Link>
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200">
            <Lock className="h-3.5 w-3.5" />
            <span>100% Safe &amp; Verified Checkout</span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <form onSubmit={handlePayment} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* Left: Shipping Details */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/80 shadow-sm space-y-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-red-600 block mb-1">
                GUEST CHECKOUT — NO ACCOUNT NEEDED
              </span>
              <h1 className="font-extrabold text-2xl sm:text-3xl text-gray-900 tracking-tight">
                Contact &amp; Delivery Details
              </h1>
              <p className="text-xs text-gray-500 font-medium mt-1">
                Enter your details. You&apos;ll be taken to our secure payment gateway to complete payment.
              </p>
            </div>

            {paymentFailedInfo?.failed && (
              <div className="rounded-2xl border-2 border-red-200 bg-red-50/90 p-5 text-red-900 shadow-sm space-y-3 animate-fade-in">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-xl bg-red-100 flex items-center justify-center text-red-600 shrink-0 mt-0.5">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <h3 className="font-extrabold text-sm text-red-900">
                      Payment Unsuccessful
                    </h3>
                    <p className="text-xs text-red-700 leading-relaxed font-medium">
                      {paymentFailedInfo.reason}
                    </p>
                    <p className="text-[11px] font-semibold text-red-600">
                      Your cart and shipping details are saved. If any amount was debited, your order will be confirmed automatically — check Track Order before paying again.
                    </p>
                  </div>
                </div>
                <div className="pt-1">
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 active:scale-95 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md cursor-pointer"
                  >
                    Try Payment Again
                  </button>
                </div>
              </div>
            )}

            {!isBuyNow && <CartNotice />}

            {errorMessage && !paymentFailedInfo?.failed && (
              <div className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 border border-red-200">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <p className="text-xs font-bold text-red-700">{errorMessage}</p>
              </div>
            )}

            {/* Customer Details */}
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100 pb-2">
                1. Customer Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Full Name *</label>
                  <input
                    type="text" name="customerName" required
                    placeholder="e.g. Rahul Sharma"
                    value={formData.customerName} onChange={handleInputChange}
                    className="w-full rounded-2xl border border-gray-200 bg-gray-50 p-3 text-xs font-semibold text-gray-900 focus:border-black focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Mobile Number (10 digits) *</label>
                  <input
                    type="tel" name="customerPhone" required maxLength={10}
                    placeholder="e.g. 9876543210"
                    value={formData.customerPhone} onChange={handleInputChange}
                    className="w-full rounded-2xl border border-gray-200 bg-gray-50 p-3 text-xs font-semibold text-gray-900 focus:border-black focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Email (Optional — for order updates)</label>
                <input
                  type="email" name="customerEmail"
                  placeholder="e.g. rahul@example.com"
                  value={formData.customerEmail} onChange={handleInputChange}
                  className="w-full rounded-2xl border border-gray-200 bg-gray-50 p-3 text-xs font-semibold text-gray-900 focus:border-black focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Delivery choice: asked up front so the shop never has to phone to find out */}
            <fieldset className="pt-4 border-t border-gray-100">
              <legend className="float-left mb-4 w-full text-xs font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100 pb-2">
                2. How do you want to receive it? *
              </legend>
              <div className="clear-both grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(Object.keys(DELIVERY_CHOICES) as DeliveryChoice[]).map((key) => {
                  const option = DELIVERY_CHOICES[key];
                  const selected = deliveryChoice === key;
                  return (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-black ${
                        selected ? "border-red-600 bg-red-50/60" : "border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="deliveryChoice"
                        value={key}
                        checked={selected}
                        onChange={() => { setDeliveryChoice(key); setErrorMessage(""); }}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-red-600"
                      />
                      <span className="flex-1">
                        <span className="flex items-center gap-2 text-sm font-extrabold text-gray-900">
                          {key === "home" ? <Truck className="h-4 w-4 text-gray-700" /> : <Bus className="h-4 w-4 text-gray-700" />}
                          {option.label}
                        </span>
                        <span className="mt-1 block text-xs font-bold text-red-700">{option.eta}</span>
                        <span className="mt-0.5 block text-xs font-medium text-gray-500">{option.detail}</span>
                      </span>
                    </label>
                  );
                })}
              </div>

              {isPickup && (
                <div className="mt-3 rounded-2xl bg-gray-50 p-4 space-y-2">
                  <label htmlFor="pickupPoint" className="text-xs font-bold text-gray-700 block">APSRTC pickup point *</label>
                  <select
                    id="pickupPoint"
                    value={pickupPoint}
                    onChange={(e) => { setPickupPoint(e.target.value); setErrorMessage(""); }}
                    className="w-full rounded-2xl border border-gray-200 bg-white p-3 text-sm font-semibold text-gray-900 focus:border-black focus:outline-none cursor-pointer"
                  >
                    <option value="">Choose where you&apos;ll collect it</option>
                    {PICKUP_AREAS.map((a) => (
                      <optgroup key={a.area} label={`${a.area} (${a.state})`}>
                        {a.points.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="text-xs font-medium text-gray-500">
                    We&apos;ll share the APSRTC LR number on your phone. Show it at the counter to collect your parcel.
                  </p>
                </div>
              )}
            </fieldset>

            {/* Shipping Address: only needed for home delivery */}
            {!isPickup && (
            <div className="space-y-4 pt-4 border-t border-gray-100">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100 pb-2">
                3. Delivery Address
              </h2>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Flat / House No. / Street Address *</label>
                <textarea
                  name="address" rows={2} required
                  placeholder="House/Flat No., Building Name, Street, Landmark"
                  value={formData.address} onChange={handleInputChange}
                  className="w-full rounded-2xl border border-gray-200 bg-gray-50 p-3 text-xs font-semibold text-gray-900 focus:border-black focus:bg-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">City *</label>
                  <input
                    type="text" name="city" required placeholder="e.g. Kakinada"
                    value={formData.city} onChange={handleInputChange}
                    className="w-full rounded-2xl border border-gray-200 bg-gray-50 p-3 text-xs font-semibold text-gray-900 focus:border-black focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">State *</label>
                  <select
                    name="state"
                    required
                    value={formData.state}
                    onChange={handleInputChange}
                    className="w-full rounded-2xl border border-gray-200 bg-gray-50 p-3 text-xs font-semibold text-gray-900 focus:border-black focus:bg-white focus:outline-none cursor-pointer"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">PIN Code *</label>
                  <input
                    type="text" name="pincode" required maxLength={6} placeholder="e.g. 533432"
                    value={formData.pincode} onChange={handleInputChange}
                    className="w-full rounded-2xl border border-gray-200 bg-gray-50 p-3 text-xs font-semibold text-gray-900 focus:border-black focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>
            )}

            {/* Payment: pay in full, or Cash on Delivery with a 25% advance (home delivery, ₹1,000+) */}
            {deliveryChoice && (
              <fieldset className="pt-4 border-t border-gray-100">
                <legend className="float-left mb-4 w-full text-xs font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100 pb-2">
                  {isPickup ? "3. Payment" : "4. Payment"}
                </legend>
                {isPickup ? (
                  <p className="clear-both text-xs font-semibold text-gray-600">
                    APSRTC pickup orders are paid online in full. Cash on Delivery is available with home delivery.
                  </p>
                ) : (
                  <div className="clear-both grid grid-cols-1 gap-3">
                    {([
                      {
                        key: "full" as const,
                        title: "Pay full amount online",
                        line: `${formatPrice(fullPrice)} now · no COD charge`,
                        detail: "UPI, cards or net banking",
                      },
                      {
                        key: "cod" as const,
                        title: "Cash on Delivery",
                        line: codAllowed
                          ? `${formatPrice(codBreakdown(activeSubtotal).advance)} now (${COD_ADVANCE_PERCENT}%) · ${formatPrice(codBreakdown(activeSubtotal).balance)} at your door`
                          : `For orders of ${formatPrice(COD_MIN_ORDER)} or more`,
                        detail: codAllowed
                          ? `Pay the rest in cash, plus a ${formatPrice(COD_FEE)} COD charge`
                          : `Add ${formatPrice(COD_MIN_ORDER - activeSubtotal)} more to use Cash on Delivery`,
                      },
                    ]).map((opt) => {
                      const disabled = opt.key === "cod" && !codAllowed;
                      const selected = paymentOption === opt.key;
                      return (
                        <label
                          key={opt.key}
                          className={`flex items-start gap-3 rounded-2xl border-2 p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-black ${
                            disabled
                              ? "cursor-not-allowed border-gray-100 bg-gray-50 opacity-70"
                              : selected
                              ? "cursor-pointer border-red-600 bg-red-50/60"
                              : "cursor-pointer border-gray-200 bg-white hover:border-gray-300"
                          }`}
                        >
                          <input
                            type="radio"
                            name="paymentOption"
                            value={opt.key}
                            checked={selected}
                            disabled={disabled}
                            onChange={() => setPaymentChoice(opt.key)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-red-600"
                          />
                          <span className="flex-1">
                            <span className="block text-sm font-extrabold text-gray-900">{opt.title}</span>
                            <span className="mt-1 block text-xs font-bold text-red-700">{opt.line}</span>
                            <span className="mt-0.5 block text-xs font-medium text-gray-500">{opt.detail}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </fieldset>
            )}

            {/* Trust signals */}
            <div className="flex flex-wrap gap-4 pt-2 border-t border-gray-100">
              {[
                { icon: ShieldCheck, text: "100% Verified Checkout" },
                { icon: Truck, text: "Free Delivery" },
                { icon: Lock, text: "Safe & Secure" },
              ].map((item) => (
                <div key={item.text} className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500">
                  <item.icon className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Order Summary */}
          <div className="lg:col-span-5 bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/80 shadow-sm space-y-6 sticky top-24">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h2 className="font-extrabold text-xl text-gray-900">
                Order Summary ({activeItems.length} {activeItems.length === 1 ? "item" : "items"})
              </h2>
              {isBuyNow && (
                <span className="flex items-center gap-1 rounded-full bg-red-50 text-red-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider border border-red-200">
                  <Zap className="h-3 w-3 fill-red-600" /> Express
                </span>
              )}
            </div>

            {/* Cart Items */}
            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {activeItems.map((item) => (
                <div key={item.id} className="flex items-center gap-3 pb-3 border-b border-gray-100 last:border-0 last:pb-0">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gray-50 p-1.5 border border-gray-100">
                    {item.image ? (
                      <img src={cloudinarySized(item.image, 200)} loading="lazy" alt={item.name} className="h-full w-full object-contain" />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-gray-300">
                        <ShoppingBag className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-xs text-gray-900 truncate">{item.name}</h3>
                    <p className="text-[10px] font-semibold text-gray-500">
                      Qty: {item.quantity}{item.variantName ? ` · ${item.variantName}` : ""}
                    </p>
                  </div>
                  <span className="font-extrabold text-xs text-gray-900">{formatPrice(item.price * item.quantity)}</span>
                </div>
              ))}
            </div>

            {/* Coupon: only on the page while the offer runs */}
            {offerActive && (
              <div className="border-t border-gray-100 pt-4">
                {couponApplied ? (
                  <div className={`rounded-2xl border-2 p-3 ${cod ? "border-amber-300 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
                    <div className="flex items-center justify-between gap-3">
                      <p className={`flex items-center gap-2 text-sm font-extrabold ${cod ? "text-amber-900" : "text-emerald-800"}`}>
                        <TicketPercent className="h-5 w-5 shrink-0" />
                        {cod ? `${NEW_YEAR_OFFER.code} needs full online payment` : `${NEW_YEAR_OFFER.code} applied, ${NEW_YEAR_OFFER.percent}% off`}
                      </p>
                      <button
                        type="button"
                        onClick={() => { setCouponApplied(false); setCouponInput(""); }}
                        className="min-h-11 shrink-0 px-2 text-xs font-bold text-gray-700 underline hover:text-black cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    {cod && (
                      <button
                        type="button"
                        onClick={() => setPaymentChoice("full")}
                        className="mt-1 min-h-11 w-full rounded-xl bg-[#111625] px-4 text-xs font-bold text-white hover:bg-black cursor-pointer"
                      >
                        Pay {formatPrice(fullPrice)} online and save {formatPrice(activeSubtotal - fullPrice)}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <label htmlFor="couponCode" className="mb-1 block text-xs font-bold text-gray-700">Coupon code</label>
                    <div className="flex gap-2">
                      <input
                        id="couponCode"
                        type="text"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={30}
                        placeholder="Enter code"
                        value={couponInput}
                        onChange={(e) => { setCouponInput(e.target.value); setCouponError(""); }}
                        onKeyDown={(e) => {
                          // Enter applies the code instead of submitting the payment form
                          if (e.key === "Enter") { e.preventDefault(); applyCoupon(); }
                        }}
                        aria-invalid={!!couponError}
                        aria-describedby="couponHint"
                        className="min-h-11 w-full min-w-0 rounded-2xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold uppercase text-gray-900 placeholder:normal-case focus:border-black focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={applyCoupon}
                        className="min-h-11 shrink-0 rounded-2xl bg-[#111625] px-5 text-sm font-bold text-white hover:bg-black transition-colors cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    <p id="couponHint" role={couponError ? "alert" : undefined} className={`mt-1.5 text-xs font-semibold ${couponError ? "text-red-700" : "text-gray-500"}`}>
                      {couponError || `${NEW_YEAR_OFFER.code} takes ${NEW_YEAR_OFFER.percent}% off when you pay in full online.`}
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Totals */}
            <div className="space-y-2 text-xs font-semibold text-gray-600 border-t border-gray-100 pt-4">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-bold text-gray-900">{formatPrice(activeSubtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon {NEW_YEAR_OFFER.code}</span>
                  <span className="font-bold">−{formatPrice(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-emerald-700">
                <span>{deliveryChoice ? `${DELIVERY_CHOICES[deliveryChoice].label} (${DELIVERY_CHOICES[deliveryChoice].eta})` : "Delivery"}</span>
                <span className="font-bold uppercase">FREE</span>
              </div>
            </div>

            {cod ? (
              <div className="space-y-2 border-t border-gray-100 pt-4">
                <div className="flex justify-between text-xs font-semibold text-gray-600">
                  <span>COD charge</span>
                  <span className="font-bold text-gray-900">{formatPrice(cod.fee)}</span>
                </div>
                <div className="flex justify-between text-xs font-semibold text-gray-600">
                  <span>Order total</span>
                  <span className="font-bold text-gray-900">{formatPrice(cod.total)}</span>
                </div>
                <div className="flex justify-between items-baseline pt-2">
                  <span className="font-extrabold text-base text-gray-900">Pay now ({COD_ADVANCE_PERCENT}%)</span>
                  <span className="font-extrabold text-2xl text-red-600">{formatPrice(cod.advance)}</span>
                </div>
                <div className="flex justify-between rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
                  <span>Pay in cash at delivery</span>
                  <span>{formatPrice(cod.balance)}</span>
                </div>
              </div>
            ) : (
              <div className="border-t border-gray-100 pt-4 flex justify-between items-baseline">
                <span className="font-extrabold text-base text-gray-900">Total Payable</span>
                <span className="font-extrabold text-2xl text-red-600">{formatPrice(fullPrice)}</span>
              </div>
            )}

            {/* Pay Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 py-4 text-xs font-black uppercase tracking-wider text-white shadow-xl transition-all duration-300 hover:bg-red-700 hover:scale-[1.02] active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <CreditCard className="h-5 w-5" />
              <span>
                {isSubmitting
                  ? "PROCESSING..."
                  : cod
                  ? `PAY ${formatPrice(payNow)} NOW`
                  : `PAY ${formatPrice(payNow)} SECURELY`}
              </span>
            </button>

            <p className="text-[10px] font-semibold text-gray-400 text-center">
              Powered by Razorpay · UPI, Cards, Net Banking accepted
            </p>
          </div>

        </form>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-[#F4F5F7] min-h-screen py-16 flex items-center justify-center">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-600">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-red-600 border-t-transparent" />
            <span>Loading secure checkout...</span>
          </div>
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
