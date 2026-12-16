"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HelpCircle } from "lucide-react";

interface InfoTipProps {
  text: string;
  label?: string;
  align?: "start" | "end" | "center";
  dark?: boolean;
}

/**
 * Tap-and-click glossary popover: desktop anchored tooltip + mobile bottom card via portal
 * so ancestor blur/overflow containers never clip text on narrow phones.
 */
export default function InfoTip({
  text,
  label = "More info",
  align = "start",
  dark = false,
}: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const mobileCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      const target = ev.target as Node;
      const inRoot = rootRef.current && rootRef.current.contains(target);
      const inMobileCard = mobileCardRef.current && mobileCardRef.current.contains(target);
      if (!inRoot && !inMobileCard) {
        setOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const alignClass =
    align === "end"
      ? "end-0"
      : align === "center"
      ? "left-1/2 -translate-x-1/2"
      : "start-0";

  return (
    <span ref={rootRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        title={text}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`inline-flex items-center justify-center rounded-full p-0.5 transition focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40 ${
          dark
            ? "text-teal-200/80 hover:text-white hover:bg-white/10"
            : "text-gray-400 hover:text-[#0F766E] hover:bg-teal-50"
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <>
          <span
            role="tooltip"
            onClick={(e) => e.stopPropagation()}
            className={`hidden sm:block absolute top-full mt-1.5 z-40 ${alignClass} w-64 rounded-xl bg-white text-gray-700 border border-[#E5E3DC] shadow-lg p-2.5 text-[11px] leading-relaxed font-normal text-start normal-case tracking-normal whitespace-normal`}
          >
            {text}
          </span>

          {typeof document !== "undefined" &&
            createPortal(
              <div
                ref={mobileCardRef}
                role="dialog"
                aria-label={label}
                onClick={(e) => e.stopPropagation()}
                className="sm:hidden fixed inset-x-3 bottom-3 z-50 rounded-2xl bg-white text-gray-800 border border-[#E5E3DC] shadow-2xl p-3.5 text-xs leading-relaxed"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="font-normal">{text}</span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close"
                    className="shrink-0 w-7 h-7 rounded-lg bg-[#F4F2EC] text-gray-700 font-bold text-sm flex items-center justify-center"
                  >
                    ×
                  </button>
                </div>
              </div>,
              document.body
            )}
        </>
      )}
    </span>
  );
}
