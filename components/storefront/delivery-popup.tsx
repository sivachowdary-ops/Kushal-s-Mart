"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Phone, X } from "lucide-react";
import { useNewYearOffer } from "@/lib/use-new-year-offer";

// Once per visit: sessionStorage clears when the visitor closes the site, so it shows again next time
const STORAGE_KEY = "km_apsrtc_popup_seen";

/** Once-per-visit announcement: 24–48 hour APSRTC pickup in Andhra Pradesh & Hyderabad, home delivery 4–7 days. */
export function DeliveryPopup() {
  const offerActive = useNewYearOffer();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(STORAGE_KEY)) return;
    } catch {
      return; // storage blocked — skip the pop-up rather than show it on every page
    }
    const timer = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    try {
      sessionStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {}
  }

  // The New Year pop-up takes this one's place while the offer runs, so visitors never get two at once
  if (!open || offerActive) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#111625]/60 backdrop-blur-xs" onClick={close} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="apsrtc-popup-title"
        className="relative w-full max-w-md overflow-hidden rounded-[28px] bg-white shadow-2xl animate-scale-in"
      >
        <div className="relative bg-[#111625] px-7 pt-7 pb-6 text-white">
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <span className="inline-block rounded-full bg-[#FFC21A] px-3 py-1 text-[11px] font-extrabold tracking-[0.12em] text-[#111625]">
            PICK UP IN 24–48 HOURS
          </span>
          <div className="mt-3 flex items-end gap-2 font-display">
            <span className="text-7xl font-extrabold leading-[0.85] tracking-tighter text-[#FFC21A]">24–48</span>
            <span className="pb-1 text-2xl font-extrabold">hours</span>
          </div>
          <h2 id="apsrtc-popup-title" className="mt-3 font-display text-2xl font-bold leading-tight">
            APSRTC pickup in Andhra Pradesh &amp; Hyderabad
          </h2>
        </div>
        <div className="space-y-3 px-7 pt-6 pb-7">
          <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-red-200 bg-red-50 px-4 py-3">
            <span className="text-sm font-bold text-gray-900">APSRTC pickup (AP &amp; Hyderabad)</span>
            <span className="whitespace-nowrap text-sm font-extrabold text-red-700">24–48 hours</span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-gray-200 bg-gray-50 px-4 py-3">
            <span className="text-sm font-bold text-gray-900">Home delivery (all India)</span>
            <span className="whitespace-nowrap text-sm font-extrabold text-gray-600">4–7 days</span>
          </div>
          <p className="text-xs font-semibold text-gray-500">Choose pickup or home delivery at checkout.</p>
          <a
            href="tel:+917288907757"
            className="flex min-h-[48px] items-center justify-between rounded-2xl border-2 border-[#FFC21A] bg-[#FFF8E1] px-4 py-3 hover:bg-[#FFF1C2] transition-colors"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-gray-900">
              <Phone className="h-4 w-4 text-[#111625]" /> For RTC booking
            </span>
            <span className="text-sm font-extrabold text-[#111625]">72889 07757</span>
          </a>
          <Link
            href="/shop"
            onClick={close}
            className="mt-2 flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-red-600 text-sm font-extrabold tracking-wide text-white hover:bg-red-700 transition-colors"
          >
            Start shopping <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="text-center text-xs font-semibold text-gray-500">Free shipping on every order</p>
        </div>
      </div>
    </div>
  );
}
