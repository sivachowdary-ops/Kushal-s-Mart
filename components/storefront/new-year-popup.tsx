"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, X } from "lucide-react";
import { NEW_YEAR_OFFER } from "@/lib/offers";
import { useNewYearOffer } from "@/lib/use-new-year-offer";

// Once per visit: sessionStorage clears when the visitor closes the site, so it shows again next time
const STORAGE_KEY = "km_new_year_popup_seen";

/** Once-per-visit New Year offer with its coupon code. Shows only while the offer runs (dates in lib/offers.ts). */
export function NewYearPopup() {
  const active = useNewYearOffer();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!active) return;
    try {
      if (sessionStorage.getItem(STORAGE_KEY)) return;
    } catch {
      return; // storage blocked — skip the pop-up rather than show it on every page
    }
    // Never on top of checkout, where the coupon box already offers the code
    if (window.location.pathname.startsWith("/checkout")) return;
    const timer = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(timer);
  }, [active]);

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

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(NEW_YEAR_OFFER.code);
      setCopied(true);
    } catch {
      // Clipboard blocked: the code is still on screen to type
    }
  }

  if (!open || !active) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#111625]/60 backdrop-blur-xs" onClick={close} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-year-popup-title"
        className="relative max-h-full w-full max-w-md overflow-y-auto rounded-[28px] bg-white shadow-2xl"
      >
        <div className="new-year-confetti relative bg-[#1D1A5B] px-7 pt-9 pb-12 text-white">
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <p className="text-sm font-bold text-white/85">New Year offer, 31 Dec and 1 Jan only</p>
          <h2 id="new-year-popup-title" className="mt-3">
            <span className="font-display flex items-end gap-2">
              <span className="text-7xl font-extrabold leading-[0.85] tracking-tighter text-[#FFC21A]">{NEW_YEAR_OFFER.percent}%</span>
              <span className="pb-0.5 text-3xl font-extrabold">off</span>
            </span>
            <span className="font-display mt-3 block text-2xl font-bold leading-tight">on every product</span>
          </h2>
        </div>
        <div className="space-y-4 px-7 pb-7">
          {/* The coupon ticket sits across the edge of the two halves */}
          <div className="relative -mt-7 flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[#111625] bg-[#FFC21A] py-2.5 pl-4 pr-2.5 text-[#111625]">
            <span>
              <span className="block text-xs font-bold">Your code</span>
              <span className="font-display block text-2xl font-extrabold leading-tight tracking-wide">{NEW_YEAR_OFFER.code}</span>
            </span>
            <button
              type="button"
              onClick={copyCode}
              className="flex min-h-11 items-center gap-1.5 rounded-xl bg-[#111625] px-4 text-sm font-bold text-white hover:bg-black transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <p className="text-[15px] font-semibold leading-relaxed text-gray-700">
            Enter it at checkout and pay the full amount online. The code doesn&apos;t work with Cash on Delivery.
          </p>
          <Link
            href="/shop"
            onClick={close}
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-[#D3150F] text-[15px] font-extrabold text-white hover:bg-red-700 transition-colors"
          >
            Shop the offer
          </Link>
        </div>
      </div>
    </div>
  );
}
