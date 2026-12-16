"use client";

import React, { useEffect, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

interface InfoTipProps {
  text: string;
  label?: string;
  align?: "start" | "end" | "center";
  dark?: boolean;
}

/**
 * Tap-and-click glossary popover so both mobile testers and desktop judges can inspect plain-English definitions.
 */
export default function InfoTip({
  text,
  label = "More info",
  align = "start",
  dark = false,
}: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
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
        <span
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full mt-1.5 z-40 ${alignClass} w-60 sm:w-64 max-w-[calc(100vw-2rem)] rounded-xl bg-white text-gray-700 border border-[#E5E3DC] shadow-lg p-2.5 text-[11px] leading-relaxed font-normal text-start normal-case tracking-normal whitespace-normal`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
